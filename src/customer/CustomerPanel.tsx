import {
  Check,
  Copy,
  CreditCard,
  LifeBuoy,
  LogOut,
  Menu,
  Play,
  RefreshCw,
  RotateCw,
  Send,
  Server,
  Settings,
  Shield,
  Square,
  Terminal,
  X,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../api.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { ConsoleViewer } from '../components/ConsoleViewer.tsx';
import { MetricBar } from '../components/MetricBar.tsx';
import { Modal } from '../components/Modal.tsx';
import { StatusText } from '../components/StatusText.tsx';
import type { CustomerPortalData, TicketItem, User, VpsItem } from '../types.ts';

interface CustomerPanelProps {
  user: User;
  data: CustomerPortalData;
  isAdminPreview?: boolean;
  onBackToAdmin?: () => void;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
  onToast: (msg: string, tone?: 'ok' | 'err') => void;
}

export function CustomerPanel({
  user,
  data,
  isAdminPreview = false,
  onBackToAdmin,
  onRefresh,
  onLogout,
  onToast,
}: CustomerPanelProps) {
  const [tab, setTab] = useState<'vps' | 'console' | 'billing' | 'tickets' | 'settings'>('vps');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [selectedVpsId, setSelectedVpsId] = useState<string>(data.vps[0]?.id || '');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedSsh, setCopiedSsh] = useState(false);
  const [reinstallModal, setReinstallModal] = useState<VpsItem | null>(null);
  const [reinstallOs, setReinstallOs] = useState(data.osTemplates[0] || '');

  // Support ticket state
  const [ticketModal, setTicketModal] = useState(false);
  const [tktSubject, setTktSubject] = useState('');
  const [tktCategory, setTktCategory] = useState<'technical' | 'billing' | 'network' | 'reinstall'>('technical');
  const [tktBody, setTktBody] = useState('');
  const [activeTicket, setActiveTicket] = useState<TicketItem | null>(data.tickets[0] || null);
  const [replyText, setReplyText] = useState('');

  // Account settings
  const [accName, setAccName] = useState(user.name);
  const [accCompany, setAccCompany] = useState(user.company || '');
  const [accSshKey, setAccSshKey] = useState(user.sshPublicKey || '');
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');

  const activeVps = data.vps.find((v) => v.id === selectedVpsId) || data.vps[0] || null;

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

  async function handlePayOrder(orderId: string) {
    try {
      await apiRequest(`/api/orders/${orderId}/pay`, {
        method: 'POST',
        body: JSON.stringify({ method: 'card' }),
      });
      await onRefresh();
      onToast('Payment recorded successfully.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    }
  }

  async function handleCreateTicket(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ ticket: TicketItem }>('/api/tickets', {
        method: 'POST',
        body: JSON.stringify({
          subject: tktSubject.trim(),
          category: tktCategory,
          priority: 'normal',
          body: tktBody.trim(),
        }),
      });
      setTicketModal(false);
      setTktSubject('');
      setTktBody('');
      setActiveTicket(res.ticket);
      await onRefresh();
      onToast('Support ticket submitted.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    }
  }

  async function handleReplyTicket(e: FormEvent) {
    e.preventDefault();
    if (!activeTicket || !replyText.trim()) return;
    try {
      const res = await apiRequest<{ ticket: TicketItem }>(`/api/tickets/${activeTicket.id}/reply`, {
        method: 'POST',
        body: JSON.stringify({ body: replyText.trim() }),
      });
      setActiveTicket(res.ticket);
      setReplyText('');
      await onRefresh();
      onToast('Reply sent.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    }
  }

  async function handleSaveAccount(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/account', {
        method: 'PATCH',
        body: JSON.stringify({
          name: accName.trim(),
          company: accCompany.trim(),
          sshPublicKey: accSshKey.trim(),
          currentPassword: curPass || undefined,
          newPassword: newPass || undefined,
        }),
      });
      setCurPass('');
      setNewPass('');
      await onRefresh();
      onToast('Account settings updated.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    }
  }

  const daysUntil = (iso: string) =>
    Math.ceil((new Date(iso).getTime() - Date.now()) / (1000 * 60 * 60 * 24));

  const navItems = [
    { id: 'vps', label: 'My VPS', icon: Server },
    { id: 'console', label: 'VPS Console', icon: Terminal },
    { id: 'billing', label: 'Billing', icon: CreditCard },
    { id: 'tickets', label: 'Support Tickets', icon: LifeBuoy },
    { id: 'settings', label: 'Account Settings', icon: Settings },
  ] as const;

  const branding = data.settings.branding;

  const sidebar = (
    <div className="flex h-full flex-col justify-between border-r border-blue-900/40 bg-[#050c20]/95 backdrop-blur-md">
      <div>
        <div className="flex items-center justify-between border-b border-blue-900/35 px-5 py-5">
          <BrandLogo title={branding?.brandTitle || 'ARIXA'} logoUrl={branding?.customLogoUrl || ''} />
          <button type="button" onClick={() => setMobileOpen(false)} className="text-slate-400 lg:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => { setTab(item.id); setMobileOpen(false); }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border border-blue-500/30 bg-gradient-to-r from-blue-600/30 to-indigo-600/20 text-white'
                    : 'border border-transparent text-slate-400 hover:bg-blue-950/50 hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-sky-300' : 'text-slate-500'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
      <div className="border-t border-blue-900/35 p-4 space-y-2.5">
        {isAdminPreview && onBackToAdmin && (
          <button
            type="button"
            onClick={onBackToAdmin}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-blue-500/40 bg-blue-600/20 px-3 py-2 text-xs font-medium text-sky-100 hover:bg-blue-600/35"
          >
            <Shield className="h-3.5 w-3.5" />
            <span>Back to Admin Panel</span>
          </button>
        )}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-white">{data.customer?.name || user.name}</p>
            <p className="truncate text-[11px] text-slate-400">{data.customer?.email || user.email}</p>
          </div>
          <button type="button" onClick={onLogout} className="rounded-lg p-2 text-slate-400 hover:text-white" title="Sign out">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="arixa-bg flex min-h-screen w-full">
      <aside className="hidden w-64 shrink-0 lg:block sticky top-0 h-screen">{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 max-w-[85vw] h-full">{sidebar}</div>
          <div className="flex-1 bg-black/65" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-blue-900/40 bg-[#060e24]/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-slate-300 lg:hidden">
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="font-display text-lg font-semibold text-white">
              {tab === 'vps'
                ? 'My Virtual Servers'
                : tab === 'console'
                  ? 'Serial Console'
                  : tab === 'billing'
                    ? 'Billing & Invoices'
                    : tab === 'tickets'
                      ? 'Support Tickets'
                      : 'Account Settings'}
            </h1>
          </div>
          {isAdminPreview && (
            <span className="text-xs text-sky-300 whitespace-nowrap">Previewing {data.customer?.name || 'Customer'}</span>
          )}
        </header>

        <main className="mx-auto w-full max-w-[1320px] flex-1 p-4 sm:p-6 lg:p-8 space-y-6">
          {branding?.showBannerOnCustomer !== false && tab === 'vps' && (
            <div className="arixa-glass relative overflow-hidden rounded-2xl">
              {branding?.bannerImageUrl && (
                <img
                  src={branding.bannerImageUrl}
                  alt={branding.bannerTitle || 'Customer portal banner'}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
              <div
                className="absolute inset-0"
                style={{
                  background: branding?.bannerImageUrl
                    ? `linear-gradient(100deg, rgba(3,8,24,${Math.max(0.55, (branding.bannerOverlayOpacity ?? 58) / 100)}) 0%, rgba(8,21,56,${Math.min(0.95, (branding.bannerOverlayOpacity ?? 58) / 100 + 0.12)}) 100%)`
                    : 'linear-gradient(115deg, #07163b 0%, #0d245a 55%, #1d1e5a 100%)',
                }}
              />
              <div className="relative z-10 p-6 sm:p-7">
                <p className="text-xs font-medium text-sky-300">{branding?.brandSubtitle || 'Cloud VPS Control'}</p>
                <h2 className="mt-1.5 font-display text-2xl font-bold text-white">
                  {branding?.bannerTitle || 'ARIXA VPS Control Center'}
                </h2>
                <p className="mt-1 max-w-2xl text-xs text-slate-200/90 sm:text-sm">
                  {branding?.bannerSubtitle || 'Manage your KVM virtual servers, serial console, billing, and support.'}
                </p>
              </div>
            </div>
          )}

          {tab === 'vps' && (
            data.vps.length === 0 ? (
              <div className="arixa-glass rounded-2xl p-10 text-center">
                <Server className="mx-auto h-8 w-8 text-slate-500" />
                <h2 className="mt-3 font-display text-lg font-semibold text-white">No VPS Assigned Yet</h2>
                <p className="mt-1 text-sm text-slate-400">
                  Contact your administrator to provision a KVM virtual server on this account, or open a support ticket.
                </p>
                <button
                  type="button"
                  onClick={() => { setTab('tickets'); setTicketModal(true); }}
                  className="arixa-gradient-btn mt-5 rounded-lg px-5 py-2.5 text-xs font-semibold text-white"
                >
                  Open Support Ticket
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Instance Selector Tabs */}
                <div className="flex flex-wrap gap-2">
                  {data.vps.map((vm) => (
                    <button
                      key={vm.id}
                      type="button"
                      onClick={() => setSelectedVpsId(vm.id)}
                      className={`rounded-lg border px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        activeVps?.id === vm.id
                          ? 'border-blue-500/50 bg-blue-600/25 text-white'
                          : 'border-blue-900/40 bg-[#060f26] text-slate-400 hover:text-white'
                      }`}
                    >
                      {vm.hostname}
                    </button>
                  ))}
                </div>

                {activeVps && (
                  <>
                    {/* Summary Header + Power Controls */}
                    <div className="arixa-glass rounded-2xl p-6">
                      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-3">
                            <h2 className="font-display text-2xl font-bold text-white">{activeVps.hostname}</h2>
                            <StatusText status={activeVps.status} />
                          </div>
                          <p className="mt-1 text-xs text-slate-400">
                            {activeVps.osTemplate} · {activeVps.cpuCores} vCPU · {Math.round(activeVps.ramMb / 1024)} GB RAM · {activeVps.diskGb} GB NVMe
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {activeVps.status !== 'running' && (
                            <button
                              type="button"
                              disabled={busyId === activeVps.id}
                              onClick={() => handleAction(activeVps, 'start')}
                              className="flex items-center gap-1.5 rounded-lg bg-emerald-600/25 border border-emerald-500/40 px-3.5 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-600/40 disabled:opacity-50"
                            >
                              <Play className="h-3.5 w-3.5" /> Start
                            </button>
                          )}
                          {activeVps.status === 'running' && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === activeVps.id}
                                onClick={() => handleAction(activeVps, 'stop')}
                                className="flex items-center gap-1.5 rounded-lg border border-blue-900/50 bg-[#08132e] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-blue-900/40 disabled:opacity-50"
                              >
                                <Square className="h-3.5 w-3.5" /> Stop
                              </button>
                              <button
                                type="button"
                                disabled={busyId === activeVps.id}
                                onClick={() => handleAction(activeVps, 'restart')}
                                className="flex items-center gap-1.5 rounded-lg border border-blue-900/50 bg-[#08132e] px-3.5 py-2 text-xs font-medium text-sky-200 hover:bg-blue-900/40 disabled:opacity-50"
                              >
                                <RotateCw className="h-3.5 w-3.5" /> Restart
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => { setReinstallModal(activeVps); setReinstallOs(activeVps.osTemplate); }}
                            className="flex items-center gap-1.5 rounded-lg border border-blue-900/50 bg-[#08132e] px-3.5 py-2 text-xs font-medium text-indigo-200 hover:bg-blue-900/40"
                          >
                            <RefreshCw className="h-3.5 w-3.5" /> Reinstall
                          </button>
                          <button
                            type="button"
                            onClick={() => setTab('console')}
                            className="arixa-gradient-btn flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white"
                          >
                            <Terminal className="h-3.5 w-3.5" /> Console
                          </button>
                        </div>
                      </div>

                      <div className="mt-6 grid grid-cols-2 gap-5 border-t border-blue-900/40 pt-5 text-xs md:grid-cols-4">
                        <div>
                          <p className="text-slate-400">IP Address</p>
                          <p className="mt-1 font-mono text-sm tabular-nums text-white">{activeVps.ipAddress}</p>
                        </div>
                        <div>
                          <p className="text-slate-400">SSH Port</p>
                          <p className="mt-1 font-mono text-sm tabular-nums text-white">{activeVps.sshPort}</p>
                        </div>
                        <div>
                          <p className="text-slate-400">Renewal Expiry</p>
                          <p className="mt-1 font-mono text-sm tabular-nums text-white">
                            {new Date(activeVps.expiresAt).toLocaleDateString()}
                            <span className="ml-1.5 text-[11px] text-slate-400">({daysUntil(activeVps.expiresAt)}d)</span>
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-400">Quick SSH</p>
                          <button
                            type="button"
                            onClick={() => {
                              const cmd = `ssh -p ${activeVps.sshPort} ${activeVps.rootUser}@${activeVps.ipAddress}`;
                              void navigator.clipboard.writeText(cmd);
                              setCopiedSsh(true);
                              setTimeout(() => setCopiedSsh(false), 1800);
                            }}
                            className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs text-sky-300 hover:text-sky-200"
                          >
                            {copiedSsh ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                            <span>{copiedSsh ? 'Copied' : 'Copy command'}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Resource Usage & Chart */}
                    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                      <div className="arixa-glass rounded-xl p-6 space-y-5 xl:col-span-5">
                        <h3 className="font-display text-base font-semibold text-white">Live Resource Usage</h3>
                        <MetricBar
                          label="CPU Usage"
                          valueLabel={`${activeVps.cpuUsagePercent}%`}
                          percent={activeVps.cpuUsagePercent}
                          tone="blue"
                        />
                        <MetricBar
                          label="RAM Usage"
                          valueLabel={`${activeVps.ramUsagePercent}% of ${Math.round(activeVps.ramMb / 1024)} GB`}
                          percent={activeVps.ramUsagePercent}
                          tone="indigo"
                        />
                        <MetricBar
                          label="Disk Usage"
                          valueLabel={`${activeVps.diskUsagePercent}% of ${activeVps.diskGb} GB`}
                          percent={activeVps.diskUsagePercent}
                          tone="blue"
                        />
                      </div>

                      <div className="arixa-glass rounded-xl p-6 xl:col-span-7">
                        <h3 className="mb-4 font-display text-base font-semibold text-white">CPU & Memory Trend</h3>
                        <div className="h-52 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={data.telemetry} margin={{ top: 6, right: 6, left: -20, bottom: 0 }}>
                              <defs>
                                <linearGradient id="custCpuGrad" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.38} />
                                  <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02} />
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
                                }}
                              />
                              <Area type="monotone" dataKey="cpu" name="CPU %" stroke="#3B82F6" strokeWidth={2} fill="url(#custCpuGrad)" />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )
          )}

          {tab === 'console' && (
            activeVps ? (
              <ConsoleViewer vps={activeVps} />
            ) : (
              <div className="arixa-glass rounded-xl p-10 text-center text-sm text-slate-400">
                No VPS instance available to open a console session.
              </div>
            )
          )}

          {tab === 'billing' && (
            <div className="arixa-glass overflow-hidden rounded-xl">
              <div className="border-b border-blue-900/40 px-5 py-4">
                <h3 className="font-display text-base font-semibold text-white">Invoices & Orders</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-blue-900/30 text-slate-400">
                      <th className="px-5 py-3 font-medium">Order</th>
                      <th className="px-4 py-3 font-medium">Cycle</th>
                      <th className="px-4 py-3 font-medium">Amount</th>
                      <th className="px-4 py-3 font-medium">Date</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-900/25">
                    {data.orders.map((ord) => (
                      <tr key={ord.id}>
                        <td className="px-5 py-3.5 font-mono text-white">{ord.orderNumber}</td>
                        <td className="px-4 py-3.5 capitalize text-slate-400">{ord.billingCycle}</td>
                        <td className="px-4 py-3.5 font-mono tabular-nums text-white">${ord.amountUsd.toFixed(2)}</td>
                        <td className="px-4 py-3.5 font-mono tabular-nums text-slate-400">{new Date(ord.createdAt).toLocaleDateString()}</td>
                        <td className="px-4 py-3.5"><StatusText status={ord.status} /></td>
                        <td className="px-5 py-3.5 text-right">
                          {ord.status === 'pending' ? (
                            <button
                              type="button"
                              onClick={() => handlePayOrder(ord.id)}
                              className="rounded-md bg-blue-600/30 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-blue-600/50"
                            >
                              Record Payment
                            </button>
                          ) : (
                            <span className="text-slate-500">Paid</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {data.orders.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-5 py-8 text-center text-slate-400">No invoices yet.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'tickets' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setTicketModal(true)}
                  className="arixa-gradient-btn rounded-lg px-4 py-2 text-xs font-semibold text-white"
                >
                  New Support Ticket
                </button>
              </div>
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="arixa-glass divide-y divide-blue-900/30 overflow-hidden rounded-xl xl:col-span-5">
                  {data.tickets.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTicket(t)}
                      className={`w-full px-5 py-4 text-left hover:bg-blue-950/45 ${activeTicket?.id === t.id ? 'bg-blue-900/30' : ''}`}
                    >
                      <div className="flex justify-between text-xs">
                        <span className="font-mono text-sky-300">{t.ticketNumber}</span>
                        <StatusText status={t.status} />
                      </div>
                      <p className="mt-1 text-sm font-medium text-white">{t.subject}</p>
                    </button>
                  ))}
                  {data.tickets.length === 0 && (
                    <p className="p-8 text-center text-xs text-slate-400">No tickets opened yet.</p>
                  )}
                </div>
                <div className="arixa-glass rounded-xl p-6 xl:col-span-7">
                  {activeTicket ? (
                    <div className="space-y-4">
                      <h3 className="font-display text-base font-semibold text-white">{activeTicket.subject}</h3>
                      <div className="max-h-72 space-y-3 overflow-y-auto">
                        {activeTicket.messages.map((m) => (
                          <div key={m.id} className="rounded-lg border border-blue-900/40 bg-[#050d22] p-3 text-xs">
                            <p className="font-medium text-slate-200">{m.senderName} ({m.senderRole})</p>
                            <p className="mt-1.5 text-slate-300">{m.body}</p>
                          </div>
                        ))}
                      </div>
                      <form onSubmit={handleReplyTicket} className="space-y-3">
                        <textarea rows={3} value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Type your reply..." className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] p-3 text-xs text-white" />
                        <div className="flex justify-end">
                          <button type="submit" className="arixa-gradient-btn flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white">
                            <Send className="h-3.5 w-3.5" /> Reply
                          </button>
                        </div>
                      </form>
                    </div>
                  ) : (
                    <p className="py-10 text-center text-sm text-slate-400">Select a ticket to view messages.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <form onSubmit={handleSaveAccount} className="arixa-glass max-w-2xl rounded-xl p-6 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">Full Name</label>
                  <input type="text" value={accName} onChange={(e) => setAccName(e.target.value)} className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">Company</label>
                  <input type="text" value={accCompany} onChange={(e) => setAccCompany(e.target.value)} className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white" />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Default SSH Public Key (Cloud-init)</label>
                <textarea rows={3} value={accSshKey} onChange={(e) => setAccSshKey(e.target.value)} placeholder="ssh-ed25519 AAAAC3Nza..." className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] p-3 font-mono text-xs text-white" />
              </div>
              <div className="grid grid-cols-1 gap-4 border-t border-blue-900/35 pt-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">Current Password</label>
                  <input type="password" value={curPass} onChange={(e) => setCurPass(e.target.value)} className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">New Password</label>
                  <input type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white" />
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <button type="submit" className="arixa-gradient-btn rounded-lg px-5 py-2.5 text-xs font-semibold text-white">
                  Save Account Settings
                </button>
              </div>
            </form>
          )}
        </main>
      </div>

      {/* Reinstall OS Modal */}
      <Modal open={Boolean(reinstallModal)} title="Reinstall Operating System" onClose={() => setReinstallModal(null)} maxWidth="max-w-md">
        {reinstallModal && (
          <div className="space-y-4">
            <p className="text-xs text-slate-400">Re-image {reinstallModal.hostname} using Cloud-init.</p>
            <select value={reinstallOs} onChange={(e) => setReinstallOs(e.target.value)} className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white">
              {data.osTemplates.map((os) => (
                <option key={os} value={os}>{os}</option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReinstallModal(null)} className="rounded-lg border border-blue-900/50 px-4 py-2 text-xs text-slate-300">Cancel</button>
              <button
                type="button"
                onClick={async () => {
                  const target = reinstallModal;
                  setReinstallModal(null);
                  await handleAction(target, 'reinstall', { osTemplate: reinstallOs });
                }}
                className="arixa-gradient-btn rounded-lg px-4 py-2 text-xs font-semibold text-white"
              >
                Reinstall Now
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* New Ticket Modal */}
      <Modal open={ticketModal} title="Open Support Ticket" onClose={() => setTicketModal(false)} maxWidth="max-w-lg">
        <form onSubmit={handleCreateTicket} className="space-y-4">
          <input type="text" required value={tktSubject} onChange={(e) => setTktSubject(e.target.value)} placeholder="Subject" className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white" />
          <select value={tktCategory} onChange={(e) => setTktCategory(e.target.value as typeof tktCategory)} className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white">
            <option value="technical">Technical</option>
            <option value="network">Network / IP</option>
            <option value="reinstall">OS Reinstall</option>
            <option value="billing">Billing</option>
          </select>
          <textarea rows={4} required value={tktBody} onChange={(e) => setTktBody(e.target.value)} placeholder="Describe your request..." className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] p-3 text-sm text-white" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTicketModal(false)} className="rounded-lg border border-blue-900/50 px-4 py-2 text-xs text-slate-300">Cancel</button>
            <button type="submit" className="arixa-gradient-btn rounded-lg px-4 py-2 text-xs font-semibold text-white">Submit Ticket</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
