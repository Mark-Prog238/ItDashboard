"use server";

import {
    getCachedSession,
    getCachedUserGroups,
} from "@/features/auth/functions/auth-ldap-helper";
import { logAudit } from "@/lib/audit";
import { createChildLogger } from "@/lib/logger";
import {
    buildDefaultNavbarForUser,
    findUnauthorizedInternalRoutes,
    sanitizeNavbarForUser,
} from "../nav-catalog";
import {
    deleteUserNavbarConfig,
    saveUserNavbarConfig,
} from "../queries/navbar-queries";
import { navbarConfigSchema, type NavbarConfig } from "../types";

const log = createChildLogger("navbar:actions");

export type NavbarActionResult =
    | { ok: true; config: NavbarConfig }
    | { ok: false; error: string };

export async function saveNavbarConfigAction(
    input: NavbarConfig
): Promise<NavbarActionResult> {
    const session = await getCachedSession();

    if (!session?.user?.id) {
        log.warn("Unauthenticated attempt to save navbar config");
        await logAudit({
            action: "navbar.save",
            resourceType: "user_navbar_config",
            status: "denied",
            details: { reason: "unauthenticated" },
        });
        return {
            ok: false,
            error: "You must be signed in to save navbar settings.",
        };
    }

    const userId = session.user.id;
    const userEmail = session.user.email ?? null;
    const groups = (await getCachedUserGroups(userId)) ?? [];

    const parsed = navbarConfigSchema.safeParse(input);
    if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        log.warn(
            { userId, issues: parsed.error.issues },
            "Navbar config validation failed"
        );
        await logAudit({
            userId,
            userEmail,
            action: "navbar.save",
            resourceType: "user_navbar_config",
            resourceId: userId,
            status: "failure",
            details: {
                reason: "validation_failed",
                issue: firstIssue?.message ?? "Invalid navbar configuration",
            },
        });
        return {
            ok: false,
            error: firstIssue?.message || "Invalid navbar configuration.",
        };
    }

    const unauthorizedRoutes = findUnauthorizedInternalRoutes(
        parsed.data,
        groups
    );
    if (unauthorizedRoutes.length > 0) {
        log.warn(
            { userId, unauthorizedRoutes },
            "Rejected navbar save containing unauthorized internal routes"
        );
        await logAudit({
            userId,
            userEmail,
            action: "navbar.save",
            resourceType: "user_navbar_config",
            resourceId: userId,
            status: "denied",
            details: {
                reason: "unauthorized_internal_routes",
                routes: unauthorizedRoutes,
            },
        });
        return {
            ok: false,
            error: "You do not have permission to add one or more selected internal routes.",
        };
    }

    const sanitized = sanitizeNavbarForUser(parsed.data, groups);
    const saved = await saveUserNavbarConfig(userId, sanitized);
    if (!saved) {
        await logAudit({
            userId,
            userEmail,
            action: "navbar.save",
            resourceType: "user_navbar_config",
            resourceId: userId,
            status: "error",
            details: { reason: "database_write_failed" },
        });
        return {
            ok: false,
            error: "Failed to save navbar settings to the database.",
        };
    }

    const itemsCount = sanitized.categories.reduce(
        (acc, cat) => acc + cat.items.length,
        0
    );
    log.info(
        { userId, categoriesCount: sanitized.categories.length, itemsCount },
        "Saved user navbar configuration"
    );
    await logAudit({
        userId,
        userEmail,
        action: "navbar.save",
        resourceType: "user_navbar_config",
        resourceId: userId,
        status: "success",
        details: {
            categoriesCount: sanitized.categories.length,
            itemsCount,
        },
    });

    return { ok: true, config: sanitized };
}

export async function resetNavbarConfigAction(): Promise<NavbarActionResult> {
    const session = await getCachedSession();

    if (!session?.user?.id) {
        log.warn("Unauthenticated attempt to reset navbar config");
        await logAudit({
            action: "navbar.reset",
            resourceType: "user_navbar_config",
            status: "denied",
            details: { reason: "unauthenticated" },
        });
        return {
            ok: false,
            error: "You must be signed in to reset navbar settings.",
        };
    }

    const userId = session.user.id;
    const userEmail = session.user.email ?? null;
    const groups = (await getCachedUserGroups(userId)) ?? [];

    const deleted = await deleteUserNavbarConfig(userId);
    if (!deleted) {
        await logAudit({
            userId,
            userEmail,
            action: "navbar.reset",
            resourceType: "user_navbar_config",
            resourceId: userId,
            status: "error",
            details: { reason: "database_delete_failed" },
        });
        return {
            ok: false,
            error: "Failed to reset navbar settings in the database.",
        };
    }

    const defaultConfig = buildDefaultNavbarForUser(groups);
    log.info({ userId }, "Reset user navbar configuration to RBAC default");
    await logAudit({
        userId,
        userEmail,
        action: "navbar.reset",
        resourceType: "user_navbar_config",
        resourceId: userId,
        status: "success",
        details: {
            categoriesCount: defaultConfig.categories.length,
        },
    });

    return { ok: true, config: defaultConfig };
}
