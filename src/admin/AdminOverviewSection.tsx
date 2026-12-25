import { Palette, Plus, Server, ShieldAlert } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MetricBar } from '../components/MetricBar.tsx';
import { StatusText } from '../components/StatusText.tsx';
import type { AdminOverviewData } from '../types.ts';

interface AdminOverviewSectionProps {
  data: AdminOverviewData;
  onOpenCreateVps: () => void;
  onNavigate: (tab: string) => void;
}

export function AdminOverviewSection({
  data,
  onOpenCreateVps,
  onNavigate,
}: AdminOverviewSectionProps) {
  const { metrics, capacity, telemetry, vps, activityLogs, errorEvents, settings } = data;
  const branding = settings.branding;
  const unresolved = errorEvents.filter((e) => !e.resolved);

  const fmtGb = (mb: number) => `${(mb / 1024).toFixed(1)} GB`;

  return (
    <div className="space-y-6">
      {/* Custom Hero Banner */}
      {branding?.showBannerOnDashboard !== false && (
        <div className="arixa-glass arixa-accent-top relative overflow-hidden rounded-2xl">
          {branding?.bannerImageUrl && (
            <img
              src={branding.bannerImageUrl}
              alt={branding.bannerTitle || 'Dashboard banner'}
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          <div
            className="absolute inset-0"
            style={{
              background: branding?.bannerImageUrl
                ? `linear-gradient(100deg, rgba(4,9,13,${Math.max(0.55, (branding.bannerOverlayOpacity ?? 54) / 100)}) 0%, rgba(9,17,24,${Math.min(0.95, (branding.bannerOverlayOpacity ?? 54) / 100 + 0.14)}) 100%)`
                : 'linear-gradient(115deg, #06141a 0%, #09212a 55%, #0c2b2f 100%)',
            }}
          />
          <div className="relative z-10 flex flex-col gap-5 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-medium" style={{ color: 'var(--arixa-accent-text)' }}>
                {branding?.brandSubtitle || 'Cloud VPS & Game Hosting'} · Node {data.nodes[0]?.name || 'ax-lon-01'}
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl [text-wrap:balance]">
                {branding?.bannerTitle || 'ARIXA Control Center'}
              </h2>
              <p className="mt-2 text-sm text-slate-200/90">
                {branding?.bannerSubtitle ||
                  'Single-node KVM hypervisor, automated provisioning, and integrated Node Agent.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('branding')}
                className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-black/45 px-4 py-2.5 text-xs font-medium text-slate-100 backdrop-blur-sm transition-all hover:bg-white/15 whitespace-nowrap"
              >
                <Palette className="h-3.5 w-3.5" style={{ color: 'var(--arixa-accent-text)' }} />
                <span>Customize Banner & Theme</span>
              </button>
              <button
                type="button"
                onClick={onOpenCreateVps}
                className="arixa-gradient-btn inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>Deploy VPS</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Primary KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="arixa-glass arixa-accent-top arixa-fade-slide rounded-xl p-5 hover:-translate-y-0.5">
          <p className="text-xs text-slate-400">Total Customers</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-white">
            {metrics.totalCustomers}
          </p>
          <p className="mt-1 text-xs text-slate-400">Registered accounts</p>
        </div>
        <div className="arixa-glass arixa-accent-top arixa-fade-slide rounded-xl p-5 hover:-translate-y-0.5" style={{ animationDelay: '50ms' }}>
          <p className="text-xs text-slate-400">Total VPS</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-white">
            {metrics.totalVps}
          </p>
          <p className="mt-1 text-xs text-slate-400">Provisioned guests</p>
        </div>
        <div className="arixa-glass arixa-accent-top arixa-fade-slide rounded-xl p-5 hover:-translate-y-0.5" style={{ animationDelay: '100ms' }}>
          <p className="text-xs text-slate-400">Active VPS</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-300">
            {metrics.activeVps}
          </p>
          <p className="mt-1 text-xs text-slate-400">Running on KVM</p>
        </div>
        <div className="arixa-glass arixa-accent-top arixa-fade-slide rounded-xl p-5 hover:-translate-y-0.5" style={{ animationDelay: '150ms' }}>
          <p className="text-xs text-slate-400">Offline VPS</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-200">
            {metrics.offlineVps}
          </p>
          <p className="mt-1 text-xs text-slate-400">Powered down</p>
        </div>
        <div className="arixa-glass arixa-accent-top arixa-fade-slide col-span-2 rounded-xl p-5 hover:-translate-y-0.5 lg:col-span-1" style={{ animationDelay: '200ms' }}>
          <p className="text-xs text-slate-400">Suspended VPS</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-rose-300">
            {metrics.suspendedVps}
          </p>
          <p className="mt-1 text-xs text-slate-400">Billing or policy hold</p>
        </div>
      </div>

      {/* Attention Banner when unresolved errors exist */}
      {unresolved.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-950/25 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <div>
              <p className="text-sm font-medium text-amber-100">
                {unresolved.length} unresolved diagnostic notice{unresolved.length > 1 ? 's' : ''}
              </p>
              <p className="mt-0.5 text-xs text-amber-200/80">{unresolved[0].message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('diagnostics')}
            className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-3.5 py-2 text-xs font-medium text-amber-100 transition-colors hover:bg-amber-500/25 whitespace-nowrap shrink-0"
          >
            Inspect Diagnostics
          </button>
        </div>
      )}

      {/* Telemetry Chart + Safe Resource Allocation */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="arixa-glass rounded-xl p-6 xl:col-span-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-white">Host Utilization (24h)</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                CPU load, memory allocation, and disk I/O reported by the single-node agent
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-blue-400" />
                CPU %
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-indigo-400" />
                RAM %
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={telemetry} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="cpuAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="ramAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(56,97,173,0.18)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="time" stroke="#7c93bd" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#7c93bd" fontSize={11} tickLine={false} axisLine={false} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#071129',
                    borderColor: 'rgba(59,130,246,0.35)',
                    borderRadius: 10,
                    fontSize: 12,
                    color: '#e6eefc',
                  }}
                />
                <Area type="monotone" dataKey="cpu" name="CPU %" stroke="#3B82F6" strokeWidth={2} fill="url(#cpuAreaGrad)" />
                <Area type="monotone" dataKey="ram" name="RAM %" stroke="#6366F1" strokeWidth={2} fill="url(#ramAreaGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="arixa-glass flex flex-col justify-between rounded-xl p-6 xl:col-span-4">
          <div className="space-y-5">
            <div>
              <h3 className="font-display text-base font-semibold text-white">Resource Allocation Guard</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Real capacity after OS and panel reservations
              </p>
            </div>

            {capacity && (
              <div className="space-y-4">
                <MetricBar
                  label="Host CPU"
                  valueLabel={`${capacity.allocatedCpuCores} / ${capacity.totalCpuCores} vCPU`}
                  percent={(capacity.allocatedCpuCores / capacity.totalCpuCores) * 100}
                  tone="blue"
                />
                <MetricBar
                  label="Physical RAM"
                  valueLabel={`${fmtGb(capacity.allocatedRamMb + capacity.reservedRamMb)} / ${fmtGb(capacity.totalRamMb)}`}
                  percent={((capacity.allocatedRamMb + capacity.reservedRamMb) / capacity.totalRamMb) * 100}
                  tone="indigo"
                />
                <MetricBar
                  label="Storage Pool"
                  valueLabel={`${capacity.allocatedDiskGb} / ${capacity.totalDiskGb} GB`}
                  percent={(capacity.allocatedDiskGb / capacity.totalDiskGb) * 100}
                  tone="blue"
                />

                <div className="divide-y divide-blue-900/40 border-t border-blue-900/40 pt-3 text-xs">
                  <div className="flex justify-between py-2">
                    <span className="text-slate-400">Host Reserved RAM</span>
                    <span className="font-mono tabular-nums text-slate-200">{fmtGb(capacity.hostReservedRamMb)}</span>
                  </div>
                  <div className="flex justify-between py-2">
                    <span className="text-slate-400">Panel Reserved RAM</span>
                    <span className="font-mono tabular-nums text-slate-200">{fmtGb(capacity.panelReservedRamMb)}</span>
                  </div>
                  <div className="flex justify-between py-2">
                    <span className="text-slate-400">Available for New VPS</span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-300">{fmtGb(capacity.availableRamMb)}</span>
                  </div>
                  <div className="flex justify-between py-2">
                    <span className="text-slate-400">Safe Plan Eligibility</span>
                    <span className="font-mono text-slate-200">
                      {[
                        capacity.canDeploy4Gb ? '4GB' : null,
                        capacity.canDeploy8Gb ? '8GB' : null,
                        capacity.canDeploy16Gb ? '16GB' : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'None'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenCreateVps}
            className="arixa-gradient-btn mt-5 flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-white transition-all"
          >
            <Plus className="h-4 w-4" />
            <span>Deploy New VPS</span>
          </button>
        </div>
      </div>

      {/* Bottom Split: Recent Instances & Activity Log */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="arixa-glass rounded-xl p-6 xl:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-white">Managed Instances</h3>
            <button
              type="button"
              onClick={() => onNavigate('vps')}
              className="text-xs font-medium text-sky-300 hover:text-sky-200 whitespace-nowrap"
            >
              View All VPS
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-blue-900/40 text-slate-400">
                  <th className="pb-2.5 pr-4 font-medium">Hostname</th>
                  <th className="pb-2.5 pr-4 font-medium">IPv4</th>
                  <th className="pb-2.5 pr-4 font-medium">Spec</th>
                  <th className="pb-2.5 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-900/25">
                {vps.slice(0, 5).map((vm) => (
                  <tr key={vm.id} className="transition-colors hover:bg-blue-950/35">
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-100">{vm.hostname}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{vm.osTemplate}</p>
                    </td>
                    <td className="py-3 pr-4 font-mono tabular-nums text-slate-300">{vm.ipAddress}</td>
                    <td className="py-3 pr-4 font-mono tabular-nums text-slate-300">
                      {vm.cpuCores}c · {Math.round(vm.ramMb / 1024)}G · {vm.diskGb}G
                    </td>
                    <td className="py-3 text-right">
                      <StatusText status={vm.status} />
                    </td>
                  </tr>
                ))}
                {vps.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      <Server className="mx-auto mb-2 h-5 w-5 text-slate-500" />
                      No virtual machines deployed yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="arixa-glass rounded-xl p-6 xl:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-white">Recent Activity</h3>
            <button
              type="button"
              onClick={() => onNavigate('logs')}
              className="text-xs font-medium text-sky-300 hover:text-sky-200 whitespace-nowrap"
            >
              Audit Log
            </button>
          </div>
          <div className="divide-y divide-blue-900/25">
            {activityLogs.slice(0, 5).map((log) => (
              <div key={log.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-200">{log.target}</span>
                  <span className="font-mono text-[11px] text-slate-400">{log.action}</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{log.detail}</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {log.actorName} · {new Date(log.createdAt).toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
