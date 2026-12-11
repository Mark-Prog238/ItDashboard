import { randomBytes } from "node:crypto";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint, APIError } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { z } from "zod";
import { dashboardDB } from "@/lib/db/pg-pool";
import {
  verifyLdapCredentialsDetailed,
  type LdapFailureReason,
} from "@/features/auth/ldap";
import { updateUserGroups } from "@/features/auth/queries/auth-queries";
import { createChildLogger } from "@/lib/logger";
import { logAudit } from "@/lib/audit";
import { parseLocaleFromCookieHeader } from "@/lib/i18n/config";
import { createTranslator, type Translator } from "@/lib/i18n/translate";

const log = createChildLogger("auth");

function resolveBetterAuthSecret(): string {
  const configured = process.env.BETTER_AUTH_SECRET?.trim();
  if (configured) {
    return configured;
  }

  // Docker builds omit .env via .dockerignore; allow ephemeral build-time secret only during next build.
  if (process.env.NEXT_PHASE === "phase-production-build") {
    return randomBytes(32).toString("hex");
  }

  log.error("BETTER_AUTH_SECRET environment variable is required at runtime");
  throw new Error("BETTER_AUTH_SECRET environment variable is required at runtime");
}

function extractIpFromHeaders(reqHeaders?: Headers | null): string | null {
  if (!reqHeaders) return null;
  const forwarded = reqHeaders.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = reqHeaders.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);

  const cfIp = reqHeaders.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp.slice(0, 64);

  return null;
}

function mapLdapFailureToResponse(
  reason: LdapFailureReason,
  t: Translator
): { status: "UNAUTHORIZED" | "FORBIDDEN" | "SERVICE_UNAVAILABLE"; message: string } {
  switch (reason) {
    case "password_must_change":
      return { status: "UNAUTHORIZED", message: t("auth.passwordMustChange") };
    case "password_expired":
      return { status: "UNAUTHORIZED", message: t("auth.passwordExpired") };
    case "account_locked":
      return { status: "FORBIDDEN", message: t("auth.accountLocked") };
    case "account_disabled":
      return { status: "FORBIDDEN", message: t("auth.accountDisabled") };
    case "ldap_not_configured":
    case "service_error":
      return { status: "SERVICE_UNAVAILABLE", message: t("auth.ldapUnavailable") };
    default:
      return { status: "UNAUTHORIZED", message: t("auth.invalidCredentials") };
  }
}

