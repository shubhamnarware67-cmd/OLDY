import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Trash2, Eye, BadgeCheck, Tag, Rocket } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Listing } from '@/lib/types';
import { formatINR, timeAgo } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n-provider';
import { EmptyState } from '@/components/ListingGrid';

export function DashboardPage() {
  const { session } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!session) { setLoading(false); return; }
    supabase.from('listings').select('*').eq('user_id', session.user.id).order('created_at', { ascending: false })
      .then(({ data }) => { setListings((data as Listing[]) ?? []); setLoading(false); });
  }, [session?.user.id]);

  async function markSold(id: string) {
    await supabase.from('listings').update({ status: 'sold' }).eq('id', id);
    setListings((prev) => prev.map((l) => l.id === id ? { ...l, status: 'sold' } : l));
  }

  async function remove(id: string) {
    if (!confirm(t('common.confirmDelete'))) return;
    await supabase.from('listings').delete().eq('id', id);
    setListings((prev) => prev.filter((l) => l.id !== id));
  }

  if (!session) {
    return <div className="mx-auto max-w-md px-4 py-16"><EmptyState title={t('dash.title')} subtitle={t('fav.login')} action={<Link to="/login" state={{ from: '/dashboard' }} className="btn-primary">{t('nav.login')}</Link>} /></div>;
  }

  const activeCount = listings.filter((l) => l.status === 'active').length;
  const totalViews = listings.reduce((s, l) => s + l.views, 0);

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display font-bold text-2xl text-ink-900">{t('dash.title')}</h1>
          <p className="text-sm text-ink-500 mt-1">{t('dash.subtitle')}</p>
        </div>
        <Link to="/sell" className="btn-accent"><Plus className="h-4 w-4" /> {t('nav.sell')}</Link>
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3">
        <StatCard label="Total ads" value={listings.length} />
        <StatCard label="Active" value={activeCount} accent />
        <StatCard label="Total views" value={totalViews} />
      </div>

      <div className="mt-6 space-y-3">
        {loading ? (
          <div className="card p-6 text-ink-500 text-sm">{t('common.loading')}</div>
        ) : listings.length === 0 ? (
          <EmptyState title={t('dash.empty')} action={<Link to="/sell" className="btn-accent"><Tag className="h-4 w-4" /> {t('dash.postFirst')}</Link>} />
        ) : (
          listings.map((l) => (
            <div key={l.id} className="card p-4 flex items-center gap-4">
              <div className="h-16 w-20 shrink-0 rounded-lg overflow-hidden bg-ink-100">
                {l.image_urls?.[0] && <img src={l.image_urls[0]} alt="" className="h-full w-full object-cover" />}
              </div>
              <div className="flex-1 min-w-0">
                <Link to={`/listing/${l.id}`} className="font-semibold text-ink-900 hover:text-primary-700 line-clamp-1">{l.title}</Link>
                <div className="mt-1 flex items-center gap-3 text-xs text-ink-500">
                  <span className="font-display font-bold text-ink-800 text-sm">{formatINR(l.price)}</span>
                  <span className="inline-flex items-center gap-1"><Eye className="h-3 w-3" /> {l.views}</span>
                  <span>· {timeAgo(l.created_at)}</span>
                  <span className={`chip ${l.status === 'active' ? 'bg-success-50 text-success-600' : l.status === 'sold' ? 'bg-ink-100 text-ink-600' : 'bg-warning-50 text-warning-600'}`}>{l.status}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {l.status === 'active' && l.moderation_status === 'approved' && (
                  <Link to={`/boost/${l.id}`} className="btn-ghost text-xs px-3 py-2 text-accent-600" title={t('checkout.boostTitle')}>
                    <Rocket className="h-4 w-4" />
                  </Link>
                )}
                {l.status === 'active' && (
                  <button onClick={() => markSold(l.id)} className="btn-ghost text-xs px-3 py-2" title={t('common.markSold')}>
                    <BadgeCheck className="h-4 w-4" />
                  </button>
                )}
                <button onClick={() => remove(l.id)} className="btn-ghost text-error-600 px-3 py-2" title={t('common.delete')}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <div className={`card p-4 ${accent ? 'border-primary-200' : ''}`}>
      <div className={`font-display font-extrabold text-2xl ${accent ? 'text-primary-600' : 'text-ink-900'}`}>{value}</div>
      <div className="text-xs text-ink-500 mt-0.5">{label}</div>
    </div>
  );
}
