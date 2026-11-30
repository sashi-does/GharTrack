// Minimal SVG/CSS charts in a single-hue blue scale (no chart library).
import { inrShort } from '@ghartrack/core';
import clsx from 'clsx';

export const CATEGORY_COLORS: Record<string, string> = {
  Labour: '#1d4ed8',
  Materials: '#60a5fa',
  'Professional & approvals': '#a1a1aa',
  Other: '#d4d4d8',
};

/** Thin progress ring with the value in the middle. */
export function ProgressRing({ value, size = 96, stroke = 6, label }: { value: number; size?: number; stroke?: number; label?: string }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${value}% complete`} className="shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f1f1f3" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#2563eb" strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dashoffset .8s ease' }} />
      <text x="50%" y={label ? '47%' : '50%'} textAnchor="middle" dominantBaseline="middle" fontSize={size * 0.24} fontWeight={600} fill="#09090b" letterSpacing="-0.04em">{value}%</text>
      {label && <text x="50%" y="66%" textAnchor="middle" fontSize={size * 0.1} fill="#71717a" fontFamily="JetBrains Mono Variable, monospace">{label.toUpperCase()}</text>}
    </svg>
  );
}

/** Spend split: one segmented bar + an aligned table of categories. */
export function Breakdown({ data, compact = false }: { data: Record<string, number>; compact?: boolean }) {
  const rows = Object.entries(data).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const sum = rows.reduce((s, [, v]) => s + v, 0);
  if (!sum) return <p className="text-sm text-muted">No spending recorded yet.</p>;
  return (
    <div className="w-full">
      <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full">
        {rows.map(([k, v]) => <div key={k} title={`${k}: ${inrShort(v)}`} style={{ width: `${(v / sum) * 100}%`, background: CATEGORY_COLORS[k] }} />)}
      </div>
      <table className={clsx('w-full text-sm', compact ? 'mt-3' : 'mt-4')}>
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k} className="border-b border-line/70 last:border-0">
              <td className="py-2 pr-2"><span className="inline-flex items-center gap-2"><span className="size-2 rounded-[3px]" style={{ background: CATEGORY_COLORS[k] }} />{k}</span></td>
              <td className="py-2 text-right font-medium tabular-nums">{inrShort(v)}</td>
              <td className="w-12 py-2 text-right font-mono text-xs text-muted tabular-nums">{Math.round((v / sum) * 100)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Column chart with a baseline and dashed gridlines; the latest period is highlighted. */
export function BarChart({ data, height = 160 }: { data: { label: string; value: number }[]; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const plot = height - 28;
  return (
    <div className="relative" style={{ height }} role="img" aria-label="Monthly spending">
      {[0.25, 0.5, 0.75, 1].map((g) => <div key={g} className="absolute inset-x-0 border-t border-dashed border-line" style={{ bottom: 22 + plot * g }} />)}
      <div className="absolute inset-x-0 bottom-[22px] border-t border-zinc-300" />
      <div className="absolute inset-x-0 bottom-0 top-0 flex items-end gap-3 px-1">
        {data.map((d, i) => {
          const last = i === data.length - 1;
          return (
            <div key={d.label} className="group flex h-full flex-1 flex-col items-center justify-end">
              <span className={clsx('mb-1 font-mono text-[10px] tabular-nums', last ? 'text-saffron-600' : 'text-muted')}>{inrShort(d.value)}</span>
              <div className={clsx('w-full max-w-9 rounded-t-md transition-colors', last ? 'bg-saffron-500' : 'bg-zinc-200 group-hover:bg-zinc-300')} style={{ height: Math.max(2, (d.value / max) * (plot - 18)) }} />
              <span className="mt-1.5 h-4 font-mono text-[10px] uppercase text-muted">{d.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Segmented progress: one segment per construction step. */
export function StepBar({ done, active, total }: { done: number; active: number; total: number }) {
  return (
    <div className="flex gap-1" role="img" aria-label={`${done} of ${total} steps done`}>
      {Array.from({ length: total }, (_, i) => (
        <div key={i} className={clsx('h-1.5 flex-1 rounded-full', i < done ? 'bg-zinc-900' : i < done + active ? 'bg-saffron-500' : 'bg-zinc-200')} />
      ))}
    </div>
  );
}
