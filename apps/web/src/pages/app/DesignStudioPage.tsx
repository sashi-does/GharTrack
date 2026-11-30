import { computeLayout, dimText, inrShort, type PlacedRoom } from '@ghartrack/core';
import clsx from 'clsx';
import { ArrowRight, Eye, Layers, Mic, RotateCcw, Timer, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ChatThread } from '../../components/design/ChatThread';
import { FloorPlan } from '../../components/design/FloorPlan';
import { HouseViewer } from '../../components/design/HouseViewer';
import { RoomList } from '../../components/design/RoomList';
import { applyDesignUtterance, runEditVoice, saveDesignAsProject, undoDesign } from '../../features/designFlow';
import { secs } from '../../lib/format';
import { useActiveDesign, useApp } from '../../store/app';
import { useDesignUi } from '../../store/designUi';
import type { HouseScene } from '../../three/HouseScene';

const EDIT_CHIPS = ['Make the kitchen bigger', 'Add a bathroom beside the master bedroom', 'Move the balcony to the front', 'Add a study room', 'Add one more floor'];

export function DesignStudioPage() {
  const design = useActiveDesign();
  const { messages, project, history, briefDurationMs, draftChanges, say, loadingProject } = useApp();
  if (!design) return loadingProject ? null : <Navigate to="/app/new" replace />;
  return <DesignView key={project?.id || 'draft'} {...{ design, messages, project, history, briefDurationMs, draftChanges, say }} />;
}

