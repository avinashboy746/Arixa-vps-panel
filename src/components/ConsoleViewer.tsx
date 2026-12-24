import { Terminal } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../api.ts';
import type { VpsItem } from '../types.ts';

interface ConsoleViewerProps {
  vps: VpsItem;
}

interface Line {
  id: number;
  kind: 'prompt' | 'output';
  text: string;
}

export function ConsoleViewer({ vps }: ConsoleViewerProps) {
  const [command, setCommand] = useState('');
  const [running, setRunning] = useState(false);
  const [lines, setLines] = useState<Line[]>([
    {
      id: 1,
      kind: 'output',
      text: `Connected to serial console for ${vps.hostname} (${vps.libvirtDomain}) · ${vps.ipAddress}:${vps.sshPort}\nType "help" for available commands.`,
    },
  ]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLines([
      {
        id: Date.now(),
        kind: 'output',
        text: `Connected to serial console for ${vps.hostname} (${vps.libvirtDomain}) · ${vps.ipAddress}:${vps.sshPort}\nType "help" for available commands.`,
      },
    ]);
  }, [vps.id, vps.hostname, vps.libvirtDomain, vps.ipAddress, vps.sshPort]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [lines]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = command.trim();
    if (!trimmed) return;
    setCommand('');

    if (trimmed.toLowerCase() === 'clear') {
      setLines([]);
      return;
    }

    const promptText = `${vps.rootUser}@${vps.hostname}:~$ ${trimmed}`;
    setLines((prev) => [...prev, { id: Date.now(), kind: 'prompt', text: promptText }]);
    setRunning(true);

    try {
      const res = await apiRequest<{ output: string }>(`/api/vps/${vps.id}/console`, {
        method: 'POST',
        body: JSON.stringify({ command: trimmed }),
      });
      setLines((prev) => [...prev, { id: Date.now() + 1, kind: 'output', text: res.output }]);
    } catch (err) {
      setLines((prev) => [
        ...prev,
        { id: Date.now() + 1, kind: 'output', text: `Error: ${(err as Error).message}` },
      ]);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-blue-900/50 bg-[#020612]">
      <div className="flex items-center justify-between border-b border-blue-900/40 bg-[#071029] px-4 py-2.5 text-xs text-slate-300">
        <div className="flex items-center gap-2 font-mono">
          <Terminal className="h-3.5 w-3.5 text-blue-400" />
          <span>{vps.rootUser}@{vps.hostname}</span>
        </div>
        <span className="font-mono text-slate-400">ttyS0 · {vps.status}</span>
      </div>
      <div className="h-64 overflow-y-auto p-4 font-mono text-xs leading-relaxed">
        {lines.map((line) => (
          <pre
            key={line.id}
            className={`whitespace-pre-wrap break-words ${
              line.kind === 'prompt' ? 'mt-2 text-sky-300' : 'text-slate-200'
            }`}
          >
            {line.text}
          </pre>
        ))}
        <div ref={endRef} />
      </div>
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-blue-900/40 bg-[#060e22] px-4 py-2.5"
      >
        <span className="font-mono text-xs text-blue-400 select-none">$</span>
        <input
          type="text"
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          disabled={running}
          placeholder="uname -a, free -h, df -h, ip a, help..."
          className="w-full bg-transparent font-mono text-xs text-white placeholder:text-slate-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={running}
          className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          Run
        </button>
      </form>
    </div>
  );
}
