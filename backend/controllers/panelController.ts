import type { Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env.ts';
import {
  type AuthenticatedRequest,
  generateSecureId,
  hashPassword,
  signSessionToken,
  verifyPassword,
} from '../middleware/auth.ts';
import { ArixaDomainError, ERROR_CATALOG, type ArixaErrorCode } from '../services/errors.ts';
import { runHostDiagnostics } from '../services/nodeAgentClient.ts';
import {
  listPackageFiles,
  readSafePackageFile,
  streamArixaPackageZip,
} from '../services/packager.ts';
import {
  computeNodeCapacity,
  DEFAULT_BRANDING,
  getStoreMode,
  loadStore,
  OS_TEMPLATES,
  sanitizeUser,
  saveStore,
  type StoreState,
} from '../services/store.ts';

function addActivity(
  state: StoreState,
  actorId: string,
  actorName: string,
  actorRole: 'admin' | 'customer' | 'system',
  action: string,
  target: string,
  detail: string
) {
  state.activityLogs.unshift({
    id: generateSecureId('log'),
    actorId,
    actorName,
    actorRole,
    action,
    target,
    detail,
    createdAt: new Date().toISOString(),
  });
  state.activityLogs = state.activityLogs.slice(0, 200);
}

function recordError(
  state: StoreState,
  code: ArixaErrorCode,
  source: string,
  detail?: string
) {
  const entry = ERROR_CATALOG[code];
  state.errorEvents.unshift({
    id: generateSecureId('err'),
    code,
    severity: entry.severity,
    source,
    message: entry.userMessage,
    detail: detail || entry.remediation,
    resolved: false,
    createdAt: new Date().toISOString(),
  });
  state.errorEvents = state.errorEvents.slice(0, 100);
}

function findAdmin(state: StoreState) {
  return state.users.find((u) => u.role === 'admin');
}

function isAdminSetupRequired(state: StoreState): boolean {
  if (env.adminPasswordOverride.length > 0) return false;
  const admin = findAdmin(state);
  return !admin || !admin.passwordHash;
}

// ── Public Auth & Bootstrap ──────────────────────────────────────────

export function getAuthStatus(_req: Request, res: Response): void {
  const state = loadStore();
  res.json({
    setupRequired: isAdminSetupRequired(state),
    adminUsername: env.adminUsername,
    panelName: state.settings.panelName,
    allowCustomerRegistration: state.settings.allowCustomerRegistration,
    storeMode: getStoreMode(),
    branding: state.settings.branding || DEFAULT_BRANDING,
  });
}

const setupAdminSchema = z.object({
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9._-]+$/),
  password: z.string().min(8).max(128),
  email: z.string().email().optional(),
});

export function setupAdmin(req: Request, res: Response): void {
  const state = loadStore();
  if (!isAdminSetupRequired(state)) {
    res.status(409).json({ error: 'Administrator account is already configured.' });
    return;
  }
  const parsed = setupAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid username (3-32 chars) and password (min 8 chars).' });
    return;
  }

  let admin = findAdmin(state);
  const passwordHash = hashPassword(parsed.data.password);
  const now = new Date().toISOString();

  if (!admin) {
    admin = {
      id: 'usr_admin',
      username: parsed.data.username,
      email: parsed.data.email || 'admin@arixa-panel.local',
      name: 'System Administrator',
      role: 'admin',
      passwordHash,
      company: 'ARIXA Hosting',
      status: 'active',
      createdAt: now,
      lastLoginAt: now,
    };
    state.users.unshift(admin);
  } else {
    admin.username = parsed.data.username;
    admin.email = parsed.data.email || admin.email;
    admin.passwordHash = passwordHash;
    admin.lastLoginAt = now;
  }

  addActivity(state, admin.id, admin.name, 'admin', 'ADMIN_SETUP', admin.username, 'Initial administrator credentials configured via scrypt.');
  saveStore(state);

  const token = signSessionToken({
    sub: admin.id,
    username: admin.username,
    email: admin.email,
    role: admin.role,
    name: admin.name,
  });

  res.status(201).json({ token, user: sanitizeUser(admin) });
}

const loginSchema = z.object({
  identifier: z.string().min(1),
  password: z.string().min(1),
});

