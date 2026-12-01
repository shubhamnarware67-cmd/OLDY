import { useEffect, useState } from 'react';
import { BadgePercent, Plus, Trash2, X, Power } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Coupon } from '@/lib/types';
import { useI18n } from '@/lib/i18n-provider';
import { timeAgo } from '@/lib/format';

const blank: Partial<Coupon> = {
  code: '', kind: 'percent', value: 10, max_uses: 0,
  valid_from: new Date().toISOString(), valid_until: null, active: true,
};

export function AdminCouponsPage() {
  const { t } = useI18n();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Partial<Coupon>>(blank);
  const [formError, setFormError] = useState('');

  async function load() {
    setLoading(true);
    const { data } = await supabase.from('coupons').select('*').order('created_at', { ascending: false });
    setCoupons((data as Coupon[]) ?? []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.code || !form.value) return;
    setBusy(true);
    setFormError('');
    const payload = {
      code: (form.code as string).toUpperCase().trim(),
      kind: form.kind ?? 'percent',
      value: Number(form.value) || 0,
      max_uses: Number(form.max_uses) || 0,
      valid_from: form.valid_from ?? new Date().toISOString(),
      valid_until: form.valid_until || null,
      active: form.active ?? true,
    };
    const { data, error: insertError } = await supabase.from('coupons').insert(payload).select('*').single();
    if (insertError || !data) {
      setFormError(insertError?.code === '23505' ? t('admin.couponDuplicate') : t('common.error'));
      setBusy(false);
      return;
    }
    setCoupons((prev) => [data as Coupon, ...prev]);
    setBusy(false);
    setShowForm(false);
    setForm(blank);
  }

  async function toggleActive(c: Coupon) {
    const next = !c.active;
    await supabase.from('coupons').update({ active: next }).eq('id', c.id);
    setCoupons((prev) => prev.map((x) => x.id === c.id ? { ...x, active: next } : x));
  }

  async function remove(c: Coupon) {
    if (!confirm(`Delete coupon "${c.code}"?`)) return;
    await supabase.from('coupons').delete().eq('id', c.id);
    setCoupons((prev) => prev.filter((x) => x.id !== c.id));
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3">
        <div>
          <h2 className="font-display font-bold text-2xl text-ink-900 inline-flex items-center gap-2">
            <BadgePercent className="h-5 w-5 text-primary-500" /> {t('admin.coupons')}
          </h2>
          <p className="text-sm text-ink-500 mt-0.5">{coupons.length} coupons</p>
        </div>
        <button onClick={() => { setForm(blank); setFormError(''); setShowForm(true); }} className="btn-primary">
          <Plus className="h-4 w-4" /> {t('admin.newCoupons')}
        </button>
      </div>

      {loading ? (
        <div className="card p-6 text-sm text-ink-400">{t('common.loading')}</div>
      ) : coupons.length === 0 ? (
        <div className="card p-6 text-sm text-ink-500">{t('admin.noCoupons')}</div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-ink-50 text-ink-500 text-xs uppercase">
                <tr>
                  <th className="text-left p-3 font-semibold">{t('admin.couponCode')}</th>
                  <th className="text-left p-3 font-semibold">{t('admin.couponKind')}</th>
                  <th className="text-left p-3 font-semibold">{t('admin.couponValue')}</th>
                  <th className="text-left p-3 font-semibold">Uses</th>
                  <th className="text-left p-3 font-semibold">Valid</th>
                  <th className="text-left p-3 font-semibold">{t('admin.couponActive')}</th>
                  <th className="text-right p-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c.id} className="border-t border-ink-100 hover:bg-ink-50/50">
                    <td className="p-3 font-mono font-semibold text-ink-900">{c.code}</td>
                    <td className="p-3">
                      <span className={`chip ${c.kind === 'percent' ? 'bg-primary-50 text-primary-700' : 'bg-accent-50 text-accent-700'}`}>
                        {c.kind}
                      </span>
                    </td>
                    <td className="p-3 font-semibold">
                      {c.kind === 'percent' ? `${c.value}%` : `₹${c.value}`}
                    </td>
                    <td className="p-3 text-ink-600">
                      {c.uses}{c.max_uses > 0 ? ` / ${c.max_uses}` : ' / ∞'}
                    </td>
                    <td className="p-3 text-xs text-ink-500">
                      {timeAgo(c.valid_from)}{c.valid_until ? ` → ${new Date(c.valid_until).toLocaleDateString()}` : ''}
                    </td>
                    <td className="p-3">
                      <button onClick={() => toggleActive(c)} className={`h-7 w-7 rounded-lg flex items-center justify-center ${c.active ? 'bg-success-50 text-success-600' : 'bg-ink-100 text-ink-400'}`}>
                        <Power className="h-4 w-4" />
                      </button>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-end">
                        <button onClick={() => remove(c)} className="h-8 w-8 rounded-lg bg-ink-100 text-ink-600 hover:bg-error-500 hover:text-white flex items-center justify-center">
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

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/50 backdrop-blur-sm animate-fade-in" onClick={() => setShowForm(false)}>
          <div className="card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-lg text-ink-900">{t('admin.newCoupons')}</h3>
              <button onClick={() => setShowForm(false)} className="btn-ghost p-1.5"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={submit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.couponCode')}</label>
                <input
                  value={form.code ?? ''}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  required
                  className="input font-mono"
                  placeholder="SAVE10"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.couponKind')}</label>
                  <select value={form.kind ?? 'percent'} onChange={(e) => setForm({ ...form, kind: e.target.value as 'percent' | 'flat' })} className="input">
                    <option value="percent">{t('admin.couponPercent')}</option>
                    <option value="flat">{t('admin.couponFlat')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.couponValue')}</label>
                  <input type="number" min={1} value={form.value ?? 0} onChange={(e) => setForm({ ...form, value: Number(e.target.value) })} required className="input" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.couponMaxUses')}</label>
                <input type="number" min={0} value={form.max_uses ?? 0} onChange={(e) => setForm({ ...form, max_uses: Number(e.target.value) })} className="input" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.couponValidFrom')}</label>
                  <input
                    type="date"
                    value={form.valid_from ? form.valid_from.slice(0, 10) : ''}
                    onChange={(e) => setForm({ ...form, valid_from: e.target.value ? new Date(e.target.value).toISOString() : new Date().toISOString() })}
                    className="input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.couponValidUntil')}</label>
                  <input
                    type="date"
                    value={form.valid_until ? form.valid_until.slice(0, 10) : ''}
                    onChange={(e) => setForm({ ...form, valid_until: e.target.value ? new Date(e.target.value).toISOString() : null })}
                    className="input"
                  />
                </div>
              </div>
              {formError && <p className="text-sm text-error-600 bg-error-50 rounded-xl p-3">{formError}</p>}
              <label className="flex items-center gap-2 text-sm text-ink-700">
                <input type="checkbox" checked={form.active ?? true} onChange={(e) => setForm({ ...form, active: e.target.checked })} className="h-4 w-4 rounded border-ink-300 text-primary-600" />
                {t('admin.couponActive')}
              </label>
              <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? '...' : t('common.save')}</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
