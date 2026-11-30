import { describeItem, pendingMilestones, progressPct, type Project } from '@ghartrack/core';
import clsx from 'clsx';
import type { Answer } from '../../features/trackFlow';
import { fmtDate } from '../../lib/format';
import { Breakdown } from '../charts/charts';

export function AnswerCard({ answer, project }: { answer: Answer; project: Project }) {
  const pending = pendingMilestones(project);
  const pct = progressPct(project);
  return (
    <div className="rounded-2xl border border-line bg-white p-5" aria-live="polite">
      <div className="label">You asked · “{answer.question}”</div>
      <div className="mt-2 text-4xl font-semibold tabular-nums tracking-tight text-zinc-950">{answer.headline}</div>
      {answer.detail && <div className="mt-0.5 text-sm text-muted">{answer.detail}</div>}
      {answer.breakdown && Object.values(answer.breakdown).some((v) => v > 0) && (
        <div className="mt-4"><Breakdown data={answer.breakdown} compact /></div>
      )}
      {answer.entries && answer.entries.length > 0 && (
        <ul className="mt-3 divide-y divide-black/5 text-sm">
          {answer.entries.slice(0, 5).map((e) => <li key={e.id} className="flex justify-between gap-3 py-1.5"><span className="truncate">{describeItem(e)}</span><span className="shrink-0 text-xs text-muted">{fmtDate(e.date)}</span></li>)}
        </ul>
      )}
      {answer.query.type === 'pending' && (
        <ul className="mt-2 space-y-1 text-sm">{pending.slice(0, 6).map((m) => <li key={m.id} className="flex items-center gap-2"><span className={clsx('size-2 rounded-full', m.status === 'in_progress' ? 'bg-saffron-500' : 'bg-black/20')} />{m.name}{m.status === 'in_progress' && <span className="text-xs text-saffron-600">in progress</span>}</li>)}</ul>
      )}
      {answer.query.type === 'progress' && <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-brand-50"><div className="h-full rounded-full bg-saffron-500" style={{ width: `${pct}%` }} /></div>}
    </div>
  );
}
