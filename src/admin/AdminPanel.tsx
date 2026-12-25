import {
  Activity,
  CreditCard,
  Download,
  Globe,
  HardDrive,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Palette,
  Plus,
  ScrollText,
  Server,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { BrandLogo } from '../components/BrandLogo.tsx';
import type { AdminOverviewData, User } from '../types.ts';
import { AdminBrandingSection } from './AdminBrandingSection.tsx';
import { AdminInfrastructureSection } from './AdminInfrastructureSection.tsx';
import { AdminInstallerSection } from './AdminInstallerSection.tsx';
import { AdminOperationsSection } from './AdminOperationsSection.tsx';
import { AdminOverviewSection } from './AdminOverviewSection.tsx';
import { AdminVpsSection } from './AdminVpsSection.tsx';

interface AdminPanelProps {
  user: User;
  data: AdminOverviewData;
  onRefresh: () => Promise<void>;
  onSwitchToCustomerView: () => void;
  onLogout: () => void;
  onToast: (msg: string, tone?: 'ok' | 'err') => void;
}

const NAV_GROUPS = [
  {
    label: 'Infrastructure',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'vps', label: 'VPS Instances', icon: Server },
      { id: 'nodes', label: 'Nodes & Capacity', icon: HardDrive },
      { id: 'ips', label: 'IP Management', icon: Globe },
      { id: 'plans', label: 'VPS Plans', icon: Layers },
    ],
  },
  {
    label: 'Operations',
    items: [
      { id: 'customers', label: 'Customers', icon: Users },
      { id: 'orders', label: 'Orders', icon: ShoppingBag },
      { id: 'payments', label: 'Payments', icon: CreditCard },
      { id: 'tickets', label: 'Support Tickets', icon: LifeBuoy },
    ],
  },
  {
    label: 'System',
    items: [
      { id: 'branding', label: 'Branding & Theme', icon: Palette },
      { id: 'diagnostics', label: 'Errors & Diagnostics', icon: ShieldAlert },
      { id: 'installer', label: 'Installer Package', icon: Download },
      { id: 'logs', label: 'Activity Logs', icon: ScrollText },
      { id: 'settings', label: 'System Settings', icon: Settings },
    ],
  },
];

const TITLES: Record<string, string> = {
  overview: 'Admin Overview',
  vps: 'VPS Management',
  nodes: 'Node & Virtualization Capacity',
  ips: 'IPv4 Address Management',
  plans: 'VPS Plans & Allocation',
  customers: 'Customer Management',
  orders: 'Orders & Invoices',
  payments: 'Payment Ledger',
  tickets: 'Support Tickets',
  branding: 'Branding & Appearance',
  diagnostics: 'Error Center & Diagnostics',
  installer: 'Ubuntu Installer & Package',
  logs: 'Activity & Audit Logs',
  settings: 'System Settings',
};

export function AdminPanel({
  user,
  data,
  onRefresh,
  onSwitchToCustomerView,
  onLogout,
  onToast,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [createVpsOpen, setCreateVpsOpen] = useState(false);

  const selectTab = (tab: string) => {
    setActiveTab(tab);
    setMobileOpen(false);
  };

  const openCreateVps = () => {
    setActiveTab('vps');
    setCreateVpsOpen(true);
    setMobileOpen(false);
  };

  const branding = data.settings.branding;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-black/45 border-r border-white/10 backdrop-blur-xl">
      <div>
        <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
          <BrandLogo title={branding?.brandTitle || 'ARIXA'} logoUrl={branding?.customLogoUrl || ''} />
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="max-h-[calc(100vh-190px)] overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="mb-1.5 px-3 text-[11px] font-medium tracking-wide text-slate-500">{group.label}</p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectTab(item.id)}
                      style={
                        active
                          ? {
                              background: 'linear-gradient(90deg, var(--arixa-radial-a) 0%, transparent 100%)',
                              borderColor: 'var(--arixa-card-border)',
                              boxShadow: 'inset 3px 0 0 0 var(--arixa-accent-start)',
                            }
                          : undefined
                      }
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all whitespace-nowrap border ${
                        active
                          ? 'text-white'
                          : 'text-slate-400 hover:bg-white/5 hover:text-slate-100 border-transparent'
                      }`}
                    >
                      <Icon
                        className="h-4 w-4 shrink-0"
                        style={active ? { color: 'var(--arixa-accent-text)' } : undefined}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t border-blue-900/35 p-4 space-y-2.5">
        <button
          type="button"
          onClick={onSwitchToCustomerView}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-blue-900/50 bg-[#0b1738] px-3 py-2 text-xs font-medium text-sky-200 transition-colors hover:bg-blue-900/40 whitespace-nowrap"
        >
          <Activity className="h-3.5 w-3.5" />
          <span>Customer Portal View</span>
        </button>
        <div className="flex items-center justify-between gap-2 px-1 pt-1">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-white">{user.name}</p>
            <p className="truncate text-[11px] text-slate-400">{user.username}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            className="rounded-lg p-2 text-slate-400 hover:bg-blue-950/70 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="arixa-bg flex min-h-screen w-full">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 max-w-[85vw] h-full">{sidebarContent}</div>
          <div className="flex-1 bg-black/65 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-white/10 bg-black/35 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-300 hover:bg-white/10 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate font-display text-lg font-semibold text-white">
              {TITLES[activeTab] || 'Admin Dashboard'}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={openCreateVps}
              className="arixa-gradient-btn flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Deploy VPS</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 sm:p-6 lg:p-8">
          {activeTab === 'overview' && (
            <AdminOverviewSection
              data={data}
              onOpenCreateVps={openCreateVps}
              onNavigate={selectTab}
            />
          )}
          {activeTab === 'vps' && (
            <AdminVpsSection
              data={data}
              createModalOpen={createVpsOpen}
              onSetCreateModalOpen={setCreateVpsOpen}
              onRefresh={onRefresh}
              onToast={onToast}
            />
          )}
          {(activeTab === 'nodes' || activeTab === 'ips' || activeTab === 'plans') && (
            <AdminInfrastructureSection
              mode={activeTab}
              data={data}
              onRefresh={onRefresh}
              onToast={onToast}
            />
          )}
          {(activeTab === 'customers' ||
            activeTab === 'orders' ||
            activeTab === 'payments' ||
            activeTab === 'tickets' ||
            activeTab === 'settings' ||
            activeTab === 'logs') && (
            <AdminOperationsSection
              mode={activeTab}
              data={data}
              onRefresh={onRefresh}
              onToast={onToast}
            />
          )}
          {activeTab === 'branding' && branding && (
            <AdminBrandingSection
              branding={branding}
              onRefresh={onRefresh}
              onToast={onToast}
            />
          )}
          {(activeTab === 'diagnostics' || activeTab === 'installer') && (
            <AdminInstallerSection
              mode={activeTab}
              data={data}
              onRefresh={onRefresh}
              onToast={onToast}
            />
          )}
        </main>
      </div>
    </div>
  );
}