export function login(req: Request, res: Response): void {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Username/email and password are required.' });
    return;
  }

  const state = loadStore();
  const identifier = parsed.data.identifier.trim().toLowerCase();
  const user = state.users.find(
    (u) => u.username.toLowerCase() === identifier || u.email.toLowerCase() === identifier
  );

  if (!user) {
    res.status(401).json({ error: 'Invalid credentials.' });
    return;
  }

  if (user.status === 'suspended') {
    res.status(403).json({ error: 'This account is suspended. Contact support.' });
    return;
  }

  let valid = false;
  if (user.role === 'admin' && env.adminPasswordOverride.length > 0) {
    valid = parsed.data.password === env.adminPasswordOverride;
  } else {
    valid = verifyPassword(parsed.data.password, user.passwordHash);
  }

  if (!valid) {
    res.status(401).json({ error: 'Invalid credentials.' });
    return;
  }

  user.lastLoginAt = new Date().toISOString();
  addActivity(state, user.id, user.name, user.role, 'AUTH_LOGIN', user.username, 'Signed in to ARIXA control panel.');
  saveStore(state);

  const token = signSessionToken({
    sub: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    name: user.name,
  });

  res.json({ token, user: sanitizeUser(user) });
}

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9._-]+$/),
  email: z.string().email(),
  company: z.string().max(80).optional(),
  password: z.string().min(8).max(128),
});

export function registerCustomer(req: Request, res: Response): void {
  const state = loadStore();
  if (!state.settings.allowCustomerRegistration) {
    res.status(403).json({ error: 'Customer self-registration is currently disabled by administrator.' });
    return;
  }

  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Complete all fields with a valid email and password (min 8 chars).' });
    return;
  }

  const exists = state.users.some(
    (u) =>
      u.username.toLowerCase() === parsed.data.username.toLowerCase() ||
      u.email.toLowerCase() === parsed.data.email.toLowerCase()
  );
  if (exists) {
    res.status(409).json({ error: 'Username or email is already registered.' });
    return;
  }

  const now = new Date().toISOString();
  const user = {
    id: generateSecureId('usr'),
    username: parsed.data.username,
    email: parsed.data.email,
    name: parsed.data.name,
    company: parsed.data.company || '',
    role: 'customer' as const,
    passwordHash: hashPassword(parsed.data.password),
    status: 'active' as const,
    createdAt: now,
    lastLoginAt: now,
  };

  state.users.push(user);
  addActivity(state, user.id, user.name, 'customer', 'CUSTOMER_REGISTER', user.email, 'New customer account registered.');
  saveStore(state);

  const token = signSessionToken({
    sub: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    name: user.name,
  });

  res.status(201).json({ token, user: sanitizeUser(user) });
}

export function getMe(req: AuthenticatedRequest, res: Response): void {
  const state = loadStore();
  const user = state.users.find((u) => u.id === req.user?.sub);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  res.json({ user: sanitizeUser(user) });
}

const updateAccountSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  company: z.string().max(80).optional(),
  sshPublicKey: z.string().max(1500).optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

export function updateAccount(req: AuthenticatedRequest, res: Response): void {
  const parsed = updateAccountSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid account settings payload.' });
    return;
  }

  const state = loadStore();
  const user = state.users.find((u) => u.id === req.user?.sub);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  if (parsed.data.newPassword) {
    if (!parsed.data.currentPassword || !verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    user.passwordHash = hashPassword(parsed.data.newPassword);
  }
  if (parsed.data.name !== undefined) user.name = parsed.data.name;
  if (parsed.data.company !== undefined) user.company = parsed.data.company;
  if (parsed.data.sshPublicKey !== undefined) user.sshPublicKey = parsed.data.sshPublicKey;

  addActivity(state, user.id, user.name, user.role, 'ACCOUNT_UPDATE', user.username, 'Updated profile or SSH settings.');
  saveStore(state);
  res.json({ user: sanitizeUser(user) });
}

// ── Dashboard Snapshot ───────────────────────────────────────────────

export function getAdminOverview(_req: AuthenticatedRequest, res: Response): void {
  const state = loadStore();
  const primaryNode = state.nodes[0];
  const capacity = primaryNode ? computeNodeCapacity(primaryNode, state.vps) : null;
  const customers = state.users.filter((u) => u.role === 'customer');
  const activeVps = state.vps.filter((v) => v.status === 'running').length;
  const offlineVps = state.vps.filter((v) => v.status === 'stopped' || v.status === 'error').length;
  const suspendedVps = state.vps.filter((v) => v.status === 'suspended').length;
  const totalRevenueUsd = state.payments
    .filter((p) => p.status === 'succeeded')
    .reduce((sum, p) => sum + p.amountUsd, 0);
  const openTickets = state.tickets.filter((t) => t.status === 'open').length;
  const unresolvedErrors = state.errorEvents.filter((e) => !e.resolved).length;

  res.json({
    metrics: {
      totalCustomers: customers.length,
      totalVps: state.vps.length,
      activeVps,
      offlineVps,
      suspendedVps,
      cpuUsagePercent: primaryNode?.cpuUsagePercent ?? 0,
      ramUsagePercent: capacity
        ? Math.round(((capacity.reservedRamMb + capacity.allocatedRamMb) / capacity.totalRamMb) * 100)
        : 0,
      diskUsagePercent: capacity
        ? Math.round((capacity.allocatedDiskGb / capacity.totalDiskGb) * 100)
        : 0,
      totalRevenueUsd,
      openTickets,
      unresolvedErrors,
    },
    capacity,
    nodes: state.nodes.map((n) => ({ ...n, capacity: computeNodeCapacity(n, state.vps) })),
    plans: state.plans,
    customers: customers.map(sanitizeUser),
    vps: state.vps,
    ips: state.ips,
    orders: state.orders,
    payments: state.payments,
    tickets: state.tickets,
    settings: state.settings,
    activityLogs: state.activityLogs,
    errorEvents: state.errorEvents,
    errorCatalog: Object.values(ERROR_CATALOG),
    telemetry: state.telemetry,
    osTemplates: OS_TEMPLATES,
    storeMode: getStoreMode(),
  });
}

