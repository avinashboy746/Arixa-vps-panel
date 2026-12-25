import {
  Bot,
  Check,
  Copy,
  KeyRound,
  MessageCircle,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { apiRequest } from '../api.ts';
import type { DiscordPublicSettings } from '../types.ts';

interface AdminDiscordSettingsCardProps {
  onToast: (msg: string, tone?: 'ok' | 'err') => void;
}

export function AdminDiscordSettingsCard({ onToast }: AdminDiscordSettingsCardProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingBot, setTestingBot] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);
  const [botInfo, setBotInfo] = useState<string>('');

  const [publicState, setPublicState] = useState<DiscordPublicSettings | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [botToken, setBotToken] = useState('');
  const [guildId, setGuildId] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [botStatusLabel, setBotStatusLabel] = useState('ARIXA Hosting');
  const [notifyOnVpsAction, setNotifyOnVpsAction] = useState(true);
  const [notifyOnLogin, setNotifyOnLogin] = useState(false);

  const clientRedirectUri =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/callback`
      : publicState?.redirectUri || '';

  async function loadDiscord() {
    setLoading(true);
    try {
      const res = await apiRequest<{ discord: DiscordPublicSettings }>('/api/admin/discord');
      setPublicState(res.discord);
      setEnabled(res.discord.enabled);
      setClientId(res.discord.clientId);
      setGuildId(res.discord.guildId);
      setBotStatusLabel(res.discord.botStatusLabel);
      setNotifyOnVpsAction(res.discord.notifyOnVpsAction);
      setNotifyOnLogin(res.discord.notifyOnLogin);
    } catch (err) {
      onToast((err as Error).message, 'err');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDiscord();
  }, []);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        enabled,
        clientId: clientId.trim(),
        guildId: guildId.trim(),
        botStatusLabel: botStatusLabel.trim(),
        notifyOnVpsAction,
        notifyOnLogin,
      };
      if (botToken.trim()) payload.botToken = botToken.trim();
      if (clientSecret.trim()) payload.clientSecret = clientSecret.trim();
      if (webhookUrl.trim()) payload.webhookUrl = webhookUrl.trim();

      const res = await apiRequest<{ discord: DiscordPublicSettings }>('/api/admin/discord', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setPublicState(res.discord);
      setBotToken('');
      setClientSecret('');
      setWebhookUrl('');
      onToast('Discord Bot Token & OAuth2 settings saved securely.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    } finally {
      setSaving(false);
    }
  }

  async function handleClearSecret(field: 'clearBotToken' | 'clearClientSecret' | 'clearWebhookUrl', label: string) {
    setSaving(true);
    try {
      const res = await apiRequest<{ discord: DiscordPublicSettings }>('/api/admin/discord', {
        method: 'PATCH',
        body: JSON.stringify({ [field]: true }),
      });
      setPublicState(res.discord);
      if (field === 'clearBotToken') setBotInfo('');
      onToast(`${label} removed.`);
    } catch (err) {
      onToast((err as Error).message, 'err');
    } finally {
      setSaving(false);
    }
  }

  async function handleTestBot() {
    setTestingBot(true);
    setBotInfo('');
    try {
      const res = await apiRequest<{ ok: boolean; bot: { username: string; id: string } }>(
        '/api/admin/discord/test-bot',
        { method: 'POST' }
      );
      setBotInfo(`Connected as @${res.bot.username} (ID: ${res.bot.id})`);
      onToast(`Discord Bot verified: @${res.bot.username}`);
    } catch (err) {
      onToast((err as Error).message, 'err');
    } finally {
      setTestingBot(false);
    }
  }

  async function handleTestWebhook() {
    setTestingWebhook(true);
    try {
      await apiRequest('/api/admin/discord/test-webhook', { method: 'POST' });
      onToast('Test message sent to your Discord webhook.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    } finally {
      setTestingWebhook(false);
    }
  }

  if (loading) {
    return (
      <div className="arixa-glass arixa-accent-top rounded-2xl p-6">
        <p className="font-mono text-xs text-slate-400">Loading Discord Bot & Login configuration...</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="arixa-glass arixa-accent-top rounded-2xl p-6 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#5865f2]/20 text-[#9aa5ff] ring-1 ring-[#5865f2]/40">
            <MessageCircle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-lg font-semibold text-white">
              Discord Bot Token & OAuth2 Login
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Secrets stay server-side only (masked after saving). Enable Discord Login to add a one-click Discord sign-in popup on the login screen.
            </p>
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#5865f2]/40 bg-[#5865f2]/15 px-4 py-2 text-xs font-semibold text-white shrink-0">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-4 w-4 accent-[#5865f2]"
          />
          <span>Enable Discord Login</span>
        </label>
      </div>

      {/* Redirect URI Copy Helper */}
      <div className="rounded-xl border border-white/10 bg-black/35 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-slate-300">
              Discord Developer Portal Redirect URI (paste this under OAuth2 &rarr; Redirects)
            </p>
            <p className="mt-1 font-mono text-xs text-emerald-300 break-all">{clientRedirectUri}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(clientRedirectUri);
              setCopiedUri(true);
              setTimeout(() => setCopiedUri(false), 1800);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-100 hover:bg-white/10 whitespace-nowrap"
          >
            {copiedUri ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedUri ? 'Copied' : 'Copy Redirect URI'}</span>
          </button>
        </div>
      </div>

      {/* Bot Token & Webhook Section */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
              <Bot className="h-3.5 w-3.5 text-emerald-300" />
              Discord Bot Token
            </label>
            {publicState?.hasBotToken && (
              <span className="font-mono text-[10px] text-emerald-300">
                {publicState.envOverrides.botToken ? 'ENV Active' : `Saved ${publicState.botTokenMask}`}
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <input
              type="password"
              value={botToken}
              onChange={(e) => setBotToken(e.target.value)}
              placeholder={publicState?.hasBotToken ? 'Leave blank to keep current token' : 'Paste your Discord Bot Token'}
              className="flex-1 rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
            {publicState?.hasBotToken && !publicState.envOverrides.botToken && (
              <button
                type="button"
                title="Remove saved Bot Token"
                onClick={() => handleClearSecret('clearBotToken', 'Discord Bot Token')}
                className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 text-rose-300 hover:bg-rose-500/20"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-200">Discord Guild / Server ID</label>
          <input
            type="text"
            value={guildId}
            onChange={(e) => setGuildId(e.target.value)}
            placeholder="e.g. 123456789012345678"
            className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-sky-300" />
              OAuth2 Client ID
            </label>
            {publicState?.envOverrides.clientId && (
              <span className="font-mono text-[10px] text-emerald-300">ENV Active</span>
            )}
          </div>
          <input
            type="text"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            placeholder="Application Client ID from Discord Portal"
            className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-purple-300" />
              OAuth2 Client Secret
            </label>
            {publicState?.hasClientSecret && (
              <span className="font-mono text-[10px] text-emerald-300">
                {publicState.envOverrides.clientSecret ? 'ENV Active' : `Saved ${publicState.clientSecretMask}`}
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <input
              type="password"
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              placeholder={publicState?.hasClientSecret ? 'Leave blank to keep saved secret' : 'Paste OAuth2 Client Secret'}
              className="flex-1 rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
            {publicState?.hasClientSecret && !publicState.envOverrides.clientSecret && (
              <button
                type="button"
                title="Remove saved Client Secret"
                onClick={() => handleClearSecret('clearClientSecret', 'OAuth2 Client Secret')}
                className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 text-rose-300 hover:bg-rose-500/20"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="space-y-1.5 md:col-span-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-slate-200">Discord Alert Webhook URL</label>
            {publicState?.hasWebhookUrl && (
              <span className="font-mono text-[10px] text-emerald-300">
                {publicState.envOverrides.webhookUrl ? 'ENV Active' : `Saved ${publicState.webhookMask}`}
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <input
              type="password"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder={
                publicState?.hasWebhookUrl
                  ? 'Leave blank to keep current webhook'
                  : 'https://discord.com/api/webhooks/...'
              }
              className="flex-1 rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
            {publicState?.hasWebhookUrl && !publicState.envOverrides.webhookUrl && (
              <button
                type="button"
                title="Remove saved Webhook URL"
                onClick={() => handleClearSecret('clearWebhookUrl', 'Discord Webhook URL')}
                className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 text-rose-300 hover:bg-rose-500/20"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-200">Bot Status Label</label>
          <input
            type="text"
            value={botStatusLabel}
            onChange={(e) => setBotStatusLabel(e.target.value)}
            placeholder="ARIXA Hosting"
            className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-end gap-3 text-xs">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-slate-200">
            <input
              type="checkbox"
              checked={notifyOnVpsAction}
              onChange={(e) => setNotifyOnVpsAction(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
            <span>VPS power alerts</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-slate-200">
            <input
              type="checkbox"
              checked={notifyOnLogin}
              onChange={(e) => setNotifyOnLogin(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
            <span>Login alerts</span>
          </label>
        </div>
      </div>

      {botInfo && (
        <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 font-mono text-xs text-emerald-200">
          ✓ {botInfo}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={testingBot || !publicState?.hasBotToken}
            onClick={handleTestBot}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <Bot className="h-3.5 w-3.5" />
            <span>{testingBot ? 'Verifying...' : 'Test Bot Token'}</span>
          </button>
          <button
            type="button"
            disabled={testingWebhook || !publicState?.hasWebhookUrl}
            onClick={handleTestWebhook}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/15 px-3.5 py-2 text-xs font-medium text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{testingWebhook ? 'Sending...' : 'Test Webhook'}</span>
          </button>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="arixa-discord-btn rounded-lg px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Discord Settings'}
        </button>
      </div>
    </form>
  );
}
