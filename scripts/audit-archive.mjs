#!/usr/bin/env node
/**
 * Standalone CLI utility for Butan Plin IT Dashboard audit log archival and NDJSON export.
 * Works inside Node 24 / Alpine production containers without TypeScript or tsx.
 *
 * Usage:
 *   node scripts/audit-archive.mjs --dry-run
 *   node scripts/audit-archive.mjs --retention-days=90 --export-ndjson=./backups/audit-archive.ndjson
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const { Pool } = pg;

const DEFAULT_RETENTION_DAYS = 90;
const MIN_RETENTION_DAYS = 1;
const MAX_RETENTION_DAYS = 3650;

function clampRetentionDays(raw) {
    const num = Number(raw);
    if (!Number.isFinite(num)) return DEFAULT_RETENTION_DAYS;
    const floored = Math.floor(num);
    return Math.min(MAX_RETENTION_DAYS, Math.max(MIN_RETENTION_DAYS, floored));
}

function parseCliArgs(argv) {
    const options = {
        dryRun: false,
        retentionDays: clampRetentionDays(
            process.env.AUDIT_RETENTION_DAYS ?? DEFAULT_RETENTION_DAYS
        ),
        batchSize: 5000,
        exportNdjson: null,
    };

    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === "--dry-run" || arg === "-DryRun") {
            options.dryRun = true;
        } else if (arg.startsWith("--retention-days=")) {
            options.retentionDays = clampRetentionDays(arg.split("=")[1]);
        } else if (arg === "--retention-days" && argv[i + 1]) {
            options.retentionDays = clampRetentionDays(argv[i + 1]);
            i += 1;
        } else if (arg.startsWith("--batch-size=")) {
            const b = Number(arg.split("=")[1]);
            if (Number.isFinite(b) && b >= 1) {
                options.batchSize = Math.min(50000, Math.floor(b));
            }
        } else if (arg.startsWith("--export-ndjson=")) {
            options.exportNdjson = arg.split("=")[1] || null;
        } else if (arg === "--export-ndjson" && argv[i + 1]) {
            options.exportNdjson = argv[i + 1];
            i += 1;
        }
    }

    return options;
}

function emitJsonLog(level, message, extra = {}) {
    const payload = {
        level,
        time: new Date().toISOString(),
        module: "scripts:audit-archive",
        msg: message,
        ...extra,
    };
    process.stdout.write(`${JSON.stringify(payload)}\n`);
}

async function main() {
    const opts = parseCliArgs(process.argv.slice(2));
    const cutoffIso = new Date(
        Date.now() - opts.retentionDays * 24 * 60 * 60 * 1000
    ).toISOString();

    if (opts.dryRun && !process.env.DATABASE_HOST) {
        emitJsonLog("info", "Audit archive dry-run plan completed", {
            dryRun: true,
            retentionDays: opts.retentionDays,
            batchSize: opts.batchSize,
            cutoffIso,
            exportNdjson: opts.exportNdjson,
        });
        return;
    }

    const pool = new Pool({
        host: process.env.DATABASE_HOST || "127.0.0.1",
        port: Number(process.env.DATABASE_PORT || 5432),
        user: process.env.DATABASE_USER,
        password: process.env.DATABASE_PASSWORD,
        database: process.env.DATABASE_NAME,
    });

    try {
        await pool.query(`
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
            CREATE INDEX IF NOT EXISTS idx_audit_logs_status_created_at
                ON audit_logs (status, created_at DESC);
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
            CREATE INDEX IF NOT EXISTS idx_audit_logs_archive_created_at_desc
                ON audit_logs_archive (created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_audit_logs_archive_status_created_at
                ON audit_logs_archive (status, created_at DESC);
        `);

        const countRes = await pool.query(
            `SELECT COUNT(*)::int AS count FROM audit_logs WHERE created_at < $1::timestamptz`,
            [cutoffIso]
        );
        const candidateCount = countRes.rows[0]?.count ?? 0;

        if (opts.dryRun) {
            emitJsonLog("info", "Audit archive dry-run count complete", {
                dryRun: true,
                retentionDays: opts.retentionDays,
                candidateCount,
                cutoffIso,
            });
            return;
        }

        let archivedCount = 0;
        if (candidateCount > 0) {
            const client = await pool.connect();
            try {
                await client.query("BEGIN");
                const moveRes = await client.query(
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
                            id, created_at, user_id, user_email, action,
                            resource_type, resource_id, status, details, ip_address
                    )
                    INSERT INTO audit_logs_archive (
                        id, created_at, user_id, user_email, action,
                        resource_type, resource_id, status, details, ip_address, archived_at
                    )
                    SELECT
                        id, created_at, user_id, user_email, action,
                        resource_type, resource_id, status, details, ip_address, NOW()
                    FROM moved
                    ON CONFLICT (id) DO NOTHING
                    RETURNING id;
                    `,
                    [cutoffIso, opts.batchSize]
                );
                await client.query("COMMIT");
                archivedCount = moveRes.rows.length;
            } catch (err) {
                await client.query("ROLLBACK");
                throw err;
            } finally {
                client.release();
            }
        }

        if (opts.exportNdjson) {
            const expRes = await pool.query(
                `SELECT * FROM audit_logs_archive ORDER BY created_at DESC, id DESC LIMIT $1`,
                [opts.batchSize]
            );
            const lines = expRes.rows.map((r) => JSON.stringify(r)).join("\n");
            const outPath = path.resolve(process.cwd(), opts.exportNdjson);
            fs.mkdirSync(path.dirname(outPath), { recursive: true });
            fs.writeFileSync(outPath, lines ? `${lines}\n` : "", "utf8");
            const digest = crypto
                .createHash("sha256")
                .update(lines ? `${lines}\n` : "", "utf8")
                .digest("hex");
            fs.writeFileSync(
                `${outPath}.sha256`,
                `${digest}  ${path.basename(outPath)}\n`,
                "utf8"
            );
            emitJsonLog("info", "Exported audit_logs_archive NDJSON", {
                outPath,
                exportedCount: expRes.rows.length,
                sha256: digest,
            });
        }

        emitJsonLog("info", "Audit archive run completed", {
            dryRun: false,
            retentionDays: opts.retentionDays,
            candidateCount,
            archivedCount,
            cutoffIso,
        });
    } finally {
        await pool.end();
    }
}

main().catch((err) => {
    emitJsonLog("error", "Audit archive CLI failed", {
        error: err instanceof Error ? err.message : String(err),
    });
    process.exit(1);
});
