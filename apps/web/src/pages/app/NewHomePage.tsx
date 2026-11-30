import { inrShort, summarize } from '@ghartrack/core';
import { Check, Lightbulb, Mic } from 'lucide-react';
import { useEffect } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ChatThread } from '../../components/design/ChatThread';
import { MicButton } from '../../components/voice/MicButton';
import { generateDesign, runDesignVoice } from '../../features/designFlow';
import { useApp } from '../../store/app';

const FEATURE_LABEL: Record<string, string> = { openKitchen: 'Open kitchen', pooja: 'Pooja room', balcony: 'Balcony', garden: 'Garden', parking: 'Car parking', study: 'Study', store: 'Store room', utility: 'Utility', dining: 'Dining', guest: 'Guest room' };

export function NewHomePage() {
  const { messages, phase, req, draft, project } = useApp();
  const nav = useNavigate();
  useEffect(() => { if (phase === 'designed' && draft) nav('/app/design'); }, [phase, draft, nav]);
  if (project) return <Navigate to="/app/design" replace />;

  const slots = [
    { k: 'Bedrooms', v: req.bedrooms ? `${req.bedrooms}` : null },
    { k: 'Plot size', v: req.plot ? `${req.plot.w}′ × ${req.plot.d}′` : null },
    { k: 'Floors', v: req.floors ? (req.floors === 1 ? 'Ground only' : `G+${req.floors - 1}`) : null },
    { k: 'Budget', v: req.budget ? inrShort(req.budget) : req.budget === 0 ? 'Not sure' : null },
  ];
  const features = Object.entries(req.features || {}).filter(([k, v]) => v && FEATURE_LABEL[k]).map(([k]) => FEATURE_LABEL[k]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="card flex min-h-[60vh] flex-col p-5 md:p-7">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-950">Describe your dream home</h2>
          <p className="mt-1 text-muted">Speak naturally, in any language. I’ll ask only for what’s missing, then build a 3D concept.</p>
        </div>
        <div className="mt-6 flex-1 overflow-y-auto rounded-2xl bg-cream p-4">
          {messages.length ? <ChatThread messages={messages} autoScroll /> : (
            <div className="grid h-full place-items-center py-10 text-center text-muted">
              <div><Mic className="mx-auto mb-3 text-saffron-500" size={32} /><p>Tap the microphone and say something like<br /><span className="font-medium text-ink">“I want a 3-bedroom house with an open kitchen, a pooja room and a balcony facing the garden.”</span></p></div>
            </div>
          )}
        </div>
        <div className="mt-6 flex flex-col items-center gap-4">
          {phase === 'confirm' ? (
            <>
              <p className="text-center text-sm text-muted">{summarize(req)}</p>
              <div className="flex gap-2">
                <button className="btn-ghost" onClick={runDesignVoice}><Mic size={18} /> Change something</button>
                <button className="btn-primary" onClick={() => { useApp.getState().say('user', 'Yes'); generateDesign(); }}><Check size={18} /> Yes, create my 3D home</button>
              </div>
            </>
          ) : <MicButton onClick={runDesignVoice} label={messages.length ? 'Tap to answer' : 'Tap & describe'} />}
        </div>
      </section>

      <aside className="space-y-5">
        <section className="card p-5">
          <h3 className="font-semibold text-zinc-950">What I understood</h3>
          <dl className="mt-3 divide-y divide-black/5 text-sm">
            {slots.map((s) => (
              <div key={s.k} className="flex justify-between py-2.5"><dt className="text-muted">{s.k}</dt><dd className={s.v ? 'font-semibold' : 'text-black/30'}>{s.v || 'waiting…'}</dd></div>
            ))}
          </dl>
          {features.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{features.map((f) => <span key={f} className="chip">{f}</span>)}</div>}
        </section>
        <section className="card p-5">
          <h3 className="flex items-center gap-2 font-bold text-zinc-950"><Lightbulb size={18} className="text-saffron-500" /> You can say</h3>
          <ul className="mt-3 space-y-2 text-sm text-ink/80">
            <li>“30 by 40 plot, ground plus one”</li>
            <li>“मुझे 3 BHK चाहिए, बजट 35 लाख”</li>
            <li>“నాకు పూజ గది, కార్ పార్కింగ్ కావాలి”</li>
            <li>“Skip” — if you’re not sure yet</li>
          </ul>
        </section>
      </aside>
    </div>
  );
}
