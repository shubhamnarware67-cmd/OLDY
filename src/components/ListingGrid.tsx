import { ListingCard } from './ListingCard';
import type { ListingWithCategory } from '@/lib/types';

export function ListingGrid({ listings, favIds, onFavToggle }: {
  listings: ListingWithCategory[];
  favIds?: Set<string>;
  onFavToggle?: () => void;
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
      {listings.map((l) => (
        <ListingCard key={l.id} listing={l} isFav={favIds?.has(l.id)} onFavToggle={onFavToggle} />
      ))}
    </div>
  );
}

export function ListingGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card overflow-hidden">
          <div className="skeleton aspect-[4/3]" />
          <div className="p-3.5 space-y-2">
            <div className="skeleton h-5 w-2/3" />
            <div className="skeleton h-4 w-full" />
            <div className="skeleton h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="card p-10 text-center animate-fade-up">
      <div className="mx-auto h-16 w-16 rounded-full bg-ink-100 flex items-center justify-center mb-4">
        <svg className="h-8 w-8 text-ink-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.2-5.2m0 0a7 7 0 10-9.9-9.9 7 7 0 009.9 9.9z" />
        </svg>
      </div>
      <h3 className="font-display font-bold text-lg text-ink-900">{title}</h3>
      {subtitle && <p className="mt-1 text-sm text-ink-500">{subtitle}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