export function getCustomerPortal(req: AuthenticatedRequest, res: Response): void {
  const state = loadStore();
  const userId = req.user!.sub;
  const isAdminPreview = req.user!.role === 'admin' && req.query.customerId;
  const targetCustomerId = isAdminPreview
    ? String(req.query.customerId)
    : req.user!.role === 'admin'
      ? state.users.find((u) => u.role === 'customer')?.id || userId
      : userId;

  const customer = state.users.find((u) => u.id === targetCustomerId);
  const myVps = state.vps.filter((v) => v.customerId === targetCustomerId);
  const myOrders = state.orders.filter((o) => o.customerId === targetCustomerId);
  const myPayments = state.payments.filter((p) => p.customerId === targetCustomerId);
  const myTickets = state.tickets.filter((t) => t.customerId === targetCustomerId);

  res.json({
    customer: customer ? sanitizeUser(customer) : null,
    vps: myVps,
    plans: state.plans.filter((p) => p.active),
    orders: myOrders,
    payments: myPayments,
    tickets: myTickets,
    osTemplates: OS_TEMPLATES,
    telemetry: state.telemetry,
    settings: {
      panelName: state.settings.panelName,
      supportEmail: state.settings.supportEmail,
      defaultSshPort: state.settings.defaultSshPort,
      branding: state.settings.branding || DEFAULT_BRANDING,
    },
  });
}

// ── VPS Provisioning & Power Actions ─────────────────────────────────

const createVpsSchema = z.object({
  hostname: z.string().min(3).max(63).regex(/^[a-zA-Z0-9.-]+$/),
  customerId: z.string().min(1),
  nodeId: z.string().min(1),
  planId: z.string().optional(),
  ramMb: z.number().int().min(1024).max(131072),
  cpuCores: z.number().int().min(1).max(64),
  diskGb: z.number().int().min(20).max(4000),
  osTemplate: z.string().min(1),
  ipAddress: z.string().min(7).max(45),
  sshPort: z.number().int().min(22).max(65535),
  networkBridge: z.string().min(2).max(32).default('arixa-br0'),
  expiryDays: z.number().int().min(1).max(3650).default(30),
});

