"use server";

import { revalidatePath, revalidateTag, updateTag } from "next/cache";
import { z } from "zod";
import { requireAuthorized } from "@/features/auth/functions/auth-ldap-helper";
import { logAudit } from "@/lib/audit";
import {
    archiveOldAuditLogs,
    exportAuditArchiveNdjson,
    exportDashboardBackupJson,
    resolveAuditRetentionDays,
    type ArchiveAuditLogsResult,
} from "@/lib/audit-archive";
import {
    ALL_CACHE_TAGS,
    CACHE_TAG_GROUPS,
    CACHE_TAGS,
    clearInMemoryCaches,
    isCacheTag,
    type CacheTag,
} from "@/lib/cache-tags";
import { getServerLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n/translate";
import { createChildLogger } from "@/lib/logger";

const log = createChildLogger("admin-logs:actions");

function refreshCacheTagsServer(tags: readonly (CacheTag | string)[]): string[] {
    const unique = Array.from(new Set(tags));
    for (const tag of unique) {
        try {
            updateTag(tag);
        } catch {
            revalidateTag(tag, "max");
        }
    }
    return unique;
}

const cacheRefreshInputSchema = z.object({
    target: z.string().trim().min(1).max(80),
});

const archiveInputSchema = z.object({
    retentionDays: z.number().int().min(1).max(3650).optional(),
    dryRun: z.boolean().optional(),
});

export type CacheCleanupActionResult =
    | {
          ok: true;
          target: string;
          invalidatedTags: string[];
          clearedMemoryEntries: number;
      }
    | { ok: false; error: string };

export type AuditArchiveActionResult =
    | { ok: true; result: ArchiveAuditLogsResult }
    | { ok: false; error: string };

export type BackupExportActionResult =
    | {
          ok: true;
          filename: string;
          content: string;
          mimeType: string;
          recordCount: number;
      }
    | { ok: false; error: string };

export async function refreshDashboardCacheAction(
    target = "all"
): Promise<CacheCleanupActionResult> {
    const [auth, locale] = await Promise.all([
        requireAuthorized("ADMIN_LOGS_VIEW", "admin.cache_cleanup", "cache"),
        getServerLocale(),
    ]);
    const t = createTranslator(locale);
    if (!auth.ok) {
        return { ok: false, error: auth.error };
    }

    const parsed = cacheRefreshInputSchema.safeParse({ target });
    if (!parsed.success) {
        return { ok: false, error: t("admin.server.cacheRevalidateFailed") };
    }

    const cleanTarget = parsed.data.target;
    let tagsToRefresh: string[] = [];

    if (cleanTarget === "all") {
        tagsToRefresh = [...ALL_CACHE_TAGS];
    } else {
        const group = CACHE_TAG_GROUPS.find((g) => g.id === cleanTarget);
        if (group) {
            tagsToRefresh = [...group.tags];
        } else if (isCacheTag(cleanTarget)) {
            tagsToRefresh = [cleanTarget];
        } else {
            return {
                ok: false,
                error: t("admin.server.cacheRevalidateFailed"),
            };
        }
    }

    try {
        const clearedMemoryEntries = clearInMemoryCaches();
        const invalidatedTags = refreshCacheTagsServer(tagsToRefresh);
        revalidatePath("/admin");
        revalidatePath("/dashboard");

        log.info(
            {
                userId: auth.session.user.id,
                target: cleanTarget,
                invalidatedTags,
                clearedMemoryEntries,
            },
            "Admin triggered dashboard cache cleanup and refresh"
        );

        await logAudit({
            userId: auth.session.user.id,
            userEmail: auth.session.user.email,
            action: "admin.cache_cleanup",
            resourceType: "cache",
            resourceId: cleanTarget,
            status: "success",
            details: {
                target: cleanTarget,
                invalidatedTags,
                clearedMemoryEntries,
            },
        });

        return {
            ok: true,
            target: cleanTarget,
            invalidatedTags,
            clearedMemoryEntries,
        };
    } catch (err) {
        log.error({ err, target: cleanTarget }, "Cache cleanup action failed");
        await logAudit({
            userId: auth.session.user.id,
            userEmail: auth.session.user.email,
            action: "admin.cache_cleanup",
            resourceType: "cache",
            resourceId: cleanTarget,
            status: "error",
            details: {
                target: cleanTarget,
                error: err instanceof Error ? err.message : String(err),
            },
        });
        return {
            ok: false,
            error: t("admin.server.cacheRevalidateFailed"),
        };
    }
}

export async function runAuditArchiveAction(input?: {
    retentionDays?: number;
    dryRun?: boolean;
}): Promise<AuditArchiveActionResult> {
    const [auth, locale] = await Promise.all([
        requireAuthorized(
            "ADMIN_LOGS_VIEW",
            "admin.audit_archive",
            "audit_logs"
        ),
        getServerLocale(),
    ]);
    const t = createTranslator(locale);
    if (!auth.ok) {
        return { ok: false, error: auth.error };
    }

    const explicitDays = input?.retentionDays;
    if (
        explicitDays !== undefined &&
        (!Number.isInteger(explicitDays) ||
            explicitDays < 1 ||
            explicitDays > 3650)
    ) {
        return { ok: false, error: t("admin.server.invalidRetention") };
    }

    const clampedDays = resolveAuditRetentionDays(explicitDays);
    const parsed = archiveInputSchema.safeParse({
        retentionDays: clampedDays,
        dryRun: input?.dryRun ?? false,
    });

    if (!parsed.success) {
        return { ok: false, error: t("admin.server.invalidRetention") };
    }

    try {
        const result = await archiveOldAuditLogs({
            retentionDays: parsed.data.retentionDays,
            dryRun: parsed.data.dryRun,
        });

        refreshCacheTagsServer([CACHE_TAGS.auditStats]);
        revalidatePath("/admin");
        revalidatePath("/admin/logs");

        log.info(
            {
                userId: auth.session.user.id,
                ...result,
            },
            "Admin executed audit log archival"
        );

        await logAudit({
            userId: auth.session.user.id,
            userEmail: auth.session.user.email,
            action: parsed.data.dryRun
                ? "admin.audit_archive_dryrun"
                : "admin.audit_archive",
            resourceType: "audit_logs_archive",
            status: "success",
            details: {
                dryRun: result.dryRun,
                retentionDays: result.retentionDays,
                candidateCount: result.candidateCount,
                archivedCount: result.archivedCount,
                cutoffIso: result.cutoffIso,
            },
        });

        return { ok: true, result };
    } catch (err) {
        log.error({ err }, "Audit archive action failed");
        await logAudit({
            userId: auth.session.user.id,
            userEmail: auth.session.user.email,
            action: "admin.audit_archive",
            resourceType: "audit_logs_archive",
            status: "error",
            details: {
                error: err instanceof Error ? err.message : String(err),
            },
        });
        return {
            ok: false,
            error: t("admin.server.archiveFailed"),
        };
    }
}

export async function exportAuditArchiveNdjsonAction(
    includeActive = true
): Promise<BackupExportActionResult> {
    const [auth, locale] = await Promise.all([
        requireAuthorized(
            "ADMIN_LOGS_VIEW",
            "admin.audit_export_ndjson",
            "audit_logs_archive"
        ),
        getServerLocale(),
    ]);
    const t = createTranslator(locale);
    if (!auth.ok) {
        return { ok: false, error: auth.error };
    }

    try {
        const exported = await exportAuditArchiveNdjson({
            limit: 5000,
            includeActive,
        });
        const stamp = exported.exportedAt.replace(/[:.]/g, "-");
        const filename = `butanplin-audit-archive-${stamp}.ndjson`;

        log.info(
            {
                userId: auth.session.user.id,
                count: exported.count,
                truncated: exported.truncated,
                includeActive,
            },
            "Admin exported audit archive NDJSON"
        );

        await logAudit({
            userId: auth.session.user.id,
            userEmail: auth.session.user.email,
            action: "admin.audit_export_ndjson",
            resourceType: "audit_logs_archive",
            status: "success",
            details: {
                count: exported.count,
                truncated: exported.truncated,
                includeActive,
            },
        });

        return {
            ok: true,
            filename,
            content: exported.ndjson,
            mimeType: "application/x-ndjson;charset=utf-8",
            recordCount: exported.count,
        };
    } catch (err) {
        log.error({ err }, "NDJSON audit export failed");
        await logAudit({
            userId: auth.session.user.id,
            userEmail: auth.session.user.email,
            action: "admin.audit_export_ndjson",
            resourceType: "audit_logs_archive",
            status: "error",
            details: {
                error: err instanceof Error ? err.message : String(err),
            },
        });
        return {
            ok: false,
            error: t("admin.server.archiveExportFailed"),
        };
    }
}

export async function exportDashboardBackupJsonAction(): Promise<BackupExportActionResult> {
    const [auth, locale] = await Promise.all([
        requireAuthorized(
            "ADMIN_LOGS_VIEW",
            "admin.backup_export_json",
            "database"
        ),
        getServerLocale(),
    ]);
    const t = createTranslator(locale);
    if (!auth.ok) {
        return { ok: false, error: auth.error };
    }

    try {
        const payload = await exportDashboardBackupJson();
        const stamp = payload.exportedAt.replace(/[:.]/g, "-");
        const filename = `butanplin-dashboard-backup-${stamp}.json`;
        const content = JSON.stringify(payload, null, 2);
        const recordCount =
            payload.tables.audit_logs.length +
            payload.tables.audit_logs_archive.length +
            payload.tables.user_navbar_config.length +
            payload.tables.hyperv_hosts.length +
            payload.tables.hyperv_vms.length;

        log.info(
            {
                userId: auth.session.user.id,
                recordCount,
                tableStatus: payload.tableStatus,
            },
            "Admin exported dashboard JSON backup snapshot"
        );

        await logAudit({
            userId: auth.session.user.id,
            userEmail: auth.session.user.email,
            action: "admin.backup_export_json",
            resourceType: "database",
            status: "success",
            details: {
                recordCount,
                tableStatus: payload.tableStatus,
            },
        });

        return {
            ok: true,
            filename,
            content,
            mimeType: "application/json;charset=utf-8",
            recordCount,
        };
    } catch (err) {
        log.error({ err }, "Dashboard JSON backup export failed");
        await logAudit({
            userId: auth.session.user.id,
            userEmail: auth.session.user.email,
            action: "admin.backup_export_json",
            resourceType: "database",
            status: "error",
            details: {
                error: err instanceof Error ? err.message : String(err),
            },
        });
        return {
            ok: false,
            error: t("admin.server.backupFailed"),
        };
    }
}
