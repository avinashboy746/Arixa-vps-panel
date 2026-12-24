#!/usr/bin/env bash
set -euo pipefail

INSTALL_DIR="${INSTALL_DIR:-/opt/arixa-vps}"
ENV_FILE="${INSTALL_DIR}/.env"

if [[ -f "${ENV_FILE}" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  set +a
fi

: "${PGHOST:=127.0.0.1}"
: "${PGPORT:=5432}"
: "${PGDATABASE:=arixa_vps}"
: "${PGUSER:=arixa_app}"

if [[ -z "${PGPASSWORD:-}" ]]; then
  echo "[arixa-migrate] ERROR: PGPASSWORD is not set in ${ENV_FILE}" >&2
  exit 1
fi

echo "[arixa-migrate] Applying schema migrations to ${PGDATABASE} on ${PGHOST}:${PGPORT}..."
PGPASSWORD="${PGPASSWORD}" psql \
  -h "${PGHOST}" -p "${PGPORT}" -U "${PGUSER}" -d "${PGDATABASE}" \
  -v ON_ERROR_STOP=1 \
  -f "${INSTALL_DIR}/database/schema.sql"

echo "[arixa-migrate] Schema migration completed cleanly."
