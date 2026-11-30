import { CATEGORIES, inr, parseAmount, parseYesNo, t, type Category } from '@ghartrack/core';
import clsx from 'clsx';
import { AlertTriangle, Camera, Check, HardHat, IndianRupee, Mic, Package, Play, StickyNote, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { discardConfirm, readBackText, saveConfirmed, useConfirm, validate, type DraftItem } from '../../features/trackFlow';
import { compressImage } from '../../lib/image';
import { useApp } from '../../store/app';
import { captureVoice } from '../../store/voiceSheet';
import { voice } from '../../voice/VoiceEngine';

const UNITS = ['bags', 'tonnes', 'kg', 'loads', 'nos', 'sq ft', 'litres', 'coils'];
const ICON = { progress: HardHat, material: Package, payment: IndianRupee, note: StickyNote };

export function EntryConfirm() {
  const c = useConfirm();
  const { lang, project } = useApp();
  const [listeningYesNo, setListeningYesNo] = useState(false);
  const readFor = useRef<string>('');

  // Read back every entry and ask for spoken confirmation (nothing is saved without a "yes" or a tap).
  useEffect(() => {
    if (!c.open) return;
    const sig = c.transcript + c.startedAt;
    if (readFor.current === sig) return;
    readFor.current = sig;
    const unclear = c.items.find((i) => i.unclear?.length);
    (async () => {
      if (unclear) {
        await voice.speak(t(unclear.unclear![0] === 'amount' ? 'repeatAmount' : 'repeatQty', lang), lang);
        return;
      }
      if (!c.items.length) return;
      await voice.speak(t('readBack', lang, readBackText(c.items)), lang);
      if (!useConfirm.getState().open || !voice.supported) return;
      setListeningYesNo(true);
      try {
        const r = await voice.listen({ lang, maxMs: 6000 });
        const yn = parseYesNo(r.transcript);
        if (yn === 'yes' && useConfirm.getState().open && !validate(useConfirm.getState().items)) await saveConfirmed();
        else if (yn === 'no') await voice.speak('Okay, tap any value to correct it.', 'en');
      } catch { /* silence or user tapped: keep the card open */ }
      finally { setListeningYesNo(false); }
    })();
  }, [c.open, c.transcript, c.startedAt, c.items, lang]);

  if (!c.open) return null;
  const err = validate(c.items);

  const respeak = async (item: DraftItem, field: 'amount' | 'qty') => {
    voice.cancel(); setListeningYesNo(false);
    await voice.speak(t(field === 'amount' ? 'repeatAmount' : 'repeatQty', lang), lang);
    const r = await captureVoice({ title: field === 'amount' ? 'Say only the amount' : 'Say only the quantity', hint: field === 'amount' ? 'e.g. “25 thousand” or “pachees hazaar”' : 'e.g. “20 bags”', short: true, review: 'always' });
    if (!r) return;
    const v = parseAmount(r.text);
    if (v == null) { useApp.getState().notify('Still unclear — please type the number.', 'warn'); return; }
    c.updateItem(item.key, { [field]: v, unclear: [], choices: undefined } as Partial<DraftItem>);
    await voice.speak(field === 'amount' ? `${inr(v)}. Got it.` : `${v}. Got it.`, lang);
  };

  const onPhoto = async (f: File | undefined) => { if (f) c.set({ photo: await compressImage(f) }); };

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 md:items-center md:p-6" onClick={() => { voice.cancel(); }}>
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white md:max-w-lg md:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Confirm update">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-zinc-950">Check before saving</h2>
          <button className="rounded-full p-2 text-muted hover:bg-black/5" onClick={discardConfirm} aria-label="Discard"><X size={20} /></button>
        </div>

        {c.transcript && (
          <div className="mb-3 rounded-xl bg-cream p-3 text-sm">
            <div className="mb-1 flex items-center justify-between text-xs text-muted">
              <span>You said · {c.detected?.label}{c.confidence ? ` · ${Math.round(c.confidence * 100)}% sure` : ''}</span>
              {c.audioUrl && <button className="flex items-center gap-1 font-semibold text-brand-600" onClick={() => new Audio(c.audioUrl!).play()}><Play size={12} /> Replay</button>}
            </div>
            “{c.transcript}”
          </div>
        )}

        <div className="space-y-3">
          {c.items.map((it) => {
            const Icon = ICON[it.kind];
            const unclear = it.unclear || [];
            return (
              <div key={it.key} className={clsx('rounded-2xl border p-4', unclear.length ? 'border-amber-300 bg-amber-50/60' : 'border-line')}>
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold capitalize text-zinc-950">
                  <Icon size={16} className="text-brand-600" /> {it.kind}
                  <button className="ml-auto rounded p-1 text-muted hover:bg-black/5" onClick={() => c.removeItem(it.key)} aria-label="Remove item"><Trash2 size={15} /></button>
                </div>

                {it.kind === 'progress' && (
                  <div className="grid grid-cols-[1fr_auto] gap-2">
                    <select className="input" value={it.milestoneId || ''} onChange={(e) => { const m = project?.milestones.find((x) => x.id === e.target.value); c.updateItem(it.key, { milestoneId: m?.id, milestoneName: m?.name, work: m?.work ?? it.work } as Partial<DraftItem>); }}>
                      <option value="">Choose work…</option>
                      {project?.milestones.map((m) => <option key={m.id} value={m.id}>{m.name}{m.status === 'done' ? ' ✓' : ''}</option>)}
                    </select>
                    <select className="input" value={it.status} onChange={(e) => c.updateItem(it.key, { status: e.target.value } as Partial<DraftItem>)}>
                      <option value="done">Completed</option><option value="in_progress">In progress</option>
                    </select>
                  </div>
                )}

                {it.kind === 'material' && (
                  <div className="grid grid-cols-3 gap-2">
                    <input className="input col-span-3" value={it.material} onChange={(e) => c.updateItem(it.key, { material: e.target.value } as Partial<DraftItem>)} aria-label="Material" />
                    <input className={clsx('input', unclear.includes("qty") && "border-amber-400")} type="number" inputMode="decimal" placeholder="Qty" value={it.qty ?? ''} onChange={(e) => c.updateItem(it.key, { qty: e.target.value ? +e.target.value : null, unclear: [] } as Partial<DraftItem>)} aria-label="Quantity" />
                    <select className="input" value={it.unit} onChange={(e) => c.updateItem(it.key, { unit: e.target.value } as Partial<DraftItem>)}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select>
                    <input className="input" type="number" inputMode="numeric" placeholder="₹ cost" value={it.cost ?? ''} onChange={(e) => c.updateItem(it.key, { cost: e.target.value ? +e.target.value : null } as Partial<DraftItem>)} aria-label="Cost (optional)" />
                  </div>
                )}

                {it.kind === 'payment' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className={clsx('col-span-2 flex items-center rounded-lg border bg-white px-3', unclear.includes('amount') ? 'border-saffron-500' : 'border-black/10')}>
                      <span className="text-lg font-semibold text-muted">₹</span>
                      <input className="w-full bg-transparent px-2 py-2 text-xl font-semibold outline-none" type="number" inputMode="numeric" placeholder="Amount" value={it.amount ?? ''}
                        onChange={(e) => c.updateItem(it.key, { amount: e.target.value ? +e.target.value : null, unclear: [], choices: undefined } as Partial<DraftItem>)} aria-label="Amount" />
                    </div>
                    <input className="input" value={it.payee} onChange={(e) => c.updateItem(it.key, { payee: e.target.value } as Partial<DraftItem>)} aria-label="Paid to" placeholder="Paid to" />
                    <select className="input" value={it.category} onChange={(e) => c.updateItem(it.key, { category: e.target.value as Category } as Partial<DraftItem>)}>{CATEGORIES.map((k) => <option key={k}>{k}</option>)}</select>
                  </div>
                )}

                {it.kind === 'note' && <textarea className="input" rows={2} value={it.text} onChange={(e) => c.updateItem(it.key, { text: e.target.value } as Partial<DraftItem>)} />}

                {it.kind === 'payment' && it.choices && it.choices.length > 1 && (
                  <div className="mt-2">
                    <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-amber-700"><AlertTriangle size={13} /> I heard different amounts. Which one?</p>
                    <div className="flex flex-wrap gap-2">{it.choices.map((v) => <button key={v} className="chip" onClick={() => c.updateItem(it.key, { amount: v, unclear: [], choices: undefined } as Partial<DraftItem>)}>{inr(v)}</button>)}</div>
                  </div>
                )}
                {unclear.length > 0 && !(it.kind === 'payment' && it.choices) && (
                  <button className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-amber-700" onClick={() => respeak(it, unclear[0])}>
                    <Mic size={15} /> Say only the {unclear[0] === 'amount' ? 'amount' : 'quantity'}
                  </button>
                )}
              </div>
            );
          })}
          {!c.items.length && <p className="rounded-xl bg-cream p-3 text-sm text-muted">No records detected. You can still save the photo.</p>}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="flex items-center gap-2 text-sm"><span className="label">Date</span><input type="date" className="input py-2" value={c.date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => c.set({ date: e.target.value })} /></label>
          <label className="btn-ghost cursor-pointer text-sm"><Camera size={15} /> {c.photo ? 'Change photo' : 'Add photo'}
            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} /></label>
        </div>
        {c.photo && <img src={c.photo} alt="Attached site" className="mt-2 h-28 w-full rounded-xl object-cover" />}

        {listeningYesNo && <p className="mt-3 flex items-center justify-center gap-2 text-sm font-medium text-saffron-600"><Mic size={15} className="animate-pulse" /> Say “yes” to save or “no” to correct</p>}
        {err && c.items.length > 0 && <p className="mt-3 text-center text-sm text-saffron-600">{err}</p>}

        <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
          <button className="btn-ghost" onClick={discardConfirm}>Discard</button>
          <button className="btn-primary" disabled={!!err || c.saving || (!c.items.length && !c.photo)} onClick={() => { voice.cancel(); saveConfirmed(); }}>
            <Check size={18} /> {c.saving ? 'Saving…' : 'Confirm & save'}
          </button>
        </div>
      </div>
    </div>
  );
}
