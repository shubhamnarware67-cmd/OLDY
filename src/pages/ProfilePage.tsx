import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User, Package, Heart, Star, KeyRound, LogOut,
  Loader2, BadgeCheck, MapPin, Calendar, Mail, Pencil, Eye, EyeOff, AlertCircle, CheckCircle2, ReceiptIndianRupee,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n-provider';
import { timeAgo } from '@/lib/format';
import { ListingGrid } from '@/components/ListingGrid';
import { EmptyState } from '@/components/ListingGrid';
import type { Listing, Review } from '@/lib/types';

type Tab = 'overview' | 'listings' | 'purchases' | 'favorites' | 'reviews' | 'edit' | 'security';

interface PurchaseRow {
  id: string;
  product: string;
  amount: number;
  discount: number;
  status: string;
  provider: string;
  paid_at: string | null;
  created_at: string;
  listing: { id: string; title: string } | null;
}

const PROFILE_COLUMNS = 'id, name, avatar_url, city, state, username, bio, verified, created_at';

export function ProfilePage({ initialTab }: { initialTab?: Tab }) {
  const { session, profile, signOut, refreshProfile } = useAuth();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>(initialTab ?? 'overview');
  useEffect(() => { if (initialTab) setTab(initialTab); }, [initialTab]);
  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [favorites, setFavorites] = useState<Listing[]>([]);
  const [reviewsAboutMe, setReviewsAboutMe] = useState<(Review & { reviewer?: { name: string } | null })[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRow[]>([]);
  const [stats, setStats] = useState({ active: 0, sold: 0, views: 0, favReceived: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // edit form
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [phone, setPhone] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState('');
  const [editSaved, setEditSaved] = useState(false);

  // security form
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [secBusy, setSecBusy] = useState(false);
  const [secError, setSecError] = useState('');
  const [secSaved, setSecSaved] = useState(false);

  useEffect(() => {
    if (!session) { setLoading(false); return; }
    (async () => {
      setError('');
      const uid = session.user.id;
      const [listRes, statsRes] = await Promise.all([
        supabase.from('listings').select('*, category:categories(id,name,slug,name_hi)')
          .eq('user_id', uid).order('created_at', { ascending: false }),
        supabase.rpc('get_profile_stats', { p_user: uid }),
      ]);
      if (listRes.error || statsRes.error) {
        setError(t('common.error'));
        setLoading(false);
        return;
      }
      const rows = (listRes.data as Listing[]) ?? [];
      setMyListings(rows);
      const s = (statsRes.data as any) ?? {};
      setStats({
        active: s.active ?? 0,
        sold: s.sold ?? 0,
        views: s.views ?? 0,
        favReceived: s.fav_received ?? 0,
      });
      setLoading(false);
    })();
  }, [session, t]);

  useEffect(() => {
    if (tab !== 'favorites' || !session) return;
    (async () => {
      const { data } = await supabase.from('favorites')
        .select('listing:listings(*, category:categories(id,name,slug,name_hi))')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false });
      setFavorites(((data as any) ?? []).map((r: any) => r.listing).filter(Boolean));
    })();
  }, [tab, session]);

  useEffect(() => {
    if (tab !== 'reviews' || !session) return;
    (async () => {
      const { data } = await supabase.from('reviews')
        .select('*, reviewer:profiles!reviews_reviewer_id_fkey(name)')
        .eq('seller_id', session.user.id)
        .order('created_at', { ascending: false });
      setReviewsAboutMe((data as any) ?? []);
    })();
  }, [tab, session]);

  useEffect(() => {
    if (tab !== 'purchases' || !session) return;
    (async () => {
      const { data } = await supabase.from('orders')
        .select('id, product, amount, discount, status, provider, paid_at, created_at, listing:listings(id, title)')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false });
      setPurchases((data as unknown as PurchaseRow[]) ?? []);
    })();
  }, [tab, session]);

  useEffect(() => {
    if (!profile) return;
    setName(profile.name ?? '');
    setUsername((profile as any).username ?? '');
    setBio((profile as any).bio ?? '');
    setCity(profile.city ?? '');
    setState(profile.state ?? '');
  }, [profile]);

  const avgRating = reviewsAboutMe.length
    ? reviewsAboutMe.reduce((s, r) => s + r.rating, 0) / reviewsAboutMe.length
    : 0;

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!session) return;
    setEditBusy(true);
    setEditError('');
    setEditSaved(false);
    const uname = username.trim() ? username.trim().toLowerCase() : null;
    const { error: err } = await supabase.from('profiles').update({
      name: name.trim(), username: uname, bio: bio.trim(), city: city.trim(), state: state.trim(), phone: phone.trim() || null,
    }).eq('id', session.user.id);
    if (err) {
      setEditError(err.code === '23505' ? t('profile.usernameTaken') : t('common.error'));
      setEditBusy(false);
      return;
    }
    await refreshProfile();
    setEditSaved(true);
    setEditBusy(false);
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setSecError('');
    setSecSaved(false);
    if (newPassword.length < 8) { setSecError(t('reset.tooShort')); return; }
    if (newPassword !== confirmPassword) { setSecError(t('reset.mismatch')); return; }
    setSecBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password: newPassword });
    if (err) { setSecError(t('common.error')); setSecBusy(false); return; }
    setSecSaved(true);
    setNewPassword('');
    setConfirmPassword('');
    setSecBusy(false);
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-16">
        <EmptyState
          title={t('profile.loginFirst')}
          subtitle={t('profile.loginFirstSub')}
          action={<Link to="/login" className="btn-primary">{t('nav.login')}</Link>}
        />
      </div>
    );
  }

  const email = session.user.email ?? '';

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: t('profile.tabOverview'), icon: <User className="h-4 w-4" /> },
    { id: 'listings', label: t('profile.tabListings'), icon: <Package className="h-4 w-4" /> },
    { id: 'purchases', label: t('profile.tabPurchases'), icon: <ReceiptIndianRupee className="h-4 w-4" /> },
    { id: 'favorites', label: t('profile.tabFavorites'), icon: <Heart className="h-4 w-4" /> },
    { id: 'reviews', label: t('profile.tabReviews'), icon: <Star className="h-4 w-4" /> },
    { id: 'edit', label: t('profile.tabEdit'), icon: <Pencil className="h-4 w-4" /> },
    { id: 'security', label: t('profile.tabSecurity'), icon: <KeyRound className="h-4 w-4" /> },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6">
      {/* header card */}
      <div className="card p-6 bg-gradient-to-r from-primary-600 to-primary-700 text-white border-0">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="h-16 w-16 rounded-full bg-white/20 backdrop-blur flex items-center justify-center font-display font-bold text-2xl shrink-0">
            {(profile?.name ?? 'U')[0]?.toUpperCase() ?? 'U'}
          </div>
          <div className="flex-1 min-w-[180px]">
            <h1 className="font-display font-bold text-2xl flex items-center gap-2">
              {profile?.name || 'OLDY user'}
              {profile?.verified && <BadgeCheck className="h-5 w-5 text-white" />}
            </h1>
            <p className="text-sm text-white/80 inline-flex items-center gap-1.5 mt-0.5">
              <Mail className="h-3.5 w-3.5" /> {email}
            </p>
            <p className="text-xs text-white/70 inline-flex items-center gap-1.5 mt-0.5">
              <MapPin className="h-3 w-3" />
              {profile?.city ? `${profile.city}, ${profile.state ?? ''}` : 'India'}
              <span className="mx-1">·</span>
              <Calendar className="h-3 w-3" /> {profile?.created_at ? timeAgo(profile.created_at) : ''}
            </p>
          </div>
          <div className="grid grid-cols-4 gap-4 text-center w-full sm:w-auto">
            <Stat label={t('profile.statActive')} value={stats.active} />
            <Stat label={t('profile.statSold')} value={stats.sold} />
            <Stat label={t('profile.statViews')} value={stats.views} />
            <Stat label={t('profile.statRating')} value={avgRating ? avgRating.toFixed(1) : '—'} />
          </div>
        </div>
      </div>

      <div className="mt-6 grid lg:grid-cols-[220px_1fr] gap-6">
        {/* sidebar */}
        <nav className="card p-2 h-fit flex lg:flex-col gap-1 overflow-x-auto scrollbar-hide">
          {tabs.map((tb) => (
            <button key={tb.id} onClick={() => setTab(tb.id)}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${
                tab === tb.id ? 'bg-primary-600 text-white' : 'text-ink-700 hover:bg-ink-100'
              }`}>
              {tb.icon} {tb.label}
            </button>
          ))}
          <button onClick={() => { signOut().then(() => navigate('/')); }}
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-error-600 hover:bg-error-50 whitespace-nowrap">
            <LogOut className="h-4 w-4" /> {t('nav.logout')}
          </button>
        </nav>

        {/* content */}
        <div className="min-w-0">
          {error && <div className="card p-6 text-sm text-error-600">{error}</div>}
          {loading ? (
            <div className="card p-6 space-y-3">
              <div className="skeleton h-6 w-1/3" /><div className="skeleton h-24 w-full" /><div className="skeleton h-24 w-full" />
            </div>
          ) : tab === 'overview' ? (
            <div className="space-y-4">
              <div className="card p-6">
                <h2 className="font-display font-bold text-lg text-ink-900">{t('profile.aboutTitle')}</h2>
                <p className="mt-2 text-sm text-ink-600 leading-relaxed">
                  {(profile as any)?.bio || t('profile.noBio')}
                </p>
              </div>
              <div className="card p-6">
                <h2 className="font-display font-bold text-lg text-ink-900">{t('profile.activityTitle')}</h2>
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <MiniStat label={t('profile.statActive')} value={stats.active} />
                  <MiniStat label={t('profile.statSold')} value={stats.sold} />
                  <MiniStat label={t('profile.statViews')} value={stats.views} />
                  <MiniStat label={t('profile.statFavReceived')} value={stats.favReceived} />
                </div>
              </div>
              <div className="card p-6">
                <h2 className="font-display font-bold text-lg text-ink-900">{t('profile.recentListings')}</h2>
                {myListings.length === 0 ? (
                  <p className="mt-2 text-sm text-ink-400">{t('dash.empty')}</p>
                ) : (
                  <div className="mt-4"><ListingGrid listings={myListings.slice(0, 4)} /></div>
                )}
              </div>
            </div>
          ) : tab === 'listings' ? (
            myListings.length === 0 ? (
              <EmptyState title={t('dash.empty')} action={<Link to="/sell" className="btn-primary">{t('dash.postFirst')}</Link>} />
            ) : (
              <ListingGrid listings={myListings} />
            )
          ) : tab === 'purchases' ? (
            purchases.length === 0 ? (
              <EmptyState title={t('profile.noPurchases')} action={<Link to="/boost" className="btn-primary">{t('checkout.title')}</Link>} />
            ) : (
              <div className="space-y-3">
                {purchases.map((p) => (
                  <div key={p.id} className="card p-4 flex items-center gap-4 flex-wrap">
                    <div className="h-10 w-10 rounded-xl bg-accent-50 text-accent-600 flex items-center justify-center shrink-0">
                      <ReceiptIndianRupee className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-[160px]">
                      <p className="text-sm font-semibold text-ink-900">
                        {t('checkout.plan')}: {p.product.replace('featured_', '')}
                      </p>
                      {p.listing && (
                        <Link to={`/listing/${p.listing.id}`} className="text-xs text-ink-500 hover:text-primary-600 hover:underline truncate block">
                          {p.listing.title}
                        </Link>
                      )}
                      <p className="text-[11px] text-ink-400 mt-0.5">
                        {p.paid_at ? timeAgo(p.paid_at) : timeAgo(p.created_at)} · {p.provider === 'simulated' ? t('profile.testOrder') : p.provider}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-display font-bold text-ink-900">{formatINRFull(p.amount - p.discount)}</p>
                      {p.discount > 0 && <p className="text-[11px] text-success-600">− {formatINRFull(p.discount)}</p>}
                      <span className={`chip text-[10px] ${p.status === 'paid' ? 'bg-success-50 text-success-600' : p.status === 'pending' ? 'bg-warning-50 text-warning-600' : 'bg-ink-100 text-ink-500'}`}>
                        {p.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : tab === 'favorites' ? (
            favorites.length === 0 ? (
              <EmptyState title={t('fav.empty')} action={<Link to="/browse" className="btn-primary">{t('nav.browse')}</Link>} />
            ) : (
              <ListingGrid listings={favorites} />
            )
          ) : tab === 'reviews' ? (
            reviewsAboutMe.length === 0 ? (
              <EmptyState title={t('listing.noReviews')} />
            ) : (
              <div className="space-y-3">
                {reviewsAboutMe.map((r) => (
                  <div key={r.id} className="card p-4">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-semibold text-ink-900">{r.reviewer?.name ?? 'User'}</span>
                      <span className="text-accent-500">{'★'.repeat(r.rating)}</span>
                      <span className="text-xs text-ink-400 ml-auto">{timeAgo(r.created_at)}</span>
                    </div>
                    {r.body && <p className="mt-1.5 text-sm text-ink-600">{r.body}</p>}
                  </div>
                ))}
              </div>
            )
          ) : tab === 'edit' ? (
            <form onSubmit={saveProfile} className="card p-6 space-y-4 max-w-xl">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-display font-bold text-2xl">
                  {(name || 'U')[0].toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-semibold text-ink-900">{t('profile.photoTitle')}</p>
                  <p className="text-xs text-ink-400">{t('profile.photoHint')}</p>
                </div>
              </div>
              <Field label={t('auth.name')}>
                <input value={name} onChange={(e) => setName(e.target.value)} className="input" required />
              </Field>
              <Field label={t('profile.username')}>
                <input value={username} onChange={(e) => setUsername(e.target.value)} className="input" placeholder="e.g. shubham_n" />
              </Field>
              <Field label={t('profile.bio')}>
                <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={3} className="input resize-y" placeholder={t('profile.bioPlaceholder')} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('auth.city')}>
                  <input value={city} onChange={(e) => setCity(e.target.value)} className="input" />
                </Field>
                <Field label={t('auth.state')}>
                  <input value={state} onChange={(e) => setState(e.target.value)} className="input" />
                </Field>
              </div>
              <Field label={t('profile.phone')} hint={t('profile.phoneHint')}>
                <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="input" placeholder="+91 98765 43210" />
              </Field>
              {editError && <Note tone="error" text={editError} />}
              {editSaved && <Note tone="success" text={t('profile.saved')} />}
              <button type="submit" disabled={editBusy} className="btn-primary w-full py-3">
                {editBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : t('common.save')}
              </button>
            </form>
          ) : (
            <div className="space-y-4 max-w-xl">
              <form onSubmit={changePassword} className="card p-6 space-y-4">
                <h2 className="font-display font-bold text-lg text-ink-900">{t('profile.changePassword')}</h2>
                <Field label={t('reset.newPassword')}>
                  <div className="relative">
                    <input type={showPassword ? 'text' : 'password'} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="input pr-10" required />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400" aria-label="Toggle visibility">
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </Field>
                <Field label={t('reset.confirmPassword')}>
                  <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="input" required />
                </Field>
                {secError && <Note tone="error" text={secError} />}
                {secSaved && <Note tone="success" text={t('profile.passwordChanged')} />}
                <button type="submit" disabled={secBusy} className="btn-primary w-full py-3">
                  {secBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : t('profile.changePasswordBtn')}
                </button>
              </form>
              <div className="card p-6">
                <h2 className="font-display font-bold text-lg text-ink-900">{t('profile.sessionsTitle')}</h2>
                <p className="mt-1 text-sm text-ink-500">{t('profile.sessionsHint')}</p>
                <button
                  onClick={() => supabase.auth.signOut({ scope: 'global' }).then(() => navigate('/'))}
                  className="btn-outline mt-4 text-error-600 border-error-500/30">
                  <LogOut className="h-4 w-4" /> {t('profile.signOutAll')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div>
      <p className="font-display font-bold text-xl">{value}</p>
      <p className="text-[11px] text-white/70">{label}</p>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl bg-ink-50 p-3 text-center">
      <p className="font-display font-bold text-xl text-ink-900">{value}</p>
      <p className="text-xs text-ink-500 mt-0.5">{label}</p>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink-400 mt-1">{hint}</span>}
    </label>
  );
}

function Note({ tone, text }: { tone: 'error' | 'success'; text: string }) {
  return (
    <div className={`flex items-start gap-2 text-sm rounded-xl p-3 ${
      tone === 'error' ? 'text-error-600 bg-error-50' : 'text-success-600 bg-success-50'
    }`}>
      {tone === 'error' ? <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" /> : <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />}
      <span>{text}</span>
    </div>
  );
}