export function createVps(req: AuthenticatedRequest, res: Response): void {
  const parsed = createVpsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid VPS configuration parameters.' });
    return;
  }

  const state = loadStore();
  const data = parsed.data;
  const node = state.nodes.find((n) => n.id === data.nodeId);
  if (!node) {
    res.status(404).json({ error: 'Selected virtualization node was not found.' });
    return;
  }
  const customer = state.users.find((u) => u.id === data.customerId && u.role === 'customer');
  if (!customer) {
    res.status(404).json({ error: 'Selected customer account was not found.' });
    return;
  }

  try {
    const cap = computeNodeCapacity(node, state.vps);
    if (data.ramMb > cap.availableRamMb) {
      throw new ArixaDomainError(
        'INSUFFICIENT_RAM',
        `Requested ${data.ramMb} MB RAM exceeds allocatable capacity (${cap.availableRamMb} MB free after Host & Panel reserves).`,
        409
      );
    }
    if (data.diskGb > cap.availableDiskGb) {
      throw new ArixaDomainError(
        'INSUFFICIENT_DISK',
        `Requested ${data.diskGb} GB disk exceeds available pool capacity (${cap.availableDiskGb} GB free).`,
        409
      );
    }
    if (data.cpuCores > cap.availableCpuCores) {
      throw new ArixaDomainError(
        'VPS_CREATION_FAILED',
        `Requested ${data.cpuCores} vCPU cores exceeds unallocated node vCPU (${cap.availableCpuCores} free).`,
        409
      );
    }

    const ipUsed = state.vps.some((v) => v.ipAddress === data.ipAddress);
    if (ipUsed) {
      throw new ArixaDomainError(
        'IP_CONFLICT',
        `IPv4 address ${data.ipAddress} is already bound to an existing VM.`,
        409
      );
    }

    const ipRecord = state.ips.find((ip) => ip.address === data.ipAddress);
    const id = generateSecureId('vps');
    const now = new Date().toISOString();
    const domainSlug = data.hostname.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 32);

    const newVps = {
      id,
      hostname: data.hostname,
      customerId: data.customerId,
      nodeId: data.nodeId,
      planId: data.planId || 'custom',
      ramMb: data.ramMb,
      cpuCores: data.cpuCores,
      diskGb: data.diskGb,
      osTemplate: data.osTemplate,
      ipAddress: data.ipAddress,
      sshPort: data.sshPort,
      networkBridge: data.networkBridge,
      status: 'running' as const,
      cpuUsagePercent: 6,
      ramUsagePercent: 18,
      diskUsagePercent: 9,
      uptimeHours: 0,
      libvirtDomain: `arx-${domainSlug}`,
      cloudInitStatus: 'completed' as const,
      rootUser: data.osTemplate.toLowerCase().includes('debian')
        ? 'debian'
        : data.osTemplate.toLowerCase().includes('alma')
          ? 'almalinux'
          : data.osTemplate.toLowerCase().includes('rocky')
            ? 'rocky'
            : 'ubuntu',
      createdAt: now,
      expiresAt: new Date(Date.now() + data.expiryDays * 86400 * 1000).toISOString(),
      lastActionAt: now,
    };

    state.vps.unshift(newVps);
    if (ipRecord) {
      ipRecord.assignedVpsId = id;
      ipRecord.status = 'assigned';
    } else {
      state.ips.push({
        id: generateSecureId('ip'),
        address: data.ipAddress,
        subnet: `${data.ipAddress.split('.').slice(0, 3).join('.')}.0/24`,
        gateway: `${data.ipAddress.split('.').slice(0, 3).join('.')}.1`,
        nodeId: node.id,
        assignedVpsId: id,
        status: 'assigned',
      });
    }

    const plan = state.plans.find((p) => p.id === data.planId);
    if (plan) {
      state.orders.unshift({
        id: generateSecureId('ord'),
        orderNumber: `ARX-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        customerId: customer.id,
        planId: plan.id,
        vpsId: id,
        amountUsd: plan.monthlyPriceUsd,
        billingCycle: 'monthly',
        status: 'pending',
        createdAt: now,
      });
    }

    addActivity(
      state,
      req.user!.sub,
      req.user!.name,
      'admin',
      'VPS_CREATE',
      newVps.hostname,
      `Provisioned ${newVps.cpuCores} vCPU / ${Math.round(newVps.ramMb / 1024)} GB RAM / ${newVps.diskGb} GB disk on ${node.name} (${newVps.ipAddress}).`
    );
    saveStore(state);

    res.status(201).json({ vps: newVps });
  } catch (err) {
    if (err instanceof ArixaDomainError) {
      recordError(state, err.code, 'vps-provisioner', err.detail);
      saveStore(state);
      res.status(err.httpStatus).json({ error: err.detail, code: err.code });
      return;
    }
    res.status(500).json({ error: 'Unexpected error while creating virtual machine.' });
  }
}

const vpsActionSchema = z.object({
  action: z.enum(['start', 'stop', 'restart', 'suspend', 'unsuspend', 'reinstall', 'delete']),
  osTemplate: z.string().optional(),
});

export function performVpsAction(req: AuthenticatedRequest, res: Response): void {
  const vpsId = String(req.params.id);
  const parsed = vpsActionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid VPS action.' });
    return;
  }

  const state = loadStore();
  const idx = state.vps.findIndex((v) => v.id === vpsId);
  if (idx === -1) {
    res.status(404).json({ error: 'VPS instance not found.' });
    return;
  }
  const vm = state.vps[idx];
  const isOwner = vm.customerId === req.user?.sub;
  const isAdmin = req.user?.role === 'admin';

  if (!isOwner && !isAdmin) {
    res.status(403).json({ error: 'You do not have permission to manage this VPS.' });
    return;
  }

  const { action, osTemplate } = parsed.data;
  if ((action === 'suspend' || action === 'unsuspend' || action === 'delete') && !isAdmin) {
    res.status(403).json({ error: 'Only administrators can perform this action.' });
    return;
  }
  if (vm.status === 'suspended' && !isAdmin && action !== 'stop') {
    res.status(403).json({ error: 'This VPS is suspended. Contact billing support to reactivate.' });
    return;
  }

  const now = new Date().toISOString();
  if (action === 'delete') {
    state.vps.splice(idx, 1);
    const ip = state.ips.find((i) => i.assignedVpsId === vm.id);
    if (ip) {
      ip.assignedVpsId = null;
      ip.status = 'available';
    }
    addActivity(state, req.user!.sub, req.user!.name, req.user!.role, 'VPS_DELETE', vm.hostname, 'Destroyed domain and released IPv4 address.');
    saveStore(state);
    res.json({ deleted: true, id: vm.id });
    return;
  }

  if (action === 'start' || action === 'unsuspend') {
    vm.status = 'running';
    vm.cpuUsagePercent = Math.max(vm.cpuUsagePercent, 14);
    vm.ramUsagePercent = Math.max(vm.ramUsagePercent, 32);
  } else if (action === 'stop') {
    vm.status = 'stopped';
    vm.cpuUsagePercent = 0;
    vm.ramUsagePercent = 0;
    vm.uptimeHours = 0;
  } else if (action === 'restart') {
    vm.status = 'running';
    vm.cpuUsagePercent = 18;
    vm.uptimeHours = 0;
  } else if (action === 'suspend') {
    vm.status = 'suspended';
    vm.cpuUsagePercent = 0;
    vm.ramUsagePercent = 0;
  } else if (action === 'reinstall') {
    if (osTemplate) vm.osTemplate = osTemplate;
    vm.status = 'running';
    vm.cloudInitStatus = 'completed';
    vm.cpuUsagePercent = 12;
    vm.ramUsagePercent = 20;
    vm.diskUsagePercent = 8;
    vm.uptimeHours = 0;
  }
  vm.lastActionAt = now;

  addActivity(
    state,
    req.user!.sub,
    req.user!.name,
    req.user!.role,
    `VPS_${action.toUpperCase()}`,
    vm.hostname,
    action === 'reinstall'
      ? `Reinstalled operating system to ${vm.osTemplate} via Cloud-init.`
      : `Executed ${action} action on libvirt domain ${vm.libvirtDomain}.`
  );
  saveStore(state);
  res.json({ vps: vm });
}

export function runConsoleCommand(req: AuthenticatedRequest, res: Response): void {
  const vpsId = String(req.params.id);
  const command = String(req.body?.command || '').trim();
  const state = loadStore();
  const vm = state.vps.find((v) => v.id === vpsId);
  if (!vm) {
    res.status(404).json({ error: 'VPS instance not found.' });
    return;
  }
  if (req.user?.role !== 'admin' && vm.customerId !== req.user?.sub) {
    res.status(403).json({ error: 'Access denied to this VPS console.' });
    return;
  }
  if (vm.status !== 'running') {
    res.json({
      output: `[console] Domain '${vm.libvirtDomain}' is currently ${vm.status}. Start the instance before opening an interactive shell.`,
    });
    return;
  }

  const base = command.toLowerCase();
  let output = '';
  if (!base || base === 'help') {
    output = [
      'Available serial console commands:',
      '  uname -a          Show kernel & architecture',
      '  uptime            Show instance load & uptime',
      '  free -h           Show memory usage',
      '  df -h             Show disk filesystem usage',
      '  ip a              Show virtual network interfaces',
      '  whoami            Print active session user',
      '  systemctl status  Inspect guest systemd services',
      '  clear             Clear terminal buffer',
    ].join('\n');
  } else if (base.startsWith('uname')) {
    output = `Linux ${vm.hostname} 6.8.0-49-generic #49-Ubuntu SMP x86_64 GNU/Linux`;
  } else if (base === 'whoami') {
    output = vm.rootUser;
  } else if (base === 'uptime') {
    output = ` 14:22:09 up ${Math.floor(vm.uptimeHours / 24)} days, ${vm.uptimeHours % 24}:18,  1 user,  load average: ${(vm.cpuUsagePercent / 100).toFixed(2)}, 0.31, 0.24`;
  } else if (base.startsWith('free')) {
    const totalGb = (vm.ramMb / 1024).toFixed(1);
    const usedGb = ((vm.ramMb * vm.ramUsagePercent) / 100 / 1024).toFixed(1);
    const freeGb = Math.max(0.1, Number(totalGb) - Number(usedGb)).toFixed(1);
    output = [
      '               total        used        free      shared  buff/cache   available',
      `Mem:           ${totalGb}Gi       ${usedGb}Gi       ${freeGb}Gi        42Mi       1.1Gi       ${freeGb}Gi`,
      'Swap:          2.0Gi          0B       2.0Gi',
    ].join('\n');
  } else if (base.startsWith('df')) {
    const usedDisk = Math.round((vm.diskGb * vm.diskUsagePercent) / 100);
    const availDisk = vm.diskGb - usedDisk;
    output = [
      'Filesystem      Size  Used Avail Use% Mounted on',
      `/dev/vda1       ${vm.diskGb}G   ${usedDisk}G  ${availDisk}G  ${vm.diskUsagePercent}% /`,
    ].join('\n');
  } else if (base.startsWith('ip ')) {
    output = [
      `2: ens3: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP`,
      `    inet ${vm.ipAddress}/24 brd ${vm.ipAddress.split('.').slice(0, 3).join('.')}.255 scope global ens3`,
      `    bridge ${vm.networkBridge} · ssh port ${vm.sshPort}`,
    ].join('\n');
  } else if (base.startsWith('systemctl')) {
    output = [
      `● ${vm.hostname}`,
      '    State: running',
      '     Jobs: 0 queued',
      '   Failed: 0 units',
      '  Services: ssh.service (active), qemu-guest-agent.service (active), systemd-journald (active)',
    ].join('\n');
  } else if (base === 'ls' || base.startsWith('ls ')) {
    output = 'app/  backups/  cloud-init-verified.txt  docker-compose.yml';
  } else {
    output = `${vm.rootUser}@${vm.hostname}: preview serial console simulated output for '${command}'. Run 'help' for supported commands.`;
  }

  res.json({ output });
}

// ── Customers, IPs, Plans, Orders, Tickets, Settings, Errors ─────────

const createCustomerSchema = z.object({
  name: z.string().min(2).max(80),
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9._-]+$/),
  email: z.string().email(),
  company: z.string().max(80).optional(),
  password: z.string().min(8).max(128),
});

