import { Box, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { loadDemo } from '../../features/session';

export function NoProject({ what = 'this' }: { what?: string }) {
  return (
    <div className="card mx-auto mt-6 max-w-xl p-8 text-center">
      <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Box size={26} /></div>
      <h2 className="mt-4 text-xl font-semibold text-zinc-950">No home selected</h2>
      <p className="mt-1 text-sm text-muted">Describe your home by voice and save the design to start seeing {what} here.</p>
      <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
        <Link to="/app/new" className="btn-primary">Describe a new home</Link>
        <button className="btn-ghost" onClick={loadDemo}><Sparkles size={16} className="text-saffron-500" /> Add sample home</button>
      </div>
    </div>
  );
}
