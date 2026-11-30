import { detectLanguages, extractNumbers, LANGS, UI } from '@ghartrack/core';
import clsx from 'clsx';
import { Check, Keyboard, Mic, Pencil, Play, RotateCcw, Send, Square, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../store/app';
import { useVoiceSheet, type CaptureResult } from '../../store/voiceSheet';
import { errorMessage, voice, type ListenResult } from '../../voice/VoiceEngine';

type Stage = 'listening' | 'review' | 'text' | 'error';

const LOW_CONFIDENCE = 0.6;

export function VoiceSheet() {
  const { open, opts, finish } = useVoiceSheet();
  const lang = useApp((s) => s.lang);
  const setLang = useApp((s) => s.setLang);
  const [stage, setStage] = useState<Stage>('listening');
  const [interim, setInterim] = useState('');
  const [level, setLevel] = useState(0);
  const [result, setResult] = useState<ListenResult | null>(null);
  const [words, setWords] = useState<string[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const startedAt = useRef(Date.now());
  const runId = useRef(0);

  const done = useCallback((r: CaptureResult | null) => { voice.cancel(); finish(r); }, [finish]);

  const listen = useCallback(async (l = lang) => {
    const id = ++runId.current;
    setStage('listening'); setInterim(''); setResult(null); setEditing(null);
    try {
      const r = await voice.listen({ lang: l, onInterim: setInterim, onLevel: setLevel });
      if (id !== runId.current) return;
      const detected = detectLanguages(r.transcript);
      const altNums = r.alternatives.map((a) => extractNumbers(a).join(','));
      const numbersDiffer = altNums.some((n) => n !== extractNumbers(r.transcript).join(','));
      const low = r.confidence > 0 && r.confidence < LOW_CONFIDENCE;
      const mode = opts?.review ?? 'auto';
      if (mode === 'always' || (mode === 'auto' && (low || numbersDiffer))) {
        setResult(r); setWords(r.transcript.split(/\s+/)); setStage('review');
      } else {
        done({ text: r.transcript, confidence: r.confidence || null, alternatives: r.alternatives, audioUrl: r.audioUrl, detected, typed: false, startedAt: startedAt.current });
      }
    } catch (e) {
      if (id !== runId.current) return;
      const code = (e as Error).message;
      if (code === 'aborted') return;
      setError(errorMessage(code));
      setStage(code === 'unsupported' || code === 'not-allowed' || code === 'service-not-allowed' ? 'text' : 'error');
    }
  }, [lang, opts, done]);

  useEffect(() => {
    if (!open) return;
    startedAt.current = Date.now();
    setText(''); setError('');
    if (opts?.startInText || !voice.supported) { setStage('text'); if (!voice.supported) setError(errorMessage('unsupported')); }
    else listen();
    return () => { runId.current++; voice.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open || !opts) return null;
  const ui = UI[lang];
  const reviewed = words.join(' ').trim();

  const accept = (t: string, typed = false) => {
    if (!t.trim()) return;
    done({ text: t.trim(), confidence: typed ? null : result?.confidence ?? null, alternatives: typed ? [] : result?.alternatives ?? [], audioUrl: typed ? null : result?.audioUrl ?? null, detected: detectLanguages(t), typed, startedAt: startedAt.current });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 md:items-center md:p-6 backdrop-blur-[2px]" onClick={() => done(null)}>
      <div className="w-full max-w-md rounded-t-3xl bg-white md:max-w-lg md:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={opts.title}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-zinc-950">{opts.title}</h2>
            {opts.hint && <p className="mt-0.5 text-sm text-muted">{opts.hint}</p>}
          </div>
          <button className="rounded-full p-2 text-muted hover:bg-black/5" onClick={() => done(null)} aria-label="Close"><X size={20} /></button>
        </div>

        {/* language quick switch */}
        <div className="scrollbar-none -mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1">
          {LANGS.map((l) => (
            <button key={l.code} onClick={() => { setLang(l.code); if (stage === 'listening' || stage === 'error') listen(l.code); }}
              className={clsx('shrink-0 rounded-full border px-3 py-1 text-sm', l.code === lang ? 'border-brand-700 bg-brand-700 text-white' : 'border-black/10 text-ink')}>
              {l.native}
            </button>
          ))}
        </div>

        {stage === 'listening' && (
          <div className="flex flex-col items-center py-2">
            <button onClick={() => voice.stop()} className="relative grid size-28 place-items-center rounded-full bg-saffron-500 text-white shadow-lg" aria-label="Stop listening">
              <span className="absolute inset-0 animate-pulse-ring rounded-full bg-saffron-400" />
              <span className="absolute inset-0 rounded-full bg-saffron-400/60 transition-transform duration-75" style={{ transform: `scale(${1 + level * 0.5})` }} />
              <Mic size={44} className="relative" />
            </button>
            <p className="mt-4 text-sm font-medium text-saffron-600">{ui.listening}</p>
            <p className="mt-2 min-h-12 w-full text-center text-lg leading-snug text-ink">{interim || <span className="text-muted">…</span>}</p>
            <div className="mt-3 flex gap-2">
              <button className="btn-ghost" onClick={() => voice.stop()}><Square size={16} /> Done</button>
              <button className="btn-ghost" onClick={() => { runId.current++; voice.cancel(); setStage('text'); }}><Keyboard size={16} /> {ui.type}</button>
            </div>
          </div>
        )}

        {stage === 'review' && result && (
          <div>
            <div className="mb-2 flex items-center justify-between text-xs text-muted">
              <span>{detectLanguages(reviewed).label}</span>
              <span className={clsx('font-semibold', result.confidence < LOW_CONFIDENCE ? 'text-saffron-600' : 'text-brand-600')}>
                {result.confidence ? `${Math.round(result.confidence * 100)}% sure` : ''}{result.confidence && result.confidence < LOW_CONFIDENCE ? ' · please check' : ''}
              </span>
            </div>
            <p className="mb-1 text-xs text-muted">Tap any word to correct it</p>
            <div className="flex flex-wrap gap-1.5 rounded-xl bg-cream p-3 text-lg">
              {words.map((w, i) => editing === i ? (
                <input key={i} autoFocus defaultValue={w} className="input w-32 py-0.5"
                  onBlur={(e) => { const v = e.target.value.trim(); setWords(words.map((x, j) => (j === i ? v : x)).filter(Boolean)); setEditing(null); }}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
              ) : (
                <button key={i} onClick={() => setEditing(i)}
                  className={clsx('rounded-md px-1 hover:bg-saffron-100', /\d/.test(w) && 'bg-saffron-100 font-semibold text-saffron-600 underline decoration-dotted')}>{w}</button>
              ))}
            </div>
            {result.alternatives.length > 0 && (
              <div className="mt-3">
                <p className="mb-1 text-xs text-muted">Or did you mean…</p>
                <div className="flex flex-col gap-1.5">
                  {result.alternatives.slice(0, 3).map((a) => (
                    <button key={a} className="rounded-lg border border-black/10 px-3 py-2 text-left text-sm hover:bg-brand-50" onClick={() => setWords(a.split(/\s+/))}>{a}</button>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-4 grid grid-cols-3 gap-2">
              <button className="btn-ghost" disabled={!result.audioUrl} onClick={() => result.audioUrl && new Audio(result.audioUrl).play()}><Play size={16} /> Replay</button>
              <button className="btn-ghost" onClick={() => listen()}><RotateCcw size={16} /> Again</button>
              <button className="btn-primary" onClick={() => accept(reviewed)}><Check size={16} /> Use</button>
            </div>
          </div>
        )}

        {stage === 'error' && (
          <div className="py-4 text-center">
            <p className="mb-4 text-sm text-ink">{error}</p>
            <div className="flex justify-center gap-2">
              <button className="btn-primary" onClick={() => listen()}><Mic size={16} /> Try again</button>
              <button className="btn-ghost" onClick={() => setStage('text')}><Keyboard size={16} /> {ui.type}</button>
            </div>
          </div>
        )}

        {stage === 'text' && (
          <div>
            {error && <p className="mb-2 rounded-lg bg-saffron-100 px-3 py-2 text-sm text-saffron-600">{error}</p>}
            <div className="flex items-end gap-2">
              <textarea autoFocus rows={opts.short ? 1 : 3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type in any language…" className="input resize-none"
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); accept(text, true); } }} />
              <button className="btn-primary h-11 w-11 shrink-0 p-0" onClick={() => accept(text, true)} aria-label="Send"><Send size={18} /></button>
            </div>
            {voice.supported && <button className="mt-3 text-sm font-medium text-brand-600" onClick={() => listen()}><Mic size={14} className="mr-1 inline" />Speak instead</button>}
          </div>
        )}

        {opts.examples && opts.examples.length > 0 && stage !== 'review' && (
          <div className="mt-4 border-t border-black/5 pt-3">
            <p className="mb-2 flex items-center gap-1 text-xs text-muted"><Pencil size={12} /> Try saying (tap to use)</p>
            <div className="flex flex-col gap-1.5">
              {opts.examples.map((ex) => (
                <button key={ex} className="rounded-lg bg-brand-50 px-3 py-2 text-left text-sm text-zinc-950 hover:bg-brand-100" onClick={() => accept(ex, true)}>“{ex}”</button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
