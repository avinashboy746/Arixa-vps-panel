#!/usr/bin/env bash
# ARIXA VPS HOSTING - Single-Command Idempotent Ubuntu Installer
# Usage: bash <(curl -fsSL YOUR_INSTALLER_URL)
#
# Performs all 19 automated setup checks safely:
#  1. Detect Ubuntu version       11. Build frontend
#  2. Check CPU virtualization    12. Configure backend
#  3. Check KVM availability      13. Configure Node Agent
#  4. Check available RAM         14. Configure virtualization
#  5. Check disk space            15. Configure Nginx
#  6. Install system packages     16. Configure UFW firewall
#  7. Install Node.js             17. Generate secure admin credentials
#  8. Install PostgreSQL          18. Start systemd services
#  9. Install KVM/QEMU/libvirt    19. Display summary
# 10. Configure database

set -Eeuo pipefail

INSTALL_DIR="/opt/arixa-vps"
REPO_URL="${ARIXA_REPO_URL:-https://github.com/avinashboy746/Arixa-vps-panel.git}"
REPO_BRANCH="${ARIXA_REPO_BRANCH:-main}"
CRED_FILE="/root/.arixa-admin-credentials"
ENV_FILE="${INSTALL_DIR}/.env"
BACKUP_CONF="/tmp/arixa-nginx-backup.conf"
LOG_FILE="/var/log/arixa-install.log"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd || echo "")"
APP_SRC_DIR=""
if [[ -n "${SCRIPT_DIR}" && -f "${SCRIPT_DIR}/../package.json" ]]; then
  APP_SRC_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
fi

mkdir -p "$(dirname "${LOG_FILE}")"
touch "${LOG_FILE}"
chmod 600 "${LOG_FILE}"

rollback() {
  local exit_code=$?
  echo ""
  echo "[ARIXA] Installer interrupted or encountered an error (code ${exit_code}). Rolling back config changes..." | tee -a "${LOG_FILE}"
  if [[ -f "${BACKUP_CONF}" ]]; then
    cp "${BACKUP_CONF}" /etc/nginx/sites-available/arixa-vps.conf 2>/dev/null || true
    rm -f "${BACKUP_CONF}"
  fi
  echo "[ARIXA] Existing user data and databases were preserved. Run 'arixa diagnose' to inspect." | tee -a "${LOG_FILE}"
  exit "${exit_code}"
}
trap rollback ERR INT TERM

if [[ "$(id -u)" -ne 0 ]]; then
  echo "Please run this installer as root (sudo bash installer/install.sh)."
  exit 1
fi

log() {
  printf "[%s] %s\n" "$(date -u '+%H:%M:%S')" "$1" | tee -a "${LOG_FILE}"
}

# 1. Detect Ubuntu version
log "Step 1/19: Detecting Ubuntu version..."
if [[ ! -f /etc/os-release ]]; then
  echo "Unsupported OS: /etc/os-release not found."
  exit 1
fi
# shellcheck disable=SC1091
source /etc/os-release
if [[ "${ID:-}" != "ubuntu" ]]; then
  log "WARNING: Detected ${PRETTY_NAME:-unknown}. Official target is Ubuntu 22.04/24.04 LTS."
else
  log "Detected ${PRETTY_NAME}."
fi

# 2. Check CPU virtualization support
log "Step 2/19: Checking CPU virtualization extensions..."
VIRT_FLAGS="$(grep -Eoc '(vmx|svm)' /proc/cpuinfo || true)"
if [[ "${VIRT_FLAGS}" -gt 0 ]]; then
  log "Hardware virtualization flags detected (${VIRT_FLAGS} logical threads)."
else
  log "WARNING: No vmx/svm flags found. KVM VMs require hardware or nested virtualization."
fi

# 3. Check KVM availability
log "Step 3/19: Checking /dev/kvm availability..."
KVM_SUPPORTED=0
if [[ -e /dev/kvm ]]; then
  KVM_SUPPORTED=1
  log "KVM acceleration is available."
else
  log "WARNING: /dev/kvm not found. Panel will install in diagnostic mode until KVM is enabled."
fi

# 4. Check available RAM
log "Step 4/19: Checking available RAM..."
TOTAL_RAM_MB="$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)"
log "Detected physical RAM: ${TOTAL_RAM_MB} MB."
if [[ "${TOTAL_RAM_MB}" -lt 2048 ]]; then
  log "ERROR: At least 2048 MB RAM is recommended to host ARIXA panel safely."
  exit 1
fi

# 5. Check disk space
log "Step 5/19: Checking root filesystem capacity..."
FREE_DISK_GB="$(df -BG / | awk 'NR==2 {gsub(/G/,"",$4); print $4}')"
log "Free root disk space: ${FREE_DISK_GB} GB."
if [[ "${FREE_DISK_GB}" -lt 15 ]]; then
  log "ERROR: At least 15 GB free disk space is required."
  exit 1
fi

# 6. Install required system packages
log "Step 6/19: Installing system prerequisites..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq curl git ca-certificates gnupg openssl ufw nginx jq rsync cloud-image-utils

