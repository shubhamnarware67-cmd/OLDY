import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Rocket, Loader2, AlertCircle, CheckCircle2, ShieldCheck, Sparkles, X, Tag } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatINRFull, timeAgo } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n-provider';

type Product = 'featured_1d' | 'featured_7d' | 'featured_30d';

interface BoostListing {
  id: string;
  title: string;
  price: number;
  is_featured: boolean;
  featured_until: string | null;
  image_urls: string[];
}

interface Order {
  id: string;
  product: Product;
  amount: number;
  status: string;
  created_at: string;
}

// Must mirror the server-side price table in create_boost_order — amounts are
// actually enforced there; this is display only.
const PLANS: { product: Product; days: number; price: number }[] = [
  { product: 'featured_1d', days: 1, price: 49 },
  { product: 'featured_7d', days: 7, price: 99 },
  { product: 'featured_30d', days: 30, price: 299 },
];

/**
 * Simulated checkout for boosted/featured listings. Test-only: no real money moves.
 * Flow: pick a listing → pick a plan → create server-side order → simulated payment
 * screen (with the same confirm/cancel states a real gateway shows) → activation.
 * When Stripe keys are configured, step 3 gets replaced by a hosted checkout redirect
 * and activation moves to the payment webhook.
 */
export function BoostCheckoutPage() {
  const { session } = useAuth();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const { listing: preselect } = useParams<{ listing?: string }>();

  const [step, setStep] = useState<'pick' | 'plan' | 'pay' | 'done' | 'error'>('pick');
  const [listings, setListings] = useState<BoostListing[]>([]);
  const [selected, setSelected] = useState<BoostListing | null>(null);
  const [plan, setPlan] = useState<(typeof PLANS)[number] | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // coupon state
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState('');

  useEffect(() => {
    if (!session) { setLoading(false); return; }
    (async () => {
      const { data, error: err } = await supabase.from('listings')
        .select('id, title, price, is_featured, featured_until, image_urls')
        .eq('user_id', session.user.id)
        .eq('status', 'active')
        .eq('moderation_status', 'approved')
        .order('created_at', { ascending: false });
      if (err) { setError(t('common.error')); }
      const rows = (data as unknown as BoostListing[]) ?? [];
      setListings(rows);
      if (preselect) {
        const pre = rows.find((r) => r.id === preselect);
        if (pre) { setSelected(pre); setStep('plan'); }
      }
      setLoading(false);
    })();
  }, [session, preselect, t]);

  async function startCheckout(p: (typeof PLANS)[number]) {
    if (!selected) return;
    setPlan(p);
    setProcessing(true);
    setError('');
    const { data, error: err } = await supabase.rpc('create_boost_order', {
      p_listing: selected.id,
      p_product: p.product,
    });
    if (err || !data) {
      setError(t('checkout.orderFailed'));
      setProcessing(false);
      return;
    }
    setOrder({
      id: data as string, product: p.product, amount: p.price, status: 'pending', created_at: new Date().toISOString(),
    });
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponError('');
    setStep('pay');
    setProcessing(false);
  }

  async function simulatePayment() {
    if (!order) return;
    setProcessing(true);
    // Simulated gateway latency so the pay screen's processing state is exercised.
    await new Promise((r) => setTimeout(r, 1200));
    const { error: err } = await supabase.rpc('complete_simulated_order', { p_order: order.id });
    if (err) {
      setError(t('checkout.payFailed'));
      setStep('error');
      setProcessing(false);
      return;
    }
    setProcessing(false);
    setStep('done');
  }

  async function applyCoupon() {
    if (!order || !couponInput.trim()) return;
    setCouponBusy(true);
    setCouponError('');
    const { data, error: err } = await supabase.rpc('apply_coupon_to_order', {
      p_order: order.id, p_code: couponInput.trim(),
    });
    if (err || data === null) {
      setAppliedCoupon(null);
      setCouponError(t('checkout.couponInvalid'));
      setCouponBusy(false);
      return;
    }
    setAppliedCoupon({ code: couponInput.trim().toUpperCase(), discount: Number(data) });
    setCouponBusy(false);
  }

  async function removeCoupon() {
    if (!order) return;
    setCouponBusy(true);
    setCouponError('');
    await supabase.rpc('remove_coupon_from_order', { p_order: order.id });
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponBusy(false);
  }

  async function cancelAndBack() {
    if (order) {
      const { error: cancelErr } = await supabase.rpc('cancel_order', { p_order: order.id });
      if (cancelErr) { /* keep going back regardless */ }
    }
    setOrder(null);
    setStep(selected ? 'plan' : 'pick');
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-ink-600">{t('checkout.loginFirst')}</p>
        <Link to="/login" state={{ from: '/boost' }} className="btn-primary mt-4">{t('nav.login')}</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 py-8">
      <div className="flex items-center gap-3">
        <span className="h-11 w-11 rounded-2xl bg-accent-50 text-accent-600 flex items-center justify-center shrink-0">
          <Rocket className="h-5 w-5" />
        </span>
        <div>
          <h1 className="font-display font-bold text-2xl text-ink-900">{t('checkout.title')}</h1>
          <p className="text-sm text-ink-500">{t('checkout.subtitle')}</p>
        </div>
      </div>

      {/* simulation notice */}
      <div className="mt-4 flex items-start gap-2 rounded-xl bg-warning-50 border border-warning-500/20 p-3 text-sm text-warning-700">
        <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
        <span>{t('checkout.simNotice')}</span>
      </div>

      {error && step !== 'error' && (
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-error-50 p-3 text-sm text-error-600">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" /> <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="card p-6 mt-6 text-sm text-ink-400">{t('common.loading')}</div>
      ) : step === 'pick' ? (
        listings.length === 0 ? (
          <div className="mt-8 text-center">
            <p className="text-ink-600">{t('checkout.noListings')}</p>
            <Link to="/sell" className="btn-primary mt-4">{t('dash.postFirst')}</Link>
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            <h2 className="text-sm font-semibold text-ink-700">{t('checkout.pickListing')}</h2>
            {listings.map((l) => (
              <button key={l.id} onClick={() => { setSelected(l); setStep('plan'); }}
                className="card p-4 w-full flex items-center gap-4 text-left hover:border-primary-300 transition-colors">
                <div className="h-14 w-20 rounded-lg overflow-hidden bg-ink-100 shrink-0">
                  {l.image_urls?.[0]
                    ? <img src={l.image_urls[0]} alt="" className="h-full w-full object-cover" />
                    : <div className="h-full w-full flex items-center justify-center text-ink-300 text-xs font-display">OLDY</div>}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-ink-900 truncate">{l.title}</p>
                  <p className="text-sm text-ink-500">{formatINRFull(l.price)}</p>
                  {l.is_featured && l.featured_until && (
                    <p className="mt-0.5 text-xs text-accent-600 inline-flex items-center gap-1">
                      <Sparkles className="h-3 w-3" /> {t('checkout.featuredUntil')} {timeAgo(l.featured_until)}
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        )
      ) : step === 'plan' && selected ? (
        <div className="mt-6">
          <button onClick={() => { setStep('pick'); setSelected(null); }} className="btn-ghost -ml-2 mb-3 text-sm">
            ← {t('common.back')}
          </button>
          <h2 className="text-sm font-semibold text-ink-700">
            {t('checkout.pickPlan')} — <span className="text-ink-900">{selected.title}</span>
          </h2>
          <div className="mt-4 grid sm:grid-cols-3 gap-3">
            {PLANS.map((p) => {
              const popular = p.product === 'featured_7d';
              return (
                <button key={p.product} onClick={() => startCheckout(p)} disabled={processing}
                  className={`card p-5 text-left relative transition-transform hover:-translate-y-0.5 disabled:opacity-60 ${
                    popular ? 'border-primary-400 ring-1 ring-primary-200' : ''
                  }`}>
                  {popular && (
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 chip bg-primary-600 text-white text-[10px]">{t('checkout.popular')}</span>
                  )}
                  <p className="font-display font-bold text-lg text-ink-900">{p.days} {p.days === 1 ? 'day' : 'days'}</p>
                  <p className="mt-1 font-display font-extrabold text-2xl text-primary-600">{formatINRFull(p.price)}</p>
                  <p className="mt-2 text-xs text-ink-500">{t('checkout.perDay')} {formatINRFull(Math.round(p.price / p.days))}</p>
                </button>
              );
            })}
          </div>
          <div className="mt-5 card p-4 text-sm text-ink-600 space-y-2">
            <p className="font-semibold text-ink-900">{t('checkout.whatsIncluded')}</p>
            <p>{t('checkout.benefit1')}</p>
            <p>{t('checkout.benefit2')}</p>
            <p>{t('checkout.benefit3')}</p>
          </div>
        </div>
      ) : step === 'pay' && order && selected && plan ? (
        <div className="mt-6 card p-6 relative">
          <button onClick={cancelAndBack} className="absolute right-4 top-4 btn-ghost p-1.5" aria-label={t('common.cancel')}>
            <X className="h-4 w-4" />
          </button>
          <h2 className="font-display font-bold text-lg text-ink-900">{t('checkout.payTitle')}</h2>
          <p className="text-sm text-ink-500 mt-0.5">{t('checkout.paySubtitle')}</p>

          <div className="mt-5 rounded-xl bg-ink-50 p-4 text-sm space-y-2">
            <Row label={t('checkout.item')} value={selected.title} />
            <Row label={t('checkout.plan')} value={`${plan.days} ${plan.days === 1 ? 'day' : 'days'}`} />
            {appliedCoupon && (
              <>
                <Row label={t('checkout.subtotal')} value={formatINRFull(order.amount)} />
                <Row
                  label={<span className="inline-flex items-center gap-1"><Tag className="h-3 w-3 text-accent-500" />{t('checkout.discount')} ({appliedCoupon.code})</span>}
                  value={`− ${formatINRFull(appliedCoupon.discount)} `}
                  bold={false}
                />
              </>
            )}
            <Row label={t('checkout.total')} value={formatINRFull(order.amount - (appliedCoupon?.discount ?? 0))} bold />
            <Row label={t('checkout.orderId')} value={order.id.slice(0, 8)} />
          </div>

          {/* promo code */}
          <div className="mt-4 rounded-xl border border-ink-200 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 mb-2">{t('checkout.couponTitle')}</p>
            {appliedCoupon ? (
              <div className="flex items-center justify-between gap-3">
                <span className="chip bg-success-50 text-success-600">
                  <Tag className="h-3 w-3" /> {appliedCoupon.code} — {t('checkout.couponApplied')}
                </span>
                <button onClick={removeCoupon} disabled={couponBusy} className="btn-ghost text-xs text-error-600">
                  {t('checkout.couponRemove')}
                </button>
              </div>
            ) : (
              <>
                <div className="flex gap-2">
                  <input
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder={t('checkout.couponPlaceholder')}
                    className="input flex-1 uppercase"
                    aria-label={t('checkout.couponTitle')}
                  />
                  <button onClick={applyCoupon} disabled={couponBusy || !couponInput.trim()} className="btn-outline px-4 shrink-0">
                    {couponBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : t('checkout.couponApply')}
                  </button>
                </div>
                {couponError && <p className="mt-2 text-xs text-error-600">{couponError}</p>}
              </>
            )}
          </div>

          {/* fake card block, clearly simulated */}
          <div className="mt-4 rounded-xl border border-dashed border-ink-200 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 mb-2">{t('checkout.cardSection')}</p>
            <div className="grid grid-cols-2 gap-3">
              <input disabled value="4242 4242 4242 4242" className="input opacity-70" aria-label="Card number" />
              <input disabled value="12 / 30" className="input opacity-70" aria-label="Expiry" />
            </div>
            <p className="mt-2 text-xs text-ink-400">{t('checkout.cardNote')}</p>
          </div>

          <button onClick={simulatePayment} disabled={processing} className="btn-primary w-full py-3 mt-5">
            {processing ? <><Loader2 className="h-4 w-4 animate-spin" /> {t('checkout.processing')}</> : <><ShieldCheck className="h-4 w-4" /> {t('checkout.payBtn')}</>}
          </button>
          <button onClick={cancelAndBack} disabled={processing} className="btn-outline w-full py-2.5 mt-2">
            {t('common.cancel')}
          </button>
        </div>
      ) : step === 'done' ? (
        <div className="mt-8 card p-8 text-center">
          <CheckCircle2 className="h-14 w-14 text-success-500 mx-auto" />
          <h2 className="mt-4 font-display font-bold text-xl text-ink-900">{t('checkout.successTitle')}</h2>
          <p className="mt-1 text-sm text-ink-500">{t('checkout.successBody')}</p>
          <div className="mt-6 flex gap-2 justify-center flex-wrap">
            <button onClick={() => navigate('/dashboard')} className="btn-primary">{t('checkout.backToDash')}</button>
            <button onClick={() => { setStep('pick'); setSelected(null); setOrder(null); }} className="btn-outline">{t('checkout.boostAnother')}</button>
          </div>
        </div>
      ) : (
        <div className="mt-8 card p-8 text-center">
          <AlertCircle className="h-12 w-12 text-error-500 mx-auto" />
          <h2 className="mt-3 font-display font-bold text-xl text-ink-900">{t('checkout.failedTitle')}</h2>
          <p className="mt-1 text-sm text-ink-500">{error || t('checkout.payFailed')}</p>
          <button onClick={() => { setStep('pick'); setOrder(null); }} className="btn-primary mt-5">{t('checkout.tryAgain')}</button>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, bold }: { label: React.ReactNode; value: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-ink-500">{label}</span>
      <span className={`text-ink-900 truncate ${bold ? 'font-display font-bold text-base' : 'font-medium'}`}>{value}</span>
    </div>
  );
}
