import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { env } from '../config/env.ts';
import type { ArixaErrorCode } from './errors.ts';

export type VpsStatus = 'running' | 'stopped' | 'suspended' | 'provisioning' | 'error';

export interface UserRecord {
  id: string;
  username: string;
  email: string;
  name: string;
  role: 'admin' | 'customer';
  passwordHash: string;
  company?: string;
  sshPublicKey?: string;
  status: 'active' | 'suspended';
  createdAt: string;
  lastLoginAt?: string;
}

export interface NodeRecord {
  id: string;
  name: string;
  hostname: string;
  ipAddress: string;
  location: string;
  status: 'online' | 'degraded' | 'offline';
  hypervisor: 'kvm-qemu-libvirt';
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
}

export interface PlanRecord {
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

export interface IpRecord {
  id: string;
  address: string;
  subnet: string;
  gateway: string;
  nodeId: string;
  assignedVpsId: string | null;
  status: 'available' | 'assigned' | 'reserved';
}

export interface VpsRecord {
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
  status: VpsStatus;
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

export interface OrderRecord {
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

export interface PaymentRecord {
  id: string;
  orderId: string;
  customerId: string;
  amountUsd: number;
  method: 'bank_transfer' | 'card' | 'upi' | 'credit';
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

export interface TicketRecord {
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
  envOverrides: {
    clientId: boolean;
    clientSecret: boolean;
    botToken: boolean;
    webhookUrl: boolean;
  };
}

export interface DiscordSecretRecord {
  enabled: boolean;
  clientId: string;
  clientSecret: string;
  botToken: string;
  guildId: string;
  webhookUrl: string;
  botStatusLabel: string;
  notifyOnVpsAction: boolean;
  notifyOnLogin: boolean;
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

export const DEFAULT_BRANDING: BrandingSettings = {
  brandTitle: 'ARIXA',
  brandSubtitle: 'Cloud VPS & Game Hosting',
  customLogoUrl: '',
  bannerImageUrl: '/src/assets/images/arixa_datacenter_hero_1798127901726.jpg',
  bannerTitle: 'ARIXA Control Center',
  bannerSubtitle: 'Lavish single-node KVM hypervisor, instant server controls, Discord bot integration, and automated Node Agent.',
  bannerOverlayOpacity: 54,
  panelBgImageUrl: '',
  panelBgOpacity: 16,
  accentTheme: 'emerald',
  showBannerOnDashboard: true,
  showBannerOnCustomer: true,
};

export const DEFAULT_INSTALLER_CONFIG: InstallerConfig = {
  repoUrl: 'https://github.com/avinashboy746/Arixa-vps-panel',
  branch: 'main',
  installDir: '/opt/arixa-vps',
  panelPort: 3000,
  publicDomain: '',
  targetMode: 'auto',
};

export const DEFAULT_DISCORD_SECRETS: DiscordSecretRecord = {
  enabled: false,
  clientId: '',
  clientSecret: '',
  botToken: '',
  guildId: '',
  webhookUrl: '',
  botStatusLabel: 'ARIXA Hosting',
  notifyOnVpsAction: true,
  notifyOnLogin: false,
};

export interface ActivityLogRecord {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: 'admin' | 'customer' | 'system';
  action: string;
  target: string;
  detail: string;
  createdAt: string;
}

export interface ErrorEventRecord {
  id: string;
  code: ArixaErrorCode;
  severity: 'critical' | 'error' | 'warning';
  source: string;
  message: string;
  detail: string;
  resolved: boolean;
  createdAt: string;
  resolvedAt?: string;
}

export interface TelemetryPoint {
  time: string;
  cpu: number;
  ram: number;
  diskIo: number;
  netMbps: number;
}

export interface StoreState {
  version: number;
  users: UserRecord[];
  nodes: NodeRecord[];
  plans: PlanRecord[];
  ips: IpRecord[];
  vps: VpsRecord[];
  orders: OrderRecord[];
  payments: PaymentRecord[];
  tickets: TicketRecord[];
  settings: SystemSettings;
  discordSecrets: DiscordSecretRecord;
  activityLogs: ActivityLogRecord[];
  errorEvents: ErrorEventRecord[];
  telemetry: TelemetryPoint[];
}

export const OS_TEMPLATES = [
  'Ubuntu 24.04 LTS (Noble)',
  'Ubuntu 22.04 LTS (Jammy)',
  'Debian 12 (Bookworm)',
  'AlmaLinux 9.4',
  'Rocky Linux 9.4',
];

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'arixa-store.json');

let pgPool: Pool | null = null;
if (env.isPostgresConfigured()) {
  pgPool = new Pool({
    host: env.pg.host,
    port: env.pg.port,
    database: env.pg.database,
    user: env.pg.user,
    password: env.pg.password,
    max: 10,
  });
}

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86400 * 1000).toISOString();
}

function isoDaysFromNow(days: number): string {
  return new Date(Date.now() + days * 86400 * 1000).toISOString();
}

function createInitialState(): StoreState {
  const now = new Date().toISOString();
  const nodeId = 'node_primary_01';

  const ips: IpRecord[] = [
    { id: 'ip_1', address: '185.204.42.11', subnet: '185.204.42.0/24', gateway: '185.204.42.1', nodeId, assignedVpsId: 'vps_1', status: 'assigned' },
    { id: 'ip_2', address: '185.204.42.12', subnet: '185.204.42.0/24', gateway: '185.204.42.1', nodeId, assignedVpsId: 'vps_2', status: 'assigned' },
    { id: 'ip_3', address: '185.204.42.13', subnet: '185.204.42.0/24', gateway: '185.204.42.1', nodeId, assignedVpsId: 'vps_3', status: 'assigned' },
    { id: 'ip_4', address: '185.204.42.14', subnet: '185.204.42.0/24', gateway: '185.204.42.1', nodeId, assignedVpsId: 'vps_4', status: 'assigned' },
    { id: 'ip_5', address: '185.204.42.15', subnet: '185.204.42.0/24', gateway: '185.204.42.1', nodeId, assignedVpsId: 'vps_5', status: 'assigned' },
    { id: 'ip_6', address: '185.204.42.16', subnet: '185.204.42.0/24', gateway: '185.204.42.1', nodeId, assignedVpsId: null, status: 'available' },
    { id: 'ip_7', address: '185.204.42.17', subnet: '185.204.42.0/24', gateway: '185.204.42.1', nodeId, assignedVpsId: null, status: 'available' },
    { id: 'ip_8', address: '185.204.42.18', subnet: '185.204.42.0/24', gateway: '185.204.42.1', nodeId, assignedVpsId: null, status: 'available' },
    { id: 'ip_9', address: '185.204.42.19', subnet: '185.204.42.0/24', gateway: '185.204.42.1', nodeId, assignedVpsId: null, status: 'available' },
    { id: 'ip_10', address: '185.204.42.20', subnet: '185.204.42.0/24', gateway: '185.204.42.1', nodeId, assignedVpsId: null, status: 'reserved' },
  ];

  const telemetry: TelemetryPoint[] = [
    { time: '00:00', cpu: 28, ram: 56, diskIo: 18, netMbps: 142 },
    { time: '02:00', cpu: 24, ram: 55, diskIo: 14, netMbps: 118 },
    { time: '04:00', cpu: 22, ram: 55, diskIo: 12, netMbps: 95 },
    { time: '06:00', cpu: 31, ram: 57, diskIo: 23, netMbps: 184 },
    { time: '08:00', cpu: 44, ram: 59, diskIo: 37, netMbps: 268 },
    { time: '10:00', cpu: 52, ram: 61, diskIo: 42, netMbps: 312 },
    { time: '12:00', cpu: 49, ram: 61, diskIo: 39, netMbps: 294 },
    { time: '14:00', cpu: 58, ram: 62, diskIo: 46, netMbps: 356 },
    { time: '16:00', cpu: 53, ram: 62, diskIo: 41, netMbps: 328 },
    { time: '18:00', cpu: 46, ram: 60, diskIo: 34, netMbps: 271 },
    { time: '20:00', cpu: 41, ram: 59, diskIo: 29, netMbps: 234 },
    { time: '22:00', cpu: 36, ram: 58, diskIo: 24, netMbps: 196 },
  ];

  return {
    version: 1,
    users: [
      {
        id: 'usr_admin',
        username: env.adminUsername,
        email: 'admin@arixa-panel.local',
        name: 'System Administrator',
        role: 'admin',
        passwordHash: '', // Claimed via first-run setup form or ARIXA_ADMIN_PASSWORD env var
        company: 'ARIXA Hosting',
        status: 'active',
        createdAt: isoDaysAgo(90),
      },
      {
        id: 'usr_c1',
        username: 'rohan.verma',
        email: 'rohan@cloudmint.in',
        name: 'Rohan Verma',
        role: 'customer',
        passwordHash: '',
        company: 'CloudMint Labs',
        status: 'active',
        createdAt: isoDaysAgo(46),
        lastLoginAt: isoDaysAgo(1),
      },
      {
        id: 'usr_c2',
        username: 'ananya.kapoor',
        email: 'ananya@kinetixapps.io',
        name: 'Ananya Kapoor',
        role: 'customer',
        passwordHash: '',
        company: 'Kinetix Apps',
        status: 'active',
        createdAt: isoDaysAgo(32),
        lastLoginAt: isoDaysAgo(2),
      },
      {
        id: 'usr_c3',
        username: 'marcus.lind',
        email: 'marcus@nordicstack.dev',
        name: 'Marcus Lind',
        role: 'customer',
        passwordHash: '',
        company: 'NordicStack GmbH',
        status: 'active',
        createdAt: isoDaysAgo(21),
        lastLoginAt: isoDaysAgo(4),
      },
      {
        id: 'usr_c4',
        username: 'priya.nair',
        email: 'priya@finpulse.co',
        name: 'Priya Nair',
        role: 'customer',
        passwordHash: '',
        company: 'FinPulse Analytics',
        status: 'suspended',
        createdAt: isoDaysAgo(64),
        lastLoginAt: isoDaysAgo(18),
      },
    ],
    nodes: [
      {
        id: nodeId,
        name: 'ax-lon-01',
        hostname: 'ax-lon-01.arixa-host.internal',
        ipAddress: '185.204.42.10',
        location: 'London, UK · Primary Single-Node Host',
        status: 'online',
        hypervisor: 'kvm-qemu-libvirt',
        ubuntuVersion: 'Ubuntu 24.04.1 LTS',
        kernelVersion: '6.8.0-49-generic',
        kvmEnabled: true,
        nestedVirt: true,
        cpuModel: 'AMD EPYC 7543P 32-Core',
        totalCpuCores: 32,
        cpuUsagePercent: 41,
        totalRamMb: 65536,
        hostReservedRamMb: env.hostReservedRamMb,
        panelReservedRamMb: env.panelReservedRamMb,
        totalDiskGb: 1600,
        usedDiskGb: 540,
        networkBridge: env.libvirt.network,
        libvirtPool: env.libvirt.storagePool,
        agentPort: env.nodeAgent.port,
        agentVersion: '1.0.0',
        lastHeartbeatAt: now,
      },
    ],
    plans: [
      {
        id: 'plan_4g',
        name: 'ARIXA 4GB',
        slug: 'arixa-4gb',
        ramMb: 4096,
        cpuCores: 2,
        diskGb: 80,
        bandwidthTb: 4,
        monthlyPriceUsd: 18,
        description: 'Balanced KVM compute for APIs, bots, and production websites.',
        active: true,
      },
      {
        id: 'plan_8g',
        name: 'ARIXA 8GB',
        slug: 'arixa-8gb',
        ramMb: 8192,
        cpuCores: 4,
        diskGb: 160,
        bandwidthTb: 8,
        monthlyPriceUsd: 34,
        description: 'Recommended for SaaS stacks, Docker hosts, and managed databases.',
        active: true,
      },
      {
        id: 'plan_16g',
        name: 'ARIXA 16GB',
        slug: 'arixa-16gb',
        ramMb: 16384,
        cpuCores: 6,
        diskGb: 320,
        bandwidthTb: 16,
        monthlyPriceUsd: 64,
        description: 'High-throughput NVMe KVM node for heavy enterprise workloads.',
        active: true,
      },
    ],
    ips,
    vps: [
      {
        id: 'vps_1',
        hostname: 'prod-api-01.cloudmint.in',
        customerId: 'usr_c1',
        nodeId,
        planId: 'plan_8g',
        ramMb: 8192,
        cpuCores: 4,
        diskGb: 160,
        osTemplate: 'Ubuntu 24.04 LTS (Noble)',
        ipAddress: '185.204.42.11',
        sshPort: 2222,
        networkBridge: 'arixa-br0',
        status: 'running',
        cpuUsagePercent: 34,
        ramUsagePercent: 61,
        diskUsagePercent: 48,
        uptimeHours: 712,
        libvirtDomain: 'arx-prod-api-01',
        cloudInitStatus: 'completed',
        rootUser: 'ubuntu',
        createdAt: isoDaysAgo(42),
        expiresAt: isoDaysFromNow(19),
        lastActionAt: isoDaysAgo(3),
      },
      {
        id: 'vps_2',
        hostname: 'db-replica-eu.cloudmint.in',
        customerId: 'usr_c1',
        nodeId,
        planId: 'plan_16g',
        ramMb: 16384,
        cpuCores: 6,
        diskGb: 320,
        osTemplate: 'Debian 12 (Bookworm)',
        ipAddress: '185.204.42.12',
        sshPort: 2224,
        networkBridge: 'arixa-br0',
        status: 'running',
        cpuUsagePercent: 52,
        ramUsagePercent: 74,
        diskUsagePercent: 63,
        uptimeHours: 980,
        libvirtDomain: 'arx-db-replica-eu',
        cloudInitStatus: 'completed',
        rootUser: 'debian',
        createdAt: isoDaysAgo(39),
        expiresAt: isoDaysFromNow(22),
        lastActionAt: isoDaysAgo(7),
      },
      {
        id: 'vps_3',
        hostname: 'kinetix-web-01.io',
        customerId: 'usr_c2',
        nodeId,
        planId: 'plan_4g',
        ramMb: 4096,
        cpuCores: 2,
        diskGb: 80,
        osTemplate: 'Ubuntu 22.04 LTS (Jammy)',
        ipAddress: '185.204.42.13',
        sshPort: 22,
        networkBridge: 'arixa-br0',
        status: 'running',
        cpuUsagePercent: 18,
        ramUsagePercent: 46,
        diskUsagePercent: 31,
        uptimeHours: 412,
        libvirtDomain: 'arx-kinetix-web-01',
        cloudInitStatus: 'completed',
        rootUser: 'ubuntu',
        createdAt: isoDaysAgo(28),
        expiresAt: isoDaysFromNow(2),
        lastActionAt: isoDaysAgo(1),
      },
      {
        id: 'vps_4',
        hostname: 'staging-runner.nordicstack.dev',
        customerId: 'usr_c3',
        nodeId,
        planId: 'plan_8g',
        ramMb: 8192,
        cpuCores: 4,
        diskGb: 160,
        osTemplate: 'AlmaLinux 9.4',
        ipAddress: '185.204.42.14',
        sshPort: 22022,
        networkBridge: 'arixa-br0',
        status: 'stopped',
        cpuUsagePercent: 0,
        ramUsagePercent: 0,
        diskUsagePercent: 27,
        uptimeHours: 0,
        libvirtDomain: 'arx-staging-runner',
        cloudInitStatus: 'completed',
        rootUser: 'almalinux',
        createdAt: isoDaysAgo(18),
        expiresAt: isoDaysFromNow(12),
        lastActionAt: isoDaysAgo(2),
      },
      {
        id: 'vps_5',
        hostname: 'worker-finpulse-02',
        customerId: 'usr_c4',
        nodeId,
        planId: 'plan_4g',
        ramMb: 4096,
        cpuCores: 2,
        diskGb: 80,
        osTemplate: 'Ubuntu 24.04 LTS (Noble)',
        ipAddress: '185.204.42.15',
        sshPort: 22,
        networkBridge: 'arixa-br0',
        status: 'suspended',
        cpuUsagePercent: 0,
        ramUsagePercent: 0,
        diskUsagePercent: 52,
        uptimeHours: 0,
        libvirtDomain: 'arx-worker-finpulse-02',
        cloudInitStatus: 'completed',
        rootUser: 'ubuntu',
        createdAt: isoDaysAgo(58),
        expiresAt: isoDaysAgo(3),
        lastActionAt: isoDaysAgo(3),
      },
    ],
    orders: [
      { id: 'ord_1', orderNumber: 'ARX-2026-1041', customerId: 'usr_c1', planId: 'plan_8g', vpsId: 'vps_1', amountUsd: 34, billingCycle: 'monthly', status: 'paid', createdAt: isoDaysAgo(11) },
      { id: 'ord_2', orderNumber: 'ARX-2026-1042', customerId: 'usr_c1', planId: 'plan_16g', vpsId: 'vps_2', amountUsd: 64, billingCycle: 'monthly', status: 'paid', createdAt: isoDaysAgo(8) },
      { id: 'ord_3', orderNumber: 'ARX-2026-1043', customerId: 'usr_c2', planId: 'plan_4g', vpsId: 'vps_3', amountUsd: 18, billingCycle: 'monthly', status: 'pending', createdAt: isoDaysAgo(2) },
      { id: 'ord_4', orderNumber: 'ARX-2026-1044', customerId: 'usr_c3', planId: 'plan_8g', vpsId: 'vps_4', amountUsd: 34, billingCycle: 'monthly', status: 'paid', createdAt: isoDaysAgo(18) },
      { id: 'ord_5', orderNumber: 'ARX-2026-1045', customerId: 'usr_c4', planId: 'plan_4g', vpsId: 'vps_5', amountUsd: 18, billingCycle: 'monthly', status: 'pending', createdAt: isoDaysAgo(5) },
    ],
    payments: [
      { id: 'pay_1', orderId: 'ord_1', customerId: 'usr_c1', amountUsd: 34, method: 'card', reference: 'TXN-883412', status: 'succeeded', paidAt: isoDaysAgo(11) },
      { id: 'pay_2', orderId: 'ord_2', customerId: 'usr_c1', amountUsd: 64, method: 'bank_transfer', reference: 'NEFT-559102', status: 'succeeded', paidAt: isoDaysAgo(8) },
      { id: 'pay_3', orderId: 'ord_4', customerId: 'usr_c3', amountUsd: 34, method: 'card', reference: 'TXN-884021', status: 'succeeded', paidAt: isoDaysAgo(18) },
    ],
    tickets: [
      {
        id: 'tkt_1',
        ticketNumber: 'TKT-409',
        customerId: 'usr_c1',
        subject: 'Add reverse DNS PTR record for 185.204.42.11',
        category: 'network',
        priority: 'normal',
        status: 'open',
        createdAt: isoDaysAgo(1),
        updatedAt: isoDaysAgo(1),
        messages: [
          {
            id: 'msg_1',
            senderId: 'usr_c1',
            senderName: 'Rohan Verma',
            senderRole: 'customer',
            body: 'Please configure PTR for 185.204.42.11 pointing to prod-api-01.cloudmint.in so outbound transactional mail passes rDNS checks.',
            createdAt: isoDaysAgo(1),
          },
        ],
      },
      {
        id: 'tkt_2',
        ticketNumber: 'TKT-404',
        customerId: 'usr_c2',
        subject: 'Requesting OS snapshot before Ubuntu 24.04 upgrade',
        category: 'reinstall',
        priority: 'high',
        status: 'answered',
        createdAt: isoDaysAgo(3),
        updatedAt: isoDaysAgo(2),
        messages: [
          {
            id: 'msg_2',
            senderId: 'usr_c2',
            senderName: 'Ananya Kapoor',
            senderRole: 'customer',
            body: 'Can we verify a QCOW2 snapshot exists before we run Reinstall on kinetix-web-01.io?',
            createdAt: isoDaysAgo(3),
          },
          {
            id: 'msg_3',
            senderId: 'usr_admin',
            senderName: 'System Administrator',
            senderRole: 'admin',
            body: 'Confirmed — pre-reinstall backup snapshot taken on ax-lon-01 storage pool. You may trigger Reinstall whenever ready.',
            createdAt: isoDaysAgo(2),
          },
        ],
      },
    ],
    settings: {
      panelName: 'ARIXA VPS Hosting',
      panelDomain: 'panel.arixa-host.example',
      supportEmail: 'ops@arixa-host.example',
      defaultSshPort: 2222,
      hostReservedRamMb: env.hostReservedRamMb,
      panelReservedRamMb: env.panelReservedRamMb,
      allowCustomerRegistration: true,
      maintenanceMode: false,
      backupRetentionDays: 14,
      backupSchedule: '03:00 UTC daily',
      sslEnabled: true,
      firewallEnabled: true,
      nodeAgentEndpoint: `http://${env.nodeAgent.host}:${env.nodeAgent.port}`,
      branding: { ...DEFAULT_BRANDING },
      installerConfig: { ...DEFAULT_INSTALLER_CONFIG },
    },
    discordSecrets: { ...DEFAULT_DISCORD_SECRETS },
    activityLogs: [
      { id: 'log_1', actorId: 'system', actorName: 'Node Agent', actorRole: 'system', action: 'HEARTBEAT_OK', target: 'ax-lon-01', detail: 'KVM host capacity synchronized (64 GB RAM, 32 vCPU, 1.6 TB NVMe).', createdAt: now },
      { id: 'log_2', actorId: 'usr_admin', actorName: 'System Administrator', actorRole: 'admin', action: 'VPS_SUSPEND', target: 'worker-finpulse-02', detail: 'Suspended due to overdue invoice ARX-2026-1045.', createdAt: isoDaysAgo(3) },
      { id: 'log_3', actorId: 'usr_c2', actorName: 'Ananya Kapoor', actorRole: 'customer', action: 'VPS_RESTART', target: 'kinetix-web-01.io', detail: 'Graceful ACPI reboot completed via libvirt.', createdAt: isoDaysAgo(1) },
      { id: 'log_4', actorId: 'system', actorName: 'Backup Job', actorRole: 'system', action: 'DB_BACKUP', target: 'arixa_vps', detail: 'Automated PostgreSQL dump verified (retention: 14 days).', createdAt: isoDaysAgo(1) },
    ],
    errorEvents: [
      {
        id: 'err_1',
        code: 'SSL_CERT_FAILED',
        severity: 'warning',
        source: 'installer/nginx',
        message: 'Certbot verification skipped — domain A record not yet pointing to this host.',
        detail: 'Panel remains accessible via HTTP until DNS resolves; run arixa diagnose --check=ssl after updating DNS.',
        resolved: false,
        createdAt: isoDaysAgo(2),
      },
      {
        id: 'err_2',
        code: 'IP_CONFLICT',
        severity: 'error',
        source: 'provisioning',
        message: 'Blocked duplicate assignment of 185.204.42.11 to staging-runner.',
        detail: 'Safety guard prevented overwriting active domain arx-prod-api-01.',
        resolved: true,
        createdAt: isoDaysAgo(5),
        resolvedAt: isoDaysAgo(5),
      },
    ],
    telemetry,
  };
}

let cachedState: StoreState | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function getStoreMode(): 'postgres' | 'file-store' {
  return pgPool ? 'postgres' : 'file-store';
}

export function loadStore(): StoreState {
  if (cachedState) return cachedState;
  ensureDataDir();
  if (fs.existsSync(STORE_FILE)) {
    try {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as StoreState;
      if (!parsed.settings.branding) {
        parsed.settings.branding = { ...DEFAULT_BRANDING };
      } else {
        parsed.settings.branding = { ...DEFAULT_BRANDING, ...parsed.settings.branding };
      }
      if (!parsed.settings.installerConfig) {
        parsed.settings.installerConfig = { ...DEFAULT_INSTALLER_CONFIG };
      } else {
        parsed.settings.installerConfig = { ...DEFAULT_INSTALLER_CONFIG, ...parsed.settings.installerConfig };
      }
      if (!parsed.discordSecrets) {
        parsed.discordSecrets = { ...DEFAULT_DISCORD_SECRETS };
      } else {
        parsed.discordSecrets = { ...DEFAULT_DISCORD_SECRETS, ...parsed.discordSecrets };
      }
      cachedState = parsed;
      return cachedState;
    } catch {
      // Fallback to regenerating clean initial state if JSON file is corrupted
    }
  }
  cachedState = createInitialState();
  saveStore(cachedState);
  return cachedState;
}

export function saveStore(state: StoreState): void {
  ensureDataDir();
  const tmpFile = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, STORE_FILE);
  cachedState = state;
}

export function computeNodeCapacity(node: NodeRecord, vpsList: VpsRecord[]) {
  const nodeVps = vpsList.filter((v) => v.nodeId === node.id);
  const allocatedRamMb = nodeVps.reduce((sum, v) => sum + v.ramMb, 0);
  const allocatedCpuCores = nodeVps.reduce((sum, v) => sum + v.cpuCores, 0);
  const allocatedDiskGb = nodeVps.reduce((sum, v) => sum + v.diskGb, 0);
  const reservedRamMb = node.hostReservedRamMb + node.panelReservedRamMb;
  const availableRamMb = Math.max(0, node.totalRamMb - reservedRamMb - allocatedRamMb);
  const availableCpuCores = Math.max(0, node.totalCpuCores - allocatedCpuCores);
  const availableDiskGb = Math.max(0, node.totalDiskGb - allocatedDiskGb);

  return {
    totalRamMb: node.totalRamMb,
    hostReservedRamMb: node.hostReservedRamMb,
    panelReservedRamMb: node.panelReservedRamMb,
    reservedRamMb,
    allocatedRamMb,
    availableRamMb,
    totalCpuCores: node.totalCpuCores,
    allocatedCpuCores,
    availableCpuCores,
    totalDiskGb: node.totalDiskGb,
    allocatedDiskGb,
    availableDiskGb,
    canDeploy4Gb: availableRamMb >= 4096 && availableDiskGb >= 80 && availableCpuCores >= 2,
    canDeploy8Gb: availableRamMb >= 8192 && availableDiskGb >= 160 && availableCpuCores >= 4,
    canDeploy16Gb: availableRamMb >= 16384 && availableDiskGb >= 320 && availableCpuCores >= 6,
  };
}

export function sanitizeUser(user: UserRecord) {
  const { passwordHash: _omitted, ...safe } = user;
  return safe;
}
