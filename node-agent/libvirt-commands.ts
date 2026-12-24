import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const SAFE_NAME = /^[a-zA-Z0-9._-]{3,63}$/;
const SAFE_IP = /^\d{1,3}(\.\d{1,3}){3}$/;

export interface VmProvisionSpec {
  domainName: string;
  hostname: string;
  ramMb: number;
  cpuCores: number;
  diskGb: number;
  baseImagePath: string;
  storageDir: string;
  networkBridge: string;
  ipAddress: string;
  sshPublicKey?: string;
}

function assertSafeIdentifier(value: string, label: string): void {
  if (!SAFE_NAME.test(value)) {
    throw new Error(`Invalid ${label}: only alphanumeric characters, dots, dashes, and underscores are allowed.`);
  }
}

export async function listLibvirtDomains(): Promise<Array<{ name: string; state: string }>> {
  const { stdout } = await execFileAsync('virsh', ['list', '--all'], { timeout: 10000 });
  const lines = stdout.split('\n').slice(2);
  const domains: Array<{ name: string; state: string }> = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/\s+/);
    if (parts.length >= 3) {
      domains.push({ name: parts[1], state: parts.slice(2).join(' ') });
    }
  }
  return domains;
}

export async function controlDomain(
  domainName: string,
  action: 'start' | 'shutdown' | 'destroy' | 'reboot'
): Promise<string> {
  assertSafeIdentifier(domainName, 'domainName');
  const { stdout } = await execFileAsync('virsh', [action, domainName], { timeout: 30000 });
  return stdout.trim();
}

export async function createCloudInitSeed(spec: VmProvisionSpec, workDir: string): Promise<string> {
  assertSafeIdentifier(spec.domainName, 'domainName');
  if (!SAFE_IP.test(spec.ipAddress)) {
    throw new Error('Invalid IPv4 address format.');
  }
  fs.mkdirSync(workDir, { recursive: true, mode: 0o700 });

  const userDataPath = path.join(workDir, 'user-data');
  const metaDataPath = path.join(workDir, 'meta-data');
  const seedIsoPath = path.join(spec.storageDir, `${spec.domainName}-seed.iso`);

  const userData = [
    '#cloud-config',
    `hostname: ${spec.hostname}`,
    `fqdn: ${spec.hostname}`,
    'manage_etc_hosts: true',
    'package_update: true',
    'packages:',
    '  - qemu-guest-agent',
    '  - openssh-server',
    spec.sshPublicKey ? 'ssh_authorized_keys:' : '',
    spec.sshPublicKey ? `  - ${spec.sshPublicKey.trim()}` : '',
    'runcmd:',
    '  - systemctl enable --now qemu-guest-agent',
  ]
    .filter(Boolean)
    .join('\n');

  const metaData = `instance-id: ${spec.domainName}\nlocal-hostname: ${spec.hostname}\n`;
  fs.writeFileSync(userDataPath, userData + '\n', { mode: 0o600 });
  fs.writeFileSync(metaDataPath, metaData, { mode: 0o600 });

  await execFileAsync('cloud-localds', [seedIsoPath, userDataPath, metaDataPath], { timeout: 30000 });
  return seedIsoPath;
}

export async function createVmDiskAndDefine(spec: VmProvisionSpec): Promise<{ diskPath: string; seedPath: string }> {
  assertSafeIdentifier(spec.domainName, 'domainName');
  const resolvedBase = path.resolve(spec.baseImagePath);
  const resolvedStorage = path.resolve(spec.storageDir);
  if (!fs.existsSync(resolvedBase)) {
    throw new Error(`Base cloud image not found at ${resolvedBase}.`);
  }

  const diskPath = path.join(resolvedStorage, `${spec.domainName}.qcow2`);
  await execFileAsync(
    'qemu-img',
    ['create', '-f', 'qcow2', '-F', 'qcow2', '-b', resolvedBase, diskPath, `${spec.diskGb}G`],
    { timeout: 60000 }
  );

  const workDir = path.join('/var/lib/arixa-vps/cloud-init', spec.domainName);
  const seedPath = await createCloudInitSeed(spec, workDir);

  await execFileAsync(
    'virt-install',
    [
      '--name', spec.domainName,
      '--memory', String(spec.ramMb),
      '--vcpus', String(spec.cpuCores),
      '--disk', `path=${diskPath},format=qcow2,bus=virtio`,
      '--disk', `path=${seedPath},device=cdrom`,
      '--os-variant', 'ubuntu24.04',
      '--virt-type', 'kvm',
      '--network', `bridge=${spec.networkBridge},model=virtio`,
      '--graphics', 'vnc,listen=127.0.0.1',
      '--noautoconsole',
      '--import',
    ],
    { timeout: 90000 }
  );

  // Verify domain actually reached running state before reporting success
  const domains = await listLibvirtDomains();
  const created = domains.find((d) => d.name === spec.domainName);
  if (!created || !created.state.toLowerCase().includes('running')) {
    throw new Error(`Domain ${spec.domainName} defined but failed running-state verification.`);
  }

  return { diskPath, seedPath };
}
