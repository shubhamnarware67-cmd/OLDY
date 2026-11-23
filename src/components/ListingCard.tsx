import { Link } from 'react-router-dom';
import { Heart, MapPin, Eye, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { ListingWithCategory } from '@/lib/types';
import { formatINR, timeAgo, conditionLabel } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n-provider';

interface ListingCardProps {
  listing: ListingWithCategory;
  isFav?: boolean;
  onFavToggle?: () => void;
}

export function ListingCard({ listing, isFav = false, onFavToggle }: ListingCardProps) {
  const { session } = useAuth();
  const { lang } = useI18n();
  const [fav, setFav] = useState(isFav);

  const cover = listing.image_urls?.[0];
  const catName = lang === 'hi' ? (listing.category as any)?.name_hi ?? listing.category?.name : listing.category?.name;

  async function toggleFav(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!session) return;
    if (fav) {
      await supabase.from('favorites').delete().eq('listing_id', listing.id).eq('user_id', session.user.id);
      setFav(false);
    } else {
      await supabase.from('favorites').insert({ listing_id: listing.id, user_id: session.user.id });
      setFav(true);
    }
    onFavToggle?.();
  }

  return (
    <Link
      to={`/listing/${listing.id}`}
      className="group card overflow-hidden hover:shadow-card hover:-translate-y-0.5 transition-all duration-200 animate-fade-up"
    >
      <div className="relative aspect-[4/3] bg-ink-100 overflow-hidden">
        {cover ? (
          <img
            src={cover}
            alt={listing.title}
            loading="lazy"
            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center text-ink-300">
            <span className="text-4xl font-display">OLDY</span>
          </div>
        )}
        <div className="absolute top-2 left-2 flex gap-1.5 flex-wrap">
          {listing.is_featured && (
            <span className="chip bg-primary-600/95 text-white shadow-soft">
              <Sparkles className="h-3 w-3" /> {lang === 'hi' ? 'फ़ीचर्ड' : 'Featured'}
            </span>
          )}
          <span className="chip bg-white/95 text-ink-800 shadow-soft">{conditionLabel(listing.condition)}</span>
          {listing.is_negotiable && (
            <span className="chip bg-accent-500/95 text-white shadow-soft">{lang === 'hi' ? 'मोल-भाव' : 'Negotiable'}</span>
          )}
        </div>
        {session && (
          <button
            onClick={toggleFav}
            className="absolute top-2 right-2 h-9 w-9 rounded-full bg-white/95 shadow-soft flex items-center justify-center hover:scale-110 transition-transform"
            aria-label="Toggle favorite"
          >
            <Heart className={`h-4.5 w-4.5 ${fav ? 'fill-error-500 text-error-500' : 'text-ink-600'}`} />
          </button>
        )}
      </div>

      <div className="p-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display font-bold text-lg text-ink-900">{formatINR(listing.price)}</span>
          <span className="inline-flex items-center gap-1 text-xs text-ink-400">
            <Eye className="h-3 w-3" /> {listing.views}
          </span>
        </div>
        <h3 className="mt-1 text-sm font-medium text-ink-800 line-clamp-2 min-h-[2.5rem] group-hover:text-primary-700 transition-colors">
          {listing.title}
        </h3>
        <div className="mt-2 flex items-center justify-between text-xs text-ink-500">
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin className="h-3 w-3 shrink-0" />
            <span className="truncate">{listing.city || 'India'}{catName ? ` · ${catName}` : ''}</span>
          </span>
          <span className="shrink-0">{timeAgo(listing.created_at)}</span>
        </div>
      </div>
    </Link>
  );
}