export const ldapPlugin = (): BetterAuthPlugin => ({
  id: "ldap",
  endpoints: {
    signInLdap: createAuthEndpoint(
      "/sign-in/ldap",
      {
        method: "POST",
        body: z.object({
          username: z.string().trim().min(1).max(256),
          password: z.string().min(1).max(256),
        }),
      },
      async (ctx) => {
        const { username, password } = ctx.body;
        const locale = parseLocaleFromCookieHeader(ctx.headers?.get("cookie"));
        const t = createTranslator(locale);
        const ipAddress = extractIpFromHeaders(ctx.headers);
        const userAgent = ctx.headers?.get("user-agent")?.slice(0, 256) ?? null;

        const ldapResult = await verifyLdapCredentialsDetailed(username, password);

        if (!ldapResult.ok) {
          const isServiceIssue =
            ldapResult.reason === "service_error" ||
            ldapResult.reason === "ldap_not_configured";
          log.warn(
            {
              username,
              normalizedUsername: ldapResult.diagnostics.normalizedUsername,
              reason: ldapResult.reason,
              adCode: ldapResult.diagnostics.adCode ?? null,
              adCodeDescription:
                ldapResult.diagnostics.adCodeDescription ?? null,
              ldapHost: ldapResult.diagnostics.ldapHost,
              durationMs: ldapResult.diagnostics.durationMs,
              ipAddress,
            },
            "LDAP authentication failed"
          );
          await logAudit({
            userId: null,
            userEmail: username,
            action: "auth_login",
            resourceType: "session",
            status: isServiceIssue ? "error" : "failure",
            details: {
              method: "ldap",
              reason: ldapResult.reason,
              ...ldapResult.diagnostics,
              userAgent,
            },
            ipAddress,
          });
          const mapped = mapLdapFailureToResponse(ldapResult.reason, t);
          throw new APIError(mapped.status, {
            message: mapped.message,
          });
        }

        const ldapUser = ldapResult.user;

        // 1. Poišči obstoječega uporabnika ali ga ustvari
        const existing = await ctx.context.internalAdapter.findUserByEmail(
          ldapUser.email.toLowerCase(),
          { includeAccounts: false }
        );
        let user = existing ? existing.user : null;

        if (!user) {
          user = await ctx.context.internalAdapter.createUser(
            {
              email: ldapUser.email.toLowerCase(),
              name: ldapUser.displayName,
              emailVerified: true,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
            { method: "ldap" }
          );
        } else if (
          ldapUser.displayName.trim() &&
          (user.name ?? "").trim() !== ldapUser.displayName.trim()
        ) {
          const updatedUser = await ctx.context.internalAdapter
            .updateUser(user.id, {
              name: ldapUser.displayName.trim(),
            })
            .catch(() => null);
          if (updatedUser) {
            user = updatedUser;
          }
        }

        if (!user) {
          await logAudit({
            userId: null,
            userEmail: ldapUser.email.toLowerCase(),
            action: "auth_login",
            resourceType: "user",
            status: "error",
            details: {
              reason: "user_create_failed",
              normalizedUsername: ldapUser.username,
            },
            ipAddress,
          });
          throw new APIError("INTERNAL_SERVER_ERROR", {
            message: t("auth.accountCreateError"),
          });
        }

        // Sinhroniziraj uporabnikove AD skupine v bazo
        const groupsSynced = await updateUserGroups(user.id, ldapUser.groups);
        if (!groupsSynced) {
          log.error(
            { userId: user.id, email: user.email },
            "Failed to sync Active Directory groups during login"
          );
          await logAudit({
            userId: user.id,
            userEmail: user.email,
            action: "group_sync",
            resourceType: "ad_user_groups",
            resourceId: user.id,
            status: "error",
            details: {
              reason: "group_sync_db_error",
              groupCount: ldapUser.groups.length,
            },
            ipAddress,
          });
          throw new APIError("INTERNAL_SERVER_ERROR", {
            message: t("auth.groupSyncError"),
          });
        }

        // 2. Ustvari sejo v bazi (privzeto 30 dni)
        const session = await ctx.context.internalAdapter.createSession(
          user.id
        );
        if (!session) {
          await logAudit({
            userId: user.id,
            userEmail: user.email,
            action: "auth_login",
            resourceType: "session",
            status: "error",
            details: { reason: "session_create_failed" },
            ipAddress,
          });
          throw new APIError("INTERNAL_SERVER_ERROR", {
            message: t("auth.sessionCreateError"),
          });
        }

        // 3. Varno nastavi HTTP-only piškotek (Session Cookie)
        await setSessionCookie(ctx, {
          session,
          user,
        });

        log.info(
          {
            userId: user.id,
            email: user.email,
            groupCount: ldapUser.groups.length,
            durationMs: ldapResult.diagnostics.durationMs,
          },
          "LDAP authentication succeeded"
        );
        await logAudit({
          userId: user.id,
          userEmail: user.email,
          action: "auth_login",
          resourceType: "session",
          resourceId: session.id,
          status: "success",
          details: {
            method: "ldap",
            normalizedUsername: ldapUser.username,
            groupCount: ldapUser.groups.length,
            ldapHost: ldapResult.diagnostics.ldapHost,
            durationMs: ldapResult.diagnostics.durationMs,
            userAgent,
          },
          ipAddress,
        });

        return ctx.json({
          user,
          session,
        });
      }
    ),
  },
});

export const auth = betterAuth({
  database: dashboardDB,
  secret: resolveBetterAuthSecret(),
  trustedOrigins: [
    // HTTP
    "http://localhost:3000",
    "https://dashboard.butanplin.si",
    "http://dashboard.butanplin.si",
    "http://10.31.1.80",
    "http://10.31.1.80:3000",
    "https://10.31.1.80",
    ...(process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL] : []),
  ],
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 dni veljavnosti
    updateAge: 60 * 60 * 24, // Osveži vsakih 24 ur aktivnosti (sliding session)
  },
  emailAndPassword: {
    enabled: false,
  },
  databaseHooks: {
    session: {
      delete: {
        after: async (session, context) => {
          const isSignOut = context?.path === "/sign-out";
          const user = await context?.context.internalAdapter
            .findUserById(session.userId)
            .catch(() => null);
          const sessionIp =
            typeof session.ipAddress === "string" && session.ipAddress.trim()
              ? session.ipAddress.trim()
              : null;
          const ipAddress =
            sessionIp ?? extractIpFromHeaders(context?.headers);

          log.info(
            {
              userId: session.userId,
              sessionId: session.id,
              path: context?.path ?? null,
            },
            isSignOut ? "User signed out" : "Session deleted"
          );

          await logAudit({
            userId: session.userId,
            userEmail: user?.email ?? null,
            action: isSignOut ? "auth_logout" : "session_deleted",
            resourceType: "session",
            resourceId: session.id,
            status: "success",
            details: { path: context?.path ?? null },
            ipAddress,
          });
        },
      },
    },
  },
  plugins: [ldapPlugin()],
});

