import { dimText, type Design, type Layout } from '@ghartrack/core';
import clsx from 'clsx';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { commitDesign } from '../../features/designFlow';
import { useDesignUi } from '../../store/designUi';

const FLOOR = ['Ground floor', 'First floor', 'Second floor', 'Third floor'];

export function RoomList({ design, layout }: { design: Design; layout: Layout }) {
  const { selected, set } = useDesignUi();
  const resize = (id: string, f: number) => {
    const next = structuredClone(design);
    const r = next.rooms.find((x) => x.id === id)!;
    r.weight = Math.max(20, r.weight * f);
    next.version++;
    commitDesign(next, `${r.name} made ${f > 1 ? 'bigger' : 'smaller'} (manual edit).`, [id]);
  };
  const remove = (id: string) => {
    const next = structuredClone(design);
    const r = next.rooms.find((x) => x.id === id)!;
    next.rooms = next.rooms.filter((x) => x.id !== id && x.attachedTo !== id);
    next.version++;
    commitDesign(next, `Removed the ${r.name} (manual edit).`, []);
  };
  return (
    <div className="space-y-4">
      {layout.floors.map((f) => (
        <div key={f.index}>
          <h4 className="label mb-1.5">{FLOOR[f.index]}</h4>
          <ul className="divide-y divide-black/5 overflow-hidden rounded-xl border border-black/5 bg-white">
            {f.rooms.map((r) => {
              const editable = design.rooms.some((x) => x.id === r.id);
              return (
                <li key={r.id} className={clsx('flex items-center gap-2 px-3 py-2 text-sm', selected === r.id && 'bg-saffron-100/60')} onClick={() => set({ selected: r.id })}>
                  <span className="flex-1 font-medium">{r.name}</span>
                  <span className="tabular-nums text-muted">{dimText(r)}</span>
                  <span className="w-14 text-right text-xs tabular-nums text-muted">{Math.round(r.w * r.d)} ft²</span>
                  {editable && r.type !== 'living' && (
                    <span className="flex gap-0.5" onClick={(e) => e.stopPropagation()}>
                      <button className="rounded p-1 hover:bg-black/5" onClick={() => resize(r.id, 0.85)} aria-label={`Make ${r.name} smaller`}><Minus size={14} /></button>
                      <button className="rounded p-1 hover:bg-black/5" onClick={() => resize(r.id, 1.18)} aria-label={`Make ${r.name} bigger`}><Plus size={14} /></button>
                      {r.type !== 'kitchen' && <button className="rounded p-1 text-red-700 hover:bg-red-50" onClick={() => remove(r.id)} aria-label={`Remove ${r.name}`}><Trash2 size={14} /></button>}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
