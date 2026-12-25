import {
  Check,
  Copy,
  FileCode,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
} from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest } from '../api.ts';
import { StatusText } from '../components/StatusText.tsx';
import type { AdminOverviewData, DiagnosticReport, InstallerConfig } from '../types.ts';

interface AdminInstallerSectionProps {
  mode: 'diagnostics' | 'installer';
  data: AdminOverviewData;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'ok' | 'err') => void;
}

interface SimLine {
  text: string;
  tone: 'muted' | 'cyan' | 'green' | 'sky' | 'yellow' | 'text';
}

const SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
const SUBTITLE_FULL = '  Hosting Panel • Fast VPS Installer  •  ØG CODES';

const MANAGER_ITEMS: Array<{
  num: string;
  label: string;
  flag: string;
  desc: string;
  tag?: string;
}> = [
  { num: '1', label: 'Install ARIXA PANEL', flag: '--install', desc: 'Full VPS / Docker / Sandbox install' },
  { num: '2', label: 'Update ARIXA PANEL', flag: '--update', desc: 'Pull latest & rebuild bundle' },
  { num: '3', label: 'Create / Reset Admin', flag: '--reset-admin', desc: 'Set username & password safely' },
  { num: '4', label: 'Restart & Status', flag: '--restart', desc: 'Reload services & check health' },
  { num: '5', label: 'Live Logs', flag: '--logs', desc: 'Tail panel & agent logs live' },
  { num: '6', label: 'Diagnostics', flag: '--diagnose', desc: 'Check Node, PG, Nginx, KVM, ports' },
  { num: '7', label: 'Information', flag: '--info', desc: 'Developer ØG CODES & host specs', tag: '(ØG CODES)' },
  { num: '8', label: 'Exit', flag: '--help', desc: 'Show CLI help & exit cleanly' },
];

const MENU_COLUMN_LEFT = MANAGER_ITEMS.slice(0, 4);
const MENU_COLUMN_RIGHT = MANAGER_ITEMS.slice(4, 8);

const DEFAULT_CONFIG: InstallerConfig = {
  repoUrl: 'https://github.com/avinashboy746/Arixa-vps-panel',
  branch: 'main',
  installDir: '/opt/arixa-vps',
  panelPort: 3000,
  publicDomain: '',
  targetMode: 'auto',
};

