#!/usr/bin/env bash
# ARIXA VPS HOSTING - Universal All-in-One Installer (VPS + Docker + CodeSandbox)
# Developed by ØG CODES
# Usage: bash <(curl -fsSL https://raw.githubusercontent.com/avinashboy746/Arixa-vps-panel/main/installer/install.sh)
#
# Automatically detects runtime mode:
#   - vps         : Full Ubuntu 22.04/24.04 VPS (systemd + PostgreSQL + KVM/libvirt + Auto Node Agent + Nginx)
#                   Port 3000 is kept PRIVATE on 127.0.0.1 behind Nginx (ufw deny 3000/tcp & 9443/tcp).
#   - docker      : Docker container (no systemd / no UFW; starts Panel + HMAC Node Agent cleanly).
#   - codesandbox : CodeSandbox / non-root sandbox (no root/apt/systemd; safe local setup on port 3000).

set -Eeuo pipefail

REPO_URL="${ARIXA_REPO_URL:-https://github.com/avinashboy746/Arixa-vps-panel.git}"
REPO_BRANCH="${ARIXA_REPO_BRANCH:-main}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd || echo "")"
APP_SRC_DIR=""
if [[ -n "${SCRIPT_DIR}" && -f "${SCRIPT_DIR}/../package.json" ]]; then
  APP_SRC_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
fi

detect_mode() {
  if [[ -n "${ARIXA_INSTALL_MODE:-}" ]]; then
    echo "${ARIXA_INSTALL_MODE}"
    return
  fi
  if [[ -n "${CODESANDBOX_SSE:-}${SANDBOX_URL:-}${CODESANDBOX_HOST:-}" ]]; then
    echo "codesandbox"
    return
  fi
  if [[ -f /.dockerenv ]] || grep -qaE '(docker|containerd|kubepods)' /proc/1/cgroup 2>/dev/null; then
    echo "docker"
    return
  fi
  if [[ "$(id -u)" -ne 0 ]]; then
    echo "codesandbox"
    return
  fi
  if [[ ! -d /run/systemd/system ]]; then
    echo "docker"
    return
  fi
  echo "vps"
}

MODE="$(detect_mode)"

if [[ "${MODE}" == "vps" ]]; then
  INSTALL_DIR="${INSTALL_DIR:-/opt/arixa-vps}"
  CRED_FILE="/root/.arixa-admin-credentials"
  LOG_FILE="/var/log/arixa-install.log"
else
  INSTALL_DIR="${INSTALL_DIR:-${APP_SRC_DIR:-$PWD/arixa-vps}}"
  CRED_FILE="${INSTALL_DIR}/.arixa-admin-credentials"
  LOG_FILE="${INSTALL_DIR}/arixa-install.log"
fi

ENV_FILE="${INSTALL_DIR}/.env"
BACKUP_CONF="/tmp/arixa-nginx-backup.conf"

mkdir -p "$(dirname "${LOG_FILE}")" 2>/dev/null || true
mkdir -p "${INSTALL_DIR}" 2>/dev/null || true
touch "${LOG_FILE}" 2>/dev/null || LOG_FILE="/tmp/arixa-install.log"
chmod 600 "${LOG_FILE}" 2>/dev/null || true

rollback() {
  local exit_code=$?
  echo ""
  echo "[ARIXA] Installer interrupted (code ${exit_code})." | tee -a "${LOG_FILE}"
  if [[ "${MODE}" == "vps" && -f "${BACKUP_CONF}" ]]; then
    cp "${BACKUP_CONF}" /etc/nginx/sites-available/arixa-vps.conf 2>/dev/null || true
    rm -f "${BACKUP_CONF}"
  fi
  echo "[ARIXA] Existing user data and .env were preserved." | tee -a "${LOG_FILE}"
  exit "${exit_code}"
}
trap rollback ERR INT TERM

log() {
  printf "[%s] [%s] %s\n" "$(date -u '+%H:%M:%S')" "${MODE}" "$1" | tee -a "${LOG_FILE}"
}

generate_secret() {
  local bytes="${1:-32}"
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex "${bytes}"
  else
    node -e "console.log(require('crypto').randomBytes(${bytes}).toString('hex'))"
  fi
}

generate_password() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -base64 18 | tr -d '=+/' | head -c 20
  else
    node -e "console.log(require('crypto').randomBytes(15).toString('base64url').slice(0,20))"
  fi
}

