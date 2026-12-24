import { Check, Copy, Download, FileCode, RefreshCw, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest, downloadPackageArchive } from '../api.ts';
import { StatusText } from '../components/StatusText.tsx';
import type { AdminOverviewData, DiagnosticReport } from '../types.ts';

interface AdminInstallerSectionProps {
  mode: 'diagnostics' | 'installer';
  data: AdminOverviewData;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'ok' | 'err') => void;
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
  const [selectedFile, setSelectedFile] = useState<string>('installer/install.sh');
  const [fileContent, setFileContent] = useState<string>('');
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [downloading, setDownloading] = useState(false);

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
          const initial = r.files.find((f) => f.path === 'installer/install.sh')?.path || r.files[0]?.path;
          if (initial) void loadFile(initial);
        })
        .catch(() => {});
    }
  }, [mode]);

  if (mode === 'diagnostics') {
    return (
      <div className="space-y-6">
        {/* Live arixa diagnose panel */}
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

        {/* Recorded Error Events */}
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

        {/* Full 14-Error Recovery Catalog */}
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

  const installCmd = 'bash <(curl -fsSL https://raw.githubusercontent.com/avinashboy746/Arixa-vps-panel/main/installer/manager.sh)';
  const directInstallCmd = 'bash <(curl -fsSL https://raw.githubusercontent.com/avinashboy746/Arixa-vps-panel/main/installer/install.sh)';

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

  return (
    <div className="space-y-6">
      <div className="arixa-glass rounded-2xl p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <h3 className="font-display text-xl font-bold text-white">
              One Command Installs Panel + Node Automatically
            </h3>
            <p className="text-sm leading-relaxed text-slate-300">
              Run this single Ubuntu command once. It installs the ARIXA Panel, PostgreSQL database, Nginx proxy, KVM/QEMU/libvirt virtualization, and automatically registers, starts, and HMAC-verifies the Node Agent on the same server — no separate node install needed.
            </p>
          </div>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="arixa-gradient-btn flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            <span>{downloading ? 'Packaging...' : 'Download Package (.zip)'}</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-blue-900/35 pt-4 text-xs sm:grid-cols-3">
          {[
            { step: 'Ubuntu VPS (Auto)', desc: 'Private 127.0.0.1:3000 behind Nginx + UFW, PG, KVM & Auto Node' },
            { step: 'Docker Compose', desc: 'docker compose up -d --build (private 127.0.0.1:3000 + PG 16)' },
            { step: 'CodeSandbox', desc: 'Imports .codesandbox/tasks.json & boots Panel + Node on 3000' },
          ].map((item) => (
            <div key={item.step} className="rounded-lg border border-blue-900/40 bg-[#050d22]/85 px-3.5 py-2.5">
              <p className="font-medium text-sky-300">{item.step}</p>
              <p className="mt-0.5 text-slate-400">{item.desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex-1 overflow-x-auto rounded-lg border border-blue-900/50 bg-[#030816] px-4 py-3 font-mono text-xs text-sky-200">
            {installCmd}
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(installCmd);
              setCopiedCmd(true);
              setTimeout(() => setCopiedCmd(false), 1800);
            }}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-blue-900/50 bg-[#07112b] px-4 py-3 text-xs font-medium text-slate-200 hover:bg-blue-900/40 whitespace-nowrap"
          >
            {copiedCmd ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedCmd ? 'Copied' : 'Copy Manager'}</span>
          </button>
        </div>

        {/* Interactive Manager Terminal Preview */}
        <div className="mt-4 overflow-x-auto rounded-xl border border-blue-900/50 bg-[#1a1a1a] p-5 font-mono text-xs leading-tight">
          <pre className="text-[#8cb6df] select-none">{` █████╗ ██████╗ ██╗██╗  ██╗ █████╗
██╔══██╗██╔══██╗██║╚██╗██╔╝██╔══██╗
███████║██████╔╝██║ ╚███╔╝ ███████║
██╔══██║██╔══██╗██║ ██╔██╗ ██╔══██║
██║  ██║██║  ██║██║██╔╝ ██╗██║  ██║
╚═╝  ╚═╝╚═╝  ╚═╝╚═╝╚═╝  ╚═╝╚═╝  ╚═╝`}</pre>
          <p className="mt-1.5 text-[11px] text-neutral-400">  Hosting Panel • Fast VPS Installer</p>
          <div className="mt-4 grid max-w-md grid-cols-1 gap-x-6 gap-y-1 text-neutral-300 sm:grid-cols-2">
            <p><span className="text-cyan-400">1)</span> Install ARIXA PANEL</p>
            <p><span className="text-cyan-400">4)</span> Restart &amp; Status</p>
            <p><span className="text-cyan-400">2)</span> Update ARIXA PANEL</p>
            <p><span className="text-cyan-400">5)</span> Information <span className="text-neutral-500">(ØG CODES)</span></p>
            <p><span className="text-cyan-400">3)</span> Create / Reset Admin</p>
            <p><span className="text-cyan-400">6)</span> Exit</p>
          </div>
          <p className="mt-4 text-neutral-300">Select [1-6]: <span className="inline-block h-3.5 w-2 translate-y-0.5 bg-neutral-400 align-middle" /></p>
          <p className="mt-4 text-[11px] text-neutral-500">Direct install: <span className="text-neutral-400">{directInstallCmd}</span></p>
          <p className="mt-1 text-[11px] text-neutral-500">Docker Compose: <span className="text-neutral-400">docker compose up -d --build</span></p>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-blue-900/35 pt-4 text-xs sm:grid-cols-6">
          {[
            { cmd: 'arixa manager', desc: 'Interactive menu' },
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