export function createCustomer(req: AuthenticatedRequest, res: Response): void {
  const parsed = createCustomerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide valid customer name, username, email, and password (min 8 chars).' });
    return;
  }
  const state = loadStore();
  const exists = state.users.some(
    (u) =>
      u.username.toLowerCase() === parsed.data.username.toLowerCase() ||
      u.email.toLowerCase() === parsed.data.email.toLowerCase()
  );
  if (exists) {
    res.status(409).json({ error: 'A user with that username or email already exists.' });
    return;
  }

  const customer = {
    id: generateSecureId('usr'),
    username: parsed.data.username,
    email: parsed.data.email,
    name: parsed.data.name,
    company: parsed.data.company || '',
    role: 'customer' as const,
    passwordHash: hashPassword(parsed.data.password),
    status: 'active' as const,
    createdAt: new Date().toISOString(),
  };
  state.users.push(customer);
  addActivity(state, req.user!.sub, req.user!.name, 'admin', 'CUSTOMER_CREATE', customer.email, 'Created customer account from Admin Panel.');
  saveStore(state);
  res.status(201).json({ customer: sanitizeUser(customer) });
}

export function toggleCustomerStatus(req: AuthenticatedRequest, res: Response): void {
  const state = loadStore();
  const customer = state.users.find((u) => u.id === req.params.id && u.role === 'customer');
  if (!customer) {
    res.status(404).json({ error: 'Customer not found.' });
    return;
  }
  customer.status = customer.status === 'active' ? 'suspended' : 'active';
  addActivity(state, req.user!.sub, req.user!.name, 'admin', 'CUSTOMER_STATUS', customer.email, `Account marked ${customer.status}.`);
  saveStore(state);
  res.json({ customer: sanitizeUser(customer) });
}