sync_project() {
  if [[ -n "${APP_SRC_DIR}" && "${APP_SRC_DIR}" != "${INSTALL_DIR}" ]]; then
    if command -v rsync >/dev/null 2>&1; then
      rsync -a --exclude 'node_modules' --exclude 'data' --exclude '.env' "${APP_SRC_DIR}/" "${INSTALL_DIR}/"
    else
      cp -rn "${APP_SRC_DIR}/." "${INSTALL_DIR}/"
    fi
  elif [[ -z "${APP_SRC_DIR}" ]]; then
    if [[ -d "${INSTALL_DIR}/.git" ]]; then
      log "Existing Git checkout found — pulling latest updates..."
      git -C "${INSTALL_DIR}" fetch --depth 1 origin "${REPO_BRANCH}" >> "${LOG_FILE}" 2>&1
      git -C "${INSTALL_DIR}" reset --hard "origin/${REPO_BRANCH}" >> "${LOG_FILE}" 2>&1
    elif [[ -f "${INSTALL_DIR}/package.json" ]]; then
      log "Existing files found in ${INSTALL_DIR} — preserving local files."
    else
      log "Cloning ARIXA repository from ${REPO_URL} (${REPO_BRANCH})..."
      git clone --depth 1 --branch "${REPO_BRANCH}" "${REPO_URL}" "${INSTALL_DIR}" >> "${LOG_FILE}" 2>&1
    fi
  fi
}

verify_health_handshake() {
  set -a
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  set +a

  NODE_CHECK="PENDING"
  for _ in 1 2 3 4 5 6; do
    TS="$(date +%s%3N)"
    SIG="$(node -e "const c=require('crypto');console.log(c.createHmac('sha256',process.env.NODE_AGENT_SECRET||'').update('${TS}.{}').digest('hex'))" 2>/dev/null || true)"
    if [[ -n "${SIG}" ]] && curl -fsS -H "x-arixa-timestamp: ${TS}" -H "x-arixa-signature: ${SIG}" "http://127.0.0.1:${NODE_AGENT_PORT:-9443}/health" >/dev/null 2>&1; then
      NODE_CHECK="ONLINE (HMAC linked)"
      break
    fi
    sleep 2
  done

  PANEL_CHECK="PENDING"
  for _ in 1 2 3 4 5 6; do
    if curl -fsS "http://127.0.0.1:${PORT:-3000}/api/health" >/dev/null 2>&1; then
      PANEL_CHECK="ONLINE"
      break
    fi
    sleep 2
  done

  log "Auto-installed Node Agent status: ${NODE_CHECK}"
  log "Panel API status: ${PANEL_CHECK}"
}

# ── CODE SANDBOX / DOCKER MODE ───────────────────────────────────────
if [[ "${MODE}" == "codesandbox" || "${MODE}" == "docker" ]]; then
  log "Starting lightweight ${MODE} installation (no systemd/UFW required)..."

  if ! command -v node >/dev/null 2>&1; then
    log "ERROR: Node.js 20+ is required inside ${MODE}."
    exit 1
  fi

  sync_project
  cd "${INSTALL_DIR}"

  if [[ ! -f "${ENV_FILE}" ]]; then
    AGENT_SECRET="$(generate_secret 32)"
    SESSION_SECRET="$(generate_secret 32)"
    ADMIN_PASS="$(generate_password)"

    cat > "${ENV_FILE}" <<ENV
PORT=3000
PANEL_HOST=0.0.0.0
NODE_ENV=production
ARIXA_ADMIN_USERNAME=admin
ARIXA_ADMIN_PASSWORD=${ADMIN_PASS}
ARIXA_SESSION_SECRET=${SESSION_SECRET}
NODE_AGENT_HOST=127.0.0.1
NODE_AGENT_PORT=9443
NODE_AGENT_SECRET=${AGENT_SECRET}
HOST_RESERVED_RAM_MB=2048
PANEL_RESERVED_RAM_MB=1024
ENV
    chmod 600 "${ENV_FILE}"

    cat > "${CRED_FILE}" <<CRED
