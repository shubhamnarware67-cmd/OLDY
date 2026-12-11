import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, Search, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Category, ListingWithCategory, ListingCondition } from '@/lib/types';
import { useI18n } from '@/lib/i18n-provider';
import { ListingGrid, ListingGridSkeleton, EmptyState } from '@/components/ListingGrid';

const PAGE_SIZE = 12;

export function BrowsePage() {
  const { t, lang } = useI18n();
  const [params, setParams] = useSearchParams();
  const [categories, setCategories] = useState<Category[]>([]);
  const [listings, setListings] = useState<ListingWithCategory[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);

  const q = params.get('q') ?? '';
  const categorySlug = params.get('category') ?? '';
  const condition = (params.get('condition') ?? '') as ListingCondition | '';
  const sort = params.get('sort') ?? 'newest';
  const minPrice = params.get('min') ?? '';
  const maxPrice = params.get('max') ?? '';
  const city = params.get('city') ?? '';
  const page = Math.max(1, parseInt(params.get('page') ?? '1', 10) || 1);

  useEffect(() => {
    supabase.from('categories').select('*').order('name').then(({ data }) => setCategories(data ?? []));
  }, []);

  const activeCategory = useMemo(() => categories.find((c) => c.slug === categorySlug), [categories, categorySlug]);

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  }

  function clearFilters() {
    setParams(q ? new URLSearchParams({ q }) : new URLSearchParams());
  }

  useEffect(() => {
    setLoading(true);
    (async () => {
      let query = supabase.from('listings').select('*, category:categories(id,name,slug,name_hi)', { count: 'exact' }).eq('status', 'active');

      if (q) {
        // Search titles and descriptions via RPC (title-only ILIKE misses brand/model
        // words that only appear in the description).
        const { data: found } = await supabase.rpc('search_listings', { p_q: q });
        const ids = ((found as { id: string }[]) ?? []).map((r) => r.id);
        if (ids.length === 0) {
          setListings([]);
          setTotal(0);
          setLoading(false);
          return;
        }
        query = query.in('id', ids);
      }
      if (activeCategory) {
        // include category itself + subcategories (parent_id = activeCategory.id) + match by parent slug
        const subCats = categories.filter((c) => c.parent_id === activeCategory.id).map((c) => c.id);
        const catIds = [activeCategory.id, ...subCats];
        query = query.in('category_id', catIds);
      }
      if (condition) query = query.eq('condition', condition);
      if (city) query = query.ilike('city', `%${city}%`);
      if (minPrice) query = query.gte('price', parseInt(minPrice, 10));
      if (maxPrice) query = query.lte('price', parseInt(maxPrice, 10));

      if (sort === 'price-low') query = query.order('price', { ascending: true });
      else if (sort === 'price-high') query = query.order('price', { ascending: false });
      else query = query.order('created_at', { ascending: false });

      query = query.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

      const { data, count } = await query;
      setListings((data as ListingWithCategory[]) ?? []);
      setTotal(count ?? 0);
      setLoading(false);
    })();
  }, [q, activeCategory?.id, condition, city, sort, minPrice, maxPrice, page, categories.length]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = q || categorySlug || condition || minPrice || maxPrice || city;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display font-bold text-2xl text-ink-900">
            {activeCategory ? (lang === 'hi' && activeCategory.name_hi ? activeCategory.name_hi : activeCategory.name) : t('nav.browse')}
          </h1>
          <p className="text-sm text-ink-500 mt-0.5">{total} {t('search.results')}</p>
        </div>
        <button onClick={() => setShowFilters(!showFilters)} className="btn-outline lg:hidden">
          <SlidersHorizontal className="h-4 w-4" /> {t('search.filters')}
        </button>
      </div>

      <div className="mt-6 grid lg:grid-cols-[260px_1fr] gap-6">
        {/* Filters sidebar */}
        <aside className={`${showFilters ? 'block' : 'hidden'} lg:block`}>
          <div className="card p-5 sticky top-20">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-ink-900">{t('search.filters')}</h2>
              {hasFilters && (
                <button onClick={clearFilters} className="text-xs text-primary-600 hover:underline inline-flex items-center gap-1">
                  <X className="h-3 w-3" /> Clear
                </button>
              )}
            </div>

            <div className="space-y-5">
              <FilterField label={t('search.category')}>
                <select value={categorySlug} onChange={(e) => update('category', e.target.value)} className="input py-2 text-sm">
                  <option value="">All categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>{lang === 'hi' && c.name_hi ? c.name_hi : c.name}</option>
                  ))}
                </select>
              </FilterField>

              <FilterField label={t('search.condition')}>
                <select value={condition} onChange={(e) => update('condition', e.target.value)} className="input py-2 text-sm">
                  <option value="">Any</option>
                  <option value="new">New</option>
                  <option value="like-new">Like New</option>
                  <option value="used">Used</option>
                </select>
              </FilterField>

              <FilterField label={t('search.location')}>
                <input
                  value={city}
                  onChange={(e) => update('city', e.target.value)}
                  placeholder={lang === 'hi' ? 'जैसे Mumbai' : 'e.g. Mumbai'}
                  className="input py-2 text-sm"
                />
              </FilterField>

              <FilterField label={t('search.priceRange')}>
                <div className="flex items-center gap-2">
                  <input type="number" placeholder="Min" value={minPrice} onChange={(e) => update('min', e.target.value)} className="input py-2 text-sm" />
                  <span className="text-ink-400">—</span>
                  <input type="number" placeholder="Max" value={maxPrice} onChange={(e) => update('max', e.target.value)} className="input py-2 text-sm" />
                </div>
              </FilterField>

              <FilterField label={t('search.sort')}>
                <select value={sort} onChange={(e) => update('sort', e.target.value)} className="input py-2 text-sm">
                  <option value="newest">{t('search.sortNewest')}</option>
                  <option value="price-low">{t('search.sortPriceLow')}</option>
                  <option value="price-high">{t('search.sortPriceHigh')}</option>
                </select>
              </FilterField>
            </div>
          </div>
        </aside>

        <div>
          {loading ? (
            <ListingGridSkeleton count={12} />
          ) : listings.length === 0 ? (
            <EmptyState title={t('search.noResults')} subtitle={t('search.tryAgain')} action={
              <button onClick={clearFilters} className="btn-primary">{t('common.retry')}</button>
            } />
          ) : (
            <>
              <ListingGrid listings={listings} />
              {totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => update('page', String(page - 1))}
                    className="btn-outline px-3 py-2 text-sm disabled:opacity-40"
                  >Prev</button>
                  <span className="text-sm text-ink-600 px-3">Page {page} / {totalPages}</span>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => update('page', String(page + 1))}
                    className="btn-outline px-3 py-2 text-sm disabled:opacity-40"
                  >Next</button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{label}</label>
      {children}
    </div>
  );
}
