import { byCategory, computeLayout, describeItem, expenses, inr, inrShort, lastDone, monthly, pendingMilestones, progressPct, total } from '@ghartrack/core';
import { ArrowRight, ArrowUpRight, HardHat, IndianRupee, ListTodo, Mic, Wallet } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, Breakdown, StepBar } from '../../components/charts/charts';
import { FloorPlan } from '../../components/design/FloorPlan';
import { AnswerCard } from '../../components/track/AnswerCard';
import { NoProject } from '../../components/ui/NoProject';
import { Kpi, Section, SectionLink } from '../../components/ui/Section';
import { answerQuestion, runTrackVoice, useAnswer } from '../../features/trackFlow';
import { fmtDate, monthLabel } from '../../lib/format';
import { useApp } from '../../store/app';
import { useAuth } from '../../store/auth';

const EXAMPLES = [
  'The first-floor slab is completed, 20 bags of cement arrived, and I paid the contractor ₹25,000',
  'ఈరోజు 20 బస్తాలు సిమెంట్ వచ్చాయి, మేస్త్రీకి 10 వేలు ఇచ్చాను',
  'आज प्लंबिंग पूरी हो गई और इलेक्ट्रीशियन को 8000 दिए',
];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export function DashboardPage() {
  const { project, loadingProject, draft } = useApp();
  const user = useAuth((s) => s.user);
  const answer = useAnswer((s) => s.answer);
  const layout = useMemo(() => (project ? computeLayout(project.design) : null), [project]);
  const first = user?.name?.split(' ')[0] || 'there';

  if (!project) {
    if (loadingProject) return <div className="grid h-64 place-items-center text-muted">Loading your home…</div>;
    return (
      <div className="mx-auto max-w-5xl">
        <p className="eyebrow">{greeting()}</p>
        <h2 className="display mt-2 text-5xl text-zinc-950">Namaste, <em>{first}.</em></h2>
        {draft ? (
          <div className="card mt-8 flex flex-col items-start gap-4 p-6 md:flex-row md:items-center">
            <div className="flex-1"><div className="font-semibold">You have an unsaved home design</div><div className="text-sm text-muted">Open the Design Studio to refine it, then save it to start tracking construction.</div></div>
            <Link to="/app/design" className="btn-primary">Open Design Studio <ArrowRight size={16} /></Link>
          </div>
        ) : <NoProject what="your construction dashboard" />}
      </div>
    );
  }

  const pct = progressPct(project);
  const all = expenses(project);
  const spent = total(all);
  const monthList = expenses(project, { range: 'month' });
  const pending = pendingMilestones(project);
  const doneCount = project.milestones.length - pending.length;
  const activeCount = pending.filter((m) => m.status === 'in_progress').length;
  const recent = [...project.entries].sort((a, b) => (a.date === b.date ? b.ts - a.ts : a.date < b.date ? 1 : -1)).slice(0, 6);
  const last = lastDone(project);
  const months = monthly(project).slice(-6).map((m) => ({ label: monthLabel(m.month), value: m.value }));
  const usedPct = Math.round((spent / project.budget) * 100);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="eyebrow">{greeting()}, {first}</p>
          <h2 className="display mt-2 text-4xl leading-tight text-zinc-950 md:text-5xl">{project.name}</h2>
          <p className="mt-1 text-sm text-muted">Started {fmtDate(project.startDate, { day: 'numeric', month: 'long', year: 'numeric' })}{last ? ` · last completed: ${last.name}` : ''}</p>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <Kpi label="Progress" value={`${pct}%`} sub={`${doneCount} of ${project.milestones.length} steps complete`} icon={<HardHat size={16} />} accent />
        <Kpi label="Total spent" value={inrShort(spent)} sub={`${usedPct}% of ${inrShort(project.budget)} budget`} icon={<Wallet size={16} />} />
        <Kpi label="This month" value={inrShort(total(monthList))} sub={`${monthList.length} payments recorded`} icon={<IndianRupee size={16} />} />
        <Kpi label="Pending work" value={pending.length} sub={pending[0] ? `Next: ${pending[0].name}` : 'All done'} icon={<ListTodo size={16} />} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Section className="xl:col-span-2" title="Speak an update or ask a question" description="Progress, deliveries and payments are read back to you before anything is saved.">
          <div className="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
            <button onClick={() => runTrackVoice()} className="group flex flex-col items-start justify-between rounded-2xl bg-zinc-950 p-5 text-left text-white transition hover:bg-zinc-900">
              <span className="relative grid size-11 place-items-center rounded-full bg-saffron-500">
                <span className="absolute inset-0 animate-pulse-ring rounded-full bg-saffron-500" />
                <Mic size={20} className="relative" />
              </span>
              <span className="mt-8">
                <span className="block text-lg font-semibold tracking-tight">Tap and speak</span>
                <span className="text-[13px] text-white/60">Any language, or a mix</span>
              </span>
            </button>
            <div className="space-y-2">
              <div className="label">Examples</div>
              {EXAMPLES.map((e) => <p key={e} className="rounded-xl border border-line bg-cream px-3.5 py-2.5 text-[13px] leading-snug text-ink/80">“{e}”</p>)}
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {['How much have I spent this month?', 'What work is pending?', 'How much budget is left?'].map((q) => (
              <button key={q} className="chip" onClick={() => answerQuestion(q)}>{q}<ArrowUpRight size={13} className="text-muted" /></button>
            ))}
          </div>
          {answer && <div className="mt-5"><AnswerCard answer={answer} project={project} /></div>}
        </Section>

        <Section title="Construction progress" action={<SectionLink to="/app/tasks">View all</SectionLink>}>
          <div className="flex items-baseline gap-2">
            <span className="text-5xl font-semibold tabular-nums tracking-[-0.04em]">{pct}%</span>
            <span className="text-sm text-muted">complete</span>
          </div>
          <div className="mt-4"><StepBar done={doneCount} active={activeCount} total={project.milestones.length} /></div>
          <div className="mt-2 flex gap-4 font-mono text-[11px] text-muted">
            <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-zinc-900" />Done {doneCount}</span>
            <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-saffron-500" />Active {activeCount}</span>
            <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-zinc-300" />Pending {pending.length - activeCount}</span>
          </div>
          <ul className="mt-5 divide-y divide-line text-sm">
            {pending.slice(0, 4).map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="truncate">{m.name}</span>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted"><span className={m.status === 'in_progress' ? 'size-1.5 rounded-full bg-warn' : 'size-1.5 rounded-full bg-zinc-300'} />{m.status === 'in_progress' ? 'In progress' : 'Up next'}</span>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Section title="Budget" description={`${inr(spent)} of ${inr(project.budget)}`} action={<SectionLink to="/app/payments">Payments</SectionLink>}>
          <div className="h-2 overflow-hidden rounded-full bg-zinc-100"><div className="h-full rounded-full bg-zinc-900" style={{ width: `${Math.min(100, usedPct)}%` }} /></div>
          <div className="mt-2 flex justify-between font-mono text-[11px] text-muted"><span>{usedPct}% used</span><span>{inrShort(Math.max(0, project.budget - spent))} left</span></div>
          <div className="mt-6"><Breakdown data={byCategory(all)} /></div>
        </Section>
        <Section title="Monthly spending" description="Last 6 months">
          <BarChart data={months} height={200} />
        </Section>
        {layout && (
          <Section title="Your design" description={`${project.design.plot.w}′ × ${project.design.plot.d}′ plot · ${project.design.floors === 1 ? 'Ground floor' : `G+${project.design.floors - 1}`} · ${layout.builtUp.toLocaleString('en-IN')} ft²`} action={<SectionLink to="/app/design">Open studio</SectionLink>}>
            <Link to="/app/design" className="block h-[220px] rounded-xl border border-line bg-cream p-2"><FloorPlan layout={layout} floor={0} highlight={[]} onSelect={() => {}} /></Link>
          </Section>
        )}
      </div>

      <Section title="Recent activity" action={<SectionLink to="/app/timeline">Full timeline</SectionLink>}>
        <ul className="divide-y divide-line">
          {recent.map((e) => (
            <li key={e.id} className="flex items-center gap-4 py-3 text-sm">
              {e.photo ? <img src={e.photo} alt="" className="size-10 shrink-0 rounded-lg border border-line object-cover" /> : <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-line font-mono text-[10px] uppercase text-muted">{e.kind.slice(0, 3)}</span>}
              <span className="min-w-0 flex-1 truncate">{describeItem(e)}</span>
              <span className="shrink-0 font-mono text-xs text-muted">{fmtDate(e.date)}</span>
            </li>
          ))}
          {!recent.length && <li className="py-8 text-center text-sm text-muted">No updates yet. Tap “Tap and speak” above to add the first one.</li>}
        </ul>
      </Section>
    </div>
  );
}
