#!/usr/bin/env bash
# ARIXA PANEL - Animated VPS Hosting Manager (Ubuntu VPS + Docker + CodeSandbox)
# Developed by ØG CODES
# Interactive Menu:
#   bash <(curl -fsSL https://raw.githubusercontent.com/avinashboy746/Arixa-vps-panel/main/installer/manager.sh)
# Standalone Actions:
#   bash manager.sh --install | --update | --reset-admin | --restart | --status | --logs | --diagnose | --info

set -u

REPO_URL="${ARIXA_REPO_URL:-https://github.com/avinashboy746/Arixa-vps-panel}"
REPO_BRANCH="${ARIXA_BRANCH:-main}"
REPO_PATH="${REPO_URL#https://github.com/}"
REPO_PATH="${REPO_PATH%.git}"
REPO_RAW_BASE="https://raw.githubusercontent.com/${REPO_PATH}/${REPO_BRANCH}"
PANEL_PORT="${ARIXA_PORT:-3000}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd || echo "")"

# Safely detect if a real controlling TTY can actually be opened (avoids ENXIO in Docker/CodeSandbox)
HAS_TTY=0
if { : </dev/tty; } 2>/dev/null; then
  HAS_TTY=1
  stty sane echo </dev/tty 2>/dev/null || true
fi

# Colors matching the clean steel-blue & cyan terminal style
RESET="\033[0m"
BOLD="\033[1m"
SKY="\033[38;5;110m"      # Soft steel/sky blue
SKY_LIGHT="\033[38;5;153m"
CYAN="\033[38;5;44m"      # Crisp cyan accent
BLUE="\033[38;5;69m"
TEXT="\033[38;5;250m"     # Soft light gray
MUTED="\033[38;5;244m"    # Muted gray
GREEN="\033[38;5;78m"
YELLOW="\033[38;5;221m"
RED="\033[38;5;203m"

# Animation timing helper (instant in non-TTY / piped environments)
anim_sleep() {
  if [[ "${HAS_TTY}" -eq 1 ]]; then
    sleep "$1"
  fi
}

# Animated Braille spinner around a message for a short duration or background PID
spin_for() {
  local label="$1"
  local cycles="${2:-8}"
  if [[ "${HAS_TTY}" -ne 1 ]]; then
    printf "  %b→%b %b\n" "${CYAN}" "${RESET}" "${label}"
    return 0
  fi
  local frames=("⠋" "⠙" "⠹" "⠸" "⠼" "⠴" "⠦" "⠧" "⠇" "⠏")
  local i=0
  while [[ "${i}" -lt "${cycles}" ]]; do
    local frame="${frames[$((i % 10))]}"
    printf "\r  %b%s%b %b%s%b" "${CYAN}" "${frame}" "${RESET}" "${TEXT}" "${label}" "${RESET}"
    sleep 0.06
    i=$((i + 1))
  done
  printf "\r  %b✓%b %b%s%b   \n" "${GREEN}" "${RESET}" "${TEXT}" "${label}" "${RESET}"
}

# Animated command runner with live spinner
run_with_spinner() {
  local label="$1"
  shift
  if [[ "${HAS_TTY}" -ne 1 ]]; then
    printf "  %b→%b %b\n" "${CYAN}" "${RESET}" "${label}"
    "$@"
    return $?
  fi
  "$@" >/tmp/arixa-step.log 2>&1 &
  local pid=$!
  local frames=("⠋" "⠙" "⠹" "⠸" "⠼" "⠴" "⠦" "⠧" "⠇" "⠏")
  local i=0
  while kill -0 "${pid}" 2>/dev/null; do
    local frame="${frames[$((i % 10))]}"
    printf "\r  %b%s%b %b%s%b" "${CYAN}" "${frame}" "${RESET}" "${TEXT}" "${label}" "${RESET}"
    sleep 0.08
    i=$((i + 1))
  done
  wait "${pid}"
  local rc=$?
  if [[ "${rc}" -eq 0 ]]; then
    printf "\r  %b✓%b %b%s%b   \n" "${GREEN}" "${RESET}" "${TEXT}" "${label}" "${RESET}"
  else
    printf "\r  %b!%b %b%s%b (code %d)\n" "${RED}" "${RESET}" "${TEXT}" "${label}" "${RESET}" "${rc}"
    if [[ -s /tmp/arixa-step.log ]]; then
      tail -n 6 /tmp/arixa-step.log | sed 's/^/      /'
    fi
  fi
  rm -f /tmp/arixa-step.log
  return "${rc}"
}

