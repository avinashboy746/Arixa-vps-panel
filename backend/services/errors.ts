export type ArixaErrorCode =
  | 'KVM_UNAVAILABLE'
  | 'NESTED_VIRT_DISABLED'
  | 'INSUFFICIENT_RAM'
  | 'INSUFFICIENT_DISK'
  | 'DATABASE_CONNECTION_FAILED'
  | 'NODE_AGENT_DISCONNECTED'
  | 'VPS_CREATION_FAILED'
  | 'IP_CONFLICT'
  | 'NETWORK_CONFIG_ERROR'
  | 'CLOUD_INIT_FAILED'
  | 'NGINX_CONFIG_FAILED'
  | 'SSL_CERT_FAILED'
  | 'INSTALL_INTERRUPTED'
  | 'PORT_ALREADY_IN_USE';

export interface ErrorCatalogEntry {
  code: ArixaErrorCode;
  title: string;
  severity: 'critical' | 'warning' | 'error';
  userMessage: string;
  remediation: string;
  cliCommand: string;
}

export const ERROR_CATALOG: Record<ArixaErrorCode, ErrorCatalogEntry> = {
  KVM_UNAVAILABLE: {
    code: 'KVM_UNAVAILABLE',
    title: 'KVM Hardware Acceleration Unavailable',
    severity: 'critical',
    userMessage: 'The host CPU does not expose /dev/kvm or hardware virtualization is disabled in firmware.',
    remediation: 'Enable Intel VT-x or AMD-V in BIOS/UEFI, or request nested virtualization from your upstream provider.',
    cliCommand: 'arixa diagnose --check=kvm',
  },
  NESTED_VIRT_DISABLED: {
    code: 'NESTED_VIRT_DISABLED',
    title: 'Nested Virtualization Disabled',
    severity: 'warning',
    userMessage: 'This server runs inside a hypervisor with nested KVM virtualization turned off.',
    remediation: 'Load kvm_intel or kvm_amd with nested=1 on the parent host and verify with /sys/module/kvm_*/parameters/nested.',
    cliCommand: 'arixa diagnose --check=nested',
  },
  INSUFFICIENT_RAM: {
    code: 'INSUFFICIENT_RAM',
    title: 'Insufficient Allocatable RAM',
    severity: 'error',
    userMessage: 'Available host memory after subtracting Host Reserved and Panel Reserved RAM cannot satisfy this VPS plan.',
    remediation: 'Choose a smaller plan, stop or delete idle instances, or add physical memory to the node.',
    cliCommand: 'arixa status --resources',
  },
  INSUFFICIENT_DISK: {
    code: 'INSUFFICIENT_DISK',
    title: 'Insufficient Storage Pool Capacity',
    severity: 'error',
    userMessage: 'The libvirt storage pool does not have enough unallocated disk space for the requested image.',
    remediation: 'Reclaim unused QCOW2 volumes, prune old backups, or expand the host volume group.',
    cliCommand: 'arixa diagnose --check=storage',
  },
  DATABASE_CONNECTION_FAILED: {
    code: 'DATABASE_CONNECTION_FAILED',
    title: 'PostgreSQL Connection Failure',
    severity: 'critical',
    userMessage: 'The panel backend could not establish a connection to the integrated PostgreSQL database.',
    remediation: 'Check postgresql.service health, verify PGHOST/PGUSER/PGPASSWORD in .env, and inspect pg_hba.conf.',
    cliCommand: 'arixa restart --service=postgresql',
  },
  NODE_AGENT_DISCONNECTED: {
    code: 'NODE_AGENT_DISCONNECTED',
    title: 'Node Agent Disconnected',
    severity: 'critical',
    userMessage: 'No recent heartbeat received from the integrated Node Agent daemon on this Ubuntu host.',
    remediation: 'Restart arixa-agent.service and confirm NODE_AGENT_SECRET matches across panel and agent configs.',
    cliCommand: 'arixa restart --service=arixa-agent',
  },
  VPS_CREATION_FAILED: {
    code: 'VPS_CREATION_FAILED',
    title: 'Virtual Machine Provisioning Failed',
    severity: 'error',
    userMessage: 'libvirt did not confirm domain startup after defining the VM XML and disk volume.',
    remediation: 'Inspect /var/log/libvirt/qemu/ logs, verify base cloud image integrity, and re-run provisioning.',
    cliCommand: 'arixa diagnose --check=libvirt',
  },
  IP_CONFLICT: {
    code: 'IP_CONFLICT',
    title: 'IPv4 Address Conflict',
    severity: 'error',
    userMessage: 'The selected IPv4 address is already assigned to another virtual machine or gateway reservation.',
    remediation: 'Pick an unassigned address from the IP Pool or add a fresh routed subnet.',
    cliCommand: 'arixa status --network',
  },
  NETWORK_CONFIG_ERROR: {
    code: 'NETWORK_CONFIG_ERROR',
    title: 'Bridge Network Configuration Error',
    severity: 'error',
    userMessage: 'The virtual bridge interface (arixa-br0) is missing or forwarding rules could not be applied.',
    remediation: 'Validate Netplan/iptables bridge setup and ensure IPv4 forwarding is enabled via sysctl.',
    cliCommand: 'arixa diagnose --check=network',
  },
  CLOUD_INIT_FAILED: {
    code: 'CLOUD_INIT_FAILED',
    title: 'Cloud-Init Seed Generation Failed',
    severity: 'error',
    userMessage: 'Failed to generate the NoCloud seed ISO containing hostname, SSH keys, and network configuration.',
    remediation: 'Verify cloud-image-utils (cloud-localds) or xorriso is installed and writable temp space exists.',
    cliCommand: 'arixa diagnose --check=cloud-init',
  },
  NGINX_CONFIG_FAILED: {
    code: 'NGINX_CONFIG_FAILED',
    title: 'Nginx Configuration Validation Failed',
    severity: 'error',
    userMessage: 'nginx -t reported a syntax or upstream conflict before reloading the reverse proxy.',
    remediation: 'Run nginx -t to locate the offending directive; the installer automatically restores the previous config.',
    cliCommand: 'arixa restart --service=nginx',
  },
  SSL_CERT_FAILED: {
    code: 'SSL_CERT_FAILED',
    title: 'TLS Certificate Issuance Failed',
    severity: 'warning',
    userMessage: 'Let’s Encrypt or Certbot could not verify domain ownership for automated HTTPS.',
    remediation: 'Confirm DNS A record points to this server IP and port 80 is reachable through UFW.',
    cliCommand: 'arixa diagnose --check=ssl',
  },
  INSTALL_INTERRUPTED: {
    code: 'INSTALL_INTERRUPTED',
    title: 'Installer Interrupted',
    severity: 'warning',
    userMessage: 'A previous run of installer/install.sh stopped before all 19 setup steps completed.',
    remediation: 'Re-run the single-command installer; it is idempotent and preserves existing data.',
    cliCommand: 'arixa diagnose',
  },
  PORT_ALREADY_IN_USE: {
    code: 'PORT_ALREADY_IN_USE',
    title: 'Network Port Already In Use',
    severity: 'error',
    userMessage: 'Another process is bound to the configured panel port (3000), agent port (9443), or HTTP/HTTPS port.',
    remediation: 'Identify the listener with ss -tulpn and reassign PORT in .env or stop the conflicting service.',
    cliCommand: 'arixa diagnose --check=ports',
  },
};

export class ArixaDomainError extends Error {
  public readonly code: ArixaErrorCode;
  public readonly httpStatus: number;
  public readonly detail: string;

  constructor(code: ArixaErrorCode, detail?: string, httpStatus = 400) {
    const entry = ERROR_CATALOG[code];
    super(detail || entry.userMessage);
    this.name = 'ArixaDomainError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail || entry.userMessage;
  }
}
