import {
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  Square,
  Terminal,
  Trash2,
} from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { apiRequest } from '../api.ts';
import { ConsoleViewer } from '../components/ConsoleViewer.tsx';
import { Modal } from '../components/Modal.tsx';
import { StatusText } from '../components/StatusText.tsx';
import type { AdminOverviewData, VpsItem } from '../types.ts';

interface AdminVpsSectionProps {
  data: AdminOverviewData;
  createModalOpen: boolean;
  onSetCreateModalOpen: (open: boolean) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'ok' | 'err') => void;
}

export function AdminVpsSection({
  data,
  createModalOpen,
  onSetCreateModalOpen,
  onRefresh,
  onToast,
}: AdminVpsSectionProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [consoleVm, setConsoleVm] = useState<VpsItem | null>(null);
  const [reinstallVm, setReinstallVm] = useState<VpsItem | null>(null);
  const [reinstallOs, setReinstallOs] = useState(data.osTemplates[0] || '');

  // Create VPS form state
  const availableIps = data.ips.filter((i) => i.status === 'available');
  const [hostname, setHostname] = useState('');
  const [customerId, setCustomerId] = useState(data.customers[0]?.id || '');
  const [planId, setPlanId] = useState(data.plans[0]?.id || 'plan_4g');
  const [ramMb, setRamMb] = useState(4096);
  const [cpuCores, setCpuCores] = useState(2);
  const [diskGb, setDiskGb] = useState(80);
  const [osTemplate, setOsTemplate] = useState(data.osTemplates[0] || '');
  const [ipAddress, setIpAddress] = useState(availableIps[0]?.address || '185.204.42.16');
  const [sshPort, setSshPort] = useState(data.settings.defaultSshPort || 2222);
  const [expiryDays, setExpiryDays] = useState(30);
  const [formError, setFormError] = useState('');
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.vps.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (!q) return true;
      return (
        v.hostname.toLowerCase().includes(q) ||
        v.ipAddress.includes(q) ||
        v.osTemplate.toLowerCase().includes(q)
      );
    });
  }, [data.vps, query, statusFilter]);

  function customerName(id: string) {
    return data.customers.find((c) => c.id === id)?.name || 'Unknown';
  }

  function applyPlan(nextPlanId: string) {
    setPlanId(nextPlanId);
    const plan = data.plans.find((p) => p.id === nextPlanId);
    if (plan) {
      setRamMb(plan.ramMb);
      setCpuCores(plan.cpuCores);
      setDiskGb(plan.diskGb);
    }
  }

  async function handleAction(vm: VpsItem, action: string, extra?: Record<string, unknown>) {
    setBusyId(vm.id);
    try {
      await apiRequest(`/api/vps/${vm.id}/action`, {
        method: 'POST',
        body: JSON.stringify({ action, ...extra }),
      });
      await onRefresh();
      onToast(`${vm.hostname}: ${action} completed.`);
    } catch (err) {
      onToast((err as Error).message, 'err');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    setCreating(true);
    try {
      await apiRequest('/api/admin/vps', {
        method: 'POST',
        body: JSON.stringify({
          hostname: hostname.trim(),
          customerId,
          nodeId: data.nodes[0]?.id || 'node_primary_01',
          planId,
          ramMb: Number(ramMb),
          cpuCores: Number(cpuCores),
          diskGb: Number(diskGb),
          osTemplate,
          ipAddress: ipAddress.trim(),
          sshPort: Number(sshPort),
          networkBridge: data.nodes[0]?.networkBridge || 'arixa-br0',
          expiryDays: Number(expiryDays),
        }),
      });
      await onRefresh();
      onSetCreateModalOpen(false);
      setHostname('');
      onToast('Virtual machine provisioned and verified.');
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setCreating(false);
    }
  }

  const cap = data.capacity;

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search hostname, IP, OS..."
              className="w-full rounded-lg border border-blue-900/50 bg-[#060f26] py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-blue-900/40 bg-[#060f26] p-1">
            {['all', 'running', 'stopped', 'suspended'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-blue-600/35 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError('');
            setIpAddress(data.ips.find((i) => i.status === 'available')?.address || '');
            onSetCreateModalOpen(true);
          }}
          className="arixa-gradient-btn flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Create VPS</span>
        </button>
      </div>

      {/* VPS Table */}
      <div className="arixa-glass overflow-hidden rounded-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-blue-900/40 bg-[#07112b]/70 text-slate-400">
                <th className="px-5 py-3 font-medium">Instance</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">IP / SSH</th>
                <th className="px-4 py-3 font-medium">Resources</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Expiry</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-900/25">
              {filtered.map((vm) => (
                <tr key={vm.id} className="transition-colors hover:bg-blue-950/35">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-white">{vm.hostname}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {vm.osTemplate} · {vm.libvirtDomain}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 text-slate-300">{customerName(vm.customerId)}</td>
                  <td className="px-4 py-3.5 font-mono tabular-nums text-slate-200">
                    {vm.ipAddress}
                    <span className="text-slate-500">:{vm.sshPort}</span>
                  </td>
                  <td className="px-4 py-3.5 font-mono tabular-nums text-slate-300">
                    {vm.cpuCores} vCPU · {Math.round(vm.ramMb / 1024)} GB · {vm.diskGb} GB
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusText status={vm.status} />
                  </td>
                  <td className="px-4 py-3.5 font-mono tabular-nums text-slate-400">
                    {new Date(vm.expiresAt).toLocaleDateString()}
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-end gap-1">
                      {vm.status !== 'running' && vm.status !== 'suspended' && (
                        <button
                          type="button"
                          disabled={busyId === vm.id}
                          onClick={() => handleAction(vm, 'start')}
                          title="Start VPS"
                          className="rounded-md p-1.5 text-emerald-300 hover:bg-emerald-900/30 disabled:opacity-40"
                        >
                          <Play className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {vm.status === 'running' && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === vm.id}
                            onClick={() => handleAction(vm, 'stop')}
                            title="Stop VPS"
                            className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800/70 disabled:opacity-40"
                          >
                            <Square className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === vm.id}
                            onClick={() => handleAction(vm, 'restart')}
                            title="Restart VPS"
                            className="rounded-md p-1.5 text-sky-300 hover:bg-sky-900/30 disabled:opacity-40"
                          >
                            <RotateCw className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setConsoleVm(vm)}
                        title="Serial Console"
                        className="rounded-md p-1.5 text-blue-300 hover:bg-blue-900/40"
                      >
                        <Terminal className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => { setReinstallVm(vm); setReinstallOs(vm.osTemplate); }}
                        title="Reinstall OS"
                        className="rounded-md p-1.5 text-indigo-300 hover:bg-indigo-900/35"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === vm.id}
                        onClick={() => handleAction(vm, vm.status === 'suspended' ? 'unsuspend' : 'suspend')}
                        title={vm.status === 'suspended' ? 'Unsuspend VPS' : 'Suspend VPS'}
                        className="rounded-md p-1.5 text-amber-300 hover:bg-amber-900/30 disabled:opacity-40"
                      >
                        <Pause className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === vm.id}
                        onClick={() => handleAction(vm, 'delete')}
                        title="Delete VPS"
                        className="rounded-md p-1.5 text-rose-300 hover:bg-rose-900/30 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                    No VPS instances match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create VPS Modal */}
      <Modal
        open={createModalOpen}
        title="Provision New KVM Virtual Machine"
        subtitle={
          cap
            ? `Available after reservations: ${(cap.availableRamMb / 1024).toFixed(1)} GB RAM · ${cap.availableCpuCores} vCPU · ${cap.availableDiskGb} GB storage`
            : undefined
        }
        onClose={() => onSetCreateModalOpen(false)}
      >
        {formError && (
          <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
            {formError}
          </div>
        )}
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Hostname</label>
              <input
                type="text"
                required
                value={hostname}
                onChange={(e) => setHostname(e.target.value)}
                placeholder="app-node-01.example.com"
                className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Customer</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
              >
                {data.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.email})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Plan Preset</label>
              <select
                value={planId}
                onChange={(e) => applyPlan(e.target.value)}
                className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
              >
                {data.plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({Math.round(p.ramMb / 1024)}GB)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Operating System</label>
              <select
                value={osTemplate}
                onChange={(e) => setOsTemplate(e.target.value)}
                className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
              >
                {data.osTemplates.map((os) => (
                  <option key={os} value={os}>
                    {os}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">IPv4 Address</label>
              <input
                type="text"
                required
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                placeholder="185.204.42.16"
                className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">RAM (MB)</label>
              <input
                type="number"
                required
                min={1024}
                step={1024}
                value={ramMb}
                onChange={(e) => setRamMb(Number(e.target.value))}
                className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">vCPU</label>
              <input
                type="number"
                required
                min={1}
                value={cpuCores}
                onChange={(e) => setCpuCores(Number(e.target.value))}
                className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Disk (GB)</label>
              <input
                type="number"
                required
                min={20}
                value={diskGb}
                onChange={(e) => setDiskGb(Number(e.target.value))}
                className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">SSH Port</label>
              <input
                type="number"
                required
                min={22}
                max={65535}
                value={sshPort}
                onChange={(e) => setSshPort(Number(e.target.value))}
                className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Expiry (Days)</label>
              <input
                type="number"
                required
                min={1}
                value={expiryDays}
                onChange={(e) => setExpiryDays(Number(e.target.value))}
                className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <p className="text-xs text-slate-400">
            Allocation safety guard blocks unsafe RAM/CPU/Disk overcommit and IPv4 conflicts automatically. On Ubuntu KVM hosts, provisioning runs Cloud-init + libvirt and verifies running state before completing.
          </p>

          <div className="flex items-center justify-end gap-3 border-t border-blue-900/40 pt-4">
            <button
              type="button"
              onClick={() => onSetCreateModalOpen(false)}
              className="rounded-lg border border-blue-900/50 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-blue-950/50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="arixa-gradient-btn rounded-lg px-5 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {creating ? 'Provisioning...' : 'Provision & Verify VM'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Serial Console Modal */}
      <Modal
        open={Boolean(consoleVm)}
        title={consoleVm ? `Serial Console · ${consoleVm.hostname}` : 'Console'}
        subtitle={consoleVm ? `libvirt domain ${consoleVm.libvirtDomain} · ${consoleVm.ipAddress}:${consoleVm.sshPort}` : undefined}
        onClose={() => setConsoleVm(null)}
        maxWidth="max-w-3xl"
      >
        {consoleVm && <ConsoleViewer vps={consoleVm} />}
      </Modal>

      {/* Reinstall OS Modal */}
      <Modal
        open={Boolean(reinstallVm)}
        title={reinstallVm ? `Reinstall OS · ${reinstallVm.hostname}` : 'Reinstall OS'}
        subtitle="Select the operating system image applied via Cloud-init."
        onClose={() => setReinstallVm(null)}
        maxWidth="max-w-md"
      >
        {reinstallVm && (
          <div className="space-y-4">
            <select
              value={reinstallOs}
              onChange={(e) => setReinstallOs(e.target.value)}
              className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
            >
              {data.osTemplates.map((os) => (
                <option key={os} value={os}>
                  {os}
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setReinstallVm(null)}
                className="rounded-lg border border-blue-900/50 px-4 py-2 text-xs font-medium text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = reinstallVm;
                  setReinstallVm(null);
                  await handleAction(target, 'reinstall', { osTemplate: reinstallOs });
                }}
                className="arixa-gradient-btn rounded-lg px-4 py-2 text-xs font-semibold text-white"
              >
                Confirm Reinstall
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
