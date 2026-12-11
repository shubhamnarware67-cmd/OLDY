import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, LogIn } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { ListingWithCategory } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n-provider';
import { ListingGrid, ListingGridSkeleton, EmptyState } from '@/components/ListingGrid';

export function FavoritesPage() {
  const { session } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [listings, setListings] = useState<ListingWithCategory[]>([]);
  const [favIds, setFavIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!session) { setLoading(false); return; }
    (async () => {
      const { data } = await supabase
        .from('favorites').select('listing:listings(*, category:categories(id,name,slug,name_hi))')
        .eq('user_id', session.user.id).order('created_at', { ascending: false });
      const rows = (data ?? []).map((r: any) => r.listing).filter(Boolean) as ListingWithCategory[];
      setListings(rows);
      setFavIds(new Set(rows.map((r) => r.id)));
      setLoading(false);
    })();
  }, [session?.user.id]);

  async function refresh() {
    if (!session) return;
    const { data } = await supabase.from('favorites').select('listing_id').eq('user_id', session.user.id);
    setFavIds(new Set((data ?? []).map((r: any) => r.listing_id)));
    setListings((prev) => prev.filter((l) => (data ?? []).some((r: any) => r.listing_id === l.id)));
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <EmptyState title={t('fav.title')} subtitle={t('fav.login')} action={
          <Link to="/login" state={{ from: '/favorites' }} className="btn-primary"><LogIn className="h-4 w-4" /> {t('nav.login')}</Link>
        } />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <h1 className="font-display font-bold text-2xl text-ink-900 inline-flex items-center gap-2"><Heart className="h-6 w-6 text-error-500" /> {t('fav.title')}</h1>
      <p className="text-sm text-ink-500 mt-1">{t('fav.subtitle')}</p>
      <div className="mt-6">
        {loading ? <ListingGridSkeleton /> : listings.length === 0 ? (
          <EmptyState title={t('fav.empty')} action={<Link to="/browse" className="btn-primary">{t('nav.browse')}</Link>} />
        ) : <ListingGrid listings={listings} favIds={favIds} onFavToggle={refresh} />}
      </div>
    </div>
  );
}