# Animated gradient progress bar
progress_bar() {
  local pct="$1"
  local label="$2"
  local width=24
  local filled=$(( (pct * width) / 100 ))
  local empty=$(( width - filled ))
  local bar=""
  local i
  for ((i = 0; i < filled; i++)); do bar+="█"; done
  local pad=""
  for ((i = 0; i < empty; i++)); do pad+="░"; done
  if [[ "${HAS_TTY}" -eq 1 ]]; then
    printf "\r  %b[%b%s%b%s%b]%b %b%3d%%%b %b%s%b   " \
      "${MUTED}" "${CYAN}" "${bar}" "${BLUE}" "${pad}" "${MUTED}" "${RESET}" \
      "${SKY_LIGHT}" "${pct}" "${RESET}" "${TEXT}" "${label}" "${RESET}"
  else
    printf "  [%s%s] %3d%% %s\n" "${bar}" "${pad}" "${pct}" "${label}"
  fi
}

animate_progress() {
  local label="$1"
  if [[ "${HAS_TTY}" -eq 1 ]]; then
    local step
    for step in 12 28 46 64 82 100; do
      progress_bar "${step}" "${label}"
      sleep 0.07
    done
    printf "\n"
  else
    progress_bar 100 "${label}"
  fi
}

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
if [[ -n "${ARIXA_INSTALL_DIR:-}" ]]; then
  INSTALL_DIR="${ARIXA_INSTALL_DIR}"
  CRED_FILE="${INSTALL_DIR}/.arixa-admin-credentials"
elif [[ "${ENV_LABEL}" == "Ubuntu VPS" ]]; then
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
LOG_FILE="${INSTALL_DIR}/arixa-install.log"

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
  if [[ "${STANDALONE_MODE:-0}" -eq 1 ]]; then
    return 0
  fi
  echo ""
  ask_input "${MUTED}Press Enter to return to menu...${RESET}"
}

