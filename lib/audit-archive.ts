import { ensureAuditLogsTable, type AuditLogRow, type AuditStatus } from "@/lib/audit";
import { dashboardDB } from "@/lib/db/pg-pool";
import { createChildLogger } from "@/lib/logger";

const log = createChildLogger("audit-archive");

export const DEFAULT_AUDIT_RETENTION_DAYS = 90;
export const MIN_AUDIT_RETENTION_DAYS = 1;
export const MAX_AUDIT_RETENTION_DAYS = 3650;
export const DEFAULT_ARCHIVE_BATCH_SIZE = 5000;

export interface ArchivedAuditLogRow extends AuditLogRow {
    archivedAt: string | null;
}

export interface ArchiveAuditLogsOptions {
    retentionDays?: number;
    dryRun?: boolean;
    batchSize?: number;
}

export interface ArchiveAuditLogsResult {
    dryRun: boolean;
    retentionDays: number;
    candidateCount: number;
    archivedCount: number;
    cutoffIso: string;
}

export interface ExportAuditArchiveNdjsonOptions {
    limit?: number;
    includeActive?: boolean;
}

export interface ExportAuditArchiveNdjsonResult {
    ndjson: string;
    count: number;
    truncated: boolean;
    exportedAt: string;
}

export interface DashboardBackupPayload {
    exportedAt: string;
    version: number;
    retentionDays: number;
    tableStatus: {
        audit_logs: boolean;
        audit_logs_archive: boolean;
        user_navbar_config: boolean;
        hyperv_hosts: boolean;
        hyperv_vms: boolean;
    };
    tables: {
        audit_logs: AuditLogRow[];
        audit_logs_archive: ArchivedAuditLogRow[];
        user_navbar_config: Record<string, unknown>[];
        hyperv_hosts: Record<string, unknown>[];
        hyperv_vms: Record<string, unknown>[];
    };
}

export function resolveAuditRetentionDays(input?: unknown): number {
    const raw =
        input !== undefined && input !== null && input !== ""
            ? input
            : process.env.AUDIT_RETENTION_DAYS;

    const parsed = typeof raw === "number" ? raw : Number(raw);
    if (!Number.isFinite(parsed)) {
        return DEFAULT_AUDIT_RETENTION_DAYS;
    }

    const floored = Math.floor(parsed);
    if (floored < MIN_AUDIT_RETENTION_DAYS) {
        return MIN_AUDIT_RETENTION_DAYS;
    }
    return Math.min(
        MAX_AUDIT_RETENTION_DAYS,
        Math.max(MIN_AUDIT_RETENTION_DAYS, floored)
    );
}

let archiveTableInitPromise: Promise<void> | null = null;

export async function ensureAuditArchiveTable(): Promise<void> {
    if (!archiveTableInitPromise) {
        archiveTableInitPromise = (async () => {
            await ensureAuditLogsTable();

            await dashboardDB.query(`
                CREATE INDEX IF NOT EXISTS idx_audit_logs_status_created_at
                    ON audit_logs (status, created_at DESC);
            `);

            await dashboardDB.query(`
                CREATE TABLE IF NOT EXISTS audit_logs_archive (
                    id BIGINT PRIMARY KEY,
                    created_at TIMESTAMPTZ NOT NULL,
                    user_id TEXT NULL,
                    user_email TEXT NULL,
                    action TEXT NOT NULL,
                    resource_type TEXT NOT NULL,
                    resource_id TEXT NULL,
                    status TEXT NOT NULL CHECK (status IN ('success', 'failure', 'denied', 'error')),
                    details JSONB NULL,
                    ip_address TEXT NULL,
                    archived_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                );
            `);

            await dashboardDB.query(`
                CREATE INDEX IF NOT EXISTS idx_audit_logs_archive_created_at_desc
                    ON audit_logs_archive (created_at DESC);
            `);
            await dashboardDB.query(`
                CREATE INDEX IF NOT EXISTS idx_audit_logs_archive_archived_at_desc
                    ON audit_logs_archive (archived_at DESC);
            `);
            await dashboardDB.query(`
                CREATE INDEX IF NOT EXISTS idx_audit_logs_archive_status_created_at
                    ON audit_logs_archive (status, created_at DESC);
            `);
            await dashboardDB.query(`
                CREATE INDEX IF NOT EXISTS idx_audit_logs_archive_action
                    ON audit_logs_archive (action);
            `);
        })().catch((err) => {
            archiveTableInitPromise = null;
            throw err;
        });
    }

    return archiveTableInitPromise;
}

interface RawArchivedDbRow {
    id: string | number;
    created_at: Date | string;
    user_id: string | null;
    user_email: string | null;
    action: string;
    resource_type: string;
    resource_id: string | null;
    status: AuditStatus;
    details: Record<string, unknown> | null;
    ip_address: string | null;
    archived_at?: Date | string | null;
}

