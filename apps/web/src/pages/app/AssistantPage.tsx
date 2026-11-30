import { MessageCircleQuestion, Mic, Trash2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { AnswerCard } from '../../components/track/AnswerCard';
import { MicButton } from '../../components/voice/MicButton';
import { NoProject } from '../../components/ui/NoProject';
import { answerQuestion, runTrackVoice, useAnswer } from '../../features/trackFlow';
import { useApp } from '../../store/app';

const QUESTIONS = ['How much have I spent this month?', 'What work is pending?', 'Show me the progress of my house', 'How many bags of cement so far?', 'How much did I pay the contractor?', 'How much budget is left?', 'इस महीने कितना खर्च हुआ?', 'ఈ నెల ఎంత ఖర్చు అయింది?'];

export function AssistantPage() {
  const project = useApp((s) => s.project);
  const { answers, clear } = useAnswer();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [answers.length]);
  if (!project) return <NoProject what="answers about your home" />;
  return (
    <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className="card flex min-h-[65vh] flex-col p-5 md:p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-zinc-950">Ask about your home</h2>
            <p className="text-sm text-muted">Spoken answers with clear numbers — in your language.</p>
          </div>
          {answers.length > 0 && <button className="btn-ghost px-3 text-sm" onClick={clear}><Trash2 size={15} /> Clear</button>}
        </div>
        <div className="mt-5 flex-1 space-y-4 overflow-y-auto">
          {answers.length === 0 && (
            <div className="grid h-full place-items-center py-12 text-center text-muted">
              <div><Mic size={32} className="mx-auto mb-3 text-saffron-500" />Ask a question by voice, or tap one on the right.</div>
            </div>
          )}
          {answers.map((a) => <AnswerCard key={a.id} answer={a} project={project} />)}
          <div ref={end} />
        </div>
        <div className="mt-6 flex justify-center"><MicButton size="md" onClick={() => runTrackVoice()} label="Ask by voice" /></div>
      </section>
      <aside className="card h-fit p-5">
        <h3 className="font-semibold text-zinc-950">Try asking</h3>
        <div className="mt-3 flex flex-col gap-2">
          {QUESTIONS.map((q) => <button key={q} className="chip justify-start text-left" onClick={() => answerQuestion(q)}><MessageCircleQuestion size={14} className="shrink-0" />{q}</button>)}
        </div>
      </aside>
    </div>
  );
}
