import {
  Check,
  Copy,
  Download,
  FileCode,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest, downloadPackageArchive } from '../api.ts';
import { StatusText } from '../components/StatusText.tsx';
import type { AdminOverviewData, DiagnosticReport } from '../types.ts';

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

const REPO_RAW = 'https://raw.githubusercontent.com/avinashboy746/Arixa-vps-panel/main/installer';

function buildSimulationLines(choice: string): { title: string; steps: SimLine[] } {
  switch (choice) {
    case '1':
      return {
        title: 'Installing ARIXA PANEL (Ubuntu VPS)...',
        steps: [
          { text: '✓ Checking environment (Ubuntu 24.04 LTS / x86_64)', tone: 'green' },
          { text: '✓ Verifying CPU virtualization & /dev/kvm', tone: 'green' },
          { text: '✓ Configuring PostgreSQL, Nginx & UFW (Port 3000 private)', tone: 'green' },
          { text: '✓ Installing & HMAC-linking integrated Node Agent (:9443)', tone: 'green' },
          { text: '✓ ARIXA PANEL installed successfully.', tone: 'sky' },
        ],
      };
    case '2':
      return {
        title: 'Updating ARIXA PANEL...',
        steps: [
          { text: '✓ Pulling latest code from GitHub', tone: 'green' },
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
          { text: '  Password policy: validated (min 8 chars, no single quotes)', tone: 'muted' },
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
          { text: '● Panel API  (127.0.0.1:3000): ONLINE', tone: 'green' },
          { text: '● Node Agent (127.0.0.1:9443): ONLINE', tone: 'green' },
        ],
      };
    case '5':
      return {
        title: 'Live Logs — ARIXA PANEL (preview)',
        steps: [
          { text: '[panel]  Listening on http://127.0.0.1:3000 (private behind Nginx)', tone: 'muted' },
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
          { text: '✓ Panel API (:3000)    OK  •  Node Agent (:9443) OK', tone: 'sky' },
        ],
      };
    case '7':
      return {
        title: 'ARIXA PANEL — Information',
        steps: [
          { text: 'Panel     : ARIXA VPS HOSTING', tone: 'text' },
          { text: 'Developer : ØG CODES', tone: 'cyan' },
          { text: 'Port 3000 : Private (127.0.0.1 on VPS, firewalled)', tone: 'text' },
          { text: 'Repo      : https://github.com/avinashboy746/Arixa-vps-panel', tone: 'muted' },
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
  const [downloading, setDownloading] = useState(false);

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

  function clearSimTimers() {
    simTimersRef.current.forEach((id) => window.clearTimeout(id));
    simTimersRef.current = [];
  }

  function copyWithFeedback(key: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  }

  // Typewriter subtitle animation on mount / replay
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
    }, 20);
    return () => window.clearInterval(timer);
  }, [mode, introKey]);

  // Braille spinner animation while a terminal preview action runs
  useEffect(() => {
    if (!activeAction || simDone) return;
    const id = window.setInterval(() => {
      setSpinnerIdx((prev) => (prev + 1) % SPINNER_FRAMES.length);
    }, 65);
    return () => window.clearInterval(id);
  }, [activeAction, simDone]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => clearSimTimers();
  }, []);

  function runPreviewAction(choice: string) {
    const clean = choice.trim();
    if (!['1', '2', '3', '4', '5', '6', '7', '8'].includes(clean)) {
      onToast(`Enter a number from 1 to 8.`, 'err');
      return;
    }
    clearSimTimers();
    setMenuInput('');
    setActiveAction(clean);
    setVisibleLines([]);
    setProgress(8);
    setSimDone(false);

    const { steps } = buildSimulationLines(clean);
    steps.forEach((line, idx) => {
      const delay = 260 + idx * 340;
      const pct = Math.min(100, Math.round(((idx + 1) / steps.length) * 100));
      const tid = window.setTimeout(() => {
        setVisibleLines((prev) => [...prev, line]);
        setProgress(pct);
        if (idx === steps.length - 1) {
          setSimDone(true);
        }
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
    () => (activeAction ? buildSimulationLines(activeAction) : null),
    [activeAction]
  );

  if (mode === 'diagnostics') {
    return (
      <div className="space-y-6">
        <div className="arixa-glass rounded-xl p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-white">Live Host Diagnostics</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Mirrors the Ubuntu CLI command <span className="font-mono text-sky-300">arixa diagnose</span>
              </p>
            </div>
            <button
              type="button"
              disabled={runningDiag}
              onClick={runDiag}
              className="flex items-center gap-2 rounded-lg border border-blue-500/40 bg-blue-600/20 px-4 py-2 text-xs font-medium text-sky-100 hover:bg-blue-600/35 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${runningDiag ? 'animate-spin' : ''}`} />
              <span>Run Diagnostics</span>
            </button>
          </div>

          {diag && (
            <div className="divide-y divide-blue-900/30">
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

        <div className="arixa-glass rounded-xl p-6">
          <h3 className="mb-4 font-display text-base font-semibold text-white">Error Log & Troubleshooting Events</h3>
          <div className="divide-y divide-blue-900/30">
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
                    className="rounded-md border border-blue-900/50 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-blue-900/40 whitespace-nowrap shrink-0"
                  >
                    Mark Resolved
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="arixa-glass rounded-xl p-6">
          <h3 className="mb-1 font-display text-base font-semibold text-white">Integrated Error Handling Playbook</h3>
          <p className="mb-4 text-xs text-slate-400">
            All 14 operational failure scenarios covered by ARIXA recovery prompts and CLI checks
          </p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {data.errorCatalog.map((item) => (
              <div key={item.code} className="rounded-lg border border-blue-900/35 bg-[#050d22] p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-xs font-medium text-sky-300">{item.code}</p>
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

  const installCmd = `bash <(curl -fsSL ${REPO_RAW}/manager.sh)`;
  const directInstallCmd = `bash <(curl -fsSL ${REPO_RAW}/install.sh)`;

  async function handleDownload() {
    setDownloading(true);
    try {
      await downloadPackageArchive();
      onToast('Downloaded arixa-vps-panel.zip.');
    } catch (err) {
      onToast((err as Error).message, 'err');
    } finally {
      setDownloading(false);
    }
  }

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
      <div className="arixa-glass relative overflow-hidden rounded-2xl p-6">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-cyan-500/15 blur-3xl arixa-glow-pulse" />

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <h3 className="font-display text-xl font-bold text-white">
              One Command Installs Panel + Node Automatically
            </h3>
            <p className="text-sm leading-relaxed text-slate-300">
              Launch the animated ARIXA Manager for all actions in one menu, or run any flag separately on Ubuntu VPS, Docker Compose, or CodeSandbox. Developer credit:{' '}
              <span className="font-semibold text-cyan-300">ØG CODES</span>.
            </p>
          </div>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="arixa-gradient-btn flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-transform hover:-translate-y-0.5 disabled:opacity-60"
          >
            <Download className={`h-4 w-4 ${downloading ? 'animate-bounce' : ''}`} />
            <span>{downloading ? 'Packaging...' : 'Download Package (.zip)'}</span>
          </button>
        </div>

        {/* Deployment target cards */}
        <div className="relative mt-5 grid grid-cols-1 gap-3 border-t border-blue-900/35 pt-4 text-xs sm:grid-cols-3">
          {[
            { step: 'Ubuntu VPS (Auto)', desc: 'Private 127.0.0.1:3000 behind Nginx + UFW, PG, KVM & Auto Node' },
            { step: 'Docker Compose', desc: 'docker compose up -d --build (private 127.0.0.1:3000 + PG 16)' },
            { step: 'CodeSandbox', desc: 'Imports .codesandbox/tasks.json & boots Panel + Node on 3000' },
          ].map((item, idx) => (
            <div
              key={item.step}
              style={{ animationDelay: `${idx * 80}ms` }}
              className="arixa-fade-slide rounded-lg border border-blue-900/40 bg-[#050d22]/85 px-3.5 py-2.5 transition-all hover:border-cyan-500/40 hover:-translate-y-0.5"
            >
              <p className="font-medium text-sky-300">{item.step}</p>
              <p className="mt-0.5 text-slate-400">{item.desc}</p>
            </div>
          ))}
        </div>

        {/* Main manager command copy bar */}
        <div className="relative mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex-1 overflow-x-auto rounded-lg border border-blue-900/50 bg-[#030816] px-4 py-3 font-mono text-xs text-sky-200">
            {installCmd}
          </div>
          <button
            type="button"
            onClick={() => copyWithFeedback('main', installCmd)}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-blue-900/50 bg-[#07112b] px-4 py-3 text-xs font-medium text-slate-200 transition-colors hover:bg-blue-900/40 whitespace-nowrap"
          >
            {copiedKey === 'main' ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedKey === 'main' ? 'Copied' : 'Copy Manager'}</span>
          </button>
        </div>

        {/* Interactive Animated Manager Terminal Preview */}
        <div className="relative mt-5">
          <div className="pointer-events-none absolute -inset-1 rounded-2xl bg-gradient-to-r from-cyan-500/20 via-blue-600/20 to-indigo-500/20 blur-xl arixa-glow-pulse" />
          <div className="relative overflow-hidden rounded-xl border border-cyan-500/30 bg-[#14161a] shadow-2xl">
            {/* Terminal window bar */}
            <div className="flex items-center justify-between border-b border-white/10 bg-[#1e2128] px-4 py-2.5 text-[11px]">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                <span className="ml-2 inline-flex items-center gap-1.5 font-mono text-neutral-300">
                  <Terminal className="h-3.5 w-3.5 text-cyan-400" />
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
                  className="inline-flex items-center gap-1 rounded border border-cyan-500/35 bg-cyan-500/15 px-2 py-1 text-[10px] font-medium text-cyan-200 transition-colors hover:bg-cyan-500/25"
                >
                  <Play className="h-3 w-3" />
                  Demo Install
                </button>
              </div>
            </div>

            {/* Subtle animated CRT scanline */}
            <div className="pointer-events-none absolute inset-x-0 top-10 h-16 bg-gradient-to-b from-transparent via-cyan-400/10 to-transparent arixa-scanline" />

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
                <span className="ml-0.5 inline-block h-3 w-1.5 translate-y-0.5 bg-cyan-400/70 arixa-cursor-blink" />
              </p>
              <p className="mt-1 text-[11px] text-blue-400/60">  ─────────────────────────────────────────────</p>

              {/* Clickable 2-column menu */}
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
                                ? 'bg-cyan-500/20 text-white ring-1 ring-cyan-400/40'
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

              {/* Interactive live prompt */}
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
                  className="w-12 rounded border border-white/15 bg-black/40 px-2 py-0.5 font-mono text-xs text-cyan-300 outline-none focus:border-cyan-400/60"
                />
                <span className="inline-block h-3.5 w-2 bg-neutral-300 arixa-cursor-blink" />
                <span className="text-[10px] text-neutral-500">(click any item or type 1–8 and press Enter)</span>
              </form>

              {/* Animated execution output */}
              {activeSim && (
                <div className="mt-4 rounded-lg border border-cyan-500/25 bg-black/45 p-3.5 space-y-2 arixa-fade-slide">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 font-semibold text-cyan-300">
                      {!simDone ? (
                        <span className="inline-block w-3 text-cyan-400">{SPINNER_FRAMES[spinnerIdx]}</span>
                      ) : (
                        <span className="text-emerald-400">✓</span>
                      )}
                      {activeSim.title}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-sky-300">{progress}%</span>
                  </div>

                  {/* Animated progress bar */}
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

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-white/10 pt-3 text-[11px] text-neutral-500">
                <span>
                  Direct install: <span className="text-neutral-400">{directInstallCmd}</span>
                </span>
                <span>
                  Docker: <span className="text-neutral-400">docker compose up -d --build</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Standalone separate commands grid */}
        <div className="relative mt-6 border-t border-blue-900/35 pt-5">
          <div className="mb-3 flex items-center justify-between">
            <h4 className="font-display text-sm font-semibold text-white">
              Run Each Action Separately
            </h4>
            <span className="text-[11px] text-slate-400">Click any card to copy its standalone command</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {MANAGER_ITEMS.filter((it) => it.num !== '8').map((item) => {
              const cmd = `bash <(curl -fsSL ${REPO_RAW}/manager.sh) ${item.flag}`;
              const isCopied = copiedKey === item.flag;
              return (
                <button
                  key={item.flag}
                  type="button"
                  onClick={() => copyWithFeedback(item.flag, cmd)}
                  className="group rounded-lg border border-blue-900/40 bg-[#050d22]/90 p-3 text-left transition-all hover:border-cyan-500/45 hover:bg-[#071433] hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-cyan-300">{item.flag}</span>
                    {isCopied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-slate-500 transition-colors group-hover:text-sky-300" />
                    )}
                  </div>
                  <p className="mt-1 text-xs font-medium text-white">{item.label}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">{item.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Post-install CLI quick reference */}
        <div className="relative mt-5 grid grid-cols-2 gap-4 border-t border-blue-900/35 pt-4 text-xs sm:grid-cols-6">
          {[
            { cmd: 'arixa manager', desc: 'Animated menu' },
            { cmd: 'arixa diagnose', desc: 'KVM & service checks' },
            { cmd: 'arixa status', desc: 'Live service health' },
            { cmd: 'arixa restart', desc: 'Validated reload' },
            { cmd: 'arixa backup', desc: 'pg_dump archive' },
            { cmd: 'arixa update', desc: 'Safe upgrade' },
          ].map((c) => (
            <div key={c.cmd}>
              <p className="font-mono font-medium text-sky-300">{c.cmd}</p>
              <p className="mt-0.5 text-slate-400">{c.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Live Package File Explorer */}
      <div className="arixa-glass overflow-hidden rounded-xl">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="max-h-[480px] overflow-y-auto border-b border-blue-900/40 lg:col-span-4 lg:border-b-0 lg:border-r">
            <div className="border-b border-blue-900/30 bg-[#07112b]/70 px-4 py-3 text-xs font-medium text-slate-300">
              Package Files ({files.length})
            </div>
            <div className="divide-y divide-blue-900/20">
              {files.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => loadFile(f.path)}
                  className={`flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs transition-colors hover:bg-blue-950/45 ${
                    selectedFile === f.path ? 'bg-blue-900/35 text-white' : 'text-slate-300'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate font-mono">
                    <FileCode className="h-3.5 w-3.5 shrink-0 text-blue-400" />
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
            <div className="flex items-center justify-between border-b border-blue-900/30 bg-[#07112b]/70 px-4 py-3 text-xs">
              <span className="font-mono text-sky-300">{selectedFile}</span>
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                Included in zip
              </span>
            </div>
            <pre className="h-[430px] overflow-auto bg-[#020612] p-4 font-mono text-[11px] leading-relaxed text-slate-200">
              {fileContent}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