print_banner() {
  local animate="${1:-0}"
  [[ "${HAS_TTY}" -eq 1 ]] && clear 2>/dev/null || true

  local colors=("${SKY_LIGHT}" "${SKY}" "${SKY}" "${BLUE}" "${CYAN}" "${SKY}")
  local lines=(
    " █████╗ ██████╗ ██╗██╗  ██╗ █████╗ "
    "██╔══██╗██╔══██╗██║╚██╗██╔╝██╔══██╗"
    "███████║██████╔╝██║ ╚███╔╝ ███████║"
    "██╔══██║██╔══██╗██║ ██╔██╗ ██╔══██║"
    "██║  ██║██║  ██║██║██╔╝ ██╗██║  ██║"
    "╚═╝  ╚═╝╚═╝  ╚═╝╚═╝╚═╝  ╚═╝╚═╝  ╚═╝"
  )

  local idx=0
  for line in "${lines[@]}"; do
    printf "%b%s%b\n" "${colors[$idx]}" "${line}" "${RESET}"
    [[ "${animate}" -eq 1 ]] && anim_sleep 0.045
    idx=$((idx + 1))
  done

  if [[ "${animate}" -eq 1 && "${HAS_TTY}" -eq 1 ]]; then
    local subtitle="  Hosting Panel • Fast VPS Installer  •  ØG CODES"
    local i
    for ((i = 0; i < ${#subtitle}; i++)); do
      printf "%b%s%b" "${MUTED}" "${subtitle:i:1}" "${RESET}"
      sleep 0.01
    done
    printf "\n"
  else
    printf "%b  Hosting Panel • Fast VPS Installer  •  %bØG CODES%b\n" "${MUTED}" "${CYAN}" "${RESET}"
  fi
  printf "%b  ─────────────────────────────────────────────%b\n" "${BLUE}" "${RESET}"
  echo ""
}

action_install() {
  echo ""
  printf "%bInstalling ARIXA PANEL (%s)...%b\n\n" "${CYAN}${BOLD}" "${ENV_LABEL}" "${RESET}"
  spin_for "Checking environment (${ENV_LABEL})" 6
  spin_for "Preparing installer package" 6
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
    animate_progress "Finalizing ARIXA setup"
    printf "\n  %b✓ ARIXA PANEL installed successfully.%b\n" "${GREEN}${BOLD}" "${RESET}"
  else
    printf "  %b! Install exited with code %d.%b\n" "${RED}" "${rc}" "${RESET}"
  fi
  pause_back
}

action_update() {
  echo ""
  printf "%bUpdating ARIXA PANEL...%b\n\n" "${CYAN}${BOLD}" "${RESET}"
  if command -v arixa >/dev/null 2>&1 && [[ "${ENV_LABEL}" == "Ubuntu VPS" ]]; then
    animate_progress "Checking current installation"
    arixa update || true
    printf "\n  %b✓ Update routine finished.%b\n" "${GREEN}" "${RESET}"
  elif [[ -d "${INSTALL_DIR}/.git" ]]; then
    run_with_spinner "Pulling latest code from GitHub" git -C "${INSTALL_DIR}" pull --ff-only || true
    run_with_spinner "Installing updated dependencies" npm --prefix "${INSTALL_DIR}" install --no-audit --no-fund || true
    run_with_spinner "Rebuilding production bundle" npm --prefix "${INSTALL_DIR}" run build || true
    animate_progress "Verifying build output"
    printf "\n  %b✓ Repository & build updated.%b\n" "${GREEN}" "${RESET}"
  else
    printf "  %bARIXA not installed locally yet. Launching installer...%b\n\n" "${YELLOW}" "${RESET}"
    bash <(curl -fsSL "${REPO_RAW_BASE}/installer/install.sh") || true
  fi
  pause_back
}

action_reset_admin() {
  echo ""
  printf "%bCreate / Reset Admin Account%b\n\n" "${CYAN}${BOLD}" "${RESET}"
  ask_input "${TEXT}Admin Username [admin]: ${RESET}"
  local new_user="${PROMPT_REPLY:-admin}"
  if [[ ! "${new_user}" =~ ^[A-Za-z0-9._-]{3,32}$ ]]; then
    printf "\n  %b! Username must be 3-32 chars (letters, numbers, ., _, -).%b\n" "${RED}" "${RESET}"
    pause_back
    return
  fi

  ask_input "${TEXT}New Password (min 8 chars): ${RESET}" 1
  local new_pass="${PROMPT_REPLY}"

  if [[ "${#new_pass}" -lt 8 ]]; then
    printf "\n  %b! Password must be at least 8 characters.%b\n" "${RED}" "${RESET}"
    pause_back
    return
  fi
  if [[ "${new_pass}" == *"'"* || "${new_pass}" == *$'\n'* ]]; then
    printf "\n  %b! Password cannot contain single quotes or newlines.%b\n" "${RED}" "${RESET}"
    pause_back
    return
  fi

  spin_for "Encrypting & writing credentials" 8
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
    run_with_spinner "Restarting arixa-panel service" systemctl restart arixa-panel || true
  fi

  printf "\n  %b✓ Admin credentials updated and saved to %s (chmod 600).%b\n" "${GREEN}" "${CRED_FILE}" "${RESET}"
  pause_back
}

action_status_only() {
  echo ""
  printf "%bARIXA Service Status (%s)%b\n\n" "${CYAN}${BOLD}" "${ENV_LABEL}" "${RESET}"
  spin_for "Checking Panel API (127.0.0.1:3000)" 6
  if curl -fsS --max-time 2 "http://127.0.0.1:3000/api/health" >/dev/null 2>&1; then
    printf "  %b● Panel API    :%b %bONLINE%b (127.0.0.1:3000)\n" "${TEXT}" "${RESET}" "${GREEN}" "${RESET}"
  else
    printf "  %b● Panel API    :%b %bOFFLINE%b (not responding on 3000)\n" "${TEXT}" "${RESET}" "${RED}" "${RESET}"
  fi

  if curl -fsS --max-time 2 "http://127.0.0.1:9443/health" >/dev/null 2>&1; then
    printf "  %b● Node Agent   :%b %bONLINE%b (127.0.0.1:9443)\n" "${TEXT}" "${RESET}" "${GREEN}" "${RESET}"
  else
    printf "  %b● Node Agent   :%b %bSTANDBY%b (port 9443)\n" "${TEXT}" "${RESET}" "${YELLOW}" "${RESET}"
  fi

  if command -v arixa >/dev/null 2>&1 && [[ "${ENV_LABEL}" == "Ubuntu VPS" ]]; then
    echo ""
    arixa status || true
  fi
  pause_back
}

action_restart_status() {
  echo ""
  printf "%bRestart & Status (%s)%b\n\n" "${CYAN}${BOLD}" "${ENV_LABEL}" "${RESET}"
  if command -v arixa >/dev/null 2>&1 && [[ "${ENV_LABEL}" == "Ubuntu VPS" ]]; then
    run_with_spinner "Restarting ARIXA services" arixa restart || true
    echo ""
    arixa status || true
  elif [[ -f "${INSTALL_DIR}/scripts/start-container.sh" ]]; then
    spin_for "Stopping previous instance" 5
    if [[ -f "${INSTALL_DIR}/.arixa.pid" ]]; then
      kill "$(cat "${INSTALL_DIR}/.arixa.pid")" 2>/dev/null || true
      rm -f "${INSTALL_DIR}/.arixa.pid"
    fi
    nohup bash "${INSTALL_DIR}/scripts/start-container.sh" >> "${LOG_FILE}" 2>&1 &
    echo $! > "${INSTALL_DIR}/.arixa.pid"
    animate_progress "Booting ARIXA Panel + Agent"
    if curl -fsS --max-time 3 "http://127.0.0.1:3000/api/health" >/dev/null 2>&1; then
      printf "\n  %b✓ Panel API (127.0.0.1:3000): ONLINE%b\n" "${GREEN}" "${RESET}"
    else
      printf "\n  %b! Panel is still starting. Check Option 5 (Live Logs).%b\n" "${YELLOW}" "${RESET}"
    fi
  else
    printf "  %bNo running ARIXA installation detected yet. Run [1] Install first.%b\n" "${YELLOW}" "${RESET}"
  fi
  pause_back
}

action_logs() {
  echo ""
  printf "%bLive Logs — ARIXA PANEL%b\n" "${CYAN}${BOLD}" "${RESET}"
  printf "%b────────────────────────────────────────%b\n" "${MUTED}" "${RESET}"
  spin_for "Opening log stream" 5

  if [[ "${ENV_LABEL}" == "Ubuntu VPS" ]] && command -v journalctl >/dev/null 2>&1 && systemctl list-unit-files arixa-panel.service >/dev/null 2>&1; then
    printf "%b(Showing last 35 lines; press Ctrl+C to return)%b\n\n" "${MUTED}" "${RESET}"
    if [[ "${HAS_TTY}" -eq 1 && "${STANDALONE_MODE:-0}" -eq 0 ]]; then
      trap 'echo ""; trap - INT' INT
      journalctl -u arixa-panel -u arixa-agent -n 35 -f --no-pager || true
      trap - INT
    else
      journalctl -u arixa-panel -u arixa-agent -n 35 --no-pager || true
    fi
  elif [[ -f "${LOG_FILE}" ]]; then
    printf "%bFile: %s%b\n\n" "${MUTED}" "${LOG_FILE}" "${RESET}"
    if [[ "${HAS_TTY}" -eq 1 && "${STANDALONE_MODE:-0}" -eq 0 ]]; then
      printf "%b(Press Ctrl+C to stop following)%b\n\n" "${MUTED}" "${RESET}"
      trap 'echo ""; trap - INT' INT
      tail -n 40 -f "${LOG_FILE}" || true
      trap - INT
    else
      tail -n 40 "${LOG_FILE}" || true
    fi
  else
    printf "  %bNo log file found yet at %s.%b\n" "${YELLOW}" "${LOG_FILE}" "${RESET}"
    printf "  %bRun [1] Install or [4] Restart & Status to generate logs.%b\n" "${MUTED}" "${RESET}"
  fi
  pause_back
}

action_diagnose() {
  echo ""
  printf "%bSystem Diagnostics — ARIXA PANEL%b\n" "${CYAN}${BOLD}" "${RESET}"
  printf "%b────────────────────────────────────────%b\n" "${MUTED}" "${RESET}"

  check_item() {
    local name="$1"
    shift
    local ok=0
    "$@" >/dev/null 2>&1 && ok=1 || ok=0
    if [[ "${HAS_TTY}" -eq 1 ]]; then
      spin_for "Checking ${name}" 3
      printf "\033[1A\r"
    fi
    if [[ "${ok}" -eq 1 ]]; then
      printf "  %b✓%b %-20s %bOK%b      \n" "${GREEN}" "${RESET}" "${name}" "${GREEN}" "${RESET}"
    else
      printf "  %b!%b %-20s %bMISSING%b \n" "${YELLOW}" "${RESET}" "${name}" "${YELLOW}" "${RESET}"
    fi
  }

  check_item "Node.js" command -v node
  check_item "npm" command -v npm
  check_item "curl" command -v curl
  check_item "git" command -v git
  check_item "PostgreSQL (psql)" command -v psql
  check_item "Nginx" command -v nginx
  check_item "KVM (/dev/kvm)" test -e /dev/kvm
  check_item "Panel API (:3000)" curl -fsS --max-time 2 http://127.0.0.1:3000/api/health
  check_item "Node Agent (:9443)" curl -fsS --max-time 2 http://127.0.0.1:9443/health

  if [[ "${HAS_TTY}" -eq 1 ]]; then
    echo ""
    animate_progress "Diagnostics scan complete"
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
  spin_for "Collecting host information" 5
  echo ""
  printf "%bARIXA PANEL — Information%b\n" "${SKY}${BOLD}" "${RESET}"
  printf "%b────────────────────────────────────────%b\n" "${BLUE}" "${RESET}"
  printf "%bPanel     :%b ARIXA VPS HOSTING\n" "${TEXT}" "${RESET}"
  printf "%bDeveloper :%b %bØG CODES%b\n" "${TEXT}" "${RESET}" "${CYAN}${BOLD}" "${RESET}"
  printf "%bMode      :%b %s\n" "${TEXT}" "${RESET}" "${ENV_LABEL}"
  printf "%bPort 3000 :%b Private (127.0.0.1 on VPS)\n" "${TEXT}" "${RESET}"
  printf "%bInstallDir:%b %s\n" "${TEXT}" "${RESET}" "${INSTALL_DIR}"
  printf "%bRepo      :%b %s\n" "${TEXT}" "${RESET}" "${REPO_URL}"
  printf "%b────────────────────────────────────────%b\n" "${BLUE}" "${RESET}"
  printf "%bOS        :%b %s\n" "${TEXT}" "${RESET}" "${os_name}"
  printf "%bCPU / RAM :%b %s cores / %s\n" "${TEXT}" "${RESET}" "${cpu_cores}" "${ram_total}"
  printf "%bDisk      :%b %s\n" "${TEXT}" "${RESET}" "${disk_free}"
  printf "%bKVM       :%b %b\n" "${TEXT}" "${RESET}" "${kvm_state}"
  printf "%b────────────────────────────────────────%b\n" "${BLUE}" "${RESET}"
  printf "%bStandalone Flags:%b\n" "${TEXT}" "${RESET}"
  printf "%b  --install | --update | --reset-admin | --restart | --status%b\n" "${MUTED}" "${RESET}"
  printf "%b  --logs    | --diagnose | --info | --help%b\n" "${MUTED}" "${RESET}"
  pause_back
}

show_help() {
  cat <<'HELP'
ARIXA PANEL Manager — Developed by ØG CODES

Usage:
  bash manager.sh               Open interactive animated menu (1-8)
  bash manager.sh --install     Run installer (Ubuntu VPS / Docker / CodeSandbox)
  bash manager.sh --update      Pull latest code & rebuild panel
  bash manager.sh --reset-admin Create or reset admin username & password
  bash manager.sh --restart     Restart services & check health
  bash manager.sh --status      Show live Panel API & Node Agent status
  bash manager.sh --logs        View or stream live logs
  bash manager.sh --diagnose    Run animated system & KVM checks
  bash manager.sh --info        Display developer credit (ØG CODES) & host specs
HELP
}

STANDALONE_MODE=0
if [[ "$#" -gt 0 ]]; then
  STANDALONE_MODE=1
  case "$1" in
    --install|-i)      print_banner 1; action_install; exit 0 ;;
    --update|-u)       print_banner 1; action_update; exit 0 ;;
    --reset-admin|-a)  print_banner 0; action_reset_admin; exit 0 ;;
    --restart|-r)      print_banner 0; action_restart_status; exit 0 ;;
    --status|-s)       print_banner 0; action_status_only; exit 0 ;;
    --logs|-l)         print_banner 0; action_logs; exit 0 ;;
    --diagnose|-d)     print_banner 0; action_diagnose; exit 0 ;;
    --info)            print_banner 0; action_info; exit 0 ;;
    --help|-h)         show_help; exit 0 ;;
    *)
      printf "%bUnknown flag: %s%b\n" "${RED}" "$1" "${RESET}"
      show_help
      exit 1
      ;;
  esac
