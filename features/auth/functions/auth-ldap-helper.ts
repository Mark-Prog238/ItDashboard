import { cache } from "react";
import { headers } from "next/headers";
import { auth } from "@/auth";
import { getUserGroups } from "@/features/auth/queries/auth-queries";
import {
  PAGE_GROUP_PERMISSIONS,
  type PagePermission,
} from "@/configs/auth/page-group-permisions";
import { createChildLogger } from "@/lib/logger";
import { logAudit } from "@/lib/audit";
import { getServerLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n/translate";

const log = createChildLogger("auth:rbac");

export const getCachedSession = cache(async () => {
  // Keep headers() outside try/catch so Next.js cacheComponents dynamic signaling is preserved.
  const reqHeaders = await headers();
  try {
    return await auth.api.getSession({ headers: reqHeaders });
  } catch (err) {
    log.error({ err }, "Failed to resolve session");
    return null;
  }
});

export const getCachedUserGroups = cache(
  async (userId: string): Promise<string[] | null> => {
    return getUserGroups(userId);
  },
);

export type CachedSession = NonNullable<
  Awaited<ReturnType<typeof getCachedSession>>
>;

export function hasGroupsPermission(
  permission: PagePermission,
  userGroups: readonly string[] | null | undefined,
): boolean {
  if (!userGroups?.length) return false;
  const allowedGroups = PAGE_GROUP_PERMISSIONS[permission];
  return allowedGroups.some((group) => userGroups.includes(group));
}

export async function isUserAuthorized(
  permission: PagePermission,
  userId?: string,
): Promise<boolean> {
  if (!userId) return false;

  const userGroups = await getCachedUserGroups(userId);
  return hasGroupsPermission(permission, userGroups);
}

export async function hasPagePermission(
  permission: PagePermission,
): Promise<boolean> {
  const session = await getCachedSession();
  if (!session?.user?.id) return false;

  return isUserAuthorized(permission, session.user.id);
}

export async function requireAuthorized(
  permission: PagePermission,
  actionName: string,
  resourceType = "unknown",
): Promise<
  | { ok: true; session: CachedSession; groups: string[] }
  | { ok: false; error: string }
> {
  const [session, locale] = await Promise.all([
    getCachedSession(),
    getServerLocale(),
  ]);
  const t = createTranslator(locale);

  if (!session?.user?.id) {
    log.warn(
      { permission, actionName, resourceType },
      "Denied unauthenticated action attempt",
    );
    await logAudit({
      userId: null,
      userEmail: null,
      action: actionName,
      resourceType,
      status: "denied",
      details: { permission, reason: "unauthenticated" },
    });
    return { ok: false, error: t("errors.unauthenticated") };
  }

  const groups = (await getCachedUserGroups(session.user.id)) ?? [];
  if (!hasGroupsPermission(permission, groups)) {
    log.warn(
      {
        userId: session.user.id,
        email: session.user.email,
        permission,
        actionName,
        resourceType,
        userGroupsCount: groups.length,
      },
      "Denied unauthorized action attempt",
    );
    await logAudit({
      userId: session.user.id,
      userEmail: session.user.email,
      action: actionName,
      resourceType,
      status: "denied",
      details: {
        permission,
        reason: "missing_ad_group",
        userGroupsCount: groups.length,
      },
    });
    return { ok: false, error: t("errors.forbidden") };
  }

  return { ok: true, session, groups };
}

export function getDefaultLandingRoute(
  userGroups: readonly string[] = [],
): string {
  void userGroups;
  return "/dashboard";
}
