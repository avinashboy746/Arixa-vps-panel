import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { env } from '../config/env.ts';

export interface HostDiagnosticResult {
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

export function createAgentSignature(timestamp: string, body: string): string {
  const secret = env.nodeAgent.secret || 'unconfigured';
  return crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${body}`)
    .digest('hex');
}

export function runHostDiagnostics(dbMode: string, agentConnected: boolean): HostDiagnosticResult {
  const cpus = os.cpus();
  const totalMemMb = Math.round(os.totalmem() / 1024 / 1024);
  const freeMemMb = Math.round(os.freemem() / 1024 / 1024);
  const kvmDevicePresent = fs.existsSync('/dev/kvm');
  let nestedVirt = 'unknown';

  try {
    if (fs.existsSync('/sys/module/kvm_intel/parameters/nested')) {
      nestedVirt = fs.readFileSync('/sys/module/kvm_intel/parameters/nested', 'utf8').trim();
    } else if (fs.existsSync('/sys/module/kvm_amd/parameters/nested')) {
      nestedVirt = fs.readFileSync('/sys/module/kvm_amd/parameters/nested', 'utf8').trim();
    }
  } catch {
    nestedVirt = 'unavailable';
  }

  const checks: HostDiagnosticResult['checks'] = [
    {
      id: 'os',
      label: 'Host OS & Runtime',
      status: 'pass',
      detail: `${os.type()} ${os.release()} (${os.arch()}) · Node ${process.version}`,
    },
    {
      id: 'kvm',
      label: 'KVM Acceleration (/dev/kvm)',
      status: kvmDevicePresent ? 'pass' : 'warn',
      detail: kvmDevicePresent
        ? '/dev/kvm detected and accessible for hardware-assisted QEMU guests.'
        : 'Preview container has no /dev/kvm device. Run installer/install.sh on an Ubuntu KVM VPS for live VM boot.',
      code: kvmDevicePresent ? undefined : 'KVM_UNAVAILABLE',
    },
    {
      id: 'nested',
      label: 'Nested Virtualization',
      status: nestedVirt === 'Y' || nestedVirt === '1' ? 'pass' : 'warn',
      detail:
        nestedVirt === 'Y' || nestedVirt === '1'
          ? 'Nested virtualization parameter is enabled.'
          : 'Nested KVM parameter not detected in current environment (expected inside non-nested containers).',
      code: nestedVirt === 'Y' || nestedVirt === '1' ? undefined : 'NESTED_VIRT_DISABLED',
    },
    {
      id: 'database',
      label: 'Database Engine',
      status: 'pass',
      detail:
        dbMode === 'postgres'
          ? 'Connected to integrated PostgreSQL server.'
          : 'Running integrated persistent store (switches automatically to PostgreSQL when PG* env vars are set on Ubuntu).',
    },
    {
      id: 'agent',
      label: 'Node Agent Link',
      status: agentConnected ? 'pass' : 'warn',
      detail: agentConnected
        ? 'Single-node agent channel authenticated and reporting capacity.'
        : 'Node Agent heartbeat pending restart.',
      code: agentConnected ? undefined : 'NODE_AGENT_DISCONNECTED',
    },
    {
      id: 'memory',
      label: 'Host Memory Headroom',
      status: totalMemMb >= 4096 ? 'pass' : 'warn',
      detail: `${totalMemMb} MB detected · ${freeMemMb} MB currently free in runtime.`,
    },
  ];

  const hasFail = checks.some((c) => c.status === 'fail');
  const hasWarn = checks.some((c) => c.status === 'warn');

  return {
    checkedAt: new Date().toISOString(),
    overall: hasFail ? 'attention' : hasWarn ? 'degraded' : 'ready',
    mode: kvmDevicePresent ? 'libvirt-live' : 'integrated-sandbox',
    checks,
    system: {
      platform: `${os.type()} ${os.release()}`,
      arch: os.arch(),
      cpuModel: cpus[0]?.model || 'Virtual CPU',
      cpuCores: cpus.length || 1,
      totalMemMb,
      freeMemMb,
      uptimeHours: Math.round((os.uptime() / 3600) * 10) / 10,
      kvmDevicePresent,
      nestedVirt,
    },
  };
}
