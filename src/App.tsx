import { useCallback, useEffect, useState } from 'react';
import { AdminPanel } from './admin/AdminPanel.tsx';
import { apiRequest, setAuthToken } from './api.ts';
import { AuthScreen } from './components/AuthScreen.tsx';
import { CustomerPanel } from './customer/CustomerPanel.tsx';
import type { AdminOverviewData, BrandingSettings, CustomerPortalData, User } from './types.ts';

interface AuthStatus {
  setupRequired: boolean;
  adminUsername: string;
  panelName: string;
  allowCustomerRegistration: boolean;
  storeMode: 'postgres' | 'file-store';
  branding?: BrandingSettings;
  discordEnabled?: boolean;
  discordConfigured?: boolean;
  discordRedirectUri?: string;
}

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [viewMode, setViewMode] = useState<'admin' | 'customer'>('admin');
  const [adminData, setAdminData] = useState<AdminOverviewData | null>(null);
  const [customerData, setCustomerData] = useState<CustomerPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'err' } | null>(null);

  const activeBranding =
    adminData?.settings.branding ||
    customerData?.settings.branding ||
    authStatus?.branding;

  useEffect(() => {
    const theme = activeBranding?.accentTheme || 'emerald';
    document.documentElement.setAttribute('data-accent', theme);

    if (activeBranding?.brandTitle) {
      document.title = `${activeBranding.brandTitle} VPS Hosting`;
    }

    if (activeBranding?.customLogoUrl) {
      let icon = document.querySelector<HTMLLinkElement>("link[rel='icon']");
      if (!icon) {
        icon = document.createElement('link');
        icon.rel = 'icon';
        document.head.appendChild(icon);
      }
      icon.href = activeBranding.customLogoUrl;
    }
  }, [activeBranding]);

  const showToast = useCallback((msg: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ msg, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3400);
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const status = await apiRequest<AuthStatus>('/api/auth/status');
      setAuthStatus(status);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshAdmin = useCallback(async () => {
    const res = await apiRequest<AdminOverviewData>('/api/admin/overview');
    setAdminData(res);
  }, []);

  const refreshCustomer = useCallback(async () => {
    const res = await apiRequest<CustomerPortalData>('/api/customer/portal');
    setCustomerData(res);
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  async function handleAuthenticated(signedInUser: User) {
    setUser(signedInUser);
    try {
      if (signedInUser.role === 'admin') {
        setViewMode('admin');
        await Promise.all([refreshAdmin(), refreshCustomer()]);
      } else {
        setViewMode('customer');
        await refreshCustomer();
      }
      setAuthStatus((prev) => (prev ? { ...prev, setupRequired: false } : prev));
    } catch (err) {
      showToast((err as Error).message, 'err');
    }
  }

  function handleLogout() {
    setAuthToken(null);
    setUser(null);
    setAdminData(null);
    setCustomerData(null);
    void loadBootstrap();
  }

  if (loading || !authStatus) {
    return (
      <div className="arixa-bg flex min-h-screen items-center justify-center">
        <p className="font-mono text-xs text-sky-300">Loading ARIXA VPS Hosting...</p>
      </div>
    );
  }

  const wallpaperUrl = activeBranding?.panelBgImageUrl || '';
  const wallpaperOpacity = (activeBranding?.panelBgOpacity ?? 18) / 100;

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden">
      {/* Ambient lavish animated aurora orbs */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div
          className="arixa-aurora absolute -top-32 -left-24 h-96 w-96 rounded-full blur-3xl opacity-30"
          style={{ background: 'var(--arixa-radial-a)' }}
        />
        <div
          className="arixa-aurora absolute top-1/3 -right-28 h-[28rem] w-[28rem] rounded-full blur-3xl opacity-25"
          style={{ background: 'var(--arixa-radial-b)', animationDelay: '3s' }}
        />
      </div>

      {wallpaperUrl && wallpaperOpacity > 0 && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={wallpaperUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
            style={{ opacity: wallpaperOpacity }}
          />
        </div>
      )}

      <div className="relative z-10 min-h-screen w-full">
        {!user ? (
          <AuthScreen
            setupRequired={authStatus.setupRequired}
            defaultAdminUsername={authStatus.adminUsername}
            allowRegistration={authStatus.allowCustomerRegistration}
            branding={activeBranding}
            discordEnabled={Boolean(authStatus.discordEnabled)}
            discordConfigured={Boolean(authStatus.discordConfigured)}
            onAuthenticated={handleAuthenticated}
          />
        ) : user.role === 'admin' && viewMode === 'admin' && adminData ? (
          <AdminPanel
            user={user}
            data={adminData}
            onRefresh={async () => {
              await Promise.all([refreshAdmin(), refreshCustomer()]);
            }}
            onSwitchToCustomerView={async () => {
              await refreshCustomer();
              setViewMode('customer');
            }}
            onLogout={handleLogout}
            onToast={showToast}
          />
        ) : customerData ? (
          <CustomerPanel
            user={user}
            data={customerData}
            isAdminPreview={user.role === 'admin'}
            onBackToAdmin={() => setViewMode('admin')}
            onRefresh={async () => {
              await refreshCustomer();
              if (user.role === 'admin') await refreshAdmin();
            }}
            onLogout={handleLogout}
            onToast={showToast}
          />
        ) : (
          <div className="arixa-bg flex min-h-screen items-center justify-center">
            <p className="font-mono text-xs text-sky-300">Synchronizing panel state...</p>
          </div>
        )}
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl backdrop-blur-md ${
            toast.tone === 'err'
              ? 'border-rose-500/45 bg-rose-950/90 text-rose-100'
              : 'border-blue-400/40 bg-[#081534]/95 text-sky-100'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
