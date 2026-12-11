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

interface RequestAuditContext {
  ipAddress: string | null;
  userAgent: string | null;
  origin: string | null;
}

async function extractRequestContext(): Promise<RequestAuditContext> {
  try {
    const h = await headers();
    const forwarded = h.get("x-forwarded-for");
    let ipAddress: string | null = null;
    if (forwarded) {
      const first = forwarded.split(",")[0]?.trim();
      if (first) ipAddress = first.slice(0, 64);
    }
    if (!ipAddress) {
      const realIp = h.get("x-real-ip")?.trim();
      if (realIp) ipAddress = realIp.slice(0, 64);
    }
    if (!ipAddress) {
      const cfIp = h.get("cf-connecting-ip")?.trim();
      if (cfIp) ipAddress = cfIp.slice(0, 64);
    }

    const userAgent = h.get("user-agent")?.trim().slice(0, 256) ?? null;
    const origin =
      h.get("origin")?.trim().slice(0, 160) ??
      h.get("referer")?.trim().slice(0, 200) ??
      null;

    return { ipAddress, userAgent, origin };
  } catch {
    return { ipAddress: null, userAgent: null, origin: null };
  }
}

const SENSITIVE_KEY_REGEX =
  /(^|_)(pass(word|phrase)?|secret|token|cookie|authorization|api_?key|pin|credential)(s|_|$)/i;

function sanitizeForAudit(
  value: unknown,
  seen: WeakSet<object>,
  depth = 0
): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Error) {
    return { name: value.name, message: value.message.slice(0, 500) };
  }
  if (typeof value !== "object") return value;
  if (depth > 6) return "[max-depth]";
  if (seen.has(value)) return "[circular]";
  seen.add(value);

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitizeForAudit(item, seen, depth + 1));
  }

  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_REGEX.test(key)) {
      out[key] = "[REDACTED]";
    } else {
      out[key] = sanitizeForAudit(entry, seen, depth + 1);
    }
  }
  return out;
}

function buildEnrichedDetails(
  details: Record<string, unknown> | null | undefined,
  reqCtx: RequestAuditContext
): { sanitized: Record<string, unknown> | null; json: string | null } {
  const base: Record<string, unknown> = details ? { ...details } : {};
  if (reqCtx.userAgent && !("userAgent" in base)) {
    base.userAgent = reqCtx.userAgent;
  }
  if (reqCtx.origin && !("origin" in base)) {
    base.origin = reqCtx.origin;
  }

  if (Object.keys(base).length === 0) {
    return { sanitized: null, json: null };
  }

  try {
    const sanitized = sanitizeForAudit(base, new WeakSet()) as Record<
      string,
      unknown
    >;
    return { sanitized, json: JSON.stringify(sanitized) };
  } catch {
    return {
      sanitized: { serializationError: true },
      json: JSON.stringify({ serializationError: true }),
    };
  }
}

export async function logAudit(event: AuditEventInput): Promise<void> {
  try {
    await ensureAuditLogsTable();

    const reqCtx = await extractRequestContext();
    const ipAddress =
      event.ipAddress !== undefined ? event.ipAddress : reqCtx.ipAddress;
    const { sanitized, json: detailsJson } = buildEnrichedDetails(
      event.details,
      reqCtx
    );

    if (event.status === "error") {
      log.error(
        {
          action: event.action,
          resourceType: event.resourceType,
          resourceId: event.resourceId ?? null,
          userId: event.userId ?? null,
          userEmail: event.userEmail ?? null,
          ipAddress: ipAddress ?? null,
          details: sanitized,
        },
        "Audit event recorded with error status"
      );
    } else if (event.status === "failure" || event.status === "denied") {
      log.warn(
        {
          action: event.action,
          resourceType: event.resourceType,
          resourceId: event.resourceId ?? null,
          status: event.status,
          userId: event.userId ?? null,
          userEmail: event.userEmail ?? null,
          ipAddress: ipAddress ?? null,
          details: sanitized,
        },
        "Audit event recorded non-success status"
      );
    }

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

function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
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
    params.push(`%${escapeIlikePattern(search)}%`);
    const idx = params.length;
    conditions.push(
      `(user_email ILIKE $${idx} ESCAPE '\\' OR user_id ILIKE $${idx} ESCAPE '\\' OR action ILIKE $${idx} ESCAPE '\\' OR resource_type ILIKE $${idx} ESCAPE '\\' OR resource_id ILIKE $${idx} ESCAPE '\\' OR ip_address ILIKE $${idx} ESCAPE '\\' OR COALESCE(details::text, '') ILIKE $${idx} ESCAPE '\\')`
    );
  }

  const user = filters.user?.trim();
  if (user) {
    params.push(`%${escapeIlikePattern(user)}%`);
    const likeIdx = params.length;
    params.push(user);
    const exactIdx = params.length;
    conditions.push(
      `(user_email ILIKE $${likeIdx} ESCAPE '\\' OR user_id = $${exactIdx})`
    );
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
    if (DATE_ONLY_REGEX.test(dateFrom)) {
      params.push(`${dateFrom}T00:00:00.000Z`);
      conditions.push(`created_at >= $${params.length}::timestamptz`);
    } else {
      params.push(dateFrom);
      conditions.push(`created_at >= $${params.length}::timestamptz`);
    }
  }

  const dateTo = filters.dateTo?.trim();
  if (dateTo) {
    if (DATE_ONLY_REGEX.test(dateTo)) {
      params.push(`${dateTo}T00:00:00.000Z`);
      conditions.push(
        `created_at < ($${params.length}::timestamptz + INTERVAL '1 day')`
      );
    } else {
      params.push(dateTo);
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
