export interface User {
  id: string;
  username: string;
  email: string;
  name: string;
  role: 'admin' | 'customer';
  company?: string;
  sshPublicKey?: string;
  status: 'active' | 'suspended';
  createdAt: string;
  lastLoginAt?: string;
}

export interface NodeCapacity {
  totalRamMb: number;
  hostReservedRamMb: number;
  panelReservedRamMb: number;
  reservedRamMb: number;
  allocatedRamMb: number;
  availableRamMb: number;
  totalCpuCores: number;
  allocatedCpuCores: number;
  availableCpuCores: number;
  totalDiskGb: number;
  allocatedDiskGb: number;
  availableDiskGb: number;
  canDeploy4Gb: boolean;
  canDeploy8Gb: boolean;
  canDeploy16Gb: boolean;
}

export interface NodeItem {
  id: string;
  name: string;
  hostname: string;
  ipAddress: string;
  location: string;
  status: 'online' | 'degraded' | 'offline';
  hypervisor: string;
  ubuntuVersion: string;
  kernelVersion: string;
  kvmEnabled: boolean;
  nestedVirt: boolean;
  cpuModel: string;
  totalCpuCores: number;
  cpuUsagePercent: number;
  totalRamMb: number;
  hostReservedRamMb: number;
  panelReservedRamMb: number;
  totalDiskGb: number;
  usedDiskGb: number;
  networkBridge: string;
  libvirtPool: string;
  agentPort: number;
  agentVersion: string;
  lastHeartbeatAt: string;
  capacity?: NodeCapacity;
}

export interface PlanItem {
  id: string;
  name: string;
  slug: string;
  ramMb: number;
  cpuCores: number;
  diskGb: number;
  bandwidthTb: number;
  monthlyPriceUsd: number;
  description: string;
  active: boolean;
}

export interface IpItem {
  id: string;
  address: string;
  subnet: string;
  gateway: string;
  nodeId: string;
  assignedVpsId: string | null;
  status: 'available' | 'assigned' | 'reserved';
}

export interface VpsItem {
  id: string;
  hostname: string;
  customerId: string;
  nodeId: string;
  planId: string;
  ramMb: number;
  cpuCores: number;
  diskGb: number;
  osTemplate: string;
  ipAddress: string;
  sshPort: number;
  networkBridge: string;
  status: 'running' | 'stopped' | 'suspended' | 'provisioning' | 'error';
  cpuUsagePercent: number;
  ramUsagePercent: number;
  diskUsagePercent: number;
  uptimeHours: number;
  libvirtDomain: string;
  cloudInitStatus: 'completed' | 'pending' | 'failed';
  rootUser: string;
  createdAt: string;
  expiresAt: string;
  lastActionAt: string;
}

export interface OrderItem {
  id: string;
  orderNumber: string;
  customerId: string;
  planId: string;
  vpsId: string | null;
  amountUsd: number;
  billingCycle: 'monthly' | 'quarterly' | 'annual';
  status: 'paid' | 'pending' | 'cancelled' | 'refunded';
  createdAt: string;
}

export interface PaymentItem {
  id: string;
  orderId: string;
  customerId: string;
  amountUsd: number;
  method: string;
  reference: string;
  status: 'succeeded' | 'pending' | 'refunded';
  paidAt: string;
}

export interface TicketMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'admin' | 'customer';
  body: string;
  createdAt: string;
}

export interface TicketItem {
  id: string;
  ticketNumber: string;
  customerId: string;
  subject: string;
  category: 'billing' | 'technical' | 'network' | 'reinstall';
  priority: 'low' | 'normal' | 'high';
  status: 'open' | 'answered' | 'closed';
  createdAt: string;
  updatedAt: string;
  messages: TicketMessage[];
}

export interface BrandingSettings {
  brandTitle: string;
  brandSubtitle: string;
  customLogoUrl: string;
  bannerImageUrl: string;
  bannerTitle: string;
  bannerSubtitle: string;
  bannerOverlayOpacity: number;
  panelBgImageUrl: string;
  panelBgOpacity: number;
  accentTheme: 'sapphire' | 'emerald' | 'amethyst' | 'obsidian' | 'cyan';
  showBannerOnDashboard: boolean;
  showBannerOnCustomer: boolean;
}

