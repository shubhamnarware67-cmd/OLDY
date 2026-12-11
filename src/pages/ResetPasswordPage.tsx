import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, Loader2, AlertCircle, CheckCircle2, KeyRound } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n-provider';
import { Logo } from '@/components/Logo';

/**
 * Handles both:
 *  - /reset-password          → forgot password (send recovery email)
 *  - /reset-password?...      → arrived from the recovery email link (session restored
 *                               by the Supabase client detecting the URL hash), so the
 *                               user can set a new password directly.
 */
export function ResetPasswordPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'request' | 'update'>('request');
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // The Supabase JS client consumes the recovery token from the URL
    // (detectSessionInUrl) and fires PASSWORD_RECOVERY / SIGNED_IN.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setMode('update');
    });
    // Also check the current URL as a fallback in case the event fired before mount.
    const hash = window.location.hash || window.location.search;
    if (hash.includes('type=recovery') || hash.includes('reset_password')) setMode('update');
    // If already signed in (e.g. revisiting after completing recovery), allow update too.
    supabase.auth.getSession().then(({ data }) => {
      if (data.session && mode !== 'update') setMode('update');
      setChecking(false);
    });
    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (err) throw err;
      setSent(true);
    } catch {
      setError(t('reset.genericError'));
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (password.length < 8) { setError(t('reset.tooShort')); return; }
    if (password !== confirm) { setError(t('reset.mismatch')); return; }
    setBusy(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) throw err;
      navigate('/login', { replace: true });
    } catch {
      setError(t('reset.genericError'));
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
            {mode === 'request' ? t('reset.title') : t('reset.newTitle')}
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            {mode === 'request' ? t('reset.subtitle') : t('reset.newSubtitle')}
          </p>
        </div>

        {checking ? (
          <div className="card p-6 text-center text-sm text-ink-400">{t('common.loading')}</div>
        ) : mode === 'request' ? (
          sent ? (
            <div className="card p-6 text-center">
              <CheckCircle2 className="h-10 w-10 text-success-500 mx-auto" />
              <p className="mt-3 font-semibold text-ink-900">{t('reset.sentTitle')}</p>
              <p className="mt-1 text-sm text-ink-500">{t('reset.sentBody')}</p>
              <Link to="/login" className="btn-outline mt-5 w-full justify-center">{t('nav.login')}</Link>
            </div>
          ) : (
            <form onSubmit={handleRequest} className="card p-6 space-y-4">
              <Field label={t('auth.email')} icon={<Mail className="h-4 w-4" />}>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input pl-10" placeholder="you@example.com" />
              </Field>
              {error && <ErrorNote text={error} />}
              <button type="submit" disabled={busy} className="btn-primary w-full py-3">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t('reset.sendBtn')}
              </button>
            </form>
          )
        ) : (
          <form onSubmit={handleUpdate} className="card p-6 space-y-4">
            <Field label={t('reset.newPassword')} icon={<KeyRound className="h-4 w-4" />}>
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="input pl-10" placeholder="••••••••" />
            </Field>
            <Field label={t('reset.confirmPassword')} icon={<Lock className="h-4 w-4" />}>
              <input type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} className="input pl-10" placeholder="••••••••" />
            </Field>
            {error && <ErrorNote text={error} />}
            <button type="submit" disabled={busy} className="btn-primary w-full py-3">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t('reset.updateBtn')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function ErrorNote({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2 text-sm text-error-600 bg-error-50 rounded-xl p-3">
      <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" /> <span>{text}</span>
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
