import { useEffect, useState } from 'react';
import { Image, Plus, Trash2, X, Power, GripVertical } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Banner } from '@/lib/types';
import { useI18n } from '@/lib/i18n-provider';

const POSITIONS: Banner['position'][] = ['hero', 'top', 'mid', 'footer'];

const blank: Partial<Banner> = {
  title: '', subtitle: '', image_url: '', link_url: '',
  position: 'top', active: true, sort_order: 0,
};

export function AdminBannersPage() {
  const { t } = useI18n();
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Banner | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Partial<Banner>>(blank);

  async function load() {
    setLoading(true);
    const { data } = await supabase.from('banners').select('*').order('sort_order', { ascending: true });
    setBanners((data as Banner[]) ?? []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  function openNew() { setEditing(null); setForm(blank); setShowForm(true); }
  function openEdit(b: Banner) { setEditing(b); setForm(b); setShowForm(true); }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title) return;
    setBusy(true);
    const payload = {
      title: form.title,
      subtitle: form.subtitle ?? '',
      image_url: form.image_url || null,
      link_url: form.link_url || null,
      position: form.position ?? 'top',
      active: form.active ?? true,
      sort_order: Number(form.sort_order) || 0,
    };
    if (editing) {
      await supabase.from('banners').update(payload).eq('id', editing.id);
      setBanners((prev) => prev.map((x) => x.id === editing.id ? { ...x, ...payload } : x));
    } else {
      const { data } = await supabase.from('banners').insert(payload).select('*').single();
      if (data) setBanners((prev) => [...prev, data as Banner]);
    }
    setBusy(false);
    setShowForm(false);
  }

  async function toggleActive(b: Banner) {
    const next = !b.active;
    await supabase.from('banners').update({ active: next }).eq('id', b.id);
    setBanners((prev) => prev.map((x) => x.id === b.id ? { ...x, active: next } : x));
  }

  async function remove(b: Banner) {
    if (!confirm(`Delete banner "${b.title}"?`)) return;
    await supabase.from('banners').delete().eq('id', b.id);
    setBanners((prev) => prev.filter((x) => x.id !== b.id));
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3">
        <div>
          <h2 className="font-display font-bold text-2xl text-ink-900 inline-flex items-center gap-2">
            <Image className="h-5 w-5 text-primary-500" /> {t('admin.banners')}
          </h2>
          <p className="text-sm text-ink-500 mt-0.5">{banners.length} banners</p>
        </div>
        <button onClick={openNew} className="btn-primary">
          <Plus className="h-4 w-4" /> {t('admin.newBanner')}
        </button>
      </div>

      {loading ? (
        <div className="card p-6 text-sm text-ink-400">{t('common.loading')}</div>
      ) : banners.length === 0 ? (
        <div className="card p-6 text-sm text-ink-500">{t('admin.noBanners')}</div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {banners.map((b) => (
            <div key={b.id} className={`card overflow-hidden ${!b.active ? 'opacity-60' : ''}`}>
              {b.image_url ? (
                <img src={b.image_url} alt={b.title} className="h-32 w-full object-cover" />
              ) : (
                <div className="h-32 w-full bg-gradient-to-br from-primary-100 to-accent-50 flex items-center justify-center">
                  <Image className="h-8 w-8 text-ink-300" />
                </div>
              )}
              <div className="p-4">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="chip bg-primary-50 text-primary-700 text-[10px]">{b.position}</span>
                  <span className="chip bg-ink-100 text-ink-600 text-[10px]">#{b.sort_order}</span>
                  {!b.active && <span className="chip bg-ink-100 text-ink-500 text-[10px]">inactive</span>}
                </div>
                <h3 className="mt-2 font-semibold text-ink-900 line-clamp-1">{b.title}</h3>
                {b.subtitle && <p className="text-xs text-ink-500 line-clamp-1">{b.subtitle}</p>}
                {b.link_url && <p className="text-xs text-primary-600 mt-1 truncate">{b.link_url}</p>}
                <div className="mt-3 flex items-center gap-1">
                  <button onClick={() => openEdit(b)} className="btn-ghost text-xs px-3 py-2">{t('common.edit')}</button>
                  <button onClick={() => toggleActive(b)} className={`h-8 w-8 rounded-lg flex items-center justify-center ${b.active ? 'bg-success-50 text-success-600' : 'bg-ink-100 text-ink-400'}`}>
                    <Power className="h-4 w-4" />
                  </button>
                  <button onClick={() => remove(b)} className="h-8 w-8 rounded-lg bg-ink-100 text-ink-600 hover:bg-error-500 hover:text-white flex items-center justify-center ml-auto">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/50 backdrop-blur-sm animate-fade-in" onClick={() => setShowForm(false)}>
          <div className="card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-lg text-ink-900">{editing ? t('common.edit') : t('admin.newBanner')}</h3>
              <button onClick={() => setShowForm(false)} className="btn-ghost p-1.5"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={submit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.bannerTitle')}</label>
                <input value={form.title ?? ''} onChange={(e) => setForm({ ...form, title: e.target.value })} required className="input" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.bannerSubtitle')}</label>
                <input value={form.subtitle ?? ''} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} className="input" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.bannerImage')}</label>
                <input value={form.image_url ?? ''} onChange={(e) => setForm({ ...form, image_url: e.target.value })} placeholder="https://..." className="input" />
                {form.image_url && <img src={form.image_url} alt="preview" className="mt-2 h-20 w-full object-cover rounded-lg" />}
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.bannerLink')}</label>
                <input value={form.link_url ?? ''} onChange={(e) => setForm({ ...form, link_url: e.target.value })} placeholder="/browse" className="input" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.bannerPosition')}</label>
                  <select value={form.position ?? 'top'} onChange={(e) => setForm({ ...form, position: e.target.value as Banner['position'] })} className="input">
                    {POSITIONS.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.bannerSort')}</label>
                  <input type="number" min={0} value={form.sort_order ?? 0} onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })} className="input" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-ink-700">
                <input type="checkbox" checked={form.active ?? true} onChange={(e) => setForm({ ...form, active: e.target.checked })} className="h-4 w-4 rounded border-ink-300 text-primary-600" />
                {t('admin.bannerActive')}
              </label>
              <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? '...' : t('common.save')}</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