function DesignView({ design, messages, project, history, briefDurationMs, draftChanges }: {
  design: NonNullable<ReturnType<typeof useActiveDesign>>; messages: ReturnType<typeof useApp.getState>['messages']; project: ReturnType<typeof useApp.getState>['project'];
  history: unknown[]; briefDurationMs: number | null; draftChanges: { text: string; at: string }[]; say: unknown;
}) {
  const nav = useNavigate();
  const layout = useMemo(() => computeLayout(design), [design]);
  const ui = useDesignUi();
  const sceneRef = useRef<HouseScene | null>(null);
  const [name, setName] = useState('My Home');
  const [saving, setSaving] = useState(false);
  const selected = layout.floors.flatMap((f) => f.rooms).concat(layout.outdoor).find((r) => r.id === ui.selected);
  const lastAssistant = messages.filter((m) => m.role === 'assistant').at(-1);
  const changes = project?.changes ?? draftChanges;
  const overBudget = design.budget ? layout.estCost > design.budget : false;
  const onSelect = (r: PlacedRoom) => ui.set({ selected: r.id });
  const planFloor = ui.floor === 'all' ? 0 : ui.floor;
  useEffect(() => { window.scrollTo({ top: 0 }); }, []);

  const save = async () => {
    setSaving(true);
    try { await saveDesignAsProject(name.trim() || 'My Home'); nav('/app'); }
    catch (e) { useApp.getState().notify(`Could not save: ${(e as Error).message}`, 'warn'); }
    finally { setSaving(false); }
  };

  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1.6fr)_minmax(380px,1fr)] xl:gap-7">
     <div className="xl:sticky xl:top-[92px] xl:self-start">
      <div className="scrollbar-none flex gap-2 overflow-x-auto pb-3 text-sm">
        <Stat label="Plot" value={`${design.plot.w}′×${design.plot.d}′`} />
        <Stat label="Floors" value={design.floors === 1 ? 'G' : `G+${design.floors - 1}`} />
        <Stat label="Built-up" value={`${layout.builtUp.toLocaleString('en-IN')} ft²`} />
        <Stat label="Est. cost" value={inrShort(layout.estCost)} tone={overBudget ? 'warn' : undefined} />
        {design.budget ? <Stat label="Budget" value={inrShort(design.budget)} /> : null}
      </div>

      {/* viewer */}
      <div className="relative h-[55vh] min-h-80 overflow-hidden rounded-2xl border border-black/5 bg-zinc-100 shadow-sm md:h-[62vh] xl:h-[calc(100vh-190px)]">
        {ui.view === '3d' ? <HouseViewer layout={layout} onSelect={onSelect} sceneRef={sceneRef} /> : <div className="h-full p-2"><FloorPlan layout={layout} floor={planFloor} highlight={[...ui.flashIds, ui.selected || '']} onSelect={onSelect} /></div>}
        <div className="absolute left-2 top-2 flex rounded-lg bg-white/90 p-0.5 text-xs font-semibold shadow">
          {(['3d', 'plan'] as const).map((v) => <button key={v} className={clsx('rounded-md px-2.5 py-1', ui.view === v ? 'bg-brand-700 text-white' : 'text-brand-700')} onClick={() => ui.set({ view: v })}>{v === '3d' ? '3D' : 'Plan'}</button>)}
        </div>
        <div className="absolute right-2 top-2 flex gap-1">
          {ui.view === '3d' && <IconBtn label={ui.walls === 'cut' ? 'Show full walls' : 'Cutaway walls'} onClick={() => ui.set({ walls: ui.walls === 'cut' ? 'full' : 'cut' })}><Layers size={16} /></IconBtn>}
          {ui.view === '3d' && <IconBtn label="Top view" onClick={() => sceneRef.current?.resetView(true)}><Eye size={16} /></IconBtn>}
          {ui.view === '3d' && <IconBtn label="Reset view" onClick={() => sceneRef.current?.resetView()}><RotateCcw size={16} /></IconBtn>}
        </div>
        <div className="absolute bottom-2 left-2 flex rounded-lg bg-white/90 p-0.5 text-xs font-semibold shadow">
          {(ui.view === '3d' ? (['all'] as ('all' | number)[]) : []).concat(layout.floors.map((f) => f.index)).map((f) => (
            <button key={String(f)} className={clsx('rounded-md px-2.5 py-1', (ui.view === 'plan' ? planFloor : ui.floor) === f ? 'bg-brand-700 text-white' : 'text-brand-700')} onClick={() => ui.set({ floor: f })}>
              {f === 'all' ? 'All' : f === 0 ? 'G' : `F${f}`}
            </button>
          ))}
        </div>
        {selected && (
          <div className="absolute bottom-2 right-2 rounded-lg bg-white/95 px-3 py-1.5 text-xs shadow">
            <b>{selected.name}</b> · {dimText(selected)} · {Math.round(selected.w * selected.d)} ft²
          </div>
        )}
      </div>
     </div>

      <div className="mt-4 xl:mt-0">
        {briefDurationMs != null && !project && (
          <p className="mt-2 flex items-center gap-1 text-xs text-brand-600"><Timer size={13} /> Home brief captured by voice in {secs(briefDurationMs)}</p>
        )}
        {lastAssistant && <div className="mt-3 rounded-xl bg-brand-50 px-3.5 py-2.5 text-sm text-zinc-950">{lastAssistant.text}</div>}

        <div className="mt-4 flex items-center gap-3">
          <button onClick={runEditVoice} className="relative grid size-14 shrink-0 place-items-center rounded-full bg-saffron-500 text-white shadow-lg active:scale-95" aria-label="Change the design by voice"><Mic size={26} /></button>
          <div className="flex-1">
            <div className="font-semibold text-zinc-950">Change it by voice</div>
            <div className="text-xs text-muted">“Make the kitchen bigger” · “Move the balcony to the front”</div>
          </div>
          <button className="btn-ghost px-3" disabled={!history.length} onClick={undoDesign} aria-label="Undo"><Undo2 size={18} /></button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {EDIT_CHIPS.map((c) => <button key={c} className="chip shrink-0" onClick={() => { useApp.getState().say('user', c, 'tapped'); applyDesignUtterance(c); }}>{c}</button>)}
        </div>

        <section className="mt-6">
          <h3 className="mb-2 font-bold text-zinc-950">Rooms & sizes</h3>
          <RoomList design={design} layout={layout} />
          <p className="mt-2 text-xs text-muted">Sizes are approximate (feet). Tap − / + to adjust; other rooms re-fit automatically.</p>
        </section>

        {changes.length > 0 && (
          <details className="mt-5 rounded-xl border border-black/5 bg-white p-3">
            <summary className="cursor-pointer text-sm font-semibold text-zinc-950">Change history ({changes.length})</summary>
            <ol className="mt-2 space-y-1.5 text-sm">{[...changes].reverse().map((c, i) => <li key={i} className="flex gap-2"><span className="shrink-0 text-xs text-muted">{c.at.slice(5)}</span>{c.text}</li>)}</ol>
          </details>
        )}

        {messages.length > 0 && (
          <details className="mt-3 rounded-xl border border-black/5 bg-white p-3">
            <summary className="cursor-pointer text-sm font-semibold text-zinc-950">Conversation</summary>
            <div className="mt-2"><ChatThread messages={messages} /></div>
          </details>
        )}

        <p className="mt-5 rounded-xl bg-saffron-100/60 p-3 text-xs text-saffron-600">
          Conceptual design only — not structurally verified or checked against local building bylaws. Get it reviewed by a licensed engineer/architect before construction. Cost estimate assumes ~₹1,850/ft².
        </p>

        <div className="mt-5 pb-24 md:pb-4">
          {project ? (
            <button className="btn-primary w-full" onClick={() => nav('/app')}>Go to construction dashboard <ArrowRight size={18} /></button>
          ) : (
            <div className="card p-4">
              <label className="label" htmlFor="pname">Name your home</label>
              <input id="pname" className="input mt-1" value={name} onChange={(e) => setName(e.target.value)} />
              <button className="btn-accent mt-3 w-full" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save design & start tracking construction'} <ArrowRight size={18} /></button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'warn' }) {
  return (
    <div className={clsx('shrink-0 rounded-xl border px-3 py-1.5', tone === 'warn' ? 'border-saffron-400 bg-saffron-100' : 'border-black/5 bg-white')}>
      <div className="text-[10px] uppercase tracking-wide text-muted">{label}</div>
      <div className="font-bold tabular-nums text-zinc-950">{value}</div>
    </div>
  );
}

function IconBtn({ children, label, onClick }: { children: React.ReactNode; label: string; onClick: () => void }) {
  return <button onClick={onClick} aria-label={label} title={label} className="grid size-8 place-items-center rounded-lg bg-white/90 text-brand-700 shadow">{children}</button>;
}

