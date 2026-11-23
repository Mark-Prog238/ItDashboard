import { randomBytes } from "node:crypto";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint, APIError } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { z } from "zod";
import { dashboardDB } from "@/lib/db/pg-pool";
import { verifyLdapCredentials } from "@/features/auth/ldap";
import { updateUserGroups } from "@/features/auth/queries/auth-queries";
import { createChildLogger } from "@/lib/logger";
import { logAudit } from "@/lib/audit";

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

export const ldapPlugin = (): BetterAuthPlugin => ({
  id: "ldap",
  endpoints: {
    signInLdap: createAuthEndpoint(
      "/sign-in/ldap",
      {
        method: "POST",
        body: z.object({
          username: z.string(),
          password: z.string(),
        }),
      },
      async (ctx) => {
        const { username, password } = ctx.body;
        const ipAddress = extractIpFromHeaders(ctx.headers);
        const ldapUser = await verifyLdapCredentials(username, password);

        if (!ldapUser) {
          log.warn({ username, ipAddress }, "LDAP authentication failed");
          await logAudit({
            userId: null,
            userEmail: username,
            action: "auth_login",
            resourceType: "session",
            status: "failure",
            details: { username, reason: "invalid_credentials" },
            ipAddress,
          });
          throw new APIError("UNAUTHORIZED", {
            message: "Napačno uporabniško ime ali geslo.",
          });
        }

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
        }

        if (!user) {
          throw new APIError("INTERNAL_SERVER_ERROR", {
            message: "Napaka pri ustvarjanju uporabniškega računa.",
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
            status: "failure",
            details: { groupCount: ldapUser.groups.length },
            ipAddress,
          });
          throw new APIError("INTERNAL_SERVER_ERROR", {
            message: "Napaka pri sinhronizaciji uporabniških pravic.",
          });
        }

        // 2. Ustvari sejo v bazi (privzeto 30 dni)
        const session = await ctx.context.internalAdapter.createSession(
          user.id
        );
        if (!session) {
          throw new APIError("INTERNAL_SERVER_ERROR", {
            message: "Napaka pri ustvarjanju seje.",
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
            groupCount: ldapUser.groups.length,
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
            typeof session.ipAddress === "string" ? session.ipAddress : null;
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