export interface InstallerConfig {
  repoUrl: string;
  branch: string;
  installDir: string;
  panelPort: number;
  publicDomain: string;
  targetMode: 'auto' | 'vps' | 'docker' | 'codesandbox';
}

export interface DiscordPublicSettings {
  enabled: boolean;
  clientId: string;
  guildId: string;
  botStatusLabel: string;
  notifyOnVpsAction: boolean;
  notifyOnLogin: boolean;
  hasBotToken: boolean;
  botTokenMask: string;
  hasClientSecret: boolean;
  clientSecretMask: string;
  hasWebhookUrl: boolean;
  webhookMask: string;
  redirectUri: string;
  envOverrides: {
    clientId: boolean;
    clientSecret: boolean;
    botToken: boolean;
    webhookUrl: boolean;
  };
}

export interface SystemSettings {
  panelName: string;
  panelDomain: string;
  supportEmail: string;
  defaultSshPort: number;
  hostReservedRamMb: number;
  panelReservedRamMb: number;
  allowCustomerRegistration: boolean;
  maintenanceMode: boolean;
  backupRetentionDays: number;
  backupSchedule: string;
  sslEnabled: boolean;
  firewallEnabled: boolean;
  nodeAgentEndpoint: string;
  branding: BrandingSettings;
  installerConfig: InstallerConfig;
}

export interface ActivityLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: 'admin' | 'customer' | 'system';
  action: string;
  target: string;
  detail: string;
  createdAt: string;
}

export interface ErrorEvent {
  id: string;
  code: string;
  severity: 'critical' | 'error' | 'warning';
  source: string;
  message: string;
  detail: string;
  resolved: boolean;
  createdAt: string;
  resolvedAt?: string;
}

export interface ErrorCatalogEntry {
  code: string;
  title: string;
  severity: 'critical' | 'error' | 'warning';
  userMessage: string;
  remediation: string;
  cliCommand: string;
}

export interface TelemetryPoint {
  time: string;
  cpu: number;
  ram: number;
  diskIo: number;
  netMbps: number;
}

export interface AdminOverviewData {
  metrics: {
    totalCustomers: number;
    totalVps: number;
    activeVps: number;
    offlineVps: number;
    suspendedVps: number;
    cpuUsagePercent: number;
    ramUsagePercent: number;
    diskUsagePercent: number;
    totalRevenueUsd: number;
    openTickets: number;
    unresolvedErrors: number;
  };
  capacity: NodeCapacity | null;
  nodes: NodeItem[];
  plans: PlanItem[];
  customers: User[];
  vps: VpsItem[];
  ips: IpItem[];
  orders: OrderItem[];
  payments: PaymentItem[];
  tickets: TicketItem[];
  settings: SystemSettings;
  activityLogs: ActivityLog[];
  errorEvents: ErrorEvent[];
  errorCatalog: ErrorCatalogEntry[];
  telemetry: TelemetryPoint[];
  osTemplates: string[];
  storeMode: 'postgres' | 'file-store';
}

export interface CustomerPortalData {
  customer: User | null;
  vps: VpsItem[];
  plans: PlanItem[];
  orders: OrderItem[];
  payments: PaymentItem[];
  tickets: TicketItem[];
  osTemplates: string[];
  telemetry: TelemetryPoint[];
  settings: {
    panelName: string;
    supportEmail: string;
    defaultSshPort: number;
    branding: BrandingSettings;
  };
}

export interface DiagnosticReport {
  checkedAt: string;
  overall: 'ready' | 'degraded' | 'attention';
  mode: 'libvirt-live' | 'integrated-sandbox';
  checks: Array<{
    id: string;
    label: string;
    status: 'pass' | 'warn' | 'fail';
    detail: string;
    code?: string;
  }>;
  system: {
    platform: string;
    arch: string;
    cpuModel: string;
    cpuCores: number;
    totalMemMb: number;
    freeMemMb: number;
    uptimeHours: number;
    kvmDevicePresent: boolean;
    nestedVirt: string;
  };
}
