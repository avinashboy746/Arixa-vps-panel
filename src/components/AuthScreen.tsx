import { ArrowRight, KeyRound, MessageCircle, ShieldCheck, UserPlus } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { apiRequest, setAuthToken } from '../api.ts';
import type { BrandingSettings, User } from '../types.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface AuthScreenProps {
  setupRequired: boolean;
  defaultAdminUsername: string;
  allowRegistration: boolean;
  branding?: BrandingSettings;
  discordEnabled?: boolean;
  discordConfigured?: boolean;
  onAuthenticated: (user: User) => void;
}

const DEFAULT_HERO = '/src/assets/images/arixa_datacenter_hero_1798127901726.jpg';

export function AuthScreen({
  setupRequired,
  defaultAdminUsername,
  allowRegistration,
  branding,
  discordEnabled = false,
  discordConfigured = false,
  onAuthenticated,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'setup' | 'login' | 'register'>(
    setupRequired ? 'setup' : 'login'
  );
  const [username, setUsername] = useState(defaultAdminUsername || 'admin');
  const [identifier, setIdentifier] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [discordLoading, setDiscordLoading] = useState(false);
  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | null>(null);

  const brandTitle = branding?.brandTitle || 'ARIXA';
  const heroBg = branding?.bannerImageUrl || DEFAULT_HERO;
  const logoUrl = branding?.customLogoUrl || '';

  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source && event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        if (pollRef.current) window.clearInterval(pollRef.current);
        try {
          const res = await apiRequest<{ token: string; user: User }>('/api/auth/discord/session', {
            credentials: 'include',
          });
          setAuthToken(res.token);
          onAuthenticated(res.user);
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setDiscordLoading(false);
          popupRef.current = null;
        }
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        if (pollRef.current) window.clearInterval(pollRef.current);
        setError(String(event.data?.error || 'Discord sign-in failed.'));
        setDiscordLoading(false);
        popupRef.current = null;
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [onAuthenticated]);

  async function handleDiscordLogin() {
    setError('');
    if (!discordConfigured || !discordEnabled) {
      setError('Discord Login is not active yet. Sign in as Admin and configure Client ID, Client Secret, and Bot Token in Settings.');
      return;
    }
    setDiscordLoading(true);
    try {
      const { url } = await apiRequest<{ url: string }>('/api/auth/discord/url', {
        credentials: 'include',
      });
      const authWin = window.open(url, 'arixa_discord_oauth', 'width=560,height=720');
      if (!authWin) {
        setError('Popup blocked by browser. Please allow popups for Discord sign-in.');
        setDiscordLoading(false);
        return;
      }
      popupRef.current = authWin;
      pollRef.current = window.setInterval(async () => {
        if (authWin.closed) {
          if (pollRef.current) window.clearInterval(pollRef.current);
          popupRef.current = null;
          setDiscordLoading(false);
        }
      }, 600);
    } catch (err) {
      setError((err as Error).message);
      setDiscordLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (mode === 'setup') {
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'setup') {
        const res = await apiRequest<{ token: string; user: User }>('/api/auth/setup-admin', {
          method: 'POST',
          body: JSON.stringify({ username: username.trim(), password, email: email.trim() || undefined }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier: identifier.trim(), password }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            username: username.trim(),
            email: email.trim(),
            company: company.trim(),
            password,
          }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="arixa-bg min-h-screen w-full lg:grid lg:grid-cols-12">
      {/* Left Architectural Hero Split */}
      <div className="relative hidden lg:col-span-7 lg:flex lg:flex-col lg:justify-between overflow-hidden border-r border-blue-900/40 bg-[#030816]">
        <img
          src={heroBg}
          alt={`${brandTitle} infrastructure backdrop`}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-60"
        />
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(180deg, rgba(3,8,22,0.52) 0%, rgba(3,8,22,${Math.max(0.55, (branding?.bannerOverlayOpacity ?? 58) / 100)}) 60%, rgba(3,8,22,0.92) 100%)`,
          }}
        />

        <div className="relative z-10 p-10">
          <BrandLogo title={brandTitle} logoUrl={logoUrl} />
        </div>

        <div className="relative z-10 max-w-xl p-10 pb-14">
          <p className="text-sm font-medium text-sky-300">Single-Node KVM Hosting Platform</p>
          <h1 className="mt-3 font-display text-4xl font-bold leading-tight text-white [text-wrap:balance]">
            {branding?.bannerTitle || 'One integrated panel for your entire Ubuntu VPS infrastructure.'}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-300">
            {branding?.bannerSubtitle ||
              'Admin console, customer portal, PostgreSQL schema, auto-installed Node Agent, libvirt/Cloud-init virtualization, and single-command Ubuntu installer united in one package.'}
          </p>

          <div className="mt-8 grid grid-cols-3 gap-6 border-t border-blue-400/20 pt-6">
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-white">19</p>
              <p className="mt-1 text-xs text-slate-300">Automated setup steps</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-white">Auto</p>
              <p className="mt-1 text-xs text-slate-300">Node Agent linked</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-white">1</p>
              <p className="mt-1 text-xs text-slate-300">Unified install command</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Column */}
      <div className="flex min-h-screen items-center justify-center p-6 sm:p-10 lg:col-span-5">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden">
            <BrandLogo title={brandTitle} logoUrl={logoUrl} />
          </div>

          <div className="arixa-glass arixa-accent-top rounded-2xl p-7 shadow-2xl">
            <div className="mb-6">
              <h2 className="font-display text-2xl font-bold text-white">
                {mode === 'setup'
                  ? 'Initialize Admin Account'
                  : mode === 'register'
                    ? 'Create Customer Account'
                    : `Sign in to ${brandTitle}`}
              </h2>
              <p className="mt-1.5 text-sm text-slate-400">
                {mode === 'setup'
                  ? 'First-run setup: set your unique administrator password. No default credentials are hardcoded.'
                  : mode === 'register'
                    ? 'Register to manage your VPS instances, SSH keys, billing, and tickets.'
                    : 'Enter your username or email to access the control panel.'}
              </p>
            </div>

            <div className="mb-6 flex items-center gap-1 rounded-lg border border-blue-900/40 bg-[#050c20] p-1">
              {setupRequired && (
                <button
                  type="button"
                  onClick={() => { setMode('setup'); setError(''); }}
                  className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === 'setup'
                      ? 'border border-blue-500/40 bg-blue-600/30 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Admin Setup
                </button>
              )}
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); }}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'border border-blue-500/40 bg-blue-600/30 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Sign In
              </button>
              {allowRegistration && (
                <button
                  type="button"
                  onClick={() => { setMode('register'); setError(''); }}
                  className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === 'register'
                      ? 'border border-blue-500/40 bg-blue-600/30 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Register
                </button>
              )}
            </div>

            {error && (
              <div className="mb-5 rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'setup' && (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">Admin Username</label>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">Admin Email (optional)</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@yourdomain.com"
                      className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </>
              )}

              {mode === 'login' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">Username or Email</label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="admin or you@company.com"
                    className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              )}

              {mode === 'register' && (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">Full Name</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Vikram Mehta"
                      className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-300">Username</label>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="vikram.m"
                        className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-300">Company</label>
                      <input
                        type="text"
                        value={company}
                        onChange={(e) => setCompany(e.target.value)}
                        placeholder="Optional"
                        className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">Email Address</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>

              {mode === 'setup' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">Confirm Password</label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-lg border border-blue-900/50 bg-[#050c20] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="arixa-gradient-btn mt-2 flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-all disabled:opacity-60"
              >
                {mode === 'setup' ? (
                  <ShieldCheck className="h-4 w-4" />
                ) : mode === 'register' ? (
                  <UserPlus className="h-4 w-4" />
                ) : (
                  <KeyRound className="h-4 w-4" />
                )}
                <span>
                  {submitting
                    ? 'Processing...'
                    : mode === 'setup'
                      ? 'Save Admin Credentials & Enter Panel'
                      : mode === 'register'
                        ? 'Create Customer Account'
                        : 'Sign In'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-5">
              <div className="relative flex items-center py-2">
                <div className="flex-grow border-t border-white/10" />
                <span className="mx-3 shrink-0 text-[11px] font-medium text-slate-400">or continue with</span>
                <div className="flex-grow border-t border-white/10" />
              </div>
              <button
                type="button"
                disabled={discordLoading}
                onClick={handleDiscordLogin}
                className="arixa-discord-btn mt-1 flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                <MessageCircle className="h-4 w-4" />
                <span>
                  {discordLoading
                    ? 'Connecting Discord...'
                    : discordConfigured && discordEnabled
                      ? 'Continue with Discord'
                      : 'Login with Discord (Setup in Settings)'}
                </span>
              </button>
            </div>

            <p className="mt-5 text-center text-xs text-slate-400">
              Passwords are salted and hashed server-side using <span className="font-mono text-slate-300">scrypt</span>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
