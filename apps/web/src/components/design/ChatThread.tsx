import clsx from 'clsx';
import { useEffect, useRef } from 'react';
import type { ChatMessage } from '../../store/app';

export function ChatThread({ messages, max, autoScroll = false }: { messages: ChatMessage[]; max?: number; autoScroll?: boolean }) {
  const end = useRef<HTMLDivElement>(null);
  const shown = max ? messages.slice(-max) : messages;
  useEffect(() => { if (autoScroll) end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [messages.length, autoScroll]);
  return (
    <div className="space-y-2">
      {shown.map((m) => (
        <div key={m.id} className={clsx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
          <div className={clsx('max-w-[85%] rounded-2xl px-3.5 py-2 text-[15px] leading-snug', m.role === 'user' ? 'rounded-br-md bg-brand-700 text-white' : 'rounded-bl-md bg-white text-ink shadow-sm')}>
            {m.text}
            {m.meta && <div className={clsx('mt-1 text-[11px]', m.role === 'user' ? 'text-white/70' : 'text-muted')}>🎙 {m.meta}</div>}
          </div>
        </div>
      ))}
      <div ref={end} />
    </div>
  );
}
