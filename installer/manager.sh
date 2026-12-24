#!/usr/bin/env bash
# ARIXA VPS HOSTING - Interactive Universal CLI Manager (VPS + Docker + CodeSandbox)
# Developed by ØG CODES
# Usage: bash <(curl -fsSL https://raw.githubusercontent.com/avinashboy746/Arixa-vps-panel/main/installer/manager.sh)

set -euo pipefail

REPO_RAW_BASE="https://raw.githubusercontent.com/avinashboy746/Arixa-vps-panel/main"
REPO_URL="https://github.com/avinashboy746/Arixa-vps-panel.git"
INSTALL_DIR="/opt/arixa-vps"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd || echo "")"

# ANSI Colors (Dark Blue / Cyan theme)
RESET="\033[0m"
BOLD="\033[1m"
BLUE="\033[38;5;33m"
SKY="\033[38;5;75m"
INDIGO="\033[38;5;99m"
WHITE="\033[38;5;255m"
GRAY="\033[38;5;245m"
GREEN="\033[38;5;48m"
YELLOW="\033[38;5;220m"
RED="\033[38;5;203m"

detect_env() {
  if [[ -n "${CODESANDBOX_SSE:-}${SANDBOX_URL:-}${CODESANDBOX_HOST:-}" ]]; then
    echo "CodeSandbox"
  elif [[ -f /.dockerenv ]] || grep -qaE '(docker|containerd|kubepods)' /proc/1/cgroup 2>/dev/null; then
    echo "Docker Container"
  elif [[ "$(id -u)" -ne 0 || ! -d /run/systemd/system ]]; then
    echo "Sandbox / Non-Root"
  else
    echo "Ubuntu VPS (systemd)"
  fi
}

ENV_LABEL="$(detect_env)"

read_tty() {
  local prompt_text="$1"
  local reply=""
  printf "%b" "${prompt_text}"
  if [[ -r /dev/tty ]]; then
    IFS= read -r reply </dev/tty || true
  else
    IFS= read -r reply || true
  fi
  printf "%s" "${reply}"
}

print_banner() {
  clear 2>/dev/null || true
  printf "%b\n" "${BLUE}${BOLD}"
  cat <<'ART'
    ___    ____  _____  __ ___     ____  ___    _   __________
   /   |  / __ \/  _/ |/ //   |   / __ \/   |  / | / / ____/ /
  / /| | / /_/ // / |   // /| |  / /_/ / /| | /  |/ / __/ / /
 / ___ |/ _, _// / /   |/ ___ | / ____/ ___ |/ /|  / /___/ /___
/_/  |_/_/ |_/___//_/|_/_/  |_|/_/   /_/  |_/_/ |_/_____/_____/
ART
  printf "%b" "${RESET}"
  printf "%b\n" "${INDIGO}  ────────────────────────────────────────────────────────────${RESET}"
  printf "%b\n" "  ${WHITE}${BOLD}ARIXA VPS HOSTING${RESET} ${GRAY}· Universal Panel & Auto-Node Manager${RESET}"
  printf "%b\n" "  ${SKY}Developer:${RESET} ${WHITE}${BOLD}ØG CODES${RESET}  ${GRAY}|${RESET}  ${SKY}Environment:${RESET} ${WHITE}${ENV_LABEL}${RESET}"
  printf "%b\n\n" "${INDIGO}  ────────────────────────────────────────────────────────────${RESET}"
}

run_panel_install() {
  print_banner
  printf "%b\n\n" "  ${SKY}${BOLD}[1] Panel Install (${ENV_LABEL} · Auto Node Agent · Private Port 3000)${RESET}"

  if [[ -n "${SCRIPT_DIR}" && -f "${SCRIPT_DIR}/install.sh" ]]; then
    bash "${SCRIPT_DIR}/install.sh"
  elif [[ -f "${INSTALL_DIR}/installer/install.sh" ]]; then
    bash "${INSTALL_DIR}/installer/install.sh"
  else
    printf "%b\n\n" "  ${GRAY}Downloading universal installer from GitHub...${RESET}"
    bash <(curl -fsSL "${REPO_RAW_BASE}/installer/install.sh")
  fi

  echo ""
  read_tty "  ${GREEN}Done! Press Enter to return to ARIXA Manager...${RESET}" >/dev/null
}

