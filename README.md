# ARIXA VPS HOSTING — All-in-One Control Panel

A single integrated project uniting the **Admin Panel**, **Customer Panel**, **Express API Backend**, **PostgreSQL Schema & Backups**, **Node Agent**, **KVM/QEMU/libvirt Virtualization Templates**, **Nginx Reverse Proxy**, **CLI Tools**, and a **Single-Command Ubuntu Installer**.

## Project Layout

```text
arixa-vps/
├── src/                    # Integrated React + Tailwind CSS Admin & Customer UI
│   ├── admin/              # Admin Dashboard modules
│   ├── customer/           # Customer Portal modules
│   └── components/         # Shared glass UI components
├── backend/                # Express API, Auth, Store, Error Catalog & Packager
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── routes/
│   └── services/
├── node-agent/             # HMAC-authenticated single-node KVM/libvirt agent
├── database/               # PostgreSQL schema, migrate.sh, backup.sh
├── virtualization/         # libvirt domain XML & Cloud-init YAML templates
├── installer/              # Single-command idempotent Ubuntu installer
├── nginx/                  # Production reverse proxy config
├── scripts/                # `arixa` CLI & systemd unit files
├── server.ts               # Unified Express + Vite/static entry point
├── .env.example
└── package.json
```

## Single-Command Ubuntu Installation

Upload or host the downloaded `arixa-vps-panel.zip` package, extract it on a fresh Ubuntu 22.04 or 24.04 LTS server, and run:

```bash
sudo bash installer/install.sh
```

Launch the interactive **ARIXA Manager Menu** (`1) Panel Install`, `2) Information` with developer **ØG CODES**, `3) Leave`):

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/avinashboy746/Arixa-vps-panel/main/installer/manager.sh)
```

Or run the unattended single-command installer directly (auto-installs Panel, PostgreSQL, Nginx, KVM/QEMU/libvirt, and the HMAC-linked Node Agent):

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/avinashboy746/Arixa-vps-panel/main/installer/install.sh)
```

The installer executes 19 automated, idempotent steps: OS detection, CPU virtualization & KVM checks, RAM/disk verification, Node.js, PostgreSQL, KVM/QEMU/libvirt setup, database migration, frontend build, systemd service registration, Nginx validation & reload, UFW firewall configuration, and secure random admin password generation saved to `/root/.arixa-admin-credentials` (`chmod 600`).

## CLI Commands

| Command | Purpose |
| :--- | :--- |
| `arixa diagnose` | Inspect OS, CPU VT-x/AMD-V, `/dev/kvm`, memory, disk, services, Nginx, and ports |
| `arixa status` | Show live systemd service status (`--resources` for RAM/disk readout) |
| `arixa restart` | Validate Nginx config and safely restart ARIXA services |
| `arixa backup` | Run compressed PostgreSQL dump & config snapshot with retention pruning |
| `arixa update` | Back up DB, update code, rebuild frontend, migrate schema, and reload services |

## Security Safeguards

- **Zero hardcoded production credentials**: On first run in preview, claim your admin password via the inline setup screen (`scrypt` salted hash). On Ubuntu VPS installs, the installer generates a unique random password saved with `chmod 600`.
- **In-memory session tokens**: HMAC-signed `Authorization: Bearer` tokens are held in memory (never `localStorage`).
- **Parameterized virtualization calls**: `node-agent/libvirt-commands.ts` uses `execFile` with strict identifier regex checks (no shell interpolation).
- **Safe resource allocation**: VPS provisioning enforces `Total Physical RAM - Host Reserved - Panel Reserved - Allocated RAM` plus CPU, disk, and IPv4 conflict checks before creation.
- **Path traversal confinement**: Package preview API confines file reads to explicitly allowlisted project directories.
