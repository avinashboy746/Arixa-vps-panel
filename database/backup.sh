#!/usr/bin/env bash
set -euo pipefail

INSTALL_DIR="${INSTALL_DIR:-/opt/arixa-vps}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/arixa-vps}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
ENV_FILE="${INSTALL_DIR}/.env"

if [[ -f "${ENV_FILE}" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  set +a
fi

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

STAMP="$(date -u +%Y%m%d_%H%M%S)"
DUMP_FILE="${BACKUP_DIR}/arixa_vps_${STAMP}.sql.gz"

echo "[arixa-backup] Creating compressed PostgreSQL dump..."
PGPASSWORD="${PGPASSWORD:-}" pg_dump \
  -h "${PGHOST:-127.0.0.1}" -p "${PGPORT:-5432}" \
  -U "${PGUSER:-arixa_app}" "${PGDATABASE:-arixa_vps}" | gzip -9 > "${DUMP_FILE}"
chmod 600 "${DUMP_FILE}"

# Also archive protected config metadata
tar -czf "${BACKUP_DIR}/arixa_config_${STAMP}.tar.gz" -C "${INSTALL_DIR}" nginx virtualization/cloud-init 2>/dev/null || true
chmod 600 "${BACKUP_DIR}/arixa_config_${STAMP}.tar.gz" 2>/dev/null || true

# Prune expired backups
find "${BACKUP_DIR}" -type f -name 'arixa_*' -mtime "+${RETENTION_DAYS}" -delete

echo "[arixa-backup] Backup saved: ${DUMP_FILE}"
