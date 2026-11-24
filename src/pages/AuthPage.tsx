import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Mail, Lock, User as UserIcon, MapPin, Loader2, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n-provider';
import { Logo } from '@/components/Logo';

export function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const isSignup = mode === 'signup';
  const from = (location.state as any)?.from ?? '/';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (isSignup) {
        const { data, error: err } = await supabase.auth.signUp({
          email, password, options: { data: { name } },
        });
        if (err) throw err;
        if (data.user) {
          await supabase.from('profiles').upsert({ id: data.user.id, name, city, state });
        }
        navigate(from);
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
        navigate(from);
      }
    } catch (err: any) {
      setError(err?.message ?? 'Authentication failed');
    } finally {
      setBusy(false);
    }
  }

  async function demoLogin() {
    setError('');
    setBusy(true);
    try {
      const { error: err } = await supabase.auth.signInWithPassword({
        email: 'demo.seller@oldy.in', password: 'demo1234',
      });
      if (err) throw err;
      navigate('/');
    } catch (err: any) {
      setError(err?.message ?? 'Demo login failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-10 bg-gradient-to-b from-ink-50 to-white">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <Link to="/"><Logo className="h-10 w-10 mx-auto" showWordmark={false} /></Link>
          <h1 className="mt-4 font-display font-bold text-2xl text-ink-900">
            {isSignup ? t('auth.signupTitle') : t('auth.loginTitle')}
          </h1>
          <p className="mt-1 text-sm text-ink-500">{isSignup ? t('auth.signupSubtitle') : t('auth.loginSubtitle')}</p>
        </div>

        <form onSubmit={handleSubmit} className="card p-6 space-y-4">
          {isSignup && (
            <Field label={t('auth.name')} icon={<UserIcon className="h-4 w-4" />}>
              <input required value={name} onChange={(e) => setName(e.target.value)} className="input pl-10" placeholder="Your name" />
            </Field>
          )}
          <Field label={t('auth.email')} icon={<Mail className="h-4 w-4" />}>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input pl-10" placeholder="you@example.com" />
          </Field>
          <Field label={t('auth.password')} icon={<Lock className="h-4 w-4" />}>
            <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="input pl-10" placeholder="••••••••" />
          </Field>
          {isSignup && (
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('auth.city')} icon={<MapPin className="h-4 w-4" />}>
                <input value={city} onChange={(e) => setCity(e.target.value)} className="input pl-10" placeholder="Mumbai" />
              </Field>
              <Field label={t('auth.state')}>
                <input value={state} onChange={(e) => setState(e.target.value)} className="input" placeholder="Maharashtra" />
              </Field>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 text-sm text-error-600 bg-error-50 rounded-xl p-3">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" /> <span>{error}</span>
            </div>
          )}

          <button type="submit" disabled={busy} className="btn-primary w-full py-3">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : (isSignup ? t('auth.signupBtn') : t('auth.loginBtn'))}
          </button>

          {!isSignup && (
            <button type="button" onClick={demoLogin} disabled={busy} className="btn-outline w-full py-2.5 text-sm">
              {t('auth.demo')}
            </button>
          )}
        </form>

        <p className="mt-5 text-center text-sm text-ink-600">
          {isSignup ? t('auth.hasAccount') : t('auth.noAccount')}{' '}
          <Link to={isSignup ? '/login' : '/signup'} className="font-semibold text-primary-600 hover:underline">
            {isSignup ? t('nav.login') : t('nav.signup')}
          </Link>
        </p>
        {!isSignup && (
          <p className="mt-2 text-center text-sm">
            <Link to="/reset-password" className="text-ink-500 hover:text-primary-600 hover:underline">{t('reset.title')}</Link>
          </p>
        )}
      </div>
    </div>
  );
}

function Field({ label, icon, children }: { label: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{label}</span>
      <div className="relative">
        {icon && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400">{icon}</span>}
        {children}
      </div>
    </label>
  );
}