function mapArchivedRow(row: RawArchivedDbRow): ArchivedAuditLogRow {
    return {
        id: typeof row.id === "number" ? row.id : Number(row.id),
        createdAt:
            row.created_at instanceof Date
                ? row.created_at.toISOString()
                : String(row.created_at),
        userId: row.user_id,
        userEmail: row.user_email,
        action: row.action,
        resourceType: row.resource_type,
        resourceId: row.resource_id,
        status: row.status,
        details: row.details ?? null,
        ipAddress: row.ip_address,
        archivedAt:
            row.archived_at == null
                ? null
                : row.archived_at instanceof Date
                  ? row.archived_at.toISOString()
                  : String(row.archived_at),
    };
}

export async function archiveOldAuditLogs(
    options: ArchiveAuditLogsOptions = {}
): Promise<ArchiveAuditLogsResult> {
    await ensureAuditArchiveTable();

    const retentionDays = resolveAuditRetentionDays(options.retentionDays);
    const dryRun = Boolean(options.dryRun);
    const batchSize =
        typeof options.batchSize === "number" && Number.isFinite(options.batchSize)
            ? Math.min(50000, Math.max(1, Math.floor(options.batchSize)))
            : DEFAULT_ARCHIVE_BATCH_SIZE;

    const cutoffMs = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    const cutoffIso = new Date(cutoffMs).toISOString();

    const countRes = await dashboardDB.query<{ count: number }>(
        `SELECT COUNT(*)::int AS count FROM audit_logs WHERE created_at < $1::timestamptz`,
        [cutoffIso]
    );
    const candidateCount = countRes.rows[0]?.count ?? 0;

    if (dryRun || candidateCount === 0) {
        return {
            dryRun,
            retentionDays,
            candidateCount,
            archivedCount: 0,
            cutoffIso,
        };
    }

    const client = await dashboardDB.connect();
    try {
        await client.query("BEGIN");

        const moveRes = await client.query<{ id: string | number }>(
            `
            WITH moved AS (
                DELETE FROM audit_logs
                WHERE id IN (
                    SELECT id
                    FROM audit_logs
                    WHERE created_at < $1::timestamptz
                    ORDER BY created_at ASC, id ASC
                    LIMIT $2
                )
                RETURNING
                    id,
                    created_at,
                    user_id,
                    user_email,
                    action,
                    resource_type,
                    resource_id,
                    status,
                    details,
                    ip_address
            )
            INSERT INTO audit_logs_archive (
                id,
                created_at,
                user_id,
                user_email,
                action,
                resource_type,
                resource_id,
                status,
                details,
                ip_address,
                archived_at
            )
            SELECT
                id,
                created_at,
                user_id,
                user_email,
                action,
                resource_type,
                resource_id,
                status,
                details,
                ip_address,
                NOW()
            FROM moved
            ON CONFLICT (id) DO NOTHING
            RETURNING id;
            `,
            [cutoffIso, batchSize]
        );

        await client.query("COMMIT");

        const rows = moveRes.rows;
        const archivedCount = rows.length === 0 ? 0 : rows.length;

        log.info(
            { retentionDays, candidateCount, archivedCount, cutoffIso },
            "Archived aged audit log records"
        );

        return {
            dryRun: false,
            retentionDays,
            candidateCount,
            archivedCount,
            cutoffIso,
        };
    } catch (err) {
        try {
            await client.query("ROLLBACK");
        } catch {
            // ignore rollback error
        }
        log.error({ err, retentionDays }, "Failed to archive aged audit logs");
        throw err;
    } finally {
        client.release();
    }
}

export async function exportAuditArchiveNdjson(
    options: ExportAuditArchiveNdjsonOptions = {}
): Promise<ExportAuditArchiveNdjsonResult> {
    await ensureAuditArchiveTable();

    const limit =
        typeof options.limit === "number" && Number.isFinite(options.limit)
            ? Math.min(25000, Math.max(1, Math.floor(options.limit)))
            : 5000;

    const archiveRes = await dashboardDB.query<RawArchivedDbRow>(
        `
        SELECT
            id,
            created_at,
            user_id,
            user_email,
            action,
            resource_type,
            resource_id,
            status,
            details,
            ip_address,
            archived_at
        FROM audit_logs_archive
        ORDER BY created_at DESC, id DESC
        LIMIT $1
        `,
        [limit + 1]
    );

    let truncated = archiveRes.rows.length > limit;
    const mappedRows: ArchivedAuditLogRow[] = archiveRes.rows
        .slice(0, limit)
        .map(mapArchivedRow);

    if (options.includeActive && mappedRows.length < limit) {
        const remaining = limit - mappedRows.length;
        const activeRes = await dashboardDB.query<RawArchivedDbRow>(
            `
            SELECT
                id,
                created_at,
                user_id,
                user_email,
                action,
                resource_type,
                resource_id,
                status,
                details,
                ip_address,
                NULL::timestamptz AS archived_at
            FROM audit_logs
            ORDER BY created_at DESC, id DESC
            LIMIT $1
            `,
            [remaining + 1]
        );
        if (activeRes.rows.length > remaining) {
            truncated = true;
        }
        mappedRows.push(
            ...activeRes.rows.slice(0, remaining).map(mapArchivedRow)
        );
    }

    const exportedAt = new Date().toISOString();
    if (mappedRows.length === 0) {
        return {
            ndjson: "",
            count: 0,
            truncated: false,
            exportedAt,
        };
    }

    const ndjson = mappedRows.map((row) => JSON.stringify(row)).join("\n");
    return {
        ndjson,
        count: mappedRows.length,
        truncated,
        exportedAt,
    };
}

