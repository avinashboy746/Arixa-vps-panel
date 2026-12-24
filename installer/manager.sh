#!/usr/bin/env bash
# ARIXA PANEL - Fast VPS Hosting Manager (VPS + Docker + CodeSandbox)
# Developed by ØG CODES
# Usage: bash <(curl -fsSL https://raw.githubusercontent.com/avinashboy746/Arixa-vps-panel/main/installer/manager.sh)

set -u

REPO_RAW_BASE="https://raw.githubusercontent.com/avinashboy746/Arixa-vps-panel/main"
REPO_URL="https://github.com/avinashboy746/Arixa-vps-panel"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd || echo "")"

# Safely check if a real controlling TTY can actually be opened (avoids ENXIO in Docker/CodeSandbox)
HAS_TTY=0
if { : </dev/tty; } 2>/dev/null; then
  HAS_TTY=1
  stty sane echo </dev/tty 2>/dev/null || true
fi

# Colors matching the clean steel-blue & cyan terminal style
RESET="\033[0m"
SKY="\033[38;5;110m"      # Soft steel/sky blue for block banner
CYAN="\033[38;5;44m"      # Crisp cyan for numbers 1-6
TEXT="\033[38;5;250m"     # Soft light gray menu labels
MUTED="\033[38;5;244m"    # Muted gray subtitle
GREEN="\033[38;5;78m"
YELLOW="\033[38;5;221m"
RED="\033[38;5;203m"

detect_env() {
  if [[ -n "${CODESANDBOX_SSE:-}${SANDBOX_URL:-}${CODESANDBOX_HOST:-}" ]]; then
    echo "CodeSandbox"
  elif [[ -f /.dockerenv ]] || grep -qaE '(docker|containerd|kubepods)' /proc/1/cgroup 2>/dev/null; then
    echo "Docker"
  elif [[ "$(id -u)" -ne 0 || ! -d /run/systemd/system ]]; then
    echo "Sandbox"
  else
    echo "Ubuntu VPS"
  fi
}

ENV_LABEL="$(detect_env)"
if [[ "${ENV_LABEL}" == "Ubuntu VPS" ]]; then
  INSTALL_DIR="/opt/arixa-vps"
  CRED_FILE="/root/.arixa-admin-credentials"
else
  INSTALL_DIR="${PWD}"
  if [[ -n "${SCRIPT_DIR}" && -f "${SCRIPT_DIR}/../package.json" ]]; then
    INSTALL_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
  fi
  CRED_FILE="${INSTALL_DIR}/.arixa-admin-credentials"
fi
ENV_FILE="${INSTALL_DIR}/.env"

