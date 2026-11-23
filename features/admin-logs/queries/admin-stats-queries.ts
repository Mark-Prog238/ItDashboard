import { ensureAuditLogsTable, type AuditStatus } from "@/lib/audit";
import {
    ensureAuditArchiveTable,
    resolveAuditRetentionDays,
} from "@/lib/audit-archive";
import { dashboardDB } from "@/lib/db/pg-pool";
import { createChildLogger } from "@/lib/logger";
import type {
    AdminAuditStats,
    AuditActionCountItem,
    AuditDailyTrendPoint,
    AuditStatusBreakdownItem,
} from "../types";

const log = createChildLogger("admin-logs:stats");

function buildZeroFilledDays(daysCount: number): {
    keys: string[];
    map: Map<string, AuditDailyTrendPoint>;
} {
    const keys: string[] = [];
    const map = new Map<string, AuditDailyTrendPoint>();
    const now = new Date();
    const todayUtc = Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate()
    );

    for (let i = daysCount - 1; i >= 0; i -= 1) {
        const dt = new Date(todayUtc - i * 24 * 60 * 60 * 1000);
        const isoDay = dt.toISOString().slice(0, 10);
        const label = isoDay.slice(5); // MM-DD
        const point: AuditDailyTrendPoint = {
            day: isoDay,
            label,
            success: 0,
            denied: 0,
            failure: 0,
            total: 0,
        };
        keys.push(isoDay);
        map.set(isoDay, point);
    }

    return { keys, map };
}

function defaultStatusBreakdown(): AuditStatusBreakdownItem[] {
    return [
        { status: "success", label: "Success", count: 0 },
        { status: "denied", label: "Denied", count: 0 },
        { status: "failure", label: "Failure", count: 0 },
        { status: "error", label: "Error", count: 0 },
    ];
}

export async function getAdminAuditStats(days = 14): Promise<AdminAuditStats> {
    const clampedDays = Math.min(60, Math.max(7, Math.floor(days)));
    const { keys, map } = buildZeroFilledDays(clampedDays);
    const retentionDays = resolveAuditRetentionDays();

    try {
        await ensureAuditLogsTable();
        await ensureAuditArchiveTable();

        const startDayIso = `${keys[0]}T00:00:00.000Z`;
        const last24hIso = new Date(
            Date.now() - 24 * 60 * 60 * 1000
        ).toISOString();
        const last7dIso = new Date(
            Date.now() - 7 * 24 * 60 * 60 * 1000
        ).toISOString();

        const [
            activeCountRes,
            archiveCountRes,
            last24hRes,
            recentRowsRes,
            statusRes,
            topActionsRes,
        ] = await Promise.all([
            dashboardDB.query<{ count: number }>(
                `SELECT COUNT(*)::int AS count FROM audit_logs`
            ),
            dashboardDB.query<{ count: number }>(
                `SELECT COUNT(*)::int AS count FROM audit_logs_archive`
            ),
            dashboardDB.query<{ count: number }>(
                `SELECT COUNT(*)::int AS count FROM audit_logs WHERE created_at >= $1::timestamptz`,
                [last24hIso]
            ),
            dashboardDB.query<{ created_at: Date | string; status: AuditStatus }>(
                `
                SELECT created_at, status
                FROM audit_logs
                WHERE created_at >= $1::timestamptz
                ORDER BY created_at ASC
                `,
                [startDayIso]
            ),
            dashboardDB.query<{ status: AuditStatus; count: number }>(
                `
                SELECT status, COUNT(*)::int AS count
                FROM audit_logs
                GROUP BY status
                `
            ),
            dashboardDB.query<{ action: string; count: number }>(
                `
                SELECT action, COUNT(*)::int AS count
                FROM audit_logs
                GROUP BY action
                ORDER BY count DESC, action ASC
                LIMIT 8
                `
            ),
        ]);

        const totalActive = activeCountRes.rows[0]?.count ?? 0;
        const totalArchived = archiveCountRes.rows[0]?.count ?? 0;
        const last24hCount = last24hRes.rows[0]?.count ?? 0;

        let deniedLast7d = 0;
        let failureOrErrorLast7d = 0;
        const last7dMs = Date.parse(last7dIso);

        for (const r of recentRowsRes.rows) {
            const iso =
                r.created_at instanceof Date
                    ? r.created_at.toISOString()
                    : String(r.created_at);
            const dayKey = iso.slice(0, 10);
            const bucket = map.get(dayKey);
            if (bucket) {
                bucket.total += 1;
                if (r.status === "success") {
                    bucket.success += 1;
                } else if (r.status === "denied") {
                    bucket.denied += 1;
                } else {
                    bucket.failure += 1;
                }
            }

            const ts = Date.parse(iso);
            if (Number.isFinite(ts) && ts >= last7dMs) {
                if (r.status === "denied") {
                    deniedLast7d += 1;
                } else if (r.status === "failure" || r.status === "error") {
                    failureOrErrorLast7d += 1;
                }
            }
        }

        const statusBreakdown = defaultStatusBreakdown();
        let successTotal = 0;
        for (const row of statusRes.rows) {
            const target = statusBreakdown.find((b) => b.status === row.status);
            const c = Number(row.count) || 0;
            if (target) {
                target.count = c;
            }
            if (row.status === "success") {
                successTotal = c;
            }
        }

        const successRate =
            totalActive > 0
                ? Math.round((successTotal / totalActive) * 1000) / 10
                : 100;

        const topActions: AuditActionCountItem[] =
            topActionsRes.rows.length > 0
                ? topActionsRes.rows.map((r) => ({
                      action: r.action,
                      count: Number(r.count) || 0,
                  }))
                : [{ action: "No events recorded", count: 0 }];

        return {
            totalActive,
            totalArchived,
            last24hCount,
            deniedLast7d,
            failureOrErrorLast7d,
            successRate,
            retentionDays,
            dailySeries: keys.map((k) => map.get(k)!),
            statusBreakdown,
            topActions,
        };
    } catch (err) {
        log.error({ err }, "Failed to compute admin audit statistics");
        return {
            totalActive: 0,
            totalArchived: 0,
            last24hCount: 0,
            deniedLast7d: 0,
            failureOrErrorLast7d: 0,
            successRate: 100,
            retentionDays,
            dailySeries: keys.map((k) => map.get(k)!),
            statusBreakdown: defaultStatusBreakdown(),
            topActions: [{ action: "No events recorded", count: 0 }],
        };
    }
}