show_information() {
  print_banner
  printf "%b\n\n" "  ${SKY}${BOLD}[2] Panel & Developer Information${RESET}"

  local os_name="Unknown"
  if [[ -f /etc/os-release ]]; then
    # shellcheck disable=SC1091
    source /etc/os-release
    os_name="${PRETTY_NAME:-Unknown}"
  fi
  local cpu_cores
  cpu_cores="$(nproc 2>/dev/null || echo 'N/A')"
  local ram_total
  ram_total="$(awk '/MemTotal/ {printf "%.1f GB", $2/1024/1024}' /proc/meminfo 2>/dev/null || echo 'N/A')"
  local disk_free
  disk_free="$(df -h / 2>/dev/null | awk 'NR==2 {print $4 " free / " $2 " total"}' || echo 'N/A')"
  local kvm_state="${YELLOW}Not detected (sandbox/container ok)${RESET}"
  [[ -e /dev/kvm ]] && kvm_state="${GREEN}Available (/dev/kvm)${RESET}"

  printf "%b\n" "  ${BLUE}┌──────────────────────────────────────────────────────────┐${RESET}"
  printf "%b\n" "  ${BLUE}│${RESET}  ${WHITE}${BOLD}Panel Name   :${RESET} ARIXA VPS HOSTING"
  printf "%b\n" "  ${BLUE}│${RESET}  ${WHITE}${BOLD}Developer    :${RESET} ${SKY}${BOLD}ØG CODES${RESET}"
  printf "%b\n" "  ${BLUE}│${RESET}  ${WHITE}${BOLD}Environment  :${RESET} ${ENV_LABEL}"
  printf "%b\n" "  ${BLUE}│${RESET}  ${WHITE}${BOLD}Port 3000    :${RESET} Private (127.0.0.1 behind Nginx on VPS)"
  printf "%b\n" "  ${BLUE}│${RESET}  ${WHITE}${BOLD}Supported    :${RESET} Ubuntu VPS · Docker · CodeSandbox"
  printf "%b\n" "  ${BLUE}│${RESET}  ${WHITE}${BOLD}Repository   :${RESET} ${REPO_URL}"
  printf "%b\n" "  ${BLUE}├──────────────────────────────────────────────────────────┤${RESET}"
  printf "%b\n" "  ${BLUE}│${RESET}  ${WHITE}${BOLD}Server OS    :${RESET} ${os_name}"
  printf "%b\n" "  ${BLUE}│${RESET}  ${WHITE}${BOLD}CPU Cores    :${RESET} ${cpu_cores}"
  printf "%b\n" "  ${BLUE}│${RESET}  ${WHITE}${BOLD}Memory       :${RESET} ${ram_total}"
  printf "%b\n" "  ${BLUE}│${RESET}  ${WHITE}${BOLD}Disk         :${RESET} ${disk_free}"
  printf "%b\n" "  ${BLUE}│${RESET}  ${WHITE}${BOLD}KVM Support  :${RESET} ${kvm_state}"
  printf "%b\n" "  ${BLUE}├──────────────────────────────────────────────────────────┤${RESET}"
  printf "%b\n" "  ${BLUE}│${RESET}  ${WHITE}${BOLD}CLI Commands :${RESET} arixa manager | status | diagnose"
  printf "%b\n" "  ${BLUE}│${RESET}                 arixa restart | backup | update"
  printf "%b\n" "  ${BLUE}└──────────────────────────────────────────────────────────┘${RESET}"
  echo ""
  read_tty "  ${GRAY}Press Enter to return to ARIXA Manager...${RESET}" >/dev/null
}

main() {
  while true; do
    print_banner
    printf "%b\n" "  ${WHITE}${BOLD}Select an option:${RESET}"
    echo ""
    printf "%b\n" "    ${SKY}${BOLD}[1]${RESET}  ${WHITE}Panel Install${RESET}   ${GRAY}- Auto-detect VPS / Docker / CodeSandbox + Auto Node${RESET}"
    printf "%b\n" "    ${SKY}${BOLD}[2]${RESET}  ${WHITE}Information${RESET}     ${GRAY}- Panel specs, Port 3000 info & Developer (ØG CODES)${RESET}"
    printf "%b\n" "    ${SKY}${BOLD}[3]${RESET}  ${WHITE}Leave${RESET}           ${GRAY}- Exit ARIXA Manager${RESET}"
    echo ""
    printf "%b\n" "${INDIGO}  ────────────────────────────────────────────────────────────${RESET}"
    choice="$(read_tty "  ${SKY}Enter choice [1-3]: ${RESET}")"

    case "${choice}" in
      1)
        run_panel_install
        ;;
      2)
        show_information
        ;;
      3|q|Q|exit)
        echo ""
        printf "%b\n\n" "  ${SKY}Exiting ARIXA Manager. Developed by ${WHITE}${BOLD}ØG CODES${RESET}${SKY}.${RESET}"
        exit 0
        ;;
      *)
        printf "\n  %b\n" "${RED}Invalid option '${choice}'. Please choose 1, 2, or 3.${RESET}"
        sleep 1.2
        ;;
    esac
  done
}

main
