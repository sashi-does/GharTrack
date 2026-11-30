import { LANGS, type LangCode } from '@ghartrack/core';
import { ArrowRight, Eye, EyeOff, Loader2, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { bootstrap } from '../../features/session';
import { authApi } from '../../lib/repository';
import { useApp } from '../../store/app';
import { useAuth } from '../../store/auth';

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const nav = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [lang, setLang] = useState<LangCode>(useApp.getState().lang);
  const [busy, setBusy] = useState<'form' | 'demo' | null>(null);
  const [error, setError] = useState('');
  const [showPw, setShowPw] = useState(false);

  const finish = async (session: Awaited<ReturnType<typeof authApi.login>>) => {
    useAuth.getState().setSession(session.token, session.user);
    useApp.getState().setLang(session.user.lang);
    await bootstrap();
    nav('/app', { replace: true });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setBusy('form');
    try { await finish(mode === 'login' ? await authApi.login(email, password) : await authApi.signup(name, email, password, lang)); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(null); }
  };

  const demo = async () => {
    setError(''); setBusy('demo');
    try { await finish(await authApi.demo()); } catch (err) { setError((err as Error).message); } finally { setBusy(null); }
  };

  return (
    <div>
      <h2 className="display text-4xl text-zinc-950">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
      <p className="mt-1 text-sm text-muted">{mode === 'login' ? 'Sign in to continue building your home.' : 'Start planning your home by voice — it takes a minute.'}</p>

      <form onSubmit={submit} className="mt-7 space-y-4">
        {mode === 'signup' && (
          <Field label="Full name"><input className="input" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Lakshmi Reddy" /></Field>
        )}
        <Field label="Email"><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></Field>
        <Field label="Password">
          <div className="field-group pr-1">
            <input className="w-full rounded-xl bg-transparent px-3.5 py-2.5 text-[15px] outline-none placeholder:text-zinc-400" type={showPw ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'signup' ? 6 : 1} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'} />
            <button type="button" onClick={() => setShowPw(!showPw)} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-zinc-100 hover:text-ink" aria-label={showPw ? 'Hide password' : 'Show password'}>{showPw ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          </div>
        </Field>
        {mode === 'signup' && (
          <Field label="Preferred language">
            <div className="grid grid-cols-5 gap-1.5">
              {LANGS.map((l) => (
                <button type="button" key={l.code} onClick={() => setLang(l.code)}
                  className={`rounded-full border py-2 text-sm ${lang === l.code ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-line bg-white hover:bg-zinc-50'}`}>{l.native}</button>
              ))}
            </div>
          </Field>
        )}
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button className="btn-primary w-full py-3" disabled={!!busy}>
          {busy === 'form' ? <Loader2 className="animate-spin" size={18} /> : null}
          {mode === 'login' ? 'Sign in' : 'Create account'} <ArrowRight size={18} />
        </button>
      </form>

      <div className="my-6 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-black/10" />or<span className="h-px flex-1 bg-black/10" /></div>
      <button onClick={demo} disabled={!!busy} className="btn-ghost w-full py-3">
        {busy === 'demo' ? <Loader2 className="animate-spin" size={18} /> : <Sparkles size={16} className="text-saffron-500" />}
        Try the demo account
      </button>
      <p className="mt-2.5 text-center text-xs text-muted">Opens a sample home that is 4 months into construction.</p>

      <p className="mt-8 text-center text-sm text-muted">
        {mode === 'login' ? <>New to GharTrack? <Link to="/signup" className="font-semibold text-brand-700">Create an account</Link></> : <>Already have an account? <Link to="/login" className="font-semibold text-brand-700">Sign in</Link></>}
      </p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1.5 block text-[13px] font-medium text-ink">{label}</span>{children}</label>;
}