PROMPT_REPLY=""
READ_EOF=0
ask_input() {
  local label="$1"
  local raw_mode="${2:-0}"
  PROMPT_REPLY=""
  READ_EOF=0
  if [[ "${HAS_TTY}" -eq 1 ]]; then
    printf "%b" "${label}" >/dev/tty
    if ! IFS= read -r PROMPT_REPLY </dev/tty; then
      READ_EOF=1
    fi
  else
    printf "%b" "${label}"
    if ! IFS= read -r PROMPT_REPLY; then
      READ_EOF=1
    fi
  fi
  PROMPT_REPLY="${PROMPT_REPLY//$'\r'/}"
  if [[ "${raw_mode}" -ne 1 ]]; then
    PROMPT_REPLY="${PROMPT_REPLY#"${PROMPT_REPLY%%[![:space:]]*}"}"
    PROMPT_REPLY="${PROMPT_REPLY%"${PROMPT_REPLY##*[![:space:]]}"}"
  fi
}

pause_back() {
  echo ""
  ask_input "${MUTED}Press Enter to continue...${RESET}"
}

print_banner() {
  [[ "${HAS_TTY}" -eq 1 ]] && clear 2>/dev/null || true
  printf "%b\n" "${SKY}"
  cat <<'ART'
 █████╗ ██████╗ ██╗██╗  ██╗ █████╗ 
██╔══██╗██╔══██╗██║╚██╗██╔╝██╔══██╗
███████║██████╔╝██║ ╚███╔╝ ███████║
██╔══██║██╔══██╗██║ ██╔██╗ ██╔══██║
██║  ██║██║  ██║██║██╔╝ ██╗██║  ██║
╚═╝  ╚═╝╚═╝  ╚═╝╚═╝╚═╝  ╚═╝╚═╝  ╚═╝
ART
  printf "%b\n" "${RESET}${MUTED}  Hosting Panel • Fast VPS Installer${RESET}"
  echo ""
}

action_install() {
  echo ""
  printf "%b\n\n" "${CYAN}Installing ARIXA PANEL (${ENV_LABEL})...${RESET}"
  local rc=0
  if [[ -n "${SCRIPT_DIR}" && -f "${SCRIPT_DIR}/install.sh" ]]; then
    bash "${SCRIPT_DIR}/install.sh" || rc=$?
  elif [[ -f "${INSTALL_DIR}/installer/install.sh" ]]; then
    bash "${INSTALL_DIR}/installer/install.sh" || rc=$?
  else
    bash <(curl -fsSL "${REPO_RAW_BASE}/installer/install.sh") || rc=$?
  fi
  echo ""
  if [[ "${rc}" -eq 0 ]]; then
    printf "%b\n" "${GREEN}ARIXA PANEL installed successfully.${RESET}"
  else
    printf "%b\n" "${RED}Install exited with code ${rc}.${RESET}"
  fi
  pause_back
}

action_update() {
  echo ""
  printf "%b\n\n" "${CYAN}Updating ARIXA PANEL...${RESET}"
  if command -v arixa >/dev/null 2>&1; then
    arixa update || true
  elif [[ -d "${INSTALL_DIR}/.git" ]]; then
    (
      cd "${INSTALL_DIR}" || exit 1
      git pull --ff-only || true
      npm install --no-audit --no-fund || true
      npm run build || true
    )
    printf "%b\n" "${GREEN}Repository & build updated.${RESET}"
  else
    printf "%b\n" "${YELLOW}ARIXA not installed yet. Running installer...${RESET}"
    bash <(curl -fsSL "${REPO_RAW_BASE}/installer/install.sh") || true
  fi
  pause_back
}

action_reset_admin() {
  echo ""
  printf "%b\n\n" "${CYAN}Create / Reset Admin Account${RESET}"
  ask_input "${TEXT}Admin Username [admin]: ${RESET}"
  local new_user="${PROMPT_REPLY:-admin}"
  if [[ ! "${new_user}" =~ ^[A-Za-z0-9._-]{3,32}$ ]]; then
    printf "\n%b\n" "${RED}Username must be 3-32 chars (letters, numbers, ., _, -).${RESET}"
    pause_back
    return
  fi

  ask_input "${TEXT}New Password (min 8 chars): ${RESET}" 1
  local new_pass="${PROMPT_REPLY}"

  if [[ "${#new_pass}" -lt 8 ]]; then
    printf "\n%b\n" "${RED}Password must be at least 8 characters.${RESET}"
    pause_back
    return
  fi
  if [[ "${new_pass}" == *"'"* || "${new_pass}" == *$'\n'* ]]; then
    printf "\n%b\n" "${RED}Password cannot contain single quotes or newlines.${RESET}"
    pause_back
    return
  fi

  mkdir -p "${INSTALL_DIR}"
  touch "${ENV_FILE}"
  chmod 600 "${ENV_FILE}"

  grep -vE '^(ARIXA_ADMIN_USERNAME|ARIXA_ADMIN_PASSWORD)=' "${ENV_FILE}" > "${ENV_FILE}.tmp" || true
  {
    printf "ARIXA_ADMIN_USERNAME='%s'\n" "${new_user}"
    printf "ARIXA_ADMIN_PASSWORD='%s'\n" "${new_pass}"
  } >> "${ENV_FILE}.tmp"
  mv "${ENV_FILE}.tmp" "${ENV_FILE}"
  chmod 600 "${ENV_FILE}"

  cat > "${CRED_FILE}" <<CRED
ARIXA VPS HOSTING - Admin Credentials
Username: ${new_user}
Password: ${new_pass}
Updated: $(date -u '+%Y-%m-%d %H:%M:%S UTC')
CRED
  chmod 600 "${CRED_FILE}"

  if [[ "${ENV_LABEL}" == "Ubuntu VPS" ]] && systemctl list-unit-files arixa-panel.service >/dev/null 2>&1; then
    systemctl restart arixa-panel 2>/dev/null || true
  fi

  printf "\n%b\n" "${GREEN}Admin credentials updated and saved to ${CRED_FILE} (chmod 600).${RESET}"
  pause_back
}

action_restart_status() {
  echo ""
  printf "%b\n\n" "${CYAN}Restart & Status${RESET}"
  if command -v arixa >/dev/null 2>&1 && [[ "${ENV_LABEL}" == "Ubuntu VPS" ]]; then
    arixa restart || true
    arixa status || true
  elif [[ -f "${INSTALL_DIR}/scripts/start-container.sh" ]]; then
    if [[ -f "${INSTALL_DIR}/.arixa.pid" ]]; then
      kill "$(cat "${INSTALL_DIR}/.arixa.pid")" 2>/dev/null || true
      rm -f "${INSTALL_DIR}/.arixa.pid"
    fi
    nohup bash "${INSTALL_DIR}/scripts/start-container.sh" >> "${INSTALL_DIR}/arixa-install.log" 2>&1 &
    echo $! > "${INSTALL_DIR}/.arixa.pid"
    sleep 2
    if curl -fsS "http://127.0.0.1:3000/api/health" >/dev/null 2>&1; then
      printf "%b\n" "${GREEN}Panel API (127.0.0.1:3000): ONLINE${RESET}"
    else
      printf "%b\n" "${YELLOW}Panel is starting... check ${INSTALL_DIR}/arixa-install.log${RESET}"
    fi
  else
    printf "%b\n" "${YELLOW}No running ARIXA installation detected yet. Run [1] Install first.${RESET}"
  fi
  pause_back
}

action_info() {
  local os_name="Linux"
  if [[ -f /etc/os-release ]]; then
    # shellcheck disable=SC1091
    source /etc/os-release
    os_name="${PRETTY_NAME:-Linux}"
  fi
  local cpu_cores ram_total disk_free kvm_state
  cpu_cores="$(nproc 2>/dev/null || echo 'N/A')"
  ram_total="$(awk '/MemTotal/ {printf "%.1f GB", $2/1024/1024}' /proc/meminfo 2>/dev/null || echo 'N/A')"
  disk_free="$(df -h / 2>/dev/null | awk 'NR==2 {print $4 " free"}' || echo 'N/A')"
  if [[ -e /dev/kvm ]]; then
    kvm_state="${GREEN}Available (/dev/kvm)${RESET}"
  else
    kvm_state="${YELLOW}Not available${RESET}"
  fi

  echo ""
  printf "%b\n" "${SKY}ARIXA PANEL — Information${RESET}"
  printf "%b\n" "${MUTED}----------------------------------------${RESET}"
  printf "%b\n" "${TEXT}Panel     :${RESET} ARIXA VPS HOSTING"
  printf "%b\n" "${TEXT}Developer :${RESET} ${CYAN}ØG CODES${RESET}"
  printf "%b\n" "${TEXT}Mode      :${RESET} ${ENV_LABEL}"
  printf "%b\n" "${TEXT}Port 3000 :${RESET} Private (127.0.0.1 on VPS)"
  printf "%b\n" "${TEXT}Repo      :${RESET} ${REPO_URL}"
  printf "%b\n" "${MUTED}----------------------------------------${RESET}"
  printf "%b\n" "${TEXT}OS        :${RESET} ${os_name}"
  printf "%b\n" "${TEXT}CPU / RAM :${RESET} ${cpu_cores} cores / ${ram_total}"
  printf "%b\n" "${TEXT}Disk      :${RESET} ${disk_free}"
  printf "%b\n" "${TEXT}KVM       :${RESET} ${kvm_state}"
  printf "%b\n" "${MUTED}----------------------------------------${RESET}"
  printf "%b\n" "${MUTED}CLI: arixa manager | status | diagnose | restart | backup | update${RESET}"
  pause_back
}

main() {
  while true; do
    print_banner
    printf "%b\n" "${CYAN}1)${RESET} ${TEXT}Install ARIXA PANEL${RESET}     ${CYAN}4)${RESET} ${TEXT}Restart & Status${RESET}"
    printf "%b\n" "${CYAN}2)${RESET} ${TEXT}Update ARIXA PANEL${RESET}      ${CYAN}5)${RESET} ${TEXT}Information${RESET}"
    printf "%b\n" "${CYAN}3)${RESET} ${TEXT}Create / Reset Admin${RESET}    ${CYAN}6)${RESET} ${TEXT}Exit${RESET}"
    echo ""

    ask_input "${TEXT}Select [1-6]: ${RESET}"
    if [[ "${READ_EOF}" -eq 1 && -z "${PROMPT_REPLY}" ]]; then
      echo ""
      exit 0
    fi

    case "${PROMPT_REPLY}" in
      1) action_install ;;
      2) action_update ;;
      3) action_reset_admin ;;
      4) action_restart_status ;;
      5) action_info ;;
      6|q|Q|exit)
        echo ""
        printf "%b\n\n" "${SKY}Goodbye! ARIXA PANEL by ${CYAN}ØG CODES${RESET}"
        exit 0
        ;;
      "")
        ;;
      *)
        printf "\n%b\n" "${RED}Invalid choice '${PROMPT_REPLY}'. Enter 1 to 6.${RESET}"
        sleep 1
        ;;
    esac
  done
}

main
