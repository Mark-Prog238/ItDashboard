# Butan Plin IT Dashboard — Docker, Database Backup & Archival Guide

## 1. Building & Running in Production (`standalone`)

The application builds as a self-contained Next.js `standalone` server (`node:24-alpine`).

```bash
docker compose up --build -d
```

The application is exposed on `http://localhost:8080` (container port `3000`).

---

## 2. Required Environment Variables (`.env`)

| Variable | Description | Default / Example |
|---|---|---|
| `BETTER_AUTH_SECRET` | High-entropy secret for Better Auth session signing | *(required)* |
| `BETTER_AUTH_URL` | Canonical application base URL | `https://dashboard.butanplin.si` |
| `LDAP_URL` | Active Directory LDAPS endpoint | `ldaps://10.180.251.4:636` |
| `LDAP_DOMAIN` | Active Directory DNS domain | `butanplin.si` |
| `LDAP_NETBIOS_DOMAIN` | Active Directory NetBIOS domain | `BUTANPLIN` |
| `LDAP_BASE_DN` | Base DN for AD user & group search | `DC=butanplin,DC=si` |
| `DATABASE_HOST` | PostgreSQL dashboard database host | `10.31.1.80` |
| `DATABASE_PORT` | PostgreSQL dashboard database port | `5432` |
| `DATABASE_NAME` | PostgreSQL dashboard database name | `it_dashboard` |
| `DATABASE_USER` | PostgreSQL dashboard database user | *(required)* |
| `DATABASE_PASSWORD` | PostgreSQL dashboard database password | *(required)* |
| `VALKIRE_DATABASE_URL` | MSSQL connection string for Mobile POS (`valkire`) | *(required)* |
| `AUDIT_RETENTION_DAYS` | Days to retain active rows in `audit_logs` before archival | `90` (`1..3650`) |
| `BACKUP_RETENTION_DAYS` | Days to retain `.dump` and `.sha256` files in `./backups` | `14` |

---

## 3. PostgreSQL Backups (`pg_dump` + SHA-256 + Retention)

### 3.1 Using Docker Compose (`backup` profile)

`compose.yaml` defines an on-demand `db-backup` service under `profiles: ["backup"]`:

```bash
# Dry-run plan (zero database connections or writes)
docker compose --profile backup run --rm db-backup --dry-run

# Execute compressed pg_dump + SHA-256 checksum + retention pruning into ./backups
docker compose --profile backup run --rm db-backup
```

### 3.2 Direct Host Scripts (Linux / macOS & Windows PowerShell)

**Linux / macOS (`scripts/db-backup.sh`):**
```bash
# Dry-run verification
bash scripts/db-backup.sh --dry-run

# Full backup with custom retention
BACKUP_RETENTION_DAYS=30 bash scripts/db-backup.sh --output-dir ./backups
```

**Windows PowerShell (`scripts/db-backup.ps1`):**
```powershell
# Dry-run verification (safe when pg_dump is not installed)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/db-backup.ps1 -DryRun

# Full backup
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/db-backup.ps1 -OutputDir .\backups -RetentionDays 14
```

### 3.3 Verifying Checksums & Restoring

```bash
# Verify SHA-256 integrity
sha256sum -c ./backups/butanplin-dashboard-it_dashboard-YYYYMMDDTHHMMSSZ.dump.sha256

# Restore into target PostgreSQL database
pg_restore -h "$DATABASE_HOST" -U "$DATABASE_USER" -d "$DATABASE_NAME" --clean --if-exists ./backups/<archive>.dump
```

---

## 4. Audit Log Archival (`audit_logs` -> `audit_logs_archive`)

Aged audit records older than `AUDIT_RETENTION_DAYS` are moved transactionally into `audit_logs_archive` and can be exported as NDJSON:

```bash
# Preview candidate count without mutating the database
node scripts/audit-archive.mjs --dry-run

# Archive logs older than 90 days and export NDJSON + .sha256
node scripts/audit-archive.mjs --retention-days=90 --export-ndjson=./backups/audit-archive.ndjson
```

IT Administrators (`ADMIN_LOGS_VIEW`) can also trigger **Cache Cleanup**, **Audit Log Archival**, **Archive NDJSON Export**, and **Dashboard JSON Backup Export** directly from the `/admin` overview page.
