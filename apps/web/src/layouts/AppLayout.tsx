import { LANGS } from '@ghartrack/core';
import clsx from 'clsx';
import {
  Box, Camera, ChevronsUpDown, ClipboardList, Home, Images, IndianRupee, LayoutDashboard, Loader2, LogOut, Menu, Mic, Package,
  Plus, Settings, Sparkles, Volume2, VolumeX, X, type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { EntryConfirm } from '../components/track/EntryConfirm';
import { Toast } from '../components/ui/Toast';
import { VoiceSheet } from '../components/voice/VoiceSheet';
import { runDesignVoice, runEditVoice } from '../features/designFlow';
import { bootstrap, selectProject, signOut, startNewHome } from '../features/session';
import { runTrackVoice, useAnswer } from '../features/trackFlow';
import { useApp } from '../store/app';
import { useAuth } from '../store/auth';

interface NavItem { to: string; label: string; icon: LucideIcon; end?: boolean }
const NAV: { title?: string; items: NavItem[] }[] = [
  { items: [{ to: '/app', label: 'Overview', icon: LayoutDashboard, end: true }] },
  { title: 'Plan', items: [{ to: '/app/design', label: 'Design Studio', icon: Box }] },
  {
    title: 'Build',
    items: [
      { to: '/app/timeline', label: 'Timeline', icon: ClipboardList },
      { to: '/app/payments', label: 'Payments', icon: IndianRupee },
      { to: '/app/materials', label: 'Materials', icon: Package },
      { to: '/app/tasks', label: 'Pending work', icon: Home },
      { to: '/app/photos', label: 'Site photos', icon: Images },
    ],
  },
  { title: 'Ask', items: [{ to: '/app/assistant', label: 'Voice assistant', icon: Sparkles }] },
];

export const PAGE_TITLES: Record<string, string> = {
  '/app': 'Overview', '/app/new': 'New home', '/app/design': 'Design Studio', '/app/timeline': 'Construction timeline', '/app/payments': 'Payments',
  '/app/materials': 'Materials', '/app/tasks': 'Pending work', '/app/photos': 'Site photos', '/app/assistant': 'Voice assistant', '/app/homes': 'My homes', '/app/settings': 'Settings',
};

export function AppLayout() {
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const { lang, setLang, muted, toggleMute, project, phase, draft } = useApp();
  const [drawer, setDrawer] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  const answersLen = useAnswer((s) => s.answers.length);
  const prevAnswers = useRef(answersLen);

  useEffect(() => { if (token) bootstrap(); }, [token]);
  useEffect(() => { setDrawer(false); }, [loc.pathname]);
  // a spoken question asked from any page shows its answer in the assistant
  useEffect(() => {
    if (answersLen > prevAnswers.current && loc.pathname !== '/app/assistant' && loc.pathname !== '/app') nav('/app/assistant');
    prevAnswers.current = answersLen;
  }, [answersLen, loc.pathname, nav]);

  if (!token) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;

  const title = PAGE_TITLES[loc.pathname] || 'GharTrack';
  const designing = loc.pathname === '/app/new' || (loc.pathname === '/app/design' && !project && (phase !== 'designed' || !draft));
  const speak = () => {
    if (loc.pathname === '/app/new' || (!project && !draft)) { if (loc.pathname !== '/app/new') nav('/app/new'); setTimeout(runDesignVoice, 30); }
    else if (loc.pathname === '/app/design' || !project) runEditVoice();
    else runTrackVoice();
  };
  const speakLabel = designing || !project ? (draft ? 'Change design' : 'Describe home') : loc.pathname === '/app/design' ? 'Change design' : 'Log update / Ask';

  return (
    <div className="min-h-full bg-cream lg:pl-64">
      {/* sidebar */}
      <div className={clsx('fixed inset-0 z-40 bg-ink/40 lg:hidden', drawer ? 'block' : 'hidden')} onClick={() => setDrawer(false)} />
      <aside className={clsx('fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-line bg-white transition-transform lg:translate-x-0', drawer ? 'translate-x-0' : '-translate-x-full')}>
        <div className="flex h-16 items-center gap-2.5 px-5">
          <img src="/favicon.svg" alt="" className="size-7" />
          <span className="text-[17px] font-semibold tracking-tight text-zinc-950">GharTrack</span>
          <button className="ml-auto rounded-lg p-1.5 text-muted lg:hidden" onClick={() => setDrawer(false)} aria-label="Close menu"><X size={20} /></button>
        </div>
        <ProjectSwitcher />
        <nav className="mt-2 flex-1 overflow-y-auto px-3 pb-4">
          {NAV.map((g, i) => (
            <div key={i} className="mt-4 first:mt-1">
              {g.title && <div className="label px-3 pb-2">{g.title}</div>}
              {g.items.map(({ to, label, icon: Icon, end }) => (
                <NavLink key={to} to={to} end={end} className={({ isActive }) => clsx('mb-0.5 flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm leading-none transition',
                  isActive ? 'bg-zinc-100 font-medium text-zinc-950' : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950')}>
                  {({ isActive }) => (<><Icon size={17} strokeWidth={isActive ? 2 : 1.75} className="shrink-0" /><span className="translate-y-px">{label}</span></>)}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-line p-3">
          <NavLink to="/app/settings" className={({ isActive }) => clsx('flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm leading-none', isActive ? 'bg-zinc-100 font-medium text-zinc-950' : 'text-zinc-600 hover:bg-zinc-50')}>
            <Settings size={17} strokeWidth={1.75} /><span className="translate-y-px">Settings</span>
          </NavLink>
          <div className="mt-2 flex items-center gap-3 rounded-xl px-3 py-2">
            <div className="grid size-8 shrink-0 place-items-center rounded-full bg-zinc-900 text-xs font-semibold text-white">{user?.name?.[0]?.toUpperCase() || 'U'}</div>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-sm font-semibold">{user?.name}</div>
              <div className="truncate text-xs text-muted">{user?.email.endsWith('@demo.ghartrack.app') ? 'Demo account' : user?.email}</div>
            </div>
            <button onClick={() => { signOut(); nav('/login'); }} className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-700" aria-label="Sign out" title="Sign out"><LogOut size={18} /></button>
          </div>
        </div>
      </aside>

      {/* top bar */}
      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-white/80 px-4 backdrop-blur-md md:px-8">
        <button className="rounded-lg p-2 text-zinc-950 hover:bg-black/5 lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu"><Menu size={22} /></button>
        <div className="min-w-0">
          <div className="label hidden sm:block">GharTrack</div>
          <h1 className="truncate text-[15px] font-semibold text-zinc-950">{title}</h1>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <select aria-label="Voice language" value={lang} onChange={(e) => setLang(e.target.value as typeof lang)} className="hidden h-9 rounded-full border border-line bg-white px-3 text-sm sm:block">
            {LANGS.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
          </select>
          <button onClick={toggleMute} className="grid size-9 place-items-center rounded-full border border-line bg-white text-zinc-700" aria-label={muted ? 'Turn voice replies on' : 'Turn voice replies off'} title={muted ? 'Voice replies off' : 'Voice replies on'}>
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          {project && loc.pathname !== '/app/design' && (
            <label className="hidden h-9 cursor-pointer items-center gap-2 rounded-full border border-line bg-white px-3.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 md:flex" title="Add a site photo">
              <Camera size={15} /> Photo
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0]; e.target.value = '';
                if (f) { const { compressImage } = await import('../lib/image'); runTrackVoice(await compressImage(f)); }
              }} />
            </label>
          )}
          <button onClick={speak} className="hidden h-9 items-center gap-2 rounded-full bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 md:flex">
            <Mic size={15} /> {speakLabel}
          </button>
        </div>
      </header>

      <main className="px-4 py-5 md:px-8 md:py-7"><Outlet /></main>

      {/* mobile voice button */}
      <button onClick={speak} className="fixed bottom-5 right-5 z-30 grid size-14 place-items-center rounded-full bg-zinc-900 text-white shadow-[0_12px_30px_-10px_rgba(0,0,0,0.5)] active:scale-95 md:hidden" aria-label={speakLabel}>
        <Mic size={24} />
      </button>

      <VoiceSheet />
      <EntryConfirm />
      <Toast />
    </div>
  );
}

function ProjectSwitcher() {
  const { projects, project, loadingProject, draft } = useApp();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  return (
    <div className="relative px-3">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2.5 rounded-xl border border-line bg-white px-2.5 py-2 text-left shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:bg-zinc-50">
        <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-zinc-900 text-white">{loadingProject ? <Loader2 size={15} className="animate-spin" /> : <Home size={15} />}</div>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted">Current home</div>
          <div className="truncate text-sm font-semibold">{project?.name || (draft ? 'New home (unsaved)' : 'No home yet')}</div>
        </div>
        <ChevronsUpDown size={16} className="text-muted" />
      </button>
      {open && (
        <div className="absolute inset-x-3 top-full z-10 mt-1 overflow-hidden rounded-xl border border-black/10 bg-white shadow-xl" onMouseLeave={() => setOpen(false)}>
          <div className="max-h-64 overflow-y-auto py-1">
            {projects.map((p) => (
              <button key={p.id} onClick={async () => { setOpen(false); await selectProject(p.id); nav('/app'); }}
                className={clsx('block w-full truncate px-4 py-2.5 text-left text-sm hover:bg-brand-50', p.id === project?.id && 'font-semibold text-brand-700')}>{p.name}</button>
            ))}
            {!projects.length && <div className="px-4 py-2.5 text-sm text-muted">No saved homes yet</div>}
          </div>
          <div className="border-t border-black/5">
            <button onClick={() => { setOpen(false); startNewHome(); nav('/app/new'); }} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50"><Plus size={16} /> New home</button>
            <button onClick={() => { setOpen(false); nav('/app/homes'); }} className="w-full px-4 py-2.5 text-left text-sm text-muted hover:bg-brand-50">Manage homes</button>
          </div>
        </div>
      )}
    </div>
  );
}
