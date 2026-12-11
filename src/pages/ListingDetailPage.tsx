import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, MapPin, Eye, Heart, Share2, Flag, ShieldCheck, Phone,
  BadgeCheck, Clock, ArrowLeft, MessageCircle, Tag, Star, Sparkles, Send, X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Listing, Profile, Category, ListingWithCategory, Offer, Review } from '@/lib/types';
import { formatINRFull, timeAgo, conditionLabel } from '@/lib/format';
import { useI18n } from '@/lib/i18n-provider';
import { useAuth } from '@/lib/auth';
import { ListingGrid } from '@/components/ListingGrid';
import { EmptyState } from '@/components/ListingGrid';
import { startConversation } from '@/pages/MessagesPage';

const REPORT_REASONS = ['Spam or scam', 'Prohibited item', 'Misleading photos', 'Duplicate ad', 'Wrong category', 'Harassment'];

export function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const { session } = useAuth();
  const [listing, setListing] = useState<Listing | null>(null);
  const [category, setCategory] = useState<Category | null>(null);
  const [seller, setSeller] = useState<Profile | null>(null);
  const [similar, setSimilar] = useState<ListingWithCategory[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [reviews, setReviews] = useState<(Review & { reviewer?: Pick<Profile, 'name'> })[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeImg, setActiveImg] = useState(0);
  const [revealedPhone, setRevealedPhone] = useState<string | null>(null);
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [fav, setFav] = useState(false);
  const [shared, setShared] = useState(false);

  // offer state
  const [offerAmount, setOfferAmount] = useState('');
  const [offerBusy, setOfferBusy] = useState(false);

  // report modal
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetail, setReportDetail] = useState('');
  const [reportSent, setReportSent] = useState(false);

  // review modal
  const [showReview, setShowReview] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewBody, setReviewBody] = useState('');
  const [reviewSent, setReviewSent] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setActiveImg(0);
    setRevealedPhone(null);
    setReportSent(false);
    setReviewSent(false);
    (async () => {
      const { data } = await supabase
        .from('listings').select('*, category:categories(*)').eq('id', id).maybeSingle();
      if (!data) { setLoading(false); return; }
      const l = data as Listing;
      setListing(l);
      setCategory((data as any).category as Category | null);
      if ((data as any).category) {
        const { data: sim } = await supabase
          .from('listings').select('*, category:categories(id,name,slug,name_hi)')
          .eq('status', 'active').eq('moderation_status', 'approved').eq('category_id', (data as any).category.id)
          .neq('id', id).order('created_at', { ascending: false }).limit(4);
        setSimilar((sim as ListingWithCategory[]) ?? []);
      }
      const { data: prof } = await supabase.from('profiles')
        .select('id, name, avatar_url, city, state, username, bio, verified, created_at')
        .eq('id', l.user_id).maybeSingle();
      setSeller(prof as unknown as Profile | null);
      // increment views (best-effort)
      supabase.from('listings').update({ views: l.views + 1 }).eq('id', id);
      // track recently viewed
      if (session) {
        await supabase.from('recently_viewed').upsert({
          user_id: session.user.id, listing_id: id, viewed_at: new Date().toISOString(),
        });
      }
      // offers
      const { data: off } = await supabase.from('offers').select('*').eq('listing_id', id).order('created_at', { ascending: false });
      setOffers((off as Offer[]) ?? []);
      // reviews for seller
      const { data: rev } = await supabase.from('reviews')
        .select('*, reviewer:profiles!reviews_reviewer_id_fkey(name)').eq('seller_id', l.user_id).order('created_at', { ascending: false });
      setReviews((rev as any) ?? []);
      // fav state
      if (session) {
        const { data: favRow } = await supabase.from('favorites').select('id').eq('listing_id', id).eq('user_id', session.user.id).maybeSingle();
        setFav(!!favRow);
      }
      setLoading(false);
    })();
  }, [id, session?.user.id]);

  async function revealPhone() {
    if (!listing) return;
    setPhoneBusy(true);
    const { data, error } = await supabase.rpc('get_listing_seller_contact', { p_listing: listing.id });
    if (error) {
      setRevealedPhone(null);
    } else {
      setRevealedPhone((data as string | null) ?? null);
    }
    setPhoneBusy(false);
  }

  async function toggleFav() {
    if (!session || !listing) return;
    if (fav) {
      await supabase.from('favorites').delete().eq('listing_id', listing.id).eq('user_id', session.user.id);
      setFav(false);
    } else {
      await supabase.from('favorites').insert({ listing_id: listing.id, user_id: session.user.id });
      setFav(true);
    }
  }

  function share() {
    const url = window.location.href;
    if (navigator.share) {
      navigator.share({ title: listing?.title, url }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setShared(true);
      setTimeout(() => setShared(false), 2000);
    }
  }

  function whatsappShare() {
    if (!listing) return;
    const text = `Check out "${listing.title}" on OLDY for ${formatINRFull(listing.price)} — ${window.location.href}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  }

  async function handleChat() {
    if (!session || !listing) return;
    const convId = await startConversation(listing.id, listing.user_id, session.user.id, listing.title);
    if (convId) navigate('/messages');
  }

  async function sendOffer(e: React.FormEvent) {
    e.preventDefault();
    if (!session || !listing || !offerAmount) return;
    setOfferBusy(true);
    const { data } = await supabase.from('offers').insert({
      listing_id: listing.id, buyer_id: session.user.id, amount: parseInt(offerAmount, 10),
    }).select('*').single();
    if (data) setOffers((prev) => [data as Offer, ...prev]);
    setOfferAmount('');
    setOfferBusy(false);
  }

  async function respondToOffer(offerId: string, status: 'accepted' | 'rejected') {
    await supabase.from('offers').update({ status, responded_at: new Date().toISOString() }).eq('id', offerId);
    setOffers((prev) => prev.map((o) => o.id === offerId ? { ...o, status } : o));
  }

  async function withdrawOffer(offerId: string) {
    await supabase.from('offers').update({ status: 'withdrawn', responded_at: new Date().toISOString() }).eq('id', offerId);
    setOffers((prev) => prev.map((o) => o.id === offerId ? { ...o, status: 'withdrawn' } : o));
  }

  async function submitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!session || !listing) return;
    await supabase.from('reports').insert({
      reporter_id: session.user.id, target_listing_id: listing.id, reason: reportReason, detail: reportDetail,
    });
    setReportSent(true);
    setReportDetail('');
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!session || !listing) return;
    const { data } = await supabase.from('reviews').insert({
      reviewer_id: session.user.id, seller_id: listing.user_id, listing_id: listing.id,
      rating: reviewRating, body: reviewBody,
    }).select('*, reviewer:profiles!reviews_reviewer_id_fkey(name)').single();
    if (data) setReviews((prev) => [data as any, ...prev]);
    setReviewSent(true);
    setReviewBody('');
    setShowReview(false);
  }

  if (loading) {
    return <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10"><div className="grid lg:grid-cols-2 gap-8"><div className="skeleton aspect-[4/3]" /><div className="space-y-4"><div className="skeleton h-8 w-1/2" /><div className="skeleton h-6 w-1/3" /><div className="skeleton h-24 w-full" /></div></div></div>;
  }

  if (!listing) {
    return <div className="mx-auto max-w-3xl px-4 sm:px-6 py-16"><EmptyState title="Listing not found" subtitle="It may have been removed or sold." action={<Link to="/browse" className="btn-primary">Browse listings</Link>} /></div>;
  }

  const images = listing.image_urls?.length ? listing.image_urls : [];
  const isOwner = session?.user.id === listing.user_id;
  const catName = lang === 'hi' ? category?.name_hi ?? category?.name : category?.name;
  const avgRating = reviews.length ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) : 0;
  const myOffer = offers.find((o) => o.buyer_id === session?.user.id && o.status === 'pending');

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-6">
      <button onClick={() => navigate(-1)} className="btn-ghost mb-4 -ml-2 text-sm">
        <ArrowLeft className="h-4 w-4" /> {t('common.back')}
      </button>

      <div className="grid lg:grid-cols-2 gap-8">
        {/* Gallery */}
        <div>
          <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-ink-100 shadow-soft">
            {listing.is_featured && (
              <span className="absolute top-3 left-3 z-10 chip bg-primary-600 text-white shadow-soft">
                <Sparkles className="h-3 w-3" /> {t('listing.featured')}
              </span>
            )}
            {images[activeImg] ? (
              <img src={images[activeImg]} alt={listing.title} className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full flex items-center justify-center text-ink-300 text-4xl font-display">OLDY</div>
            )}
            {images.length > 1 && (
              <>
                <button onClick={() => setActiveImg((activeImg - 1 + images.length) % images.length)} className="absolute left-3 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/90 shadow-soft flex items-center justify-center hover:bg-white" aria-label="Previous photo">
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button onClick={() => setActiveImg((activeImg + 1) % images.length)} className="absolute right-3 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/90 shadow-soft flex items-center justify-center hover:bg-white" aria-label="Next photo">
                  <ChevronRight className="h-5 w-5" />
                </button>
                <span className="absolute bottom-3 right-3 chip bg-ink-900/70 text-white">{activeImg + 1} / {images.length}</span>
              </>
            )}
          </div>
          {images.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {images.map((url, i) => (
                <button key={i} onClick={() => setActiveImg(i)} className={`h-16 w-20 shrink-0 rounded-lg overflow-hidden border-2 ${i === activeImg ? 'border-primary-500' : 'border-transparent'}`}>
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div>
          <div className="flex items-center gap-2 text-sm text-ink-500">
            {catName && <Link to={`/browse?category=${category?.slug}`} className="text-primary-600 hover:underline">{catName}</Link>}
            <span>·</span>
            <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {timeAgo(listing.created_at)}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" /> {listing.views} {t('listing.views')}</span>
          </div>

          <h1 className="mt-3 font-display font-bold text-2xl sm:text-3xl text-ink-900 leading-tight">{listing.title}</h1>

          <div className="mt-4 flex items-center gap-3 flex-wrap">
            <span className="font-display font-extrabold text-3xl text-ink-900">{formatINRFull(listing.price)}</span>
            <span className={`chip ${listing.is_negotiable ? 'bg-accent-50 text-accent-700' : 'bg-ink-100 text-ink-600'}`}>
              {listing.is_negotiable ? t('listing.negotiable') : t('listing.fixed')}
            </span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
            <InfoCell label={t('listing.condition')} value={conditionLabel(listing.condition)} />
            <InfoCell label={t('listing.location')} value={`${listing.city}${listing.state ? ', ' + listing.state : ''}`} icon={<MapPin className="h-3.5 w-3.5" />} />
          </div>

          <div className="mt-6 flex gap-2 flex-wrap">
            {!isOwner && session && (
              <>
                <button onClick={revealPhone} disabled={phoneBusy} className="btn-primary flex-1 min-w-[140px]">
                  <Phone className="h-4 w-4" />
                  {revealedPhone ?? t('listing.contact')}
                </button>
                <button onClick={handleChat} className="btn-outline">
                  <MessageCircle className="h-4 w-4" /> {t('listing.chat')}
                </button>
              </>
            )}
            {session && !isOwner && (
              <button onClick={toggleFav} className={`btn-outline ${fav ? 'border-error-500 text-error-600' : ''}`}>
                <Heart className={`h-4 w-4 ${fav ? 'fill-error-500' : ''}`} />
              </button>
            )}
            <button onClick={share} className="btn-outline">
              <Share2 className="h-4 w-4" /> {shared ? 'Copied!' : t('listing.share')}
            </button>
            <button onClick={whatsappShare} className="btn-outline text-success-600 border-success-500/30">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38c1.45.79 3.08 1.21 4.79 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm5.06 14.18c-.21.59-1.24 1.13-1.72 1.18-.46.05-.89.22-3-.62-2.51-1-4.13-3.57-4.26-3.74-.13-.17-1.02-1.36-1.02-2.6 0-1.23.65-1.84.88-2.09.23-.25.5-.31.67-.31.17 0 .33 0 .48.01.15.01.36-.06.56.43.21.5.71 1.74.77 1.87.06.13.1.28.02.45-.08.17-.12.28-.25.43-.13.15-.27.34-.39.45-.13.13-.26.27-.11.53.15.26.67 1.11 1.44 1.8.99.88 1.83 1.16 2.09 1.29.26.13.41.11.56-.07.15-.17.66-.77.84-1.03.17-.26.35-.22.59-.13.24.08 1.51.71 1.77.84.26.13.43.19.49.3.06.11.06.64-.15 1.23z"/></svg>
                  {t('listing.whatsapp')}
                </button>
            {!isOwner && session && (
              <button onClick={() => setShowReport(true)} className="btn-outline text-ink-500"><Flag className="h-4 w-4" /> {t('listing.report')}</button>
            )}
          </div>

          {/* Offer section */}
          {session && !isOwner && listing.is_negotiable && (
            <div className="mt-6 card p-4">
              <h3 className="font-semibold text-ink-900 inline-flex items-center gap-1.5 text-sm"><Tag className="h-4 w-4 text-accent-500" /> {t('listing.offer')}</h3>
              <form onSubmit={sendOffer} className="mt-3 flex gap-2">
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400">₹</span>
                  <input
                    type="number" min={1} value={offerAmount}
                    onChange={(e) => setOfferAmount(e.target.value)}
                    placeholder={t('listing.offerPlaceholder')}
                    className="input pl-8"
                  />
                </div>
                <button type="submit" disabled={offerBusy || !offerAmount} className="btn-accent px-4">
                  {offerBusy ? '...' : <><Send className="h-4 w-4" /> {t('listing.offerSend')}</>}
                </button>
              </form>
              {myOffer && (
                <p className="mt-2 text-xs text-ink-500">
                  {lang === 'hi' ? 'आपका ऑफर' : 'Your offer'}: {formatINRFull(myOffer.amount)} · {t(`listing.offer${myOffer.status.charAt(0).toUpperCase() + myOffer.status.slice(1)}` as any)}
                </p>
              )}
            </div>
          )}

          {/* Offers received (owner view) */}
          {isOwner && offers.length > 0 && (
            <div className="mt-6 card p-4">
              <h3 className="font-semibold text-ink-900 text-sm mb-3">{t('listing.offers')} ({offers.length})</h3>
              <div className="space-y-2">
                {offers.slice(0, 5).map((o) => (
                  <div key={o.id} className="flex items-center justify-between gap-2 text-sm border-b border-ink-100 pb-2 last:border-0">
                    <div>
                      <span className="font-display font-bold text-ink-900">{formatINRFull(o.amount)}</span>
                      <span className="ml-2 text-xs text-ink-400">{timeAgo(o.created_at)}</span>
                    </div>
                    {o.status === 'pending' ? (
                      <div className="flex gap-1">
                        <button onClick={() => respondToOffer(o.id, 'accepted')} className="chip bg-success-50 text-success-600 hover:bg-success-500 hover:text-white">{t('listing.accept')}</button>
                        <button onClick={() => respondToOffer(o.id, 'rejected')} className="chip bg-error-50 text-error-600 hover:bg-error-500 hover:text-white">{t('listing.reject')}</button>
                      </div>
                    ) : (
                      <span className="chip bg-ink-100 text-ink-600">{t(`listing.offer${o.status.charAt(0).toUpperCase() + o.status.slice(1)}` as any)}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Seller card */}
          {seller && (
            <div className="mt-6 card p-4 flex items-center gap-3">
              <div className="h-12 w-12 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-display font-bold text-lg">
                {seller.name?.[0]?.toUpperCase() ?? 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="font-semibold text-ink-900 truncate">{seller.name || 'OLDY seller'}</p>
                  {seller.verified && <BadgeCheck className="h-4 w-4 text-primary-600" />}
                </div>
                <div className="flex items-center gap-2 text-xs text-ink-500">
                  <span>{seller.city ? `${seller.city}, ${seller.state ?? ''}` : 'India'}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-0.5">
                    <Star className="h-3 w-3 fill-accent-400 text-accent-400" />
                    {avgRating ? avgRating.toFixed(1) : '—'} ({reviews.length})
                  </span>
                </div>
              </div>
              {isOwner ? (
                <span className="chip bg-primary-50 text-primary-700">Your ad</span>
              ) : session ? (
                <button onClick={() => setShowReview(true)} className="btn-ghost text-xs px-3 py-2">{t('listing.reviewSubmit')}</button>
              ) : null}
            </div>
          )}

          {/* Safety tips */}
          <div className="mt-6 rounded-2xl bg-success-50 border border-success-500/20 p-4">
            <h3 className="font-semibold text-success-600 inline-flex items-center gap-1.5 text-sm"><ShieldCheck className="h-4 w-4" /> {t('listing.safetyTitle')}</h3>
            <ul className="mt-2 text-sm text-ink-700 space-y-1">
              <li>· {t('listing.safety1')}</li>
              <li>· {t('listing.safety2')}</li>
              <li>· {t('listing.safety3')}</li>
              <li>· {t('listing.safety4')}</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Description */}
      <div className="mt-10 card p-6">
        <h2 className="font-display font-bold text-lg text-ink-900">{t('listing.description')}</h2>
        <p className="mt-3 text-ink-700 whitespace-pre-line leading-relaxed">{listing.description || '—'}</p>
      </div>

      {/* Reviews */}
      <div className="mt-6 card p-6">
        <h2 className="font-display font-bold text-lg text-ink-900 inline-flex items-center gap-2">
          <Star className="h-5 w-5 text-accent-500" /> {t('listing.reviews')}
          {reviews.length > 0 && <span className="text-sm text-ink-500 font-normal">· {avgRating.toFixed(1)} ({reviews.length})</span>}
        </h2>
        {reviews.length === 0 ? (
          <p className="mt-3 text-sm text-ink-500">{t('listing.noReviews')}</p>
        ) : (
          <div className="mt-4 space-y-3">
            {reviews.slice(0, 5).map((r) => (
              <div key={r.id} className="border-b border-ink-100 pb-3 last:border-0">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-sm font-bold">
                    {r.reviewer?.name?.[0]?.toUpperCase() ?? 'U'}
                  </div>
                  <span className="font-medium text-sm text-ink-900">{r.reviewer?.name ?? 'User'}</span>
                  <span className="inline-flex items-center gap-0.5">
                    {Array.from({ length: r.rating }).map((_, i) => <Star key={i} className="h-3 w-3 fill-accent-400 text-accent-400" />)}
                  </span>
                  <span className="text-xs text-ink-400 ml-auto">{timeAgo(r.created_at)}</span>
                </div>
                {r.body && <p className="mt-1.5 text-sm text-ink-700">{r.body}</p>}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Similar */}
      {similar.length > 0 && (
        <div className="mt-10">
          <h2 className="font-display font-bold text-xl text-ink-900 mb-4">{t('listing.similar')}</h2>
          <ListingGrid listings={similar} />
        </div>
      )}

      {/* Report modal */}
      {showReport && (
        <Modal title={t('listing.reportTitle')} onClose={() => setShowReport(false)}>
          {reportSent ? (
            <div className="text-center py-4">
              <ShieldCheck className="h-10 w-10 text-success-500 mx-auto" />
              <p className="mt-3 text-sm text-ink-700">{t('listing.reported')}</p>
              <button onClick={() => setShowReport(false)} className="btn-primary mt-4">{t('common.back')}</button>
            </div>
          ) : (
            <form onSubmit={submitReport} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('listing.reportReason')}</label>
                <select value={reportReason} onChange={(e) => setReportReason(e.target.value)} className="input">
                  {REPORT_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('listing.reportDetail')}</label>
                <textarea value={reportDetail} onChange={(e) => setReportDetail(e.target.value)} rows={3} className="input resize-y" />
              </div>
              <button type="submit" className="btn-primary w-full">{t('listing.reportSubmit')}</button>
            </form>
          )}
        </Modal>
      )}

      {/* Review modal */}
      {showReview && (
        <Modal title={t('listing.reviewTitle')} onClose={() => setShowReview(false)}>
          {reviewSent ? (
            <div className="text-center py-4">
              <Star className="h-10 w-10 text-accent-500 mx-auto fill-accent-400" />
              <p className="mt-3 text-sm text-ink-700">{t('listing.reviewSubmitted')}</p>
              <button onClick={() => setShowReview(false)} className="btn-primary mt-4">{t('common.back')}</button>
            </div>
          ) : (
            <form onSubmit={submitReview} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('listing.reviewRating')}</label>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" onClick={() => setReviewRating(n)}>
                      <Star className={`h-7 w-7 ${n <= reviewRating ? 'fill-accent-400 text-accent-400' : 'text-ink-300'}`} />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('listing.reviewBody')}</label>
                <textarea value={reviewBody} onChange={(e) => setReviewBody(e.target.value)} rows={3} className="input resize-y" />
              </div>
              <button type="submit" className="btn-primary w-full">{t('listing.reviewSubmit')}</button>
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}

function InfoCell({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-ink-50 px-3 py-2.5">
      <div className="text-xs text-ink-500 font-medium">{label}</div>
      <div className="mt-0.5 font-semibold text-ink-900 inline-flex items-center gap-1">{icon}{value || '—'}</div>
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/50 backdrop-blur-sm animate-fade-in" onClick={onClose}>
      <div className="card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display font-bold text-lg text-ink-900">{title}</h3>
          <button onClick={onClose} className="btn-ghost p-1.5"><X className="h-4 w-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
