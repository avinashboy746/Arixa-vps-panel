import { AlertCircle, CheckCircle2, Clock, PauseCircle, Square } from 'lucide-react';

interface StatusTextProps {
  status: string;
}

export function StatusText({ status }: StatusTextProps) {
  const s = status.toLowerCase();

  if (s === 'running' || s === 'online' || s === 'active' || s === 'paid' || s === 'succeeded' || s === 'pass' || s === 'completed' || s === 'resolved') {
    const isLive = s === 'running' || s === 'online';
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 whitespace-nowrap">
        {isLive ? (
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
          </span>
        ) : (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        )}
        <span className="capitalize">{status}</span>
      </span>
    );
  }

  if (s === 'stopped' || s === 'offline' || s === 'closed' || s === 'available') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 whitespace-nowrap">
        <Square className="h-3.5 w-3.5 shrink-0" />
        <span className="capitalize">{status}</span>
      </span>
    );
  }

  if (s === 'suspended' || s === 'error' || s === 'failed' || s === 'fail' || s === 'critical') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-300 whitespace-nowrap">
        <PauseCircle className="h-3.5 w-3.5 shrink-0" />
        <span className="capitalize">{status}</span>
      </span>
    );
  }

  if (s === 'pending' || s === 'warning' || s === 'warn' || s === 'degraded' || s === 'open' || s === 'reserved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 whitespace-nowrap">
        <Clock className="h-3.5 w-3.5 shrink-0" />
        <span className="capitalize">{status}</span>
      </span>
    );
  }

  if (s === 'assigned' || s === 'answered') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span className="capitalize">{status}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 whitespace-nowrap">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
      <span className="capitalize">{status}</span>
    </span>
  );
}