ARIXA VPS HOSTING - Generated Admin Credentials (${MODE})
Username: admin
Password: ${ADMIN_PASS}
Generated: $(date -u '+%Y-%m-%d %H:%M:%S UTC')
CRED
    chmod 600 "${CRED_FILE}"
    GENERATED_ADMIN_PASS="${ADMIN_PASS}"
  else
    log "Existing .env found — preserving secrets and data."
    GENERATED_ADMIN_PASS="(preserved in ${CRED_FILE})"
  fi

  log "Installing dependencies and building frontend..."
  npm install --no-audit --no-fund >> "${LOG_FILE}" 2>&1
  npm run build >> "${LOG_FILE}" 2>&1

  chmod +x scripts/start-container.sh scripts/arixa installer/install.sh installer/manager.sh 2>/dev/null || true

  # Stop any prior background launcher cleanly
  if [[ -f "${INSTALL_DIR}/.arixa.pid" ]]; then
    kill "$(cat "${INSTALL_DIR}/.arixa.pid")" 2>/dev/null || true
    rm -f "${INSTALL_DIR}/.arixa.pid"
  fi

  log "Launching Panel + HMAC-linked Node Agent in background..."
  nohup bash "${INSTALL_DIR}/scripts/start-container.sh" >> "${LOG_FILE}" 2>&1 &
  echo $! > "${INSTALL_DIR}/.arixa.pid"

  verify_health_handshake

  cat <<BANNER

================================================================
  ARIXA VPS HOSTING — ${MODE^^} INSTALLED SUCCESSFULLY
================================================================
  Developer:       ØG CODES
  Panel Port:      3000 (use your ${MODE} preview URL / reverse proxy)
  Panel Status:    ${PANEL_CHECK}
  Node Agent:      ${NODE_CHECK} (private 127.0.0.1:9443)
  Admin Username:  admin
  Admin Password:  ${GENERATED_ADMIN_PASS}
  Credentials:     ${CRED_FILE} (chmod 600)
  Install Log:     ${LOG_FILE}

  Note: On a real Ubuntu KVM VPS, the exact same command locks
  port 3000 privately to 127.0.0.1 behind Nginx + UFW firewall.
================================================================

BANNER
  exit 0
fi

# ── FULL UBUNTU VPS PRODUCTION MODE ──────────────────────────────────
log "Step 1/19: Detecting Ubuntu version..."
if [[ ! -f /etc/os-release ]]; then
  echo "Unsupported OS: /etc/os-release not found."
  exit 1
fi
# shellcheck disable=SC1091
source /etc/os-release
log "Detected ${PRETTY_NAME:-Ubuntu}."

log "Step 2/19: Checking CPU virtualization extensions..."
VIRT_FLAGS="$(grep -Eoc '(vmx|svm)' /proc/cpuinfo || true)"
log "Hardware virtualization flags detected: ${VIRT_FLAGS}"

log "Step 3/19: Checking /dev/kvm availability..."
KVM_SUPPORTED=0
if [[ -e /dev/kvm ]]; then
  KVM_SUPPORTED=1
  log "KVM acceleration is available."
else
  log "WARNING: /dev/kvm not found. Panel will install in diagnostic mode until KVM is enabled."
fi

log "Step 4/19: Checking available RAM..."
TOTAL_RAM_MB="$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)"
log "Detected physical RAM: ${TOTAL_RAM_MB} MB."
if [[ "${TOTAL_RAM_MB}" -lt 1024 ]]; then
  log "ERROR: At least 1024 MB RAM is required."
  exit 1
fi

log "Step 5/19: Checking root filesystem capacity..."
FREE_DISK_GB="$(df -BG / | awk 'NR==2 {gsub(/G/,"",$4); print $4}')"
log "Free root disk space: ${FREE_DISK_GB} GB."
if [[ "${FREE_DISK_GB}" -lt 10 ]]; then
  log "ERROR: At least 10 GB free disk space is required."
  exit 1
fi

log "Step 6/19: Installing system prerequisites..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq curl git ca-certificates gnupg openssl ufw nginx jq rsync cloud-image-utils