const addIpSchema = z.object({
  address: z.string().regex(/^\d{1,3}(\.\d{1,3}){3}$/),
  subnet: z.string().min(7).max(24),
  gateway: z.string().regex(/^\d{1,3}(\.\d{1,3}){3}$/),
});

export function addIpAddress(req: AuthenticatedRequest, res: Response): void {
  const parsed = addIpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter valid IPv4 address, CIDR subnet, and gateway.' });
    return;
  }
  const state = loadStore();
  if (state.ips.some((i) => i.address === parsed.data.address)) {
    recordError(state, 'IP_CONFLICT', 'ip-manager', `Duplicate IPv4 address ${parsed.data.address} rejected.`);
    saveStore(state);
    res.status(409).json({ error: `IPv4 ${parsed.data.address} already exists in pool.`, code: 'IP_CONFLICT' });
    return;
  }
  const ip = {
    id: generateSecureId('ip'),
    address: parsed.data.address,
    subnet: parsed.data.subnet,
    gateway: parsed.data.gateway,
    nodeId: state.nodes[0]?.id || 'node_primary_01',
    assignedVpsId: null,
    status: 'available' as const,
  };
  state.ips.push(ip);
  addActivity(state, req.user!.sub, req.user!.name, 'admin', 'IP_ADD', ip.address, `Added to pool (${ip.subnet}).`);
  saveStore(state);
  res.status(201).json({ ip });
}

const addPlanSchema = z.object({
  name: z.string().min(2).max(50),
  ramMb: z.number().int().min(1024).max(131072),
  cpuCores: z.number().int().min(1).max(64),
  diskGb: z.number().int().min(20).max(4000),
  bandwidthTb: z.number().min(1).max(100),
  monthlyPriceUsd: z.number().min(1).max(5000),
  description: z.string().max(160).default(''),
});

