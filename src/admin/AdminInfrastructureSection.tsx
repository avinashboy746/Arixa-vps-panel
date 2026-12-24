import { Plus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { apiRequest } from '../api.ts';
import { MetricBar } from '../components/MetricBar.tsx';
import { StatusText } from '../components/StatusText.tsx';
import type { AdminOverviewData } from '../types.ts';

const NODE_HARDWARE_IMG = '/src/assets/images/arixa_node_hardware_1798127902278.jpg';

interface AdminInfrastructureSectionProps {
  mode: 'nodes' | 'ips' | 'plans';
  data: AdminOverviewData;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'ok' | 'err') => void;
}

export function AdminInfrastructureSection({
  mode,
  data,
  onRefresh,
  onToast,
}: AdminInfrastructureSectionProps) {
  const [ipAddr, setIpAddr] = useState('');
  const [ipSubnet, setIpSubnet] = useState('185.204.42.0/24');
  const [ipGateway, setIpGateway] = useState('185.204.42.1');
  const [planName, setPlanName] = useState('');
  const [planRamGb, setPlanRamGb] = useState(8);
  const [planCpu, setPlanCpu] = useState(4);
  const [planDisk, setPlanDisk] = useState(160);
  const [planBw, setPlanBw] = useState(8);
  const [planPrice, setPlanPrice] = useState(34);
  const [planDesc, setPlanDesc] = useState('');

  async function handleAddIp(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/ips', {
        method: 'POST',
        body: JSON.stringify({ address: ipAddr.trim(), subnet: ipSubnet.trim(), gateway: ipGateway.trim() }),
      });
      setIpAddr('');
      await onRefresh();
      onToast('IPv4 address added to pool.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    }
  }

  async function handleAddPlan(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/plans', {
        method: 'POST',
        body: JSON.stringify({
          name: planName.trim(),
          ramMb: Number(planRamGb) * 1024,
          cpuCores: Number(planCpu),
          diskGb: Number(planDisk),
          bandwidthTb: Number(planBw),
          monthlyPriceUsd: Number(planPrice),
          description: planDesc.trim(),
        }),
      });
      setPlanName('');
      setPlanDesc('');
      await onRefresh();
      onToast('VPS plan saved.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    }
  }

  if (mode === 'nodes') {
    const node = data.nodes[0];
    const cap = node?.capacity || data.capacity;
    return (
      <div className="space-y-6">
        {node && (
          <div className="arixa-glass overflow-hidden rounded-2xl">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="relative min-h-[220px] lg:col-span-5">
                <img
                  src={NODE_HARDWARE_IMG}
                  alt="Anodized slate-blue KVM host server chassis"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[#061028]/30 to-[#0a1530]" />
              </div>
              <div className="flex flex-col justify-between p-6 lg:col-span-7">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-xl font-bold text-white">{node.name}</h3>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {node.hostname} · {node.location}
                      </p>
                    </div>
                    <StatusText status={node.status} />
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-4 text-xs sm:grid-cols-3">
                    <div>
                      <p className="text-slate-400">Hypervisor</p>
                      <p className="mt-1 font-mono text-slate-100">{node.hypervisor}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Operating System</p>
                      <p className="mt-1 font-medium text-slate-100">{node.ubuntuVersion}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Kernel</p>
                      <p className="mt-1 font-mono text-slate-100">{node.kernelVersion}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Bridge / Pool</p>
                      <p className="mt-1 font-mono text-slate-100">
                        {node.networkBridge} · {node.libvirtPool}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Node Agent Port</p>
                      <p className="mt-1 font-mono text-slate-100">127.0.0.1:{node.agentPort}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Primary IPv4</p>
                      <p className="mt-1 font-mono text-slate-100">{node.ipAddress}</p>
                    </div>
                  </div>
                </div>
                <p className="mt-5 border-t border-blue-900/40 pt-3 text-xs text-slate-400">
                  Single-node architecture: Panel backend, PostgreSQL database, and KVM Node Agent run together on this Ubuntu server with HMAC-authenticated loopback communication.
                </p>
              </div>
            </div>
          </div>
        )}

        {cap && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="arixa-glass rounded-xl p-6 space-y-4">
              <h3 className="font-display text-base font-semibold text-white">Memory Reservation Breakdown</h3>
              <MetricBar
                label="Allocated to VPS"
                valueLabel={`${(cap.allocatedRamMb / 1024).toFixed(1)} GB`}
                percent={(cap.allocatedRamMb / cap.totalRamMb) * 100}
                tone="blue"
              />
              <MetricBar
                label="Host + Panel Reserved"
                valueLabel={`${(cap.reservedRamMb / 1024).toFixed(1)} GB`}
                percent={(cap.reservedRamMb / cap.totalRamMb) * 100}
                tone="indigo"
              />
              <MetricBar
                label="Available for New VMs"
                valueLabel={`${(cap.availableRamMb / 1024).toFixed(1)} GB`}
                percent={(cap.availableRamMb / cap.totalRamMb) * 100}
                tone="emerald"
              />
            </div>

            <div className="arixa-glass rounded-xl p-6">
              <h3 className="font-display text-base font-semibold text-white">Capacity Check by Plan</h3>
              <p className="mt-1 text-xs text-slate-400">
                Real-time eligibility enforced by the provisioning controller
              </p>
              <div className="mt-4 divide-y divide-blue-900/30 text-xs">
                {[
                  { label: 'ARIXA 4GB (2 vCPU · 80 GB)', ok: cap.canDeploy4Gb },
                  { label: 'ARIXA 8GB (4 vCPU · 160 GB)', ok: cap.canDeploy8Gb },
                  { label: 'ARIXA 16GB (6 vCPU · 320 GB)', ok: cap.canDeploy16Gb },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between py-3">
                    <span className="font-medium text-slate-200">{row.label}</span>
                    <StatusText status={row.ok ? 'available' : 'insufficient'} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'ips') {
    return (
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="arixa-glass overflow-hidden rounded-xl xl:col-span-8">
          <div className="border-b border-blue-900/40 px-5 py-4">
            <h3 className="font-display text-base font-semibold text-white">IPv4 Address Pool</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-blue-900/30 text-slate-400">
                  <th className="px-5 py-3 font-medium">Address</th>
                  <th className="px-4 py-3 font-medium">Subnet</th>
                  <th className="px-4 py-3 font-medium">Gateway</th>
                  <th className="px-4 py-3 font-medium">Assigned VPS</th>
                  <th className="px-5 py-3 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-900/25">
                {data.ips.map((ip) => {
                  const vm = data.vps.find((v) => v.id === ip.assignedVpsId);
                  return (
                    <tr key={ip.id} className="hover:bg-blue-950/35">
                      <td className="px-5 py-3 font-mono tabular-nums text-white">{ip.address}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-400">{ip.subnet}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-400">{ip.gateway}</td>
                      <td className="px-4 py-3 text-slate-300">{vm ? vm.hostname : '—'}</td>
                      <td className="px-5 py-3 text-right">
                        <StatusText status={ip.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <form onSubmit={handleAddIp} className="arixa-glass h-fit rounded-xl p-6 space-y-4 xl:col-span-4">
          <h3 className="font-display text-base font-semibold text-white">Add IPv4 Address</h3>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">IPv4 Address</label>
            <input
              type="text"
              required
              value={ipAddr}
              onChange={(e) => setIpAddr(e.target.value)}
              placeholder="185.204.42.21"
              className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">CIDR Subnet</label>
            <input
              type="text"
              required
              value={ipSubnet}
              onChange={(e) => setIpSubnet(e.target.value)}
              className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Gateway</label>
            <input
              type="text"
              required
              value={ipGateway}
              onChange={(e) => setIpGateway(e.target.value)}
              className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="arixa-gradient-btn flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>Add to Pool</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {data.plans.map((plan) => {
          const cap = data.capacity;
          const canDeploy = cap
            ? cap.availableRamMb >= plan.ramMb &&
              cap.availableDiskGb >= plan.diskGb &&
              cap.availableCpuCores >= plan.cpuCores
            : false;
          return (
            <div key={plan.id} className="arixa-glass flex flex-col justify-between rounded-xl p-6">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-lg font-semibold text-white">{plan.name}</h3>
                  <StatusText status={canDeploy ? 'available' : 'insufficient'} />
                </div>
                <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-white">
                  ${plan.monthlyPriceUsd}
                  <span className="text-xs font-normal text-slate-400"> / mo</span>
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">{plan.description}</p>
                <div className="mt-5 divide-y divide-blue-900/30 border-t border-blue-900/30 text-xs">
                  <div className="flex justify-between py-2.5">
                    <span className="text-slate-400">Memory</span>
                    <span className="font-mono tabular-nums text-slate-200">{Math.round(plan.ramMb / 1024)} GB RAM</span>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <span className="text-slate-400">Processor</span>
                    <span className="font-mono tabular-nums text-slate-200">{plan.cpuCores} vCPU</span>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <span className="text-slate-400">NVMe Disk</span>
                    <span className="font-mono tabular-nums text-slate-200">{plan.diskGb} GB</span>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <span className="text-slate-400">Bandwidth</span>
                    <span className="font-mono tabular-nums text-slate-200">{plan.bandwidthTb} TB / mo</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleAddPlan} className="arixa-glass rounded-xl p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-white">Create Custom Plan</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <input
            type="text"
            required
            value={planName}
            onChange={(e) => setPlanName(e.target.value)}
            placeholder="Plan Name"
            className="rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
          />
          <input
            type="number"
            required
            min={1}
            value={planRamGb}
            onChange={(e) => setPlanRamGb(Number(e.target.value))}
            placeholder="RAM GB"
            className="rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
          />
          <input
            type="number"
            required
            min={1}
            value={planCpu}
            onChange={(e) => setPlanCpu(Number(e.target.value))}
            placeholder="vCPU"
            className="rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
          />
          <input
            type="number"
            required
            min={20}
            value={planDisk}
            onChange={(e) => setPlanDisk(Number(e.target.value))}
            placeholder="Disk GB"
            className="rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
          />
          <input
            type="number"
            required
            min={1}
            value={planBw}
            onChange={(e) => setPlanBw(Number(e.target.value))}
            placeholder="TB BW"
            className="rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
          />
          <input
            type="number"
            required
            min={1}
            value={planPrice}
            onChange={(e) => setPlanPrice(Number(e.target.value))}
            placeholder="USD / mo"
            className="rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={planDesc}
            onChange={(e) => setPlanDesc(e.target.value)}
            placeholder="Short workload description..."
            className="flex-1 rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            className="arixa-gradient-btn rounded-lg px-5 py-2 text-xs font-semibold text-white whitespace-nowrap"
          >
            Save Plan
          </button>
        </div>
      </form>
    </div>
  );
}
