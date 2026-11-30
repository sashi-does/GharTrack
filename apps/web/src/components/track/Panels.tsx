import {
  byCategory, describeItem, expenses, inr, materialTotals, monthly, type Entry, type Milestone, type MilestoneStatus, type Project,
} from '@ghartrack/core';
import clsx from 'clsx';
import { CheckCircle2, Circle, CircleDot, HardHat, IndianRupee, Package, StickyNote, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { fmtDate, monthLabel } from '../../lib/format';
import { getRepository } from '../../lib/repository';
import { useApp } from '../../store/app';
import { BarChart, Breakdown, CATEGORY_COLORS } from '../charts/charts';

const KIND_ICON = { progress: HardHat, material: Package, payment: IndianRupee, note: StickyNote };
const KIND_TINT = { progress: 'border-line bg-white text-zinc-700', material: 'border-line bg-white text-zinc-700', payment: 'border-saffron-100 bg-saffron-100 text-saffron-600', note: 'border-line bg-white text-zinc-500' };

async function mutate(fn: (projectId: string) => Promise<Project>) {
  const s = useApp.getState();
  if (!s.project) return;
  try { s.setProject(await fn(s.project.id)); } catch (e) { s.notify((e as Error).message, 'warn'); }
}

export function Timeline({ project, photosOnly = false }: { project: Project; photosOnly?: boolean }) {
  const [lightbox, setLightbox] = useState<string | null>(null);
  const list = [...project.entries].filter((e) => !photosOnly || e.photo).sort((a, b) => (a.date === b.date ? b.ts - a.ts : a.date < b.date ? 1 : -1));
  const groups = new Map<string, Entry[]>();
  list.forEach((e) => groups.set(e.date, [...(groups.get(e.date) || []), e]));
  if (!list.length) return <Empty text={photosOnly ? 'No site photos yet. Tap “Add site photo”.' : 'No updates yet. Tap the mic and say what happened at site today.'} />;
  return (
    <div className="relative">
      <div className="absolute bottom-0 left-[15px] top-2 w-px bg-line" />
      {[...groups.entries()].map(([date, items]) => (
        <div key={date} className="relative mb-4 pl-10">
          <div className="absolute left-[11px] top-1 size-2.5 rounded-full bg-zinc-900 ring-4 ring-cream" />
          <div className="label mb-2">{fmtDate(date, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
          <div className="space-y-2">
            {items.map((e) => {
              const Icon = KIND_ICON[e.kind];
              return (
                <div key={e.id} className="card overflow-hidden">
                  {e.photo && <button className="block w-full" onClick={() => setLightbox(e.photo!)}><img src={e.photo} alt={describeItem(e)} loading="lazy" className="h-40 w-full object-cover md:h-56" /></button>}
                  <div className="flex items-start gap-2.5 p-3">
                    <span className={clsx('grid size-8 shrink-0 place-items-center rounded-lg border', KIND_TINT[e.kind])}><Icon size={16} /></span>
                    <div className="min-w-0 flex-1 text-sm">
                      <div className="font-medium">{describeItem(e)}</div>
                      {e.transcript && <div className="mt-0.5 truncate text-xs text-muted">🎙 “{e.transcript}”</div>}
                    </div>
                    <button className="rounded p-1 text-muted hover:bg-red-50 hover:text-red-700" aria-label="Delete record"
                      onClick={() => confirm('Delete this record?') && mutate(async (id) => (await getRepository()).deleteEntry(id, e.id))}><Trash2 size={14} /></button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {lightbox && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4" onClick={() => setLightbox(null)}>
          <img src={lightbox} alt="Site photo" className="max-h-full max-w-full rounded-lg" />
          <button className="absolute right-4 top-4 text-white" aria-label="Close"><X /></button>
        </div>
      )}
    </div>
  );
}

export function Payments({ project }: { project: Project }) {
  const all = expenses(project);
  const months = monthly(project).slice(-6).map((m) => ({ label: monthLabel(m.month), value: m.value }));
  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="label">Total spent</div>
        <div className="mt-1 text-3xl font-semibold tabular-nums tracking-tight">{inr(all.reduce((s, e) => s + (e.kind === 'payment' ? e.amount || 0 : e.kind === 'material' ? e.cost || 0 : 0), 0))}</div>
        <div className="mt-4"><Breakdown data={byCategory(all)} /></div>
      </div>
      <div className="card p-4">
        <h4 className="mb-3 text-sm font-bold text-zinc-950">Spending by month</h4>
        <BarChart data={months} />
      </div>
      <div className="card divide-y divide-black/5">
        {all.map((e) => (
          <div key={e.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
            <span className="size-2 shrink-0 rounded-full" style={{ background: CATEGORY_COLORS[e.kind === 'material' ? 'Materials' : e.kind === 'payment' ? e.category : 'Other'] }} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{e.kind === 'payment' ? e.payee : e.kind === 'material' ? `${e.material} · ${e.qty} ${e.unit}` : ''}</div>
              <div className="truncate text-xs text-muted">{fmtDate(e.date)}{e.kind === 'payment' && e.note ? ` · ${e.note}` : ''}</div>
            </div>
            <span className="font-semibold tabular-nums">{inr(e.kind === 'payment' ? e.amount : e.kind === 'material' ? e.cost : 0)}</span>
          </div>
        ))}
        {!all.length && <Empty text="No payments recorded yet." />}
      </div>
    </div>
  );
}

export function Materials({ project }: { project: Project }) {
  const totals = materialTotals(project);
  const log = project.entries.filter((e) => e.kind === 'material').sort((a, b) => (a.date < b.date ? 1 : -1));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {totals.map((m) => (
          <div key={m.material + m.unit} className="card p-3">
            <div className="text-xs text-muted">{m.material}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-zinc-950">{m.qty.toLocaleString('en-IN')} <span className="text-sm font-medium text-muted">{m.unit}</span></div>
            <div className="text-xs text-muted">{m.count} deliveries · {inr(m.cost)}</div>
          </div>
        ))}
      </div>
      <div className="card divide-y divide-black/5">
        {log.map((e) => e.kind === 'material' && (
          <div key={e.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
            <div><div className="font-medium">{e.material}</div><div className="text-xs text-muted">{fmtDate(e.date)}</div></div>
            <div className="text-right"><div className="font-semibold tabular-nums">{e.qty} {e.unit}</div>{e.cost ? <div className="text-xs text-muted">{inr(e.cost)}</div> : null}</div>
          </div>
        ))}
        {!log.length && <Empty text="No material deliveries yet." />}
      </div>
    </div>
  );
}

const NEXT: Record<MilestoneStatus, MilestoneStatus> = { pending: 'in_progress', in_progress: 'done', done: 'pending' };

export function Pending({ project }: { project: Project }) {
  const ms = [...project.milestones].sort((a, b) => a.sort - b.sort);
  const set = (m: Milestone) => mutate(async (id) => (await getRepository()).setMilestone(id, m.id, NEXT[m.status]));
  return (
    <div className="card divide-y divide-black/5">
      {ms.map((m) => (
        <button key={m.id} onClick={() => set(m)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm">
          {m.status === 'done' ? <CheckCircle2 className="text-ok" size={19} strokeWidth={1.75} /> : m.status === 'in_progress' ? <CircleDot className="text-warn" size={19} strokeWidth={1.75} /> : <Circle className="text-zinc-300" size={19} strokeWidth={1.75} />}
          <span className={clsx('flex-1', m.status === 'done' && 'text-muted line-through')}>{m.name}</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs leading-none text-ink/80">
            <span className={clsx('size-1.5 rounded-full', m.status === 'done' ? 'bg-ok' : m.status === 'in_progress' ? 'bg-warn' : 'bg-zinc-300')} />
            {m.status === 'done' ? (m.date ? `Done · ${fmtDate(m.date)}` : 'Done') : m.status === 'in_progress' ? 'In progress' : 'Pending'}
          </span>
        </button>
      ))}
      <p className="px-4 py-2 text-xs text-muted">Tap a step to change its status, or just say it: “plastering started”.</p>
    </div>
  );
}

function Empty({ text }: { text: string }) { return <p className="p-4 text-center text-sm text-muted">{text}</p>; }
