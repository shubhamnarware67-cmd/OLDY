import { useEffect, useMemo, useState } from 'react';
import { Search, Ban, CheckCircle2, BadgeCheck, ShieldOff, ShieldCheck, Users, X, MapPin, Phone, Calendar, Eye, Trash2, Filter } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import type { Profile, Listing, Review } from '@/lib/types';
import { useI18n } from '@/lib/i18n-provider';
import { timeAgo } from '@/lib/format';

type StatusFilter = 'all' | 'active' | 'verified' | 'banned';
const STATUS_FILTERS: StatusFilter[] = ['all', 'active', 'verified', 'banned'];

interface AdminUserRow extends Profile {
  listings?: { id: string }[] | null;
}

interface UserDetail extends Profile {
  listings: Listing[];
  reviews: (Review & { reviewer?: { name: string } | null })[];
}

export function AdminUsersPage() {
  const { t } = useI18n();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [active, setActive] = useState<UserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [banModal, setBanModal] = useState<Profile | null>(null);
  const [banReason, setBanReason] = useState('');
  const [banBusy, setBanBusy] = useState(false);

  async function load() {
    setLoading(true);
    const { data, error } = await supabase.rpc('admin_list_users', { p_query: q || null });
    if (!error) setUsers((data as unknown as AdminUserRow[]) ?? []);
    setLoading(false);
  }

  useEffect(() => { load(); }, [q]);

  const filtered = useMemo(() => {
    if (filter === 'all') return users;
    if (filter === 'banned') return users.filter((u) => u.is_banned);
    if (filter === 'verified') return users.filter((u) => u.verified && !u.is_banned);
    return users.filter((u) => !u.is_banned);
  }, [users, filter]);

  const stats = useMemo(() => ({
    total: users.length,
    active: users.filter((u) => !u.is_banned).length,
    verified: users.filter((u) => u.verified).length,
    banned: users.filter((u) => u.is_banned).length,
  }), [users]);

  async function openDetail(u: Profile) {
    setDetailLoading(true);
    const [listRes, revRes] = await Promise.all([
      supabase.from('listings').select('*').eq('user_id', u.id).order('created_at', { ascending: false }).limit(10),
      supabase.from('reviews')
        .select('*, reviewer:profiles!reviews_reviewer_id_fkey(name)')
        .eq('seller_id', u.id).order('created_at', { ascending: false }).limit(10),
    ]);
    setActive({
      ...u,
      listings: (listRes.data as Listing[]) ?? [],
      reviews: (revRes.data as UserDetail['reviews']) ?? [],
    });
    setDetailLoading(false);
  }

  async function confirmBan() {
    if (!banModal) return;
    setBanBusy(true);
    const { error: rpcError } = await supabase.rpc('admin_set_user_ban', {
      p_user: banModal.id,
      p_banned: !banModal.is_banned,
      p_reason: banReason || 'Banned by admin',
    });
    if (rpcError) {
      setBanBusy(false);
      setBanModal(null);
      setBanReason('');
      return;
    }
    const next = { is_banned: !banModal.is_banned, banned_at: banModal.is_banned ? null : new Date().toISOString(), banned_reason: banModal.is_banned ? null : (banReason || 'Banned by admin') };
    setUsers((prev) => prev.map((x) => x.id === banModal.id ? { ...x, ...next } : x));
    if (active?.id === banModal.id) setActive({ ...active, ...next });
    setBanBusy(false);
    setBanModal(null);
    setBanReason('');
  }

  async function toggleVerify(u: Profile) {
    setBusy(u.id);
    const { error: rpcError } = await supabase.rpc('admin_set_user_verification', {
      p_user: u.id,
      p_verified: !u.verified,
    });
    if (rpcError) { setBusy(null); return; }
    setUsers((prev) => prev.map((x) => x.id === u.id ? { ...x, verified: !u.verified } : x));
    if (active?.id === u.id) setActive({ ...active, verified: !u.verified });
    setBusy(null);
  }

  function openBanModal(u: Profile) {
    setBanReason(u.is_banned ? (u.banned_reason ?? '') : '');
    setBanModal(u);
  }

  const avgRating = active && active.reviews.length
    ? active.reviews.reduce((s, r) => s + r.rating, 0) / active.reviews.length
    : 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
        <div>
          <h2 className="font-display font-bold text-2xl text-ink-900 inline-flex items-center gap-2">
            <Users className="h-5 w-5 text-primary-500" /> {t('admin.users')}
          </h2>
          <p className="text-sm text-ink-500 mt-0.5">{stats.total} users · {stats.verified} verified · {stats.banned} banned</p>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
        <KPI label="Total" value={stats.total} />
        <KPI label="Active" value={stats.active} color="text-success-600" />
        <KPI label="Verified" value={stats.verified} color="text-primary-600" />
        <KPI label={t('admin.banned')} value={stats.banned} color="text-error-600" />
      </div>

      {/* Search + filter */}
      <div className="card p-3 mb-4 flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, phone, city..." className="input pl-9 py-2 text-sm" />
        </div>
        <div className="inline-flex items-center gap-1">
          <Filter className="h-4 w-4 text-ink-400" />
          {STATUS_FILTERS.map((f) => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${filter === f ? 'bg-primary-600 text-white' : 'bg-ink-100 text-ink-600 hover:bg-ink-200'}`}>
              {f}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="card p-6 text-sm text-ink-400">{t('common.loading')}</div>
      ) : filtered.length === 0 ? (
        <div className="card p-6 text-sm text-ink-500">No users match your search.</div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-ink-50 text-ink-500 text-xs uppercase">
                <tr>
                  <th className="text-left p-3 font-semibold">User</th>
                  <th className="text-left p-3 font-semibold">Location</th>
                  <th className="text-left p-3 font-semibold">Listings</th>
                  <th className="text-left p-3 font-semibold">Joined</th>
                  <th className="text-left p-3 font-semibold">Status</th>
                  <th className="text-right p-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => (
                  <tr key={u.id} className="border-t border-ink-100 hover:bg-ink-50/50">
                    <td className="p-3">
                      <button onClick={() => openDetail(u)} className="flex items-center gap-2 text-left hover:text-primary-700 transition-colors">
                        <div className="h-9 w-9 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-sm font-bold shrink-0">
                          {u.name?.[0]?.toUpperCase() ?? 'U'}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-ink-900 flex items-center gap-1 truncate">
                            {u.name || 'User'}
                            {u.verified && <BadgeCheck className="h-4 w-4 text-primary-600 shrink-0" />}
                          </p>
                          <p className="text-xs text-ink-400 truncate">{u.phone ?? 'no phone'}</p>
                        </div>
                      </button>
                    </td>
                    <td className="p-3 text-ink-700">{u.city ? `${u.city}, ${u.state ?? ''}` : '—'}</td>
                    <td className="p-3 text-ink-600">{u.listings?.length ?? 0}</td>
                    <td className="p-3 text-ink-500 text-xs">{timeAgo(u.created_at)}</td>
                    <td className="p-3">
                      {u.is_banned ? (
                        <span className="chip bg-error-50 text-error-600">{t('admin.banned')}</span>
                      ) : u.verified ? (
                        <span className="chip bg-primary-50 text-primary-700">Verified</span>
                      ) : (
                        <span className="chip bg-ink-100 text-ink-600">Active</span>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openDetail(u)} title="View profile" className="h-8 w-8 rounded-lg bg-ink-100 text-ink-600 hover:bg-primary-50 hover:text-primary-700 flex items-center justify-center">
                          <Eye className="h-4 w-4" />
                        </button>
                        <button onClick={() => toggleVerify(u)} disabled={busy === u.id} title={u.verified ? t('admin.unverify') : t('admin.verify')} className={`h-8 w-8 rounded-lg flex items-center justify-center disabled:opacity-50 ${u.verified ? 'bg-primary-600 text-white' : 'bg-primary-50 text-primary-600 hover:bg-primary-600 hover:text-white'}`}>
                          {u.verified ? <ShieldOff className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                        </button>
                        <button onClick={() => openBanModal(u)} disabled={busy === u.id} title={u.is_banned ? t('admin.unban') : t('admin.ban')} className={`h-8 w-8 rounded-lg flex items-center justify-center disabled:opacity-50 ${u.is_banned ? 'bg-success-500 text-white' : 'bg-error-50 text-error-600 hover:bg-error-500 hover:text-white'}`}>
                          {u.is_banned ? <CheckCircle2 className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* User detail drawer */}
      {active && (
        <div className="fixed inset-0 z-50 flex items-stretch justify-end bg-ink-900/50 backdrop-blur-sm animate-fade-in" onClick={() => setActive(null)}>
          <div className="card rounded-l-2xl rounded-r-none w-full max-w-md h-full overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            {detailLoading ? (
              <div className="p-10 text-center text-sm text-ink-400">{t('common.loading')}</div>
            ) : (
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-display font-bold text-lg text-ink-900">{t('admin.users')}</h3>
                  <button onClick={() => setActive(null)} className="btn-ghost p-1.5"><X className="h-4 w-4" /></button>
                </div>

                {/* profile header */}
                <div className="flex items-center gap-3">
                  <div className="h-16 w-16 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-display font-bold text-2xl">
                    {active.name?.[0]?.toUpperCase() ?? 'U'}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-ink-900 flex items-center gap-1.5 truncate">
                      {active.name || 'User'}
                      {active.verified && <BadgeCheck className="h-4 w-4 text-primary-600 shrink-0" />}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      {active.is_banned
                        ? <span className="chip bg-error-50 text-error-600">{t('admin.banned')}</span>
                        : <span className="chip bg-success-50 text-success-600">Active</span>}
                      {active.verified && <span className="chip bg-primary-50 text-primary-700">Verified</span>}
                    </div>
                  </div>
                </div>

                {/* contact info */}
                <div className="mt-5 space-y-2.5 text-sm">
                  <Row icon={<MapPin className="h-4 w-4" />} label="Location" value={active.city ? `${active.city}, ${active.state ?? ''}` : '—'} />
                  <Row icon={<Phone className="h-4 w-4" />} label="Phone" value={active.phone ?? '—'} />
                  <Row icon={<Calendar className="h-4 w-4" />} label="Joined" value={timeAgo(active.created_at)} />
                </div>

                {active.is_banned && active.banned_reason && (
                  <div className="mt-4 rounded-xl bg-error-50 border border-error-500/20 p-3 text-sm">
                    <p className="font-semibold text-error-600">Ban reason</p>
                    <p className="mt-1 text-ink-700">{active.banned_reason}</p>
                    {active.banned_at && <p className="mt-1 text-xs text-ink-400">{timeAgo(active.banned_at)}</p>}
                  </div>
                )}

                {/* actions */}
                <div className="mt-5 flex gap-2">
                  <button onClick={() => toggleVerify(active)} disabled={busy === active.id}
                    className={`btn flex-1 justify-center ${active.verified ? 'btn-outline' : 'btn-primary'}`}>
                    <ShieldCheck className="h-4 w-4" />
                    {active.verified ? t('admin.unverify') : t('admin.verify')}
                  </button>
                  <button onClick={() => openBanModal(active)} disabled={busy === active.id}
                    className={`btn flex-1 justify-center ${active.is_banned ? 'btn-outline text-success-600 border-success-500/30' : 'btn-outline text-error-600 border-error-500/30'}`}>
                    {active.is_banned ? <CheckCircle2 className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
                    {active.is_banned ? t('admin.unban') : t('admin.ban')}
                  </button>
                </div>

                {/* listings */}
                <div className="mt-6">
                  <h4 className="font-semibold text-ink-900 mb-2 text-sm">Listings ({active.listings.length})</h4>
                  {active.listings.length === 0 ? (
                    <p className="text-sm text-ink-400">No listings.</p>
                  ) : (
                    <div className="space-y-2">
                      {active.listings.map((l) => (
                        <Link key={l.id} to={`/listing/${l.id}`} onClick={() => setActive(null)}
                          className="flex items-center gap-2 py-2 border-b border-ink-100 last:border-0 hover:text-primary-700">
                          {l.image_urls?.[0] ? <img src={l.image_urls[0]} alt="" className="h-9 w-12 rounded object-cover" /> : <div className="h-9 w-12 rounded bg-ink-100" />}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-ink-900 truncate">{l.title}</p>
                            <p className="text-xs text-ink-400">₹{l.price.toLocaleString('en-IN')} · {timeAgo(l.created_at)}</p>
                          </div>
                          <span className={`chip text-[10px] ${l.status === 'active' ? 'bg-success-50 text-success-600' : 'bg-ink-100 text-ink-600'}`}>{l.status}</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                {/* reviews */}
                <div className="mt-6">
                  <h4 className="font-semibold text-ink-900 mb-2 text-sm">
                    Reviews ({active.reviews.length}{active.reviews.length > 0 ? ` · ${avgRating.toFixed(1)}★` : ''})
                  </h4>
                  {active.reviews.length === 0 ? (
                    <p className="text-sm text-ink-400">No reviews.</p>
                  ) : (
                    <div className="space-y-2">
                      {active.reviews.slice(0, 5).map((r) => (
                        <div key={r.id} className="border-b border-ink-100 pb-2 last:border-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-medium text-ink-800">{r.reviewer?.name ?? 'User'}</span>
                            <span className="text-accent-500">{'★'.repeat(r.rating)}</span>
                            <span className="text-ink-400 ml-auto">{timeAgo(r.created_at)}</span>
                          </div>
                          {r.body && <p className="mt-1 text-sm text-ink-700">{r.body}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Ban/unban modal */}
      {banModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-ink-900/50 backdrop-blur-sm animate-fade-in" onClick={() => setBanModal(null)}>
          <div className="card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-lg text-ink-900 inline-flex items-center gap-2">
                <Ban className="h-5 w-5 text-error-500" />
                {banModal.is_banned ? t('admin.unban') : t('admin.ban')} — {banModal.name || 'User'}
              </h3>
              <button onClick={() => setBanModal(null)} className="btn-ghost p-1.5"><X className="h-4 w-4" /></button>
            </div>
            {banModal.is_banned ? (
              <>
                <p className="text-sm text-ink-600">This will restore the user's account. They will be able to post listings and message sellers again.</p>
                {banModal.banned_reason && (
                  <div className="mt-3 rounded-xl bg-ink-50 p-3 text-sm">
                    <p className="text-xs text-ink-500 font-semibold uppercase mb-1">Original ban reason</p>
                    <p className="text-ink-700">{banModal.banned_reason}</p>
                  </div>
                )}
              </>
            ) : (
              <div>
                <p className="text-sm text-ink-600">The user will no longer be able to post listings, send messages, or make offers. Their existing listings stay live.</p>
                <div className="mt-3">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">Ban reason (optional)</label>
                  <textarea value={banReason} onChange={(e) => setBanReason(e.target.value)} rows={2} placeholder="e.g. Fraudulent listings, scam reports..." className="input resize-y" />
                </div>
              </div>
            )}
            <div className="mt-5 flex gap-2">
              <button onClick={() => setBanModal(null)} className="btn-outline flex-1 justify-center">{t('common.cancel')}</button>
              <button onClick={confirmBan} disabled={banBusy} className={`btn flex-1 justify-center ${banModal.is_banned ? 'btn-primary' : 'bg-error-500 text-white hover:bg-error-600'}`}>
                {banBusy ? '...' : banModal.is_banned ? <><CheckCircle2 className="h-4 w-4" /> {t('admin.unban')}</> : <><Ban className="h-4 w-4" /> {t('admin.ban')}</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function KPI({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-ink-500 font-medium">{label}</p>
      <p className={`mt-1 font-display font-extrabold text-2xl ${color ?? 'text-ink-900'}`}>{value}</p>
    </div>
  );
}

function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="text-ink-400 shrink-0">{icon}</span>
      <span className="text-xs text-ink-500 font-medium w-16">{label}</span>
      <span className="text-ink-800 font-medium truncate">{value}</span>
    </div>
  );
}
