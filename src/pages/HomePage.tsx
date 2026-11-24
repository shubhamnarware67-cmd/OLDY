import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, TrendingUp, Sparkles, ArrowRight, ShieldCheck, Users, Tag } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Category, ListingWithCategory } from '@/lib/types';
import { useI18n } from '@/lib/i18n-provider';
import { ListingGrid, ListingGridSkeleton } from '@/components/ListingGrid';
import * as Icons from 'lucide-react';

const CATEGORY_ICON_MAP: Record<string, string> = {
  vehicles: 'Car', real_estate: 'Home', electronics: 'Smartphone', furniture: 'Armchair',
  jobs: 'Briefcase', services: 'Wrench', fashion: 'Shirt', books: 'BookOpen', sports: 'Dumbbell', agriculture: 'Wheat',
};

export function HomePage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<Category[]>([]);
  const [trending, setTrending] = useState<ListingWithCategory[]>([]);
  const [recent, setRecent] = useState<ListingWithCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  useEffect(() => {
    (async () => {
      const [catRes, trendRes, recentRes] = await Promise.all([
        supabase.from('categories').select('*').is('parent_id', null).order('name'),
        supabase.from('listings').select('*, category:categories(id,name,slug,name_hi)').eq('status', 'active').order('views', { ascending: false }).limit(8),
        supabase.from('listings').select('*, category:categories(id,name,slug,name_hi)').eq('status', 'active').order('created_at', { ascending: false }).limit(8),
      ]);
      setCategories((catRes.data as Category[]) ?? []);
      setTrending((trendRes.data as ListingWithCategory[]) ?? []);
      setRecent((recentRes.data as ListingWithCategory[]) ?? []);
      setLoading(false);
    })();
  }, []);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `/browse?q=${encodeURIComponent(q)}` : '/browse');
  }

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-primary-700 via-primary-600 to-primary-800 text-white">
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'radial-gradient(circle at 20% 20%, white 1px, transparent 1px), radial-gradient(circle at 80% 60%, white 1px, transparent 1px)', backgroundSize: '48px 48px' }} />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 py-16 sm:py-24">
          <div className="max-w-2xl">
            <span className="chip bg-white/15 text-white backdrop-blur-sm mb-4">
              <Sparkles className="h-3.5 w-3.5" /> {lang === 'hi' ? 'भारत का अपना बाज़ार' : "India's own marketplace"}
            </span>
            <h1 className="font-display font-extrabold text-4xl sm:text-5xl lg:text-6xl tracking-tight leading-[1.1]">
              {t('hero.title')}
            </h1>
            <p className="mt-5 text-lg text-primary-50/90 leading-relaxed max-w-xl">{t('hero.subtitle')}</p>

            <form onSubmit={handleSearch} className="mt-8 flex gap-2 bg-white rounded-2xl p-2 shadow-card max-w-xl">
              <div className="flex items-center gap-2 flex-1 px-3">
                <Search className="h-5 w-5 text-ink-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('hero.search')}
                  className="w-full bg-transparent text-ink-900 placeholder:text-ink-400 outline-none py-2.5"
                  aria-label="Search"
                />
              </div>
              <button type="submit" className="btn-accent px-5 py-2.5">{lang === 'hi' ? 'खोजें' : 'Search'}</button>
            </form>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/sell" className="btn bg-white text-primary-700 hover:bg-primary-50 px-5 py-2.5">
                <Tag className="h-4 w-4" /> {t('hero.sell')}
              </Link>
              <Link to="/browse" className="btn bg-white/10 text-white border border-white/30 hover:bg-white/20 px-5 py-2.5">
                {t('hero.browse')} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>

        {/* trust strip */}
        <div className="relative bg-white/10 backdrop-blur-sm border-t border-white/10">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-4 flex flex-wrap items-center justify-around gap-4 text-sm">
            <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> {lang === 'hi' ? 'सुरक्षित खरीद-बिक्री' : 'Safer trading'}</span>
            <span className="inline-flex items-center gap-2"><Users className="h-4 w-4" /> {lang === 'hi' ? 'लाखों उपयोगकर्ता' : 'Millions of users'}</span>
            <span className="inline-flex items-center gap-2"><Tag className="h-4 w-4" /> {lang === 'hi' ? 'मुफ़्त विज्ञान' : 'Free listings'}</span>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-12">
        <SectionHeader title={t('categories.title')} subtitle={t('categories.subtitle')} />
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {categories.map((cat) => {
            const iconName = cat.icon ?? CATEGORY_ICON_MAP[cat.slug.replace('-', '_')] ?? 'Tag';
            const Icon = (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[iconName] ?? Icons.Tag;
            return (
              <Link
                key={cat.id}
                to={`/browse?category=${cat.slug}`}
                className="group card p-5 flex flex-col items-center text-center hover:shadow-card hover:border-primary-200 hover:-translate-y-0.5 transition-all"
              >
                <span className="h-12 w-12 rounded-2xl bg-primary-50 text-primary-600 flex items-center justify-center group-hover:bg-primary-600 group-hover:text-white transition-colors">
                  <Icon className="h-6 w-6" />
                </span>
                <span className="mt-3 font-semibold text-sm text-ink-800">{lang === 'hi' && cat.name_hi ? cat.name_hi : cat.name}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Trending */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-6">
        <SectionHeader title={t('trending.title')} subtitle={t('trending.subtitle')} icon={<TrendingUp className="h-5 w-5 text-accent-500" />} />
        <div className="mt-6">
          {loading ? <ListingGridSkeleton count={8} /> : <ListingGrid listings={trending} />}
        </div>
      </section>

      {/* Recent */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-6">
        <SectionHeader title={t('recent.title')} subtitle={t('recent.subtitle')} icon={<Sparkles className="h-5 w-5 text-primary-500" />} />
        <div className="mt-6">
          {loading ? <ListingGridSkeleton count={8} /> : <ListingGrid listings={recent} />}
        </div>
      </section>
    </div>
  );
}

function SectionHeader({ title, subtitle, icon }: { title: string; subtitle?: string; icon?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div>
        <h2 className="font-display font-bold text-2xl text-ink-900 inline-flex items-center gap-2">
          {icon}{title}
        </h2>
        {subtitle && <p className="mt-1 text-sm text-ink-500">{subtitle}</p>}
      </div>
    </div>
  );
}