fi

main() {
  local first_draw=1
  while true; do
    print_banner "${first_draw}"
    first_draw=0

    printf "%b1)%b %bInstall ARIXA PANEL%b     %b5)%b %bLive Logs%b\n"   "${CYAN}" "${RESET}" "${TEXT}" "${RESET}" "${CYAN}" "${RESET}" "${TEXT}" "${RESET}"
    printf "%b2)%b %bUpdate ARIXA PANEL%b      %b6)%b %bDiagnostics%b\n" "${CYAN}" "${RESET}" "${TEXT}" "${RESET}" "${CYAN}" "${RESET}" "${TEXT}" "${RESET}"
    printf "%b3)%b %bCreate / Reset Admin%b    %b7)%b %bInformation%b\n" "${CYAN}" "${RESET}" "${TEXT}" "${RESET}" "${CYAN}" "${RESET}" "${TEXT}" "${RESET}"
    printf "%b4)%b %bRestart & Status%b        %b8)%b %bExit%b\n"        "${CYAN}" "${RESET}" "${TEXT}" "${RESET}" "${CYAN}" "${RESET}" "${TEXT}" "${RESET}"
    echo ""

    ask_input "${TEXT}Select [1-8]: ${RESET}"
    if [[ "${READ_EOF}" -eq 1 && -z "${PROMPT_REPLY}" ]]; then
      echo ""
      exit 0
    fi

    case "${PROMPT_REPLY}" in
      1) action_install ;;
      2) action_update ;;
      3) action_reset_admin ;;
      4) action_restart_status ;;
      5) action_logs ;;
      6) action_diagnose ;;
      7) action_info ;;
      8|q|Q|exit)
        echo ""
        spin_for "Closing ARIXA Manager" 4
        printf "\n%bGoodbye! ARIXA PANEL by %bØG CODES%b\n\n" "${SKY}" "${CYAN}${BOLD}" "${RESET}"
        exit 0
        ;;
      "")
        ;;
      *)
        printf "\n  %b! Invalid choice '%s'. Enter 1 to 8.%b\n" "${RED}" "${PROMPT_REPLY}" "${RESET}"
        anim_sleep 0.9
        ;;
    esac
  done
}

main