export async function exportDashboardBackupJson(): Promise<DashboardBackupPayload> {
    await ensureAuditArchiveTable();

    let hasNavbarConfig = false;
    let hasHypervHosts = false;
    let hasHypervVms = false;

    try {
        const regRes = await dashboardDB.query<{
            has_navbar_config: boolean;
            has_hyperv_hosts: boolean;
            has_hyperv_vms: boolean;
        }>(`
            SELECT
                to_regclass('public.user_navbar_config') IS NOT NULL AS has_navbar_config,
                to_regclass('public.hyperv_hosts') IS NOT NULL AS has_hyperv_hosts,
                to_regclass('public.hyperv_vms') IS NOT NULL AS has_hyperv_vms;
        `);
        hasNavbarConfig = Boolean(regRes.rows[0]?.has_navbar_config);
        hasHypervHosts = Boolean(regRes.rows[0]?.has_hyperv_hosts);
        hasHypervVms = Boolean(regRes.rows[0]?.has_hyperv_vms);
    } catch {
        // Fallback probe in case to_regclass behaves differently in embedded engines
        try {
            await dashboardDB.query(`SELECT 1 FROM user_navbar_config LIMIT 1`);
            hasNavbarConfig = true;
        } catch {
            hasNavbarConfig = false;
        }
        try {
            await dashboardDB.query(`SELECT 1 FROM hyperv_hosts LIMIT 1`);
            hasHypervHosts = true;
        } catch {
            hasHypervHosts = false;
        }
        try {
            await dashboardDB.query(`SELECT 1 FROM hyperv_vms LIMIT 1`);
            hasHypervVms = true;
        } catch {
            hasHypervVms = false;
        }
    }

    const [activeAuditRes, archivedAuditRes, navbarRes, hostsRes, vmsRes] =
        await Promise.all([
            dashboardDB.query<RawArchivedDbRow>(
                `
                SELECT
                    id,
                    created_at,
                    user_id,
                    user_email,
                    action,
                    resource_type,
                    resource_id,
                    status,
                    details,
                    ip_address
                FROM audit_logs
                ORDER BY created_at DESC, id DESC
                LIMIT 2500
                `
            ),
            dashboardDB.query<RawArchivedDbRow>(
                `
                SELECT
                    id,
                    created_at,
                    user_id,
                    user_email,
                    action,
                    resource_type,
                    resource_id,
                    status,
                    details,
                    ip_address,
                    archived_at
                FROM audit_logs_archive
                ORDER BY created_at DESC, id DESC
                LIMIT 2500
                `
            ),
            hasNavbarConfig
                ? dashboardDB.query<Record<string, unknown>>(
                      `SELECT user_id, config, updated_at FROM user_navbar_config ORDER BY updated_at DESC LIMIT 1000`
                  )
                : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
            hasHypervHosts
                ? dashboardDB.query<Record<string, unknown>>(
                      `SELECT * FROM hyperv_hosts ORDER BY id ASC LIMIT 1000`
                  )
                : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
            hasHypervVms
                ? dashboardDB.query<Record<string, unknown>>(
                      `SELECT * FROM hyperv_vms ORDER BY id ASC LIMIT 2500`
                  )
                : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
        ]);

    const activeAuditRows: AuditLogRow[] = activeAuditRes.rows.map((r) => ({
        id: typeof r.id === "number" ? r.id : Number(r.id),
        createdAt:
            r.created_at instanceof Date
                ? r.created_at.toISOString()
                : String(r.created_at),
        userId: r.user_id,
        userEmail: r.user_email,
        action: r.action,
        resourceType: r.resource_type,
        resourceId: r.resource_id,
        status: r.status,
        details: r.details ?? null,
        ipAddress: r.ip_address,
    }));

    const archivedAuditRows: ArchivedAuditLogRow[] =
        archivedAuditRes.rows.map(mapArchivedRow);

    return {
        exportedAt: new Date().toISOString(),
        version: 1,
        retentionDays: resolveAuditRetentionDays(),
        tableStatus: {
            audit_logs: true,
            audit_logs_archive: true,
            user_navbar_config: hasNavbarConfig,
            hyperv_hosts: hasHypervHosts,
            hyperv_vms: hasHypervVms,
        },
        tables: {
            audit_logs: activeAuditRows,
            audit_logs_archive: archivedAuditRows,
            user_navbar_config: navbarRes.rows,
            hyperv_hosts: hostsRes.rows,
            hyperv_vms: vmsRes.rows,
        },
    };
}
