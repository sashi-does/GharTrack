import clsx from 'clsx';
import { Mic } from 'lucide-react';

export function MicButton({ onClick, label, size = 'lg', className }: { onClick: () => void; label: string; size?: 'lg' | 'md'; className?: string }) {
  return (
    <button onClick={onClick} className={clsx('group flex flex-col items-center gap-2', className)} aria-label={label}>
      <span className={clsx('relative grid place-items-center rounded-full bg-zinc-900 text-white shadow-[0_12px_30px_-12px_rgba(0,0,0,0.6)] transition group-hover:bg-zinc-800 group-active:scale-95',
        size === 'lg' ? 'size-24' : 'size-16')}>
        <span className="absolute inset-0 animate-pulse-ring rounded-full bg-zinc-400/50" />
        <Mic size={size === 'lg' ? 36 : 24} strokeWidth={1.75} className="relative" />
      </span>
      <span className={clsx('font-medium text-zinc-950', size === 'lg' ? 'text-[15px]' : 'text-sm')}>{label}</span>
    </button>
  );
}
