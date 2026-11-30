import { LANGS } from '@ghartrack/core';
import clsx from 'clsx';
import { Download, LogOut, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Section } from '../../components/ui/Section';
import { Switch } from '../../components/ui/Switch';
import { signOut } from '../../features/session';
import { authApi, backendMode } from '../../lib/repository';
import { installApp, usePwa } from '../../lib/pwa';
import { useApp } from '../../store/app';
import { isDemoUser, useAuth } from '../../store/auth';
import { voice } from '../../voice/VoiceEngine';

export function SettingsPage() {
  const user = useAuth((s) => s.user);
  const { lang, setLang, muted, toggleMute, notify } = useApp();
  const [name, setName] = useState(user?.name || '');
  const { prompt, installed } = usePwa();
  const nav = useNavigate();
  const [mode, setMode] = useState<'server' | 'browser' | null>(null);
  useEffect(() => { backendMode().then(setMode); }, []);
  const [natural, setNatural] = useState<boolean | null>(null);
  useEffect(() => { fetch('/api/tts').then((r) => r.json()).then((j) => setNatural(!!j?.enabled)).catch(() => setNatural(false)); }, []);

  const saveProfile = async () => {
    try { useAuth.getState().setUser(await authApi.update({ name, lang })); notify('Profile saved'); }
    catch (e) { notify((e as Error).message, 'warn'); }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Section title="Profile">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Email</span><input className="input bg-cream" value={isDemoUser(user) ? 'Demo account' : user?.email || ''} disabled /></label>
        </div>
        <button className="btn-primary mt-4" onClick={saveProfile}>Save profile</button>
      </Section>

      <Section title="Voice">
        <span className="mb-2 block text-sm font-medium">Language I speak</span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {LANGS.map((l) => (
            <button key={l.code} onClick={() => setLang(l.code)} className={clsx('rounded-xl border px-3 py-3 text-left transition', lang === l.code ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-line bg-white hover:bg-zinc-50')}>
              <div className="font-semibold">{l.native}</div><div className={clsx('text-xs', lang === l.code ? 'text-white/70' : 'text-muted')}>{l.label}</div>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Mixing languages is fine — e.g. Telugu with English words. Room and material names are understood in all five.</p>
        <div className="mt-5"><Switch checked={!muted} onChange={toggleMute} label="Spoken replies" description="GharTrack reads back entries and answers aloud" /></div>
        <div className="mt-3 flex items-start gap-3 rounded-xl border border-line px-4 py-3 text-sm">
          <span className={natural ? 'mt-1.5 size-2 shrink-0 rounded-full bg-ok' : 'mt-1.5 size-2 shrink-0 rounded-full bg-zinc-300'} />
          <span><span className="font-medium">{natural ? 'Natural voice · Cartesia Sonic' : 'Browser voice'}</span>
            <span className="block text-[13px] text-muted">{natural ? 'Replies use native voices: Sana (Hindi/English), Ramya (Telugu), Anitha (Tamil), Chaitra (Kannada).' : 'Set CARTESIA_API_KEY on the server to enable natural, human-like voices.'}</span></span>
        </div>
        <div className="mt-3 rounded-xl border border-line px-4 py-3 text-sm">
          <span className="font-medium">Microphone support: </span>
          {voice.supported ? <span className="text-brand-700">voice input available in this browser ✓</span> : <span className="text-saffron-600">not available here — use Chrome or Edge for voice. Typing works everywhere.</span>}
        </div>
      </Section>

      <Section title="Install the app">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><Smartphone /></div>
          <p className="flex-1 text-sm text-muted">Add GharTrack to your phone’s home screen. It opens full-screen like an app and loads even on a weak site connection.</p>
          {installed ? <span className="text-sm font-semibold text-brand-700">Installed ✓</span>
            : prompt ? <button className="btn-accent" onClick={installApp}><Download size={17} /> Install</button>
              : <span className="text-xs text-muted">Use your browser menu → “Install app” / “Add to Home screen”.</span>}
        </div>
      </Section>

      <Section title="Data storage">
        <div className="flex items-start gap-3 rounded-xl border border-line px-4 py-3.5 text-sm">
          <span className={mode === 'server' ? 'mt-1.5 size-2 shrink-0 rounded-full bg-ok' : 'mt-1.5 size-2 shrink-0 rounded-full bg-saffron-500'} />
          {mode === 'server'
            ? <span><span className="font-medium">GharTrack server</span><span className="block text-[13px] text-muted">Your homes and records are stored in the GharTrack database and available on any device you sign in from.</span></span>
            : <span><span className="font-medium">This browser</span><span className="block text-[13px] text-muted">Live demo mode: everything is saved privately in this browser. Run the full stack with <code className="font-mono">docker compose up</code> for shared server storage.</span></span>}
        </div>
      </Section>

      <Section title="Account">
        <button className="btn-ghost text-red-700" onClick={() => { signOut(); nav('/login'); }}><LogOut size={17} /> Sign out</button>
      </Section>
    </div>
  );
}