function toRawBase(repoUrl: string, branch: string): string {
  const cleaned = repoUrl.trim().replace(/^https:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
  const safeBranch = branch.trim() || 'main';
  if (/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(cleaned)) {
    return `https://raw.githubusercontent.com/${cleaned}/${safeBranch}/installer`;
  }
  return 'https://raw.githubusercontent.com/avinashboy746/Arixa-vps-panel/main/installer';
}

function buildCustomCommand(cfg: InstallerConfig, script: 'manager.sh' | 'install.sh', flag?: string): string {
  const rawBase = toRawBase(cfg.repoUrl, cfg.branch);
  const safe = (v: string) => v.trim().replace(/['`$;|&<>\\\n\r]/g, '');
  const envParts: string[] = [];
  if (cfg.repoUrl.trim() && cfg.repoUrl.trim() !== DEFAULT_CONFIG.repoUrl) {
    envParts.push(`ARIXA_REPO_URL='${safe(cfg.repoUrl)}'`);
  }
  if (cfg.branch.trim() && cfg.branch.trim() !== 'main') {
    envParts.push(`ARIXA_BRANCH='${safe(cfg.branch)}'`);
  }
  if (cfg.installDir.trim() && cfg.installDir.trim() !== '/opt/arixa-vps') {
    envParts.push(`ARIXA_INSTALL_DIR='${safe(cfg.installDir)}'`);
  }
  if (cfg.panelPort && cfg.panelPort !== 3000) {
    envParts.push(`ARIXA_PORT='${Number(cfg.panelPort) || 3000}'`);
  }
  if (cfg.targetMode && cfg.targetMode !== 'auto') {
    envParts.push(`ARIXA_MODE='${safe(cfg.targetMode)}'`);
  }
  if (cfg.publicDomain.trim()) {
    envParts.push(`ARIXA_DOMAIN='${safe(cfg.publicDomain)}'`);
  }
  const prefix = envParts.length > 0 ? `${envParts.join(' ')} ` : '';
  const suffix = flag ? ` ${flag}` : '';
  return `${prefix}bash <(curl -fsSL ${rawBase}/${script})${suffix}`;
}

function buildSimulationLines(choice: string, cfg: InstallerConfig): { title: string; steps: SimLine[] } {
  const modeLabel =
    cfg.targetMode === 'codesandbox'
      ? 'CodeSandbox'
      : cfg.targetMode === 'docker'
        ? 'Docker Compose'
        : cfg.targetMode === 'vps'
          ? 'Ubuntu VPS'
          : 'Auto-Detect (VPS / Docker / CodeSandbox)';

  switch (choice) {
    case '1':
      return {
        title: `Installing ARIXA PANEL (${modeLabel})...`,
        steps: [
          { text: `✓ Target directory: ${cfg.installDir}`, tone: 'green' },
          { text: `✓ Verifying environment & virtualization support`, tone: 'green' },
          { text: `✓ Configuring PostgreSQL, Nginx & UFW (Port ${cfg.panelPort} private on VPS)`, tone: 'green' },
          { text: `✓ Installing & HMAC-linking integrated Node Agent (:9443)`, tone: 'green' },
          { text: `✓ ARIXA PANEL installed successfully.`, tone: 'sky' },
        ],
      };
    case '2':
      return {
        title: `Updating ARIXA PANEL (${cfg.branch})...`,
        steps: [
          { text: `✓ Pulling latest code from ${cfg.repoUrl}`, tone: 'green' },
          { text: '✓ Installing updated dependencies', tone: 'green' },
          { text: '✓ Rebuilding production bundle', tone: 'green' },
          { text: '✓ Repository & build updated.', tone: 'sky' },
        ],
      };
    case '3':
      return {
        title: 'Create / Reset Admin Account',
        steps: [
          { text: '  Admin Username: admin', tone: 'text' },
          { text: '  Password policy: validated (min 8 chars, safe quoting)', tone: 'muted' },
          { text: '✓ Writing ARIXA_ADMIN_USERNAME / PASSWORD to .env (chmod 600)', tone: 'green' },
          { text: '✓ Restarting arixa-panel service with updated credentials', tone: 'green' },
        ],
      };
    case '4':
      return {
        title: 'Restart & Status',
        steps: [
          { text: '✓ Stopping previous instance gracefully', tone: 'green' },
          { text: '✓ Booting ARIXA Panel + HMAC Node Agent', tone: 'green' },
          { text: `● Panel API  (127.0.0.1:${cfg.panelPort}): ONLINE`, tone: 'green' },
          { text: '● Node Agent (127.0.0.1:9443): ONLINE', tone: 'green' },
        ],
      };
    case '5':
      return {
        title: 'Live Logs — ARIXA PANEL (preview)',
        steps: [
          { text: `[panel]  Listening on http://127.0.0.1:${cfg.panelPort} (private behind Nginx)`, tone: 'muted' },
          { text: '[agent]  HMAC heartbeat verified with host node-local-01', tone: 'cyan' },
          { text: '[store]  Atomic snapshot healthy • zero schema errors', tone: 'text' },
          { text: '[nginx]  Proxying public HTTP/HTTPS traffic cleanly', tone: 'green' },
        ],
      };
    case '6':
      return {
        title: 'System Diagnostics — ARIXA PANEL',
        steps: [
          { text: '✓ Node.js              OK', tone: 'green' },
          { text: '✓ PostgreSQL (psql)    OK', tone: 'green' },
          { text: '✓ Nginx Reverse Proxy  OK', tone: 'green' },
          { text: '✓ KVM (/dev/kvm)       OK', tone: 'green' },
          { text: `✓ Panel API (:${cfg.panelPort})    OK  •  Node Agent (:9443) OK`, tone: 'sky' },
        ],
      };
    case '7':
      return {
        title: 'ARIXA PANEL — Information',
        steps: [
          { text: 'Panel     : ARIXA VPS HOSTING', tone: 'text' },
          { text: 'Developer : ØG CODES', tone: 'cyan' },
          { text: `Port      : ${cfg.panelPort} (Private on 127.0.0.1 for VPS)`, tone: 'text' },
          { text: `Repo      : ${cfg.repoUrl}`, tone: 'muted' },
          { text: 'Flags     : --install --update --reset-admin --status --logs --diagnose --info', tone: 'muted' },
        ],
      };
    default:
      return {
        title: 'Closing ARIXA Manager',
        steps: [
          { text: '✓ Session closed cleanly.', tone: 'green' },
          { text: 'Goodbye! ARIXA PANEL by ØG CODES', tone: 'sky' },
        ],
      };
  }
}

export function AdminInstallerSection({
  mode,
  data,
  onRefresh,
  onToast,
}: AdminInstallerSectionProps) {
  const [diag, setDiag] = useState<DiagnosticReport | null>(null);
  const [runningDiag, setRunningDiag] = useState(false);

  const [files, setFiles] = useState<Array<{ path: string; sizeBytes: number; category: string }>>([]);
  const [selectedFile, setSelectedFile] = useState<string>('installer/manager.sh');
  const [fileContent, setFileContent] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Custom Installer Builder state
  const [cfg, setCfg] = useState<InstallerConfig>(data.settings.installerConfig || DEFAULT_CONFIG);
  const [savingCfg, setSavingCfg] = useState(false);

  // Interactive Animated Terminal State
  const [typedSubtitle, setTypedSubtitle] = useState('');
  const [introKey, setIntroKey] = useState(0);
  const [menuInput, setMenuInput] = useState('');
  const [activeAction, setActiveAction] = useState<string | null>(null);
  const [spinnerIdx, setSpinnerIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [visibleLines, setVisibleLines] = useState<SimLine[]>([]);
  const [simDone, setSimDone] = useState(false);
  const simTimersRef = useRef<number[]>([]);

  useEffect(() => {
    if (data.settings.installerConfig) {
      setCfg(data.settings.installerConfig);
    }
  }, [data.settings.installerConfig]);

  function clearSimTimers() {
    simTimersRef.current.forEach((id) => window.clearTimeout(id));
    simTimersRef.current = [];
  }

  function copyWithFeedback(key: string, text: string, label = 'Copied command to clipboard.') {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    onToast(label);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  }

  useEffect(() => {
    if (mode !== 'installer') return;
    setTypedSubtitle('');
    let i = 0;
    const timer = window.setInterval(() => {
      i += 1;
      setTypedSubtitle(SUBTITLE_FULL.slice(0, i));
      if (i >= SUBTITLE_FULL.length) {
        window.clearInterval(timer);
      }
    }, 18);
    return () => window.clearInterval(timer);
  }, [mode, introKey]);

  useEffect(() => {
    if (!activeAction || simDone) return;
    const id = window.setInterval(() => {
      setSpinnerIdx((prev) => (prev + 1) % SPINNER_FRAMES.length);
    }, 65);
    return () => window.clearInterval(id);
  }, [activeAction, simDone]);

  useEffect(() => {
    return () => clearSimTimers();
  }, []);

  function runPreviewAction(choice: string) {
    const clean = choice.trim();
    if (!['1', '2', '3', '4', '5', '6', '7', '8'].includes(clean)) {
      onToast('Enter a number from 1 to 8.', 'err');
      return;
    }
    clearSimTimers();
    setMenuInput('');
    setActiveAction(clean);
    setVisibleLines([]);
    setProgress(10);
    setSimDone(false);

    const { steps } = buildSimulationLines(clean, cfg);
    steps.forEach((line, idx) => {
      const delay = 250 + idx * 320;
      const pct = Math.min(100, Math.round(((idx + 1) / steps.length) * 100));
      const tid = window.setTimeout(() => {
        setVisibleLines((prev) => [...prev, line]);
        setProgress(pct);
        if (idx === steps.length - 1) setSimDone(true);
      }, delay);
      simTimersRef.current.push(tid);
    });
  }

  function resetTerminal() {
    clearSimTimers();
    setActiveAction(null);
    setVisibleLines([]);
    setProgress(0);
    setSimDone(false);
    setMenuInput('');
    setIntroKey((k) => k + 1);
  }

  async function handleSaveConfig(e: FormEvent) {
    e.preventDefault();
    setSavingCfg(true);
    try {
      const res = await apiRequest<{ installerConfig: InstallerConfig }>('/api/admin/installer-config', {
        method: 'PATCH',
        body: JSON.stringify(cfg),
      });
      setCfg(res.installerConfig);
      await onRefresh();
      onToast('Custom VPS installer configuration saved.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    } finally {
      setSavingCfg(false);
    }
  }

  async function handleResetConfig() {
    setSavingCfg(true);
    try {
      const res = await apiRequest<{ installerConfig: InstallerConfig }>('/api/admin/installer-config', {
        method: 'PATCH',
        body: JSON.stringify({ reset: true }),
      });
      setCfg(res.installerConfig);
      await onRefresh();
      onToast('Restored default installer command settings.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    } finally {
      setSavingCfg(false);
    }
  }

  async function runDiag() {
    setRunningDiag(true);
    try {
      const report = await apiRequest<DiagnosticReport>('/api/admin/diagnostics');
      setDiag(report);
    } catch (err) {
      onToast((err as Error).message, 'err');
    } finally {
      setRunningDiag(false);
    }
  }

  async function resolveError(id: string) {
    try {
      await apiRequest(`/api/admin/errors/${id}/resolve`, { method: 'PATCH' });
      await onRefresh();
      onToast('Error marked resolved.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    }
  }

  async function loadFile(relPath: string) {
    setSelectedFile(relPath);
    try {
      const res = await apiRequest<{ path: string; content: string }>(
        `/api/package/file?path=${encodeURIComponent(relPath)}`
      );
      setFileContent(res.content);
    } catch (err) {
      setFileContent(`Unable to read ${relPath}: ${(err as Error).message}`);
    }
  }

  useEffect(() => {
    if (mode === 'diagnostics' && !diag) {
      void runDiag();
    }
    if (mode === 'installer' && files.length === 0) {
      void apiRequest<{ files: typeof files }>('/api/package/files')
        .then((r) => {
          setFiles(r.files);
          const initial =
            r.files.find((f) => f.path === 'installer/manager.sh')?.path ||
            r.files.find((f) => f.path === 'installer/install.sh')?.path ||
            r.files[0]?.path;
          if (initial) void loadFile(initial);
        })
        .catch(() => {});
    }
  }, [mode]);

  const activeSim = useMemo(
    () => (activeAction ? buildSimulationLines(activeAction, cfg) : null),
    [activeAction, cfg]
  );

  if (mode === 'diagnostics') {
    return (
      <div className="space-y-6">
        <div className="arixa-glass arixa-accent-top rounded-2xl p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-white">Live Host Diagnostics</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Mirrors the Ubuntu CLI command <span className="font-mono text-emerald-300">arixa diagnose</span>
              </p>
            </div>
            <button
              type="button"
              disabled={runningDiag}
              onClick={runDiag}
              className="arixa-gradient-btn flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${runningDiag ? 'animate-spin' : ''}`} />
              <span>Run Diagnostics</span>
            </button>
          </div>

          {diag && (
            <div className="divide-y divide-white/10">
              {diag.checks.map((chk) => (
                <div key={chk.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-medium text-white">{chk.label}</p>
                    <p className="mt-0.5 text-xs text-slate-400">{chk.detail}</p>
                  </div>
                  <StatusText status={chk.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="arixa-glass rounded-2xl p-6">
          <h3 className="mb-4 font-display text-base font-semibold text-white">Error Log & Troubleshooting Events</h3>
          <div className="divide-y divide-white/10">
            {data.errorEvents.map((ev) => (
              <div key={ev.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-mono font-medium text-white">{ev.code}</span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-400">{ev.source}</span>
                    <span className="text-slate-500">·</span>
                    <StatusText status={ev.resolved ? 'resolved' : ev.severity} />
                  </div>
                  <p className="text-sm text-slate-200">{ev.message}</p>
                  <p className="text-xs text-slate-400">{ev.detail}</p>
                </div>
                {!ev.resolved && (
                  <button
                    type="button"
                    onClick={() => resolveError(ev.id)}
                    className="rounded-md border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap shrink-0"
                  >
                    Mark Resolved
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="arixa-glass rounded-2xl p-6">
          <h3 className="mb-1 font-display text-base font-semibold text-white">Integrated Error Handling Playbook</h3>
          <p className="mb-4 text-xs text-slate-400">
            All 14 operational failure scenarios covered by ARIXA recovery prompts and CLI checks
          </p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {data.errorCatalog.map((item) => (
              <div key={item.code} className="rounded-lg border border-white/10 bg-black/40 p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-xs font-medium text-emerald-300">{item.code}</p>
                  <StatusText status={item.severity} />
                </div>
                <p className="text-sm font-medium text-white">{item.title}</p>
                <p className="text-xs leading-relaxed text-slate-400">{item.remediation}</p>
                <p className="pt-1 font-mono text-[11px] text-slate-300">$ {item.cliCommand}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const installCmd = buildCustomCommand(cfg, 'manager.sh');
  const directInstallCmd = buildCustomCommand(cfg, 'install.sh');

  const toneClass: Record<SimLine['tone'], string> = {
    muted: 'text-neutral-400',
    cyan: 'text-cyan-400',
    green: 'text-emerald-400',
    sky: 'text-sky-300',
    yellow: 'text-amber-300',
    text: 'text-neutral-200',
  };

  return (
    <div className="space-y-6">
      {/* Custom VPS Install Command Builder (No Full Zip Download) */}
      <form onSubmit={handleSaveConfig} className="arixa-glass arixa-accent-top relative overflow-hidden rounded-2xl p-6 space-y-5">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full blur-3xl arixa-glow-pulse" style={{ background: 'var(--arixa-radial-a)' }} />

        <div className="relative flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <h3 className="flex items-center gap-2 font-display text-xl font-bold text-white">
              <SlidersHorizontal className="h-5 w-5 text-emerald-300" />
              Custom VPS Installer Builder
            </h3>
            <p className="text-sm text-slate-300">
              Customize your one-command installer for <span className="text-emerald-300 font-medium">Ubuntu VPS</span>,{' '}
              <span className="text-cyan-300 font-medium">Docker</span>, or{' '}
              <span className="text-purple-300 font-medium">CodeSandbox</span>. Developer:{' '}
              <span className="font-semibold text-white">ØG CODES</span>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={savingCfg}
              onClick={handleResetConfig}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <button
              type="submit"
              disabled={savingCfg}
              className="arixa-gradient-btn inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingCfg ? 'Saving...' : 'Save Custom Code'}</span>
            </button>
          </div>
        </div>

        {/* Editable Custom Config Inputs */}
        <div className="relative grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">GitHub Repo URL</label>
            <input
              type="url"
              required
              value={cfg.repoUrl}
              onChange={(e) => setCfg({ ...cfg, repoUrl: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">Branch</label>
            <input
              type="text"
              required
              value={cfg.branch}
              onChange={(e) => setCfg({ ...cfg, branch: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">Target Mode</label>
            <select
              value={cfg.targetMode}
              onChange={(e) => setCfg({ ...cfg, targetMode: e.target.value as InstallerConfig['targetMode'] })}
              className="w-full rounded-lg border border-white/15 bg-[#090d14] px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
            >
              <option value="auto">Auto Detect (Recommended)</option>
              <option value="vps">Ubuntu VPS (Private Port + Nginx)</option>
              <option value="docker">Docker Compose</option>
              <option value="codesandbox">CodeSandbox Instant Boot</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">Install Directory</label>
            <input
              type="text"
              required
              value={cfg.installDir}
              onChange={(e) => setCfg({ ...cfg, installDir: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">Panel Port</label>
            <input
              type="number"
              min={1024}
              max={65535}
              required
              value={cfg.panelPort}
              onChange={(e) => setCfg({ ...cfg, panelPort: Number(e.target.value) })}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">Custom Domain / IP (Optional)</label>
            <input
              type="text"
              value={cfg.publicDomain}
              onChange={(e) => setCfg({ ...cfg, publicDomain: e.target.value })}
              placeholder="panel.yourdomain.com"
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Live generated command bars */}
        <div className="relative space-y-2.5 pt-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex-1 overflow-x-auto rounded-lg border border-emerald-500/30 bg-black/55 px-4 py-3 font-mono text-xs text-emerald-200">
              {installCmd}
            </div>
            <button
              type="button"
              onClick={() => copyWithFeedback('main', installCmd, 'Custom Manager command copied!')}
              className="arixa-gradient-btn flex items-center justify-center gap-1.5 rounded-lg px-4 py-3 text-xs font-semibold text-white whitespace-nowrap"
            >
              {copiedKey === 'main' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedKey === 'main' ? 'Copied' : 'Copy Manager'}</span>
            </button>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex-1 overflow-x-auto rounded-lg border border-white/10 bg-black/40 px-4 py-2.5 font-mono text-[11px] text-sky-200">
              {directInstallCmd}
            </div>
            <button
              type="button"
              onClick={() => copyWithFeedback('direct', directInstallCmd, 'Direct install command copied!')}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap"
            >
              {copiedKey === 'direct' ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedKey === 'direct' ? 'Copied' : 'Copy Direct'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Interactive Animated Manager Terminal Preview */}
      <div className="relative">
        <div
          className="pointer-events-none absolute -inset-1 rounded-2xl blur-xl arixa-glow-pulse"
          style={{ background: 'linear-gradient(90deg, var(--arixa-radial-a), var(--arixa-radial-b))' }}
        />
        <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#101318] shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 bg-[#171b22] px-4 py-2.5 text-[11px]">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
              <span className="ml-2 inline-flex items-center gap-1.5 font-mono text-neutral-300">
                <Terminal className="h-3.5 w-3.5 text-emerald-400" />
                bash • arixa-manager.sh
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resetTerminal}
                className="inline-flex items-center gap-1 rounded border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-medium text-neutral-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Replay
              </button>
              <button
                type="button"
                onClick={() => runPreviewAction('1')}
                className="arixa-gradient-btn inline-flex items-center gap-1 rounded px-2.5 py-1 text-[10px] font-semibold text-white"
              >
                <Play className="h-3 w-3" />
                Demo Install
              </button>
            </div>
          </div>

          <div className="pointer-events-none absolute inset-x-0 top-10 h-16 bg-gradient-to-b from-transparent via-emerald-400/10 to-transparent arixa-scanline" />

          <div className="relative overflow-x-auto p-5 font-mono text-xs leading-tight">
            <pre
              key={`banner-${introKey}`}
              className="arixa-banner-shimmer arixa-fade-slide select-none font-bold"
            >{` █████╗ ██████╗ ██╗██╗  ██╗ █████╗
██╔══██╗██╔══██╗██║╚██╗██╔╝██╔══██╗
███████║██████╔╝██║ ╚███╔╝ ███████║
██╔══██║██╔══██╗██║ ██╔██╗ ██╔══██║
██║  ██║██║  ██║██║██╔╝ ██╗██║  ██║
╚═╝  ╚═╝╚═╝  ╚═╝╚═╝╚═╝  ╚═╝╚═╝  ╚═╝`}</pre>

            <p className="mt-1.5 min-h-[16px] text-[11px] text-neutral-400">
              {typedSubtitle}
              <span className="ml-0.5 inline-block h-3 w-1.5 translate-y-0.5 bg-emerald-400/80 arixa-cursor-blink" />
            </p>
            <p className="mt-1 text-[11px] text-white/25">  ─────────────────────────────────────────────</p>

            <div className="mt-3 grid max-w-xl grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
              {[0, 1, 2, 3].map((rowIdx) => {
                const left = MENU_COLUMN_LEFT[rowIdx];
                const right = MENU_COLUMN_RIGHT[rowIdx];
                return (
                  <div key={rowIdx} className="contents">
                    {[left, right].map((item, colIdx) => {
                      const selected = activeAction === item.num;
                      return (
                        <button
                          key={item.num}
                          type="button"
                          onClick={() => runPreviewAction(item.num)}
                          style={{ animationDelay: `${(rowIdx * 2 + colIdx) * 45}ms` }}
                          className={`arixa-fade-slide flex items-center gap-1.5 rounded px-2 py-1 text-left transition-all ${
                            selected
                              ? 'bg-emerald-500/20 text-white ring-1 ring-emerald-400/45'
                              : 'text-neutral-300 hover:bg-white/5 hover:translate-x-0.5'
                          }`}
                        >
                          <span className="text-cyan-400 font-semibold">{item.num})</span>
                          <span>{item.label}</span>
                          {item.tag && <span className="text-[10px] text-neutral-500">{item.tag}</span>}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            <form
              className="mt-4 flex items-center gap-2 text-neutral-300"
              onSubmit={(e) => {
                e.preventDefault();
                runPreviewAction(menuInput);
              }}
            >
              <label htmlFor="arixa-menu-preview-input" className="shrink-0">
                Select [1-8]:
              </label>
              <input
                id="arixa-menu-preview-input"
                value={menuInput}
                onChange={(e) => setMenuInput(e.target.value.slice(0, 1))}
                placeholder="1-8"
                className="w-12 rounded border border-white/15 bg-black/50 px-2 py-0.5 font-mono text-xs text-emerald-300 outline-none focus:border-emerald-400"
              />
              <span className="inline-block h-3.5 w-2 bg-neutral-300 arixa-cursor-blink" />
              <span className="text-[10px] text-neutral-500">(click any item or enter 1–8)</span>
            </form>

            {activeSim && (
              <div className="mt-4 rounded-lg border border-emerald-500/25 bg-black/50 p-3.5 space-y-2 arixa-fade-slide">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 font-semibold text-emerald-300">
                    {!simDone ? (
                      <span className="inline-block w-3 text-cyan-400">{SPINNER_FRAMES[spinnerIdx]}</span>
                    ) : (
                      <span className="text-emerald-400">✓</span>
                    )}
                    {activeSim.title}
                  </span>
                  <span className="font-mono text-[10px] tabular-nums text-sky-300">{progress}%</span>
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full arixa-bar-sweep transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>

                <div className="space-y-1 pt-1 text-[11px]">
                  {visibleLines.map((line, idx) => (
                    <p key={`${activeAction}-${idx}`} className={`arixa-fade-slide ${toneClass[line.tone]}`}>
                      {line.text}
                    </p>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Standalone separate action commands */}
      <div className="arixa-glass rounded-2xl p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-display text-sm font-semibold text-white">Run Each Action Separately</h4>
          <span className="text-[11px] text-slate-400">Click any button to copy its custom standalone command</span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {MANAGER_ITEMS.filter((it) => it.num !== '8').map((item) => {
            const cmd = buildCustomCommand(cfg, 'manager.sh', item.flag);
            const isCopied = copiedKey === item.flag;
            return (
              <button
                key={item.flag}
                type="button"
                onClick={() => copyWithFeedback(item.flag, cmd, `Copied ${item.flag} command!`)}
                className="group rounded-lg border border-white/10 bg-black/40 p-3 text-left transition-all hover:border-emerald-400/50 hover:bg-black/60 hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-emerald-300">{item.flag}</span>
                  {isCopied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-slate-500 transition-colors group-hover:text-emerald-300" />
                  )}
                </div>
                <p className="mt-1 text-xs font-medium text-white">{item.label}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">{item.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Package File Explorer (read-only viewer, full zip download removed) */}
      <div className="arixa-glass overflow-hidden rounded-2xl">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="max-h-[440px] overflow-y-auto border-b border-white/10 lg:col-span-4 lg:border-b-0 lg:border-r">
            <div className="border-b border-white/10 bg-black/40 px-4 py-3 text-xs font-medium text-slate-300">
              Project Scripts ({files.length})
            </div>
            <div className="divide-y divide-white/5">
              {files.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => loadFile(f.path)}
                  className={`flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs transition-colors hover:bg-white/5 ${
                    selectedFile === f.path ? 'bg-emerald-500/15 text-white' : 'text-slate-300'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate font-mono">
                    <FileCode className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span className="truncate">{f.path}</span>
                  </span>
                  <span className="font-mono text-[10px] tabular-nums text-slate-500 shrink-0">
                    {(f.sizeBytes / 1024).toFixed(1)}k
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col lg:col-span-8">
            <div className="flex items-center justify-between border-b border-white/10 bg-black/40 px-4 py-3 text-xs">
              <span className="font-mono text-emerald-300">{selectedFile}</span>
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                Live viewer
              </span>
            </div>
            <pre className="h-[395px] overflow-auto bg-[#04060a] p-4 font-mono text-[11px] leading-relaxed text-slate-200">
              {fileContent}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
