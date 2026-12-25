import { Plus, Send } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { apiRequest } from '../api.ts';
import { Modal } from '../components/Modal.tsx';
import { StatusText } from '../components/StatusText.tsx';
import type { AdminOverviewData, TicketItem } from '../types.ts';
import { AdminDiscordSettingsCard } from './AdminDiscordSettingsCard.tsx';

interface AdminOperationsSectionProps {
  mode: 'customers' | 'orders' | 'payments' | 'tickets' | 'settings' | 'logs';
  data: AdminOverviewData;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'ok' | 'err') => void;
}

export function AdminOperationsSection({
  mode,
  data,
  onRefresh,
  onToast,
}: AdminOperationsSectionProps) {
  const [custModal, setCustModal] = useState(false);
  const [custName, setCustName] = useState('');
  const [custUser, setCustUser] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custCompany, setCustCompany] = useState('');
  const [custPass, setCustPass] = useState('');

  const [activeTicket, setActiveTicket] = useState<TicketItem | null>(null);
  const [replyText, setReplyText] = useState('');

  const [settingsForm, setSettingsForm] = useState(data.settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [logSearch, setLogSearch] = useState('');

  const getCustomerName = (id: string) =>
    data.customers.find((c) => c.id === id)?.name || 'Customer';

  async function handleCreateCustomer(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/customers', {
        method: 'POST',
        body: JSON.stringify({
          name: custName.trim(),
          username: custUser.trim(),
          email: custEmail.trim(),
          company: custCompany.trim(),
          password: custPass,
        }),
      });
      setCustModal(false);
      setCustName('');
      setCustUser('');
      setCustEmail('');
      setCustCompany('');
      setCustPass('');
      await onRefresh();
      onToast('Customer account created.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    }
  }

  async function handleToggleCustomer(id: string) {
    try {
      await apiRequest(`/api/admin/customers/${id}/status`, { method: 'PATCH' });
      await onRefresh();
      onToast('Customer account status updated.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    }
  }

  async function handleMarkPaid(orderId: string) {
    try {
      await apiRequest(`/api/orders/${orderId}/pay`, {
        method: 'POST',
        body: JSON.stringify({ method: 'bank_transfer' }),
      });
      await onRefresh();
      onToast('Order marked paid and receipt recorded.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    }
  }

  async function handleReplyTicket(e: FormEvent, close = false) {
    e.preventDefault();
    if (!activeTicket || !replyText.trim()) return;
    try {
      const res = await apiRequest<{ ticket: TicketItem }>(`/api/tickets/${activeTicket.id}/reply`, {
        method: 'POST',
        body: JSON.stringify({ body: replyText.trim(), close }),
      });
      setActiveTicket(res.ticket);
      setReplyText('');
      await onRefresh();
      onToast(close ? 'Ticket closed.' : 'Reply sent.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          panelName: settingsForm.panelName,
          panelDomain: settingsForm.panelDomain,
          supportEmail: settingsForm.supportEmail,
          defaultSshPort: Number(settingsForm.defaultSshPort),
          hostReservedRamMb: Number(settingsForm.hostReservedRamMb),
          panelReservedRamMb: Number(settingsForm.panelReservedRamMb),
          allowCustomerRegistration: settingsForm.allowCustomerRegistration,
          maintenanceMode: settingsForm.maintenanceMode,
          backupRetentionDays: Number(settingsForm.backupRetentionDays),
          backupSchedule: settingsForm.backupSchedule,
          sslEnabled: settingsForm.sslEnabled,
          firewallEnabled: settingsForm.firewallEnabled,
        }),
      });
      await onRefresh();
      onToast('System settings saved.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    } finally {
      setSavingSettings(false);
    }
  }

  if (mode === 'customers') {
    return (
      <div className="space-y-4">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setCustModal(true)}
            className="arixa-gradient-btn flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>Add Customer</span>
          </button>
        </div>
        <div className="arixa-glass overflow-hidden rounded-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-blue-900/40 bg-[#07112b]/70 text-slate-400">
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Company</th>
                  <th className="px-4 py-3 font-medium">VPS Count</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-900/25">
                {data.customers.map((c) => {
                  const count = data.vps.filter((v) => v.customerId === c.id).length;
                  return (
                    <tr key={c.id} className="hover:bg-blue-950/35">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-white">{c.name}</p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {c.username} · {c.email}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-300">{c.company || '—'}</td>
                      <td className="px-4 py-3.5 font-mono tabular-nums text-slate-200">{count}</td>
                      <td className="px-4 py-3.5">
                        <StatusText status={c.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleCustomer(c.id)}
                          className="rounded-md border border-blue-900/50 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-blue-900/40"
                        >
                          {c.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <Modal open={custModal} title="Add Customer Account" onClose={() => setCustModal(false)} maxWidth="max-w-lg">
          <form onSubmit={handleCreateCustomer} className="space-y-4">
            <input type="text" required value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="Full Name" className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white" />
            <div className="grid grid-cols-2 gap-3">
              <input type="text" required value={custUser} onChange={(e) => setCustUser(e.target.value)} placeholder="Username" className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white" />
              <input type="text" value={custCompany} onChange={(e) => setCustCompany(e.target.value)} placeholder="Company (optional)" className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white" />
            </div>
            <input type="email" required value={custEmail} onChange={(e) => setCustEmail(e.target.value)} placeholder="Email Address" className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white" />
            <input type="password" required minLength={8} value={custPass} onChange={(e) => setCustPass(e.target.value)} placeholder="Temporary Password (min 8 chars)" className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3 py-2 text-sm text-white" />
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setCustModal(false)} className="rounded-lg border border-blue-900/50 px-4 py-2 text-xs text-slate-300">Cancel</button>
              <button type="submit" className="arixa-gradient-btn rounded-lg px-4 py-2 text-xs font-semibold text-white">Create Account</button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  if (mode === 'orders') {
    return (
      <div className="arixa-glass overflow-hidden rounded-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-blue-900/40 bg-[#07112b]/70 text-slate-400">
                <th className="px-5 py-3 font-medium">Order</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Cycle</th>
                <th className="px-4 py-3 font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-5 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-900/25">
              {data.orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-blue-950/35">
                  <td className="px-5 py-3.5 font-mono text-white">{ord.orderNumber}</td>
                  <td className="px-4 py-3.5 text-slate-300">{getCustomerName(ord.customerId)}</td>
                  <td className="px-4 py-3.5 capitalize text-slate-400">{ord.billingCycle}</td>
                  <td className="px-4 py-3.5 font-mono tabular-nums text-white">${ord.amountUsd.toFixed(2)}</td>
                  <td className="px-4 py-3.5"><StatusText status={ord.status} /></td>
                  <td className="px-5 py-3.5 text-right">
                    {ord.status === 'pending' ? (
                      <button
                        type="button"
                        onClick={() => handleMarkPaid(ord.id)}
                        className="rounded-md bg-blue-600/30 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-blue-600/50"
                      >
                        Mark Paid
                      </button>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (mode === 'payments') {
    const total = data.payments.reduce((sum, p) => sum + p.amountUsd, 0);
    return (
      <div className="space-y-4">
        <div className="arixa-glass flex items-center justify-between rounded-xl px-6 py-4">
          <span className="text-sm text-slate-300">Total Collected Revenue</span>
          <span className="font-mono text-2xl font-bold tabular-nums text-emerald-300">${total.toFixed(2)}</span>
        </div>
        <div className="arixa-glass overflow-hidden rounded-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-blue-900/40 bg-[#07112b]/70 text-slate-400">
                  <th className="px-5 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Method</th>
                  <th className="px-4 py-3 font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-5 py-3 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-900/25">
                {data.payments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-blue-950/35">
                    <td className="px-5 py-3.5 font-mono text-white">{pay.reference}</td>
                    <td className="px-4 py-3.5 text-slate-300">{getCustomerName(pay.customerId)}</td>
                    <td className="px-4 py-3.5 capitalize text-slate-400">{pay.method.replace('_', ' ')}</td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-emerald-300">${pay.amountUsd.toFixed(2)}</td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-slate-400">{new Date(pay.paidAt).toLocaleDateString()}</td>
                    <td className="px-5 py-3.5 text-right"><StatusText status={pay.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'tickets') {
    return (
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="arixa-glass divide-y divide-blue-900/30 overflow-hidden rounded-xl xl:col-span-5">
          {data.tickets.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTicket(t)}
              className={`w-full px-5 py-4 text-left transition-colors hover:bg-blue-950/45 ${
                activeTicket?.id === t.id ? 'bg-blue-900/30' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-mono text-sky-300">{t.ticketNumber}</span>
                <StatusText status={t.status} />
              </div>
              <p className="mt-1.5 text-sm font-medium text-white">{t.subject}</p>
              <p className="mt-1 text-xs text-slate-400">
                {getCustomerName(t.customerId)} · {t.category} · {t.priority}
              </p>
            </button>
          ))}
        </div>

        <div className="arixa-glass rounded-xl p-6 xl:col-span-7">
          {activeTicket ? (
            <div className="flex h-full flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3 border-b border-blue-900/40 pb-4">
                  <div>
                    <p className="font-mono text-xs text-sky-300">{activeTicket.ticketNumber}</p>
                    <h3 className="mt-1 font-display text-base font-semibold text-white">{activeTicket.subject}</h3>
                  </div>
                  <StatusText status={activeTicket.status} />
                </div>
                <div className="mt-4 max-h-80 space-y-3 overflow-y-auto pr-1">
                  {activeTicket.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-lg border p-3.5 text-xs ${
                        m.senderRole === 'admin'
                          ? 'border-blue-500/30 bg-blue-950/40'
                          : 'border-blue-900/40 bg-[#050d22]'
                      }`}
                    >
                      <div className="flex justify-between text-[11px] text-slate-400">
                        <span className="font-medium text-slate-200">{m.senderName} ({m.senderRole})</span>
                        <span className="font-mono">{new Date(m.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="mt-2 leading-relaxed text-slate-200">{m.body}</p>
                    </div>
                  ))}
                </div>
              </div>
              <form onSubmit={(e) => handleReplyTicket(e, false)} className="space-y-3 border-t border-blue-900/40 pt-4">
                <textarea
                  rows={3}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write administrator response..."
                  className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] p-3 text-xs text-white focus:border-blue-500 focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={(e) => handleReplyTicket(e, true)}
                    className="rounded-lg border border-blue-900/50 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-blue-950/50"
                  >
                    Reply & Close
                  </button>
                  <button
                    type="submit"
                    className="arixa-gradient-btn flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Send Reply</span>
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-slate-400">Select a support ticket from the list to inspect and reply.</p>
          )}
        </div>
      </div>
    );
  }

  if (mode === 'settings') {
    return (
      <div className="space-y-6">
        <form onSubmit={handleSaveSettings} className="arixa-glass arixa-accent-top rounded-2xl p-6 space-y-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Panel Name</label>
              <input type="text" value={settingsForm.panelName} onChange={(e) => setSettingsForm({ ...settingsForm, panelName: e.target.value })} className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Panel Domain</label>
              <input type="text" value={settingsForm.panelDomain} onChange={(e) => setSettingsForm({ ...settingsForm, panelDomain: e.target.value })} className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Support Email</label>
              <input type="email" value={settingsForm.supportEmail} onChange={(e) => setSettingsForm({ ...settingsForm, supportEmail: e.target.value })} className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Default SSH Port</label>
              <input type="number" value={settingsForm.defaultSshPort} onChange={(e) => setSettingsForm({ ...settingsForm, defaultSshPort: Number(e.target.value) })} className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Host Reserved RAM (MB)</label>
              <input type="number" step={256} value={settingsForm.hostReservedRamMb} onChange={(e) => setSettingsForm({ ...settingsForm, hostReservedRamMb: Number(e.target.value) })} className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Panel Reserved RAM (MB)</label>
              <input type="number" step={256} value={settingsForm.panelReservedRamMb} onChange={(e) => setSettingsForm({ ...settingsForm, panelReservedRamMb: Number(e.target.value) })} className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Backup Schedule</label>
              <input type="text" value={settingsForm.backupSchedule} onChange={(e) => setSettingsForm({ ...settingsForm, backupSchedule: e.target.value })} className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Backup Retention (Days)</label>
              <input type="number" value={settingsForm.backupRetentionDays} onChange={(e) => setSettingsForm({ ...settingsForm, backupRetentionDays: Number(e.target.value) })} className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-sm text-white focus:border-emerald-400 focus:outline-none" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-5 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            {[
              { key: 'allowCustomerRegistration', label: 'Allow customer registration' },
              { key: 'maintenanceMode', label: 'Maintenance mode' },
              { key: 'sslEnabled', label: 'Automated HTTPS / TLS' },
              { key: 'firewallEnabled', label: 'UFW firewall enforced' },
            ].map((item) => {
              const k = item.key as keyof typeof settingsForm;
              return (
                <label key={item.key} className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-white/10 bg-black/35 px-3.5 py-2.5 text-slate-200">
                  <input
                    type="checkbox"
                    checked={Boolean(settingsForm[k])}
                    onChange={(e) => setSettingsForm({ ...settingsForm, [k]: e.target.checked })}
                    className="h-4 w-4 accent-emerald-500"
                  />
                  <span>{item.label}</span>
                </label>
              );
            })}
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={savingSettings} className="arixa-gradient-btn rounded-lg px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
              {savingSettings ? 'Saving...' : 'Save System Settings'}
            </button>
          </div>
        </form>

        <AdminDiscordSettingsCard onToast={onToast} />
      </div>
    );
  }

  // Activity Logs
  const filteredLogs = data.activityLogs.filter((l) => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      l.action.toLowerCase().includes(q) ||
      l.target.toLowerCase().includes(q) ||
      l.detail.toLowerCase().includes(q) ||
      l.actorName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <input
        type="text"
        value={logSearch}
        onChange={(e) => setLogSearch(e.target.value)}
        placeholder="Filter activity logs by action, actor, or target..."
        className="w-full max-w-md rounded-lg border border-blue-900/50 bg-[#060f26] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
      />
      <div className="arixa-glass overflow-hidden rounded-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-blue-900/40 bg-[#07112b]/70 text-slate-400">
                <th className="px-5 py-3 font-medium">Timestamp</th>
                <th className="px-4 py-3 font-medium">Actor</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Target</th>
                <th className="px-5 py-3 font-medium">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-900/25">
              {filteredLogs.map((l) => (
                <tr key={l.id} className="hover:bg-blue-950/35">
                  <td className="px-5 py-3 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                    {new Date(l.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-slate-200 whitespace-nowrap">{l.actorName}</td>
                  <td className="px-4 py-3 font-mono text-sky-300 whitespace-nowrap">{l.action}</td>
                  <td className="px-4 py-3 font-medium text-white whitespace-nowrap">{l.target}</td>
                  <td className="px-5 py-3 text-slate-300">{l.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
