import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, CheckCircle2, XCircle, Star, Trash2, StarOff, ExternalLink, Filter } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Listing, ModerationStatus } from '@/lib/types';
import { useI18n } from '@/lib/i18n-provider';
import { formatINR, timeAgo } from '@/lib/format';

interface AdminListing extends Listing {
  seller?: { name: string } | null;
  category?: { name: string } | null;
}

export function AdminListingsPage() {
  const { t } = useI18n();
  const [listings, setListings] = useState<AdminListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | ModerationStatus>('all');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    let query = supabase.from('listings')
      .select('*, seller:profiles!listings_user_id_fkey(name), category:categories(name)')
      .order('created_at', { ascending: false });
    if (filter !== 'all') query = query.eq('moderation_status', filter);
    if (q) query = query.ilike('title', `%${q}%`);
    const { data } = await query.limit(50);
    setListings((data as AdminListing[]) ?? []);
    setLoading(false);
  }

  useEffect(() => { load(); }, [filter, q]);

  async function setMod(id: string, status: ModerationStatus, reason?: string) {
    setBusy(id);
    const update: any = { moderation_status: status };
    if (status === 'rejected' && reason) update.rejected_reason = reason;
    if (status === 'approved') update.rejected_reason = null;
    await supabase.from('listings').update(update).eq('id', id);
    setListings((prev) => prev.map((l) => l.id === id ? { ...l, ...update } : l));
    setBusy(null);
  }

  async function toggleFeature(l: AdminListing) {
    setBusy(l.id);
    const update = l.is_featured
      ? { is_featured: false, featured_until: null }
      : { is_featured: true, featured_until: new Date(Date.now() + 7 * 86400000).toISOString() };
    await supabase.from('listings').update(update).eq('id', l.id);
    setListings((prev) => prev.map((x) => x.id === l.id ? { ...x, ...update } : x));
    setBusy(null);
  }

  async function remove(id: string) {
    if (!confirm(t('admin.deleteListing') + '?')) return;
    setBusy(id);
    await supabase.from('listings').delete().eq('id', id);
    setListings((prev) => prev.filter((l) => l.id !== id));
    setBusy(null);
  }

  return (
    <div>
      <h2 className="font-display font-bold text-2xl text-ink-900 mb-4">{t('admin.listings')}</h2>

      <div className="card p-3 mb-4 flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title..." className="input pl-9 py-2 text-sm" />
        </div>
        <div className="inline-flex items-center gap-1">
          <Filter className="h-4 w-4 text-ink-400" />
          {(['all', 'approved', 'pending', 'rejected'] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${filter === f ? 'bg-primary-600 text-white' : 'bg-ink-100 text-ink-600 hover:bg-ink-200'}`}>
              {f}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="card p-6 text-sm text-ink-400">{t('common.loading')}</div>
      ) : listings.length === 0 ? (
        <div className="card p-6 text-sm text-ink-500">No listings.</div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-ink-50 text-ink-500 text-xs uppercase">
                <tr>
                  <th className="text-left p-3 font-semibold">Listing</th>
                  <th className="text-left p-3 font-semibold">Seller</th>
                  <th className="text-left p-3 font-semibold">Price</th>
                  <th className="text-left p-3 font-semibold">Status</th>
                  <th className="text-left p-3 font-semibold">Mod</th>
                  <th className="text-right p-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {listings.map((l) => (
                  <tr key={l.id} className="border-t border-ink-100 hover:bg-ink-50/50">
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        {l.image_urls?.[0] ? <img src={l.image_urls[0]} alt="" className="h-9 w-12 rounded object-cover" /> : <div className="h-9 w-12 rounded bg-ink-100" />}
                        <div className="min-w-0">
                          <Link to={`/listing/${l.id}`} className="font-medium text-ink-900 hover:text-primary-700 line-clamp-1 flex items-center gap-1">
                            {l.title} <ExternalLink className="h-3 w-3" />
                          </Link>
                          <p className="text-xs text-ink-400">{l.category?.name} · {timeAgo(l.created_at)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3 text-ink-700">{l.seller?.name ?? '—'}</td>
                    <td className="p-3 font-semibold">{formatINR(l.price)}</td>
                    <td className="p-3">
                      <span className={`chip ${l.status === 'active' ? 'bg-success-50 text-success-600' : 'bg-ink-100 text-ink-600'}`}>{l.status}</span>
                      {l.is_featured && <span className="chip bg-primary-50 text-primary-700 ml-1">Featured</span>}
                    </td>
                    <td className="p-3">
                      <span className={`chip ${l.moderation_status === 'approved' ? 'bg-success-50 text-success-600' : l.moderation_status === 'pending' ? 'bg-warning-50 text-warning-600' : 'bg-error-50 text-error-600'}`}>
                        {l.moderation_status}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-end gap-1">
                        {l.moderation_status !== 'approved' && (
                          <button onClick={() => setMod(l.id, 'approved')} disabled={busy === l.id} title={t('admin.approve')} className="h-8 w-8 rounded-lg bg-success-50 text-success-600 hover:bg-success-500 hover:text-white flex items-center justify-center disabled:opacity-50">
                            <CheckCircle2 className="h-4 w-4" />
                          </button>
                        )}
                        {l.moderation_status !== 'rejected' && (
                          <button onClick={() => setMod(l.id, 'rejected', 'Rejected by admin')} disabled={busy === l.id} title={t('admin.reject')} className="h-8 w-8 rounded-lg bg-error-50 text-error-600 hover:bg-error-500 hover:text-white flex items-center justify-center disabled:opacity-50">
                            <XCircle className="h-4 w-4" />
                          </button>
                        )}
                        <button onClick={() => toggleFeature(l)} disabled={busy === l.id} title={l.is_featured ? t('admin.unfeature') : t('admin.feature')} className={`h-8 w-8 rounded-lg flex items-center justify-center disabled:opacity-50 ${l.is_featured ? 'bg-primary-600 text-white' : 'bg-primary-50 text-primary-600 hover:bg-primary-600 hover:text-white'}`}>
                          {l.is_featured ? <StarOff className="h-4 w-4" /> : <Star className="h-4 w-4" />}
                        </button>
                        <button onClick={() => remove(l.id)} disabled={busy === l.id} title={t('admin.deleteListing')} className="h-8 w-8 rounded-lg bg-ink-100 text-ink-600 hover:bg-error-500 hover:text-white flex items-center justify-center disabled:opacity-50">
                          <Trash2 className="h-4 w-4" />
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
    </div>
  );
}