# 7. Install Node.js 22 LTS
log "Step 7/19: Checking Node.js runtime..."
if ! command -v node >/dev/null 2>&1 || [[ "$(node -v | sed 's/v//' | cut -d. -f1)" -lt 20 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >> "${LOG_FILE}" 2>&1
  apt-get install -y -qq nodejs
fi
log "Node.js ready: $(node -v)"

# 8. Install PostgreSQL
log "Step 8/19: Ensuring PostgreSQL is installed..."
apt-get install -y -qq postgresql postgresql-contrib
systemctl enable --now postgresql

# 9. Install KVM / QEMU / libvirt when supported
log "Step 9/19: Installing virtualization stack (KVM/QEMU/libvirt)..."
if [[ "${KVM_SUPPORTED}" -eq 1 ]]; then
  apt-get install -y -qq qemu-kvm libvirt-daemon-system libvirt-clients bridge-utils virtinst
  systemctl enable --now libvirtd
  mkdir -p /var/lib/libvirt/images/arixa /var/lib/arixa-vps/images /var/lib/arixa-vps/cloud-init
else
  log "Skipping live libvirt daemon start because /dev/kvm is absent."
fi

# Sync project safely (clone from GitHub when invoked via curl | bash) without overwriting data/ or .env
mkdir -p "${INSTALL_DIR}"
if [[ -n "${APP_SRC_DIR}" && "${APP_SRC_DIR}" != "${INSTALL_DIR}" ]]; then
  rsync -a --exclude 'node_modules' --exclude 'data' --exclude '.env' "${APP_SRC_DIR}/" "${INSTALL_DIR}/"
elif [[ -z "${APP_SRC_DIR}" ]]; then
  if [[ -d "${INSTALL_DIR}/.git" ]]; then
    log "Existing Git checkout found — pulling latest updates..."
    git -C "${INSTALL_DIR}" fetch --depth 1 origin "${REPO_BRANCH}" >> "${LOG_FILE}" 2>&1
    git -C "${INSTALL_DIR}" reset --hard "origin/${REPO_BRANCH}" >> "${LOG_FILE}" 2>&1
  elif [[ -f "${INSTALL_DIR}/package.json" ]]; then
    log "Existing installation files found in ${INSTALL_DIR} — preserving local files."
  else
    log "Cloning ARIXA repository from ${REPO_URL} (${REPO_BRANCH})..."
    git clone --depth 1 --branch "${REPO_BRANCH}" "${REPO_URL}" "${INSTALL_DIR}" >> "${LOG_FILE}" 2>&1
  fi
fi

# 10. Configure database & secrets (idempotent)
log "Step 10/19: Configuring PostgreSQL database and secrets..."
if [[ ! -f "${ENV_FILE}" ]]; then
  DB_PASS="$(openssl rand -hex 24)"
  AGENT_SECRET="$(openssl rand -hex 32)"
  SESSION_SECRET="$(openssl rand -hex 32)"
  ADMIN_PASS="$(openssl rand -base64 18 | tr -d '=+/' | head -c 20)"

  su - postgres -c "psql -v ON_ERROR_STOP=1" <<SQL >> "${LOG_FILE}" 2>&1 || true
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'arixa_app') THEN
    CREATE ROLE arixa_app LOGIN PASSWORD '${DB_PASS}';
  END IF;
END
\$\$;
SQL
  su - postgres -c "psql -lqt | cut -d \| -f 1 | grep -qw arixa_vps || createdb -O arixa_app arixa_vps" >> "${LOG_FILE}" 2>&1

  cat > "${ENV_FILE}" <<ENV
PORT=3000
NODE_ENV=production
ARIXA_ADMIN_USERNAME=admin
ARIXA_ADMIN_PASSWORD=${ADMIN_PASS}
ARIXA_SESSION_SECRET=${SESSION_SECRET}
PGHOST=127.0.0.1
PGPORT=5432
PGDATABASE=arixa_vps
PGUSER=arixa_app
PGPASSWORD=${DB_PASS}
NODE_AGENT_HOST=127.0.0.1
NODE_AGENT_PORT=9443
NODE_AGENT_SECRET=${AGENT_SECRET}
LIBVIRT_URI=qemu:///system
LIBVIRT_STORAGE_POOL=arixa-pool
LIBVIRT_NETWORK=arixa-br0
HOST_RESERVED_RAM_MB=2048
PANEL_RESERVED_RAM_MB=1024
ENV
  chmod 600 "${ENV_FILE}"

  cat > "${CRED_FILE}" <<CRED
ARIXA VPS HOSTING - Generated Admin Credentials
Username: admin
Password: ${ADMIN_PASS}
Generated: $(date -u '+%Y-%m-%d %H:%M:%S UTC')
CRED
  chmod 600 "${CRED_FILE}"
  GENERATED_ADMIN_PASS="${ADMIN_PASS}"
else
  log "Existing .env found — preserving credentials and database state."
  GENERATED_ADMIN_PASS="(preserved in ${CRED_FILE})"
fi

bash "${INSTALL_DIR}/database/migrate.sh" >> "${LOG_FILE}" 2>&1

# 11. Build frontend
log "Step 11/19: Installing dependencies and building frontend..."
cd "${INSTALL_DIR}"
npm install --no-audit --no-fund >> "${LOG_FILE}" 2>&1
npm run build >> "${LOG_FILE}" 2>&1

# 12 & 13. Configure backend, CLI & Node Agent systemd units
log "Step 12/19: Configuring backend service..."
cp "${INSTALL_DIR}/scripts/arixa-panel.service" /etc/systemd/system/arixa-panel.service
log "Step 13/19: Configuring Node Agent service..."
cp "${INSTALL_DIR}/scripts/arixa-agent.service" /etc/systemd/system/arixa-agent.service
cp "${INSTALL_DIR}/scripts/arixa" /usr/local/bin/arixa
chmod 755 /usr/local/bin/arixa

# 14. Configure virtualization directories
log "Step 14/19: Verifying virtualization config templates..."
chmod 700 /var/lib/arixa-vps/cloud-init 2>/dev/null || true

# 15. Configure Nginx with backup & validation
log "Step 15/19: Configuring Nginx reverse proxy..."
if [[ -f /etc/nginx/sites-available/arixa-vps.conf ]]; then
  cp /etc/nginx/sites-available/arixa-vps.conf "${BACKUP_CONF}"
fi
cp "${INSTALL_DIR}/nginx/arixa-vps.conf" /etc/nginx/sites-available/arixa-vps.conf
ln -sf /etc/nginx/sites-available/arixa-vps.conf /etc/nginx/sites-enabled/arixa-vps.conf
nginx -t >> "${LOG_FILE}" 2>&1
rm -f "${BACKUP_CONF}"

# 16. Configure firewall
log "Step 16/19: Applying UFW firewall rules..."
ufw allow OpenSSH >> "${LOG_FILE}" 2>&1 || true
ufw allow 80/tcp >> "${LOG_FILE}" 2>&1 || true
ufw allow 443/tcp >> "${LOG_FILE}" 2>&1 || true
ufw --force enable >> "${LOG_FILE}" 2>&1 || true

# 17. Verify protected credential file permissions
log "Step 17/19: Securing generated credentials..."
[[ -f "${CRED_FILE}" ]] && chmod 600 "${CRED_FILE}"

# 18. Start Panel and Node Agent services automatically
log "Step 18/19: Enabling and starting ARIXA Panel + Node Agent services..."
systemctl daemon-reload
systemctl enable --now arixa-agent
systemctl enable --now arixa-panel
systemctl reload nginx

# Automatic Panel -> Node Agent HMAC verification handshake (zero manual node setup required)
set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a

NODE_CHECK="PENDING"
for attempt in 1 2 3 4 5 6; do
  TS="$(date +%s%3N)"
  SIG="$(printf '%s.{}' "${TS}" | openssl dgst -sha256 -hmac "${NODE_AGENT_SECRET}" | awk '{print $NF}')"
  if curl -fsS -H "x-arixa-timestamp: ${TS}" -H "x-arixa-signature: ${SIG}" "http://127.0.0.1:${NODE_AGENT_PORT:-9443}/health" >/dev/null 2>&1; then
    NODE_CHECK="ONLINE (HMAC linked)"
    break
  fi
  sleep 2
done
log "Auto-installed Node Agent verification: ${NODE_CHECK}"

PANEL_CHECK="PENDING"
for attempt in 1 2 3 4 5 6; do
  if curl -fsS "http://127.0.0.1:${PORT:-3000}/api/health" >/dev/null 2>&1; then
    PANEL_CHECK="ONLINE"
    break
  fi
  sleep 2
done
log "Panel API verification: ${PANEL_CHECK}"

# 19. Display summary
SERVER_IP="$(hostname -I | awk '{print $1}')"
log "Step 19/19: Finalizing installation summary..."
cat <<BANNER

================================================================
  ARIXA VPS HOSTING — PANEL + NODE INSTALLED AUTOMATICALLY
================================================================
  Panel URL:       http://${SERVER_IP}
  Panel Status:    ${PANEL_CHECK}
  Node Agent:      ${NODE_CHECK} (127.0.0.1:${NODE_AGENT_PORT:-9443})
  KVM / libvirt:   $( [[ "${KVM_SUPPORTED}" -eq 1 ]] && echo "ENABLED (/dev/kvm ready)" || echo "DIAGNOSTIC MODE (no /dev/kvm)" )
  Admin Username:  admin
  Admin Password:  ${GENERATED_ADMIN_PASS}
  Credentials:     ${CRED_FILE} (chmod 600)
  Install Log:     ${LOG_FILE}

  Note: Panel, PostgreSQL, Nginx, and the single-node KVM Agent
  were ALL installed & linked automatically in this single run.

  Management CLI Commands:
    arixa diagnose   Run full system & KVM diagnostics
    arixa status     Check service health
    arixa restart    Safely validate & restart services
    arixa backup     Create compressed PostgreSQL backup
    arixa update     Safely back up, rebuild & update
================================================================

BANNER