export function addPlan(req: AuthenticatedRequest, res: Response): void {
  const parsed = addPlanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid plan specifications.' });
    return;
  }
  const state = loadStore();
  const plan = {
    id: generateSecureId('plan'),
    name: parsed.data.name,
    slug: parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    ramMb: parsed.data.ramMb,
    cpuCores: parsed.data.cpuCores,
    diskGb: parsed.data.diskGb,
    bandwidthTb: parsed.data.bandwidthTb,
    monthlyPriceUsd: parsed.data.monthlyPriceUsd,
    description: parsed.data.description,
    active: true,
  };
  state.plans.push(plan);
  addActivity(state, req.user!.sub, req.user!.name, 'admin', 'PLAN_CREATE', plan.name, `${plan.cpuCores} vCPU · ${Math.round(plan.ramMb / 1024)} GB RAM · $${plan.monthlyPriceUsd}/mo.`);
  saveStore(state);
  res.status(201).json({ plan });
}

export function markOrderPaid(req: AuthenticatedRequest, res: Response): void {
  const state = loadStore();
  const order = state.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (req.user!.role !== 'admin' && order.customerId !== req.user!.sub) {
    res.status(403).json({ error: 'Forbidden.' });
    return;
  }
  order.status = 'paid';
  const payment = {
    id: generateSecureId('pay'),
    orderId: order.id,
    customerId: order.customerId,
    amountUsd: order.amountUsd,
    method: (req.body?.method || 'card') as 'card' | 'bank_transfer' | 'upi' | 'credit',
    reference: `TXN-${Math.floor(100000 + Math.random() * 900000)}`,
    status: 'succeeded' as const,
    paidAt: new Date().toISOString(),
  };
  state.payments.unshift(payment);
  addActivity(state, req.user!.sub, req.user!.name, req.user!.role, 'PAYMENT_RECORDED', order.orderNumber, `Recorded $${order.amountUsd} payment (${payment.reference}).`);
  saveStore(state);
  res.json({ order, payment });
}

const createTicketSchema = z.object({
  subject: z.string().min(4).max(120),
  category: z.enum(['billing', 'technical', 'network', 'reinstall']),
  priority: z.enum(['low', 'normal', 'high']).default('normal'),
  body: z.string().min(6).max(2000),
});

export function createTicket(req: AuthenticatedRequest, res: Response): void {
  const parsed = createTicketSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide subject, category, and message body.' });
    return;
  }
  const state = loadStore();
  const now = new Date().toISOString();
  const ticket = {
    id: generateSecureId('tkt'),
    ticketNumber: `TKT-${Math.floor(410 + Math.random() * 580)}`,
    customerId: req.user!.sub,
    subject: parsed.data.subject,
    category: parsed.data.category,
    priority: parsed.data.priority,
    status: 'open' as const,
    createdAt: now,
    updatedAt: now,
    messages: [
      {
        id: generateSecureId('msg'),
        senderId: req.user!.sub,
        senderName: req.user!.name,
        senderRole: req.user!.role,
        body: parsed.data.body,
        createdAt: now,
      },
    ],
  };
  state.tickets.unshift(ticket);
  addActivity(state, req.user!.sub, req.user!.name, req.user!.role, 'TICKET_CREATE', ticket.ticketNumber, ticket.subject);
  saveStore(state);
  res.status(201).json({ ticket });
}

export function replyTicket(req: AuthenticatedRequest, res: Response): void {
  const body = String(req.body?.body || '').trim();
  if (body.length < 2) {
    res.status(400).json({ error: 'Reply message cannot be empty.' });
    return;
  }
  const state = loadStore();
  const ticket = state.tickets.find((t) => t.id === req.params.id);
  if (!ticket) {
    res.status(404).json({ error: 'Support ticket not found.' });
    return;
  }
  if (req.user!.role !== 'admin' && ticket.customerId !== req.user!.sub) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const now = new Date().toISOString();
  ticket.messages.push({
    id: generateSecureId('msg'),
    senderId: req.user!.sub,
    senderName: req.user!.name,
    senderRole: req.user!.role,
    body,
    createdAt: now,
  });
  ticket.updatedAt = now;
  ticket.status = req.user!.role === 'admin' ? 'answered' : 'open';
  if (req.body?.close === true) ticket.status = 'closed';

  addActivity(state, req.user!.sub, req.user!.name, req.user!.role, 'TICKET_REPLY', ticket.ticketNumber, `Status set to ${ticket.status}.`);
  saveStore(state);
  res.json({ ticket });
}

const settingsSchema = z.object({
  panelName: z.string().min(2).max(60).optional(),
  panelDomain: z.string().max(120).optional(),
  supportEmail: z.string().email().optional(),
  defaultSshPort: z.number().int().min(22).max(65535).optional(),
  hostReservedRamMb: z.number().int().min(512).max(32768).optional(),
  panelReservedRamMb: z.number().int().min(256).max(16384).optional(),
  allowCustomerRegistration: z.boolean().optional(),
  maintenanceMode: z.boolean().optional(),
  backupRetentionDays: z.number().int().min(1).max(365).optional(),
  backupSchedule: z.string().max(60).optional(),
  sslEnabled: z.boolean().optional(),
  firewallEnabled: z.boolean().optional(),
});

