#!/usr/bin/env bash
# ==============================================================================
# Butan Plin IT Dashboard — PostgreSQL Database Backup & Retention Script
# ==============================================================================
# Features:
#   - Compressed custom-format pg_dump (--format=custom --compress=9)
#   - SHA-256 integrity checksum file (.sha256 via sha256sum / shasum)
#   - Retention pruning via BACKUP_RETENTION_DAYS (default: 14 days)
#   - Safe --dry-run mode (0 DB connections, 0 side effects)
# ==============================================================================

set -euo pipefail

DRY_RUN=0
OUTPUT_DIR="${BACKUP_OUTPUT_DIR:-./backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run|-DryRun)
      DRY_RUN=1
      shift
      ;;
    --output-dir)
      OUTPUT_DIR="$2"
      shift 2
      ;;
    --output-dir=*)
      OUTPUT_DIR="${1#*=}"
      shift
      ;;
    --retention-days)
      RETENTION_DAYS="$2"
      shift 2
      ;;
    --retention-days=*)
      RETENTION_DAYS="${1#*=}"
      shift
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

# Validate retention days is a positive integer
if ! [[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] || [[ "$RETENTION_DAYS" -lt 1 ]]; then
  RETENTION_DAYS=14
fi

DB_HOST="${DATABASE_HOST:-127.0.0.1}"
DB_PORT="${DATABASE_PORT:-5432}"
DB_USER="${DATABASE_USER:-postgres}"
DB_NAME="${DATABASE_NAME:-it_dashboard}"
TIMESTAMP="$(date -u +"%Y%m%dT%H%M%SZ")"
ARCHIVE_NAME="butanplin-dashboard-${DB_NAME}-${TIMESTAMP}.dump"
ARCHIVE_PATH="${OUTPUT_DIR%/}/${ARCHIVE_NAME}"
CHECKSUM_PATH="${ARCHIVE_PATH}.sha256"

if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "[DRY-RUN] Butan Plin IT Dashboard PostgreSQL Backup Plan"
  echo "[DRY-RUN] Target database : ${DB_USER}@${DB_HOST}:${DB_PORT}/${DB_NAME}"
  echo "[DRY-RUN] Command         : pg_dump -h ${DB_HOST} -p ${DB_PORT} -U ${DB_USER} -d ${DB_NAME} --format=custom --compress=9 --no-owner --no-privileges -f ${ARCHIVE_PATH}"
  echo "[DRY-RUN] SHA-256 output  : sha256sum ${ARCHIVE_PATH} > ${CHECKSUM_PATH}"
  echo "[DRY-RUN] Retention policy: BACKUP_RETENTION_DAYS=${RETENTION_DAYS} (prune *.dump and *.sha256 older than ${RETENTION_DAYS} days)"
  exit 0
fi

if ! command -v pg_dump >/dev/null 2>&1; then
  echo "Error: pg_dump is not installed or not in PATH." >&2
  exit 1
fi

mkdir -p "$OUTPUT_DIR"

export PGPASSWORD="${DATABASE_PASSWORD:-}"

pg_dump \
  -h "$DB_HOST" \
  -p "$DB_PORT" \
  -U "$DB_USER" \
  -d "$DB_NAME" \
  --format=custom \
  --compress=9 \
  --no-owner \
  --no-privileges \
  -f "$ARCHIVE_PATH"

unset PGPASSWORD

if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "$ARCHIVE_PATH" > "$CHECKSUM_PATH"
elif command -v shasum >/dev/null 2>&1; then
  shasum -a 256 "$ARCHIVE_PATH" > "$CHECKSUM_PATH"
else
  echo "Error: Neither sha256sum nor shasum is available." >&2
  exit 1
fi

find "$OUTPUT_DIR" -maxdepth 1 -type f \( -name "butanplin-dashboard-*.dump" -o -name "butanplin-dashboard-*.dump.sha256" \) -mtime +"$RETENTION_DAYS" -delete

echo "Backup completed: ${ARCHIVE_PATH}"
echo "Checksum written: ${CHECKSUM_PATH}"