log "Step 7/19: Checking Node.js runtime..."
if ! command -v node >/dev/null 2>&1 || [[ "$(node -v | sed 's/v//' | cut -d. -f1)" -lt 20 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >> "${LOG_FILE}" 2>&1
  apt-get install -y -qq nodejs
fi
log "Node.js ready: $(node -v)"

log "Step 8/19: Ensuring PostgreSQL is installed..."
apt-get install -y -qq postgresql postgresql-contrib
systemctl enable --now postgresql

log "Step 9/19: Installing virtualization stack (KVM/QEMU/libvirt)..."
if [[ "${KVM_SUPPORTED}" -eq 1 ]]; then
  apt-get install -y -qq qemu-kvm libvirt-daemon-system libvirt-clients bridge-utils virtinst
  systemctl enable --now libvirtd
  mkdir -p /var/lib/libvirt/images/arixa /var/lib/arixa-vps/images /var/lib/arixa-vps/cloud-init
else
  log "Skipping live libvirt daemon start because /dev/kvm is absent."
fi

sync_project

log "Step 10/19: Configuring PostgreSQL database and private port 3000 secrets..."
if [[ ! -f "${ENV_FILE}" ]]; then
  DB_PASS="$(generate_secret 24)"
  AGENT_SECRET="$(generate_secret 32)"
  SESSION_SECRET="$(generate_secret 32)"
  ADMIN_PASS="$(generate_password)"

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
# Private internal binding: port 3000 is reachable ONLY locally via Nginx proxy.
PANEL_HOST=127.0.0.1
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

log "Step 11/19: Installing dependencies and building frontend..."
cd "${INSTALL_DIR}"
npm install --no-audit --no-fund >> "${LOG_FILE}" 2>&1
npm run build >> "${LOG_FILE}" 2>&1

log "Step 12/19: Configuring backend systemd unit..."
cp "${INSTALL_DIR}/scripts/arixa-panel.service" /etc/systemd/system/arixa-panel.service
log "Step 13/19: Configuring Node Agent systemd unit & CLI..."
cp "${INSTALL_DIR}/scripts/arixa-agent.service" /etc/systemd/system/arixa-agent.service
cp "${INSTALL_DIR}/scripts/arixa" /usr/local/bin/arixa
chmod 755 /usr/local/bin/arixa "${INSTALL_DIR}/installer/manager.sh" "${INSTALL_DIR}/scripts/start-container.sh"

log "Step 14/19: Verifying virtualization config templates..."
chmod 700 /var/lib/arixa-vps/cloud-init 2>/dev/null || true

log "Step 15/19: Configuring Nginx reverse proxy (hiding internal port 3000)..."
if [[ -f /etc/nginx/sites-available/arixa-vps.conf ]]; then
  cp /etc/nginx/sites-available/arixa-vps.conf "${BACKUP_CONF}"
fi
cp "${INSTALL_DIR}/nginx/arixa-vps.conf" /etc/nginx/sites-available/arixa-vps.conf
ln -sf /etc/nginx/sites-available/arixa-vps.conf /etc/nginx/sites-enabled/arixa-vps.conf
nginx -t >> "${LOG_FILE}" 2>&1
rm -f "${BACKUP_CONF}"

log "Step 16/19: Locking down firewall (allowing 80/443, blocking public 3000 & 9443)..."
ufw allow OpenSSH >> "${LOG_FILE}" 2>&1 || true
ufw allow 80/tcp >> "${LOG_FILE}" 2>&1 || true
ufw allow 443/tcp >> "${LOG_FILE}" 2>&1 || true
ufw deny 3000/tcp >> "${LOG_FILE}" 2>&1 || true
ufw deny 9443/tcp >> "${LOG_FILE}" 2>&1 || true
ufw --force enable >> "${LOG_FILE}" 2>&1 || true

log "Step 17/19: Securing generated credentials..."
[[ -f "${CRED_FILE}" ]] && chmod 600 "${CRED_FILE}"

log "Step 18/19: Enabling and starting ARIXA Panel + Node Agent services..."
systemctl daemon-reload
systemctl enable --now arixa-agent
systemctl enable --now arixa-panel
systemctl reload nginx

verify_health_handshake

SERVER_IP="$(hostname -I | awk '{print $1}')"
log "Step 19/19: Finalizing installation summary..."
cat <<BANNER

================================================================
  ARIXA VPS HOSTING — PANEL + NODE INSTALLED AUTOMATICALLY
================================================================
  Developer:       ØG CODES
  Public URL:      http://${SERVER_IP}  (via Nginx)
  Internal Port:   127.0.0.1:3000 (PRIVATE & firewalled)
  Node Agent:      ${NODE_CHECK} (private 127.0.0.1:9443)
  Panel Status:    ${PANEL_CHECK}
  KVM / libvirt:   $( [[ "${KVM_SUPPORTED}" -eq 1 ]] && echo "ENABLED (/dev/kvm ready)" || echo "DIAGNOSTIC MODE (no /dev/kvm)" )
  Admin Username:  admin
  Admin Password:  ${GENERATED_ADMIN_PASS}
  Credentials:     ${CRED_FILE} (chmod 600)
  Install Log:     ${LOG_FILE}

  Management CLI Commands:
    arixa manager    Interactive menu (1-6: Install / Update / Admin / Status / Info / Exit)
    arixa diagnose   Run full system & KVM diagnostics
    arixa status     Check service health
    arixa restart    Safely validate & restart services
    arixa backup     Create compressed PostgreSQL backup
    arixa update     Safely back up, rebuild & update
================================================================

BANNER
