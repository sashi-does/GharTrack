import clsx from 'clsx';
import { useApp } from '../../store/app';

export function Toast() {
  const toast = useApp((s) => s.toast);
  if (!toast) return null;
  return (
    <div role="status" className={clsx('fixed inset-x-4 bottom-24 z-[60] mx-auto max-w-sm md:bottom-8 md:left-auto md:right-8 md:mx-0 rounded-xl px-4 py-3 text-sm text-white shadow-[0_16px_40px_-12px_rgba(0,0,0,0.45)]',
      toast.tone === 'ok' ? 'bg-zinc-900' : toast.tone === 'warn' ? 'bg-amber-600' : 'bg-zinc-900')}>
      {toast.text}
    </div>
  );
}
