import { headers } from "next/headers";
import { dashboardDB } from "@/lib/db/pg-pool";
import { createChildLogger } from "@/lib/logger";

const log = createChildLogger("audit");

export type AuditStatus = "success" | "failure" | "denied" | "error";

export interface AuditEventInput {
  userId?: string | null;
  userEmail?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  status: AuditStatus;
  details?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

export interface AuditLogRow {
  id: number;
  createdAt: string;
  userId: string | null;
  userEmail: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  status: AuditStatus;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
}

export interface AuditLogFilter {
  search?: string;
  user?: string;
  action?: string;
  status?: AuditStatus | string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}

export interface AuditLogPageResult {
  rows: AuditLogRow[];
  total: number;
  page: number;
  pageSize: number;
  distinctActions: string[];
}

let tableInitPromise: Promise<void> | null = null;

export async function ensureAuditLogsTable(): Promise<void> {
  if (!tableInitPromise) {
    tableInitPromise = (async () => {
      await dashboardDB.query(`
        CREATE TABLE IF NOT EXISTS audit_logs (
          id BIGSERIAL PRIMARY KEY,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          user_id TEXT NULL,
          user_email TEXT NULL,
          action TEXT NOT NULL,
          resource_type TEXT NOT NULL,
          resource_id TEXT NULL,
          status TEXT NOT NULL CHECK (status IN ('success', 'failure', 'denied', 'error')),
          details JSONB NULL,
          ip_address TEXT NULL
        );
      `);

      await dashboardDB.query(`
        CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at_desc
          ON audit_logs (created_at DESC);
      `);
      await dashboardDB.query(`
        CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id
          ON audit_logs (user_id);
      `);
      await dashboardDB.query(`
        CREATE INDEX IF NOT EXISTS idx_audit_logs_action
          ON audit_logs (action);
      `);
      await dashboardDB.query(`
        CREATE INDEX IF NOT EXISTS idx_audit_logs_status
          ON audit_logs (status);
      `);
      await dashboardDB.query(`
        CREATE INDEX IF NOT EXISTS idx_audit_logs_status_created_at
          ON audit_logs (status, created_at DESC);
      `);
    })().catch((err) => {
      tableInitPromise = null;
      throw err;
    });
  }

  return tableInitPromise;
}

async function extractClientIp(): Promise<string | null> {
  try {
    const h = await headers();
    const forwarded = h.get("x-forwarded-for");
    if (forwarded) {
      const first = forwarded.split(",")[0]?.trim();
      if (first) return first.slice(0, 64);
    }
    const realIp = h.get("x-real-ip")?.trim();
    if (realIp) return realIp.slice(0, 64);

    const cfIp = h.get("cf-connecting-ip")?.trim();
    if (cfIp) return cfIp.slice(0, 64);

    return null;
  } catch {
    return null;
  }
}

function serializeDetails(
  details: Record<string, unknown> | null | undefined
): string | null {
  if (details == null) return null;

  try {
    return JSON.stringify(details, (_key, value: unknown) => {
      if (value instanceof Error) {
        return { name: value.name, message: value.message };
      }
      if (typeof value === "bigint") {
        return value.toString();
      }
      return value;
    });
  } catch {
    return JSON.stringify({ serializationError: true });
  }
}

export async function logAudit(event: AuditEventInput): Promise<void> {
  try {
    await ensureAuditLogsTable();

    const ipAddress =
      event.ipAddress !== undefined ? event.ipAddress : await extractClientIp();
    const detailsJson = serializeDetails(event.details);

    await dashboardDB.query(
      `
      INSERT INTO audit_logs (
        user_id,
        user_email,
        action,
        resource_type,
        resource_id,
        status,
        details,
        ip_address
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
      `,
      [
        event.userId ?? null,
        event.userEmail ?? null,
        event.action,
        event.resourceType,
        event.resourceId ?? null,
        event.status,
        detailsJson,
        ipAddress ?? null,
      ]
    );
  } catch (err) {
    log.error(
      {
        err,
        action: event.action,
        resourceType: event.resourceType,
        status: event.status,
      },
      "Failed to persist audit log event"
    );
  }
}

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VALID_STATUSES: ReadonlySet<string> = new Set([
  "success",
  "failure",
  "denied",
  "error",
]);

interface RawAuditLogDbRow {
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
}

export async function getAuditLogs(
  filters: AuditLogFilter = {}
): Promise<AuditLogPageResult> {
  await ensureAuditLogsTable();

  const page =
    typeof filters.page === "number" && Number.isFinite(filters.page)
      ? Math.max(1, Math.floor(filters.page))
      : 1;
  const pageSize =
    typeof filters.pageSize === "number" && Number.isFinite(filters.pageSize)
      ? Math.min(100, Math.max(1, Math.floor(filters.pageSize)))
      : 25;

  const conditions: string[] = [];
  const params: unknown[] = [];

  const search = filters.search?.trim();
  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(user_email ILIKE $${idx} OR user_id ILIKE $${idx} OR action ILIKE $${idx} OR resource_type ILIKE $${idx} OR resource_id ILIKE $${idx} OR ip_address ILIKE $${idx} OR COALESCE(details::text, '') ILIKE $${idx})`
    );
  }

  const user = filters.user?.trim();
  if (user) {
    params.push(`%${user}%`);
    const likeIdx = params.length;
    params.push(user);
    const exactIdx = params.length;
    conditions.push(`(user_email ILIKE $${likeIdx} OR user_id = $${exactIdx})`);
  }

  const action = filters.action?.trim();
  if (action && action !== "all") {
    params.push(action);
    conditions.push(`action = $${params.length}`);
  }

  const status = filters.status?.trim();
  if (status && status !== "all" && VALID_STATUSES.has(status)) {
    params.push(status);
    conditions.push(`status = $${params.length}`);
  }

  const dateFrom = filters.dateFrom?.trim();
  if (dateFrom) {
    params.push(dateFrom);
    conditions.push(`created_at >= $${params.length}::timestamptz`);
  }

  const dateTo = filters.dateTo?.trim();
  if (dateTo) {
    params.push(dateTo);
    if (DATE_ONLY_REGEX.test(dateTo)) {
      conditions.push(
        `created_at < ($${params.length}::date + INTERVAL '1 day')`
      );
    } else {
      conditions.push(`created_at <= $${params.length}::timestamptz`);
    }
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countRes = await dashboardDB.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM audit_logs ${whereClause}`,
    params
  );
  const total = countRes.rows[0]?.total ?? 0;

  const offset = (page - 1) * pageSize;
  const dataParams = [...params, pageSize, offset];
  const limitIdx = params.length + 1;
  const offsetIdx = params.length + 2;

  const [rowsRes, actionsRes] = await Promise.all([
    dashboardDB.query<RawAuditLogDbRow>(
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
      ${whereClause}
      ORDER BY created_at DESC, id DESC
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
      `,
      dataParams
    ),
    dashboardDB.query<{ action: string }>(
      `SELECT DISTINCT action FROM audit_logs ORDER BY action ASC`
    ),
  ]);

  const rows: AuditLogRow[] = rowsRes.rows.map((r) => ({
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

  return {
    rows,
    total,
    page,
    pageSize,
    distinctActions: actionsRes.rows.map((r) => r.action),
  };
}
