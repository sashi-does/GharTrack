import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { Toast } from '../components/ui/Toast';

export function AuthLayout() {
  const token = useAuth((s) => s.token);
  if (token) return <Navigate to="/app" replace />;
  return (
    <div className="grid min-h-full lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-zinc-950 p-12 text-zinc-100 lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-40 -top-40 size-[34rem] rounded-full bg-saffron-500/20 blur-[120px]" />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_70%)]" />
        <div className="relative flex items-center gap-2.5">
          <img src="/favicon.svg" alt="" className="size-8 rounded-[9px] ring-1 ring-white/20" />
          <span className="text-lg font-semibold tracking-tight">GharTrack</span>
        </div>
        <div className="relative mt-auto max-w-xl">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-500">Voice-first · 5 Indian languages</p>
          <h1 className="display mt-5 text-6xl leading-[1.02] text-white xl:text-7xl">Speak your dream home <em className="text-zinc-400">into reality.</em></h1>
          <p className="mt-6 max-w-md text-[17px] leading-relaxed text-zinc-400">Describe your house in Telugu, Hindi, Tamil, Kannada or English. See it in 3D, then track every bag of cement and every rupee — by voice.</p>
          <div className="mt-10 grid max-w-lg grid-cols-3 divide-x divide-white/10 border-t border-white/10 pt-6">
            {[['< 5 min', 'to describe a home'], ['< 30 s', 'to log an update'], ['1 place', 'for every record']].map(([v, l]) => (
              <div key={v} className="px-4 first:pl-0">
                <div className="display text-3xl text-white">{v}</div>
                <div className="mt-1 text-xs text-zinc-500">{l}</div>
              </div>
            ))}
          </div>
        </div>
        <p className="relative mt-12 font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-600">Built for Indian families building their own homes</p>
      </aside>
      <main className="flex items-center justify-center bg-white px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <img src="/favicon.svg" alt="" className="size-9" />
            <span className="text-xl font-semibold tracking-tight text-zinc-950">GharTrack</span>
          </div>
          <Outlet />
        </div>
      </main>
      <Toast />
    </div>
  );
}
