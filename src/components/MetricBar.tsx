interface MetricBarProps {
  label: string;
  valueLabel: string;
  percent: number;
  tone?: 'blue' | 'indigo' | 'emerald' | 'amber' | 'rose';
}

const TONE_CLASS: Record<NonNullable<MetricBarProps['tone']>, string> = {
  blue: 'from-blue-500 to-sky-400',
  indigo: 'from-blue-600 to-indigo-400',
  emerald: 'from-emerald-500 to-teal-400',
  amber: 'from-amber-500 to-yellow-400',
  rose: 'from-rose-500 to-red-400',
};

export function MetricBar({ label, valueLabel, percent, tone = 'blue' }: MetricBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const resolvedTone = clamped >= 90 ? 'rose' : clamped >= 78 ? 'amber' : tone;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono tabular-nums text-slate-200">{valueLabel}</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/45 ring-1 ring-white/10">
        <div
          className={`h-full rounded-full bg-gradient-to-r ${TONE_CLASS[resolvedTone]} transition-all duration-500 ease-out shadow-sm`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
