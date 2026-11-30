import { Home, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { deleteProject, loadDemo, selectProject, startNewHome } from '../../features/session';
import { fmtDate, inrShort } from '../../lib/format';
import { useApp } from '../../store/app';

export function HomesPage() {
  const { projects, project } = useApp();
  const nav = useNavigate();
  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Each home has its own design, construction timeline and accounts.</p>
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={async () => { await loadDemo(); nav('/app'); }}><Sparkles size={16} className="text-saffron-500" /> Add sample home</button>
          <button className="btn-primary" onClick={() => { startNewHome(); nav('/app/new'); }}><Plus size={17} /> New home</button>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <div key={p.id} className={`card flex flex-col p-5 ${p.id === project?.id ? 'ring-2 ring-brand-500' : ''}`}>
            <div className="flex items-start gap-3">
              <div className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand-700"><Home size={20} /></div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold text-zinc-950">{p.name}</div>
                <div className="text-xs text-muted">Started {fmtDate(p.startDate, { day: 'numeric', month: 'short', year: 'numeric' })} · Budget {inrShort(p.budget)}</div>
              </div>
            </div>
            <div className="mt-5 flex gap-2">
              <button className="btn-primary flex-1 py-2 text-sm" onClick={async () => { await selectProject(p.id); nav('/app'); }}>{p.id === project?.id ? 'Open' : 'Switch to this home'}</button>
              <button className="btn-ghost px-3 py-2 text-red-700" aria-label={`Delete ${p.name}`} onClick={() => confirm(`Delete “${p.name}” and all its records? This cannot be undone.`) && deleteProject(p.id)}><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
        {!projects.length && <p className="col-span-full rounded-2xl border border-dashed border-black/15 p-10 text-center text-muted">No saved homes yet. Start with “New home”.</p>}
      </div>
    </div>
  );
}