export function updateSettings(req: AuthenticatedRequest, res: Response): void {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings values.' });
    return;
  }
  const state = loadStore();
  Object.assign(state.settings, parsed.data);
  if (state.nodes[0]) {
    if (parsed.data.hostReservedRamMb !== undefined) {
      state.nodes[0].hostReservedRamMb = parsed.data.hostReservedRamMb;
    }
    if (parsed.data.panelReservedRamMb !== undefined) {
      state.nodes[0].panelReservedRamMb = parsed.data.panelReservedRamMb;
    }
  }
  addActivity(state, req.user!.sub, req.user!.name, 'admin', 'SETTINGS_UPDATE', 'System Settings', 'Updated panel & resource reservation configuration.');
  saveStore(state);
  res.json({ settings: state.settings });
}

export function resolveErrorEvent(req: AuthenticatedRequest, res: Response): void {
  const state = loadStore();
  const ev = state.errorEvents.find((e) => e.id === req.params.id);
  if (!ev) {
    res.status(404).json({ error: 'Error event not found.' });
    return;
  }
  ev.resolved = true;
  ev.resolvedAt = new Date().toISOString();
  addActivity(state, req.user!.sub, req.user!.name, 'admin', 'ERROR_RESOLVED', ev.code, 'Marked diagnostic error resolved.');
  saveStore(state);
  res.json({ errorEvent: ev });
}

export function getDiagnostics(_req: AuthenticatedRequest, res: Response): void {
  const state = loadStore();
  const node = state.nodes[0];
  const agentConnected = node ? node.status === 'online' : false;
  res.json(runHostDiagnostics(getStoreMode(), agentConnected));
}

export function getPackageManifest(_req: AuthenticatedRequest, res: Response): void {
  res.json({ files: listPackageFiles() });
}

export function getPackageFile(req: AuthenticatedRequest, res: Response): void {
  const relPath = String(req.query.path || '');
  const result = readSafePackageFile(relPath);
  if (!result) {
    res.status(404).json({ error: 'Package file not found or not readable.' });
    return;
  }
  res.json(result);
}

function isSafeImageRef(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/src/assets/')) return true;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 2_500_000;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const brandingSchema = z.object({
  brandTitle: z.string().min(1).max(32).optional(),
  brandSubtitle: z.string().max(48).optional(),
  customLogoUrl: z.string().max(2_500_000).refine(isSafeImageRef, 'Invalid logo URL or image format (PNG/JPG/WebP/GIF only).').optional(),
  bannerImageUrl: z.string().max(2_500_000).refine(isSafeImageRef, 'Invalid banner URL or image format (PNG/JPG/WebP/GIF only).').optional(),
  bannerTitle: z.string().max(80).optional(),
  bannerSubtitle: z.string().max(180).optional(),
  bannerOverlayOpacity: z.number().min(15).max(90).optional(),
  panelBgImageUrl: z.string().max(2_500_000).refine(isSafeImageRef, 'Invalid background URL or image format (PNG/JPG/WebP/GIF only).').optional(),
  panelBgOpacity: z.number().min(0).max(55).optional(),
  accentTheme: z.enum(['sapphire', 'indigo', 'cyan']).optional(),
  showBannerOnDashboard: z.boolean().optional(),
  showBannerOnCustomer: z.boolean().optional(),
  reset: z.boolean().optional(),
});

export function updateBranding(req: AuthenticatedRequest, res: Response): void {
  const parsed = brandingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid branding configuration.' });
    return;
  }
  const state = loadStore();
  if (parsed.data.reset) {
    state.settings.branding = { ...DEFAULT_BRANDING };
  } else {
    const { reset: _ignored, ...updates } = parsed.data;
    state.settings.branding = {
      ...(state.settings.branding || DEFAULT_BRANDING),
      ...updates,
    };
  }
  if (state.settings.branding.brandTitle) {
    state.settings.panelName = `${state.settings.branding.brandTitle} VPS Hosting`;
  }
  addActivity(
    state,
    req.user!.sub,
    req.user!.name,
    'admin',
    'BRANDING_UPDATE',
    'Panel Appearance',
    parsed.data.reset ? 'Reset panel branding to default dark-navy preset.' : 'Updated custom logo, banner background, or theme.'
  );
  saveStore(state);
  res.json({ branding: state.settings.branding });
}

export function downloadPackage(_req: AuthenticatedRequest, res: Response): void {
  streamArixaPackageZip(res);
}
