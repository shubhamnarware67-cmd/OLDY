import { useEffect, useState } from 'react';
import { Tags, Plus, Pencil, Trash2, X, ChevronRight } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Category } from '@/lib/types';
import { useI18n } from '@/lib/i18n-provider';
import { timeAgo } from '@/lib/format';

const ICON_OPTIONS = ['Car', 'Home', 'Smartphone', 'Armchair', 'Briefcase', 'Wrench', 'Shirt', 'BookOpen', 'Dumbbell', 'Wheat', 'Tag', 'Tag'];

export function AdminCategoriesPage() {
  const { t } = useI18n();
  const [cats, setCats] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Category | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);

  const blank: Partial<Category> = { name: '', name_hi: '', slug: '', icon: 'Tag', parent_id: null };
  const [form, setForm] = useState<Partial<Category>>(blank);

  async function load() {
    setLoading(true);
    const { data } = await supabase.from('categories').select('*').order('name');
    setCats((data as Category[]) ?? []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  function openNew() {
    setEditing(null);
    setForm(blank);
    setShowForm(true);
  }

  function openEdit(c: Category) {
    setEditing(c);
    setForm(c);
    setShowForm(true);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name || !form.slug) return;
    setBusy(true);
    const payload = {
      name: form.name,
      name_hi: form.name_hi ?? null,
      slug: form.slug,
      icon: form.icon ?? 'Tag',
      parent_id: form.parent_id || null,
    };
    if (editing) {
      await supabase.from('categories').update(payload).eq('id', editing.id);
      setCats((prev) => prev.map((c) => c.id === editing.id ? { ...c, ...payload } : c));
    } else {
      const { data } = await supabase.from('categories').insert(payload).select('*').single();
      if (data) setCats((prev) => [...prev, data as Category]);
    }
    setBusy(false);
    setShowForm(false);
  }

  async function remove(c: Category) {
    if (!confirm(`Delete category "${c.name}"? Subcategories will be detached.`)) return;
    await supabase.from('categories').delete().eq('id', c.id);
    setCats((prev) => prev.filter((x) => x.id !== c.id));
  }

  const parents = cats.filter((c) => !c.parent_id);
  const childrenOf = (id: string) => cats.filter((c) => c.parent_id === id);

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3">
        <div>
          <h2 className="font-display font-bold text-2xl text-ink-900 inline-flex items-center gap-2"><Tags className="h-5 w-5 text-primary-500" /> {t('admin.categories')}</h2>
          <p className="text-sm text-ink-500 mt-0.5">{cats.length} categories</p>
        </div>
        <button onClick={openNew} className="btn-primary"><Plus className="h-4 w-4" /> {t('admin.newCategory')}</button>
      </div>

      {loading ? (
        <div className="card p-6 text-sm text-ink-400">{t('common.loading')}</div>
      ) : cats.length === 0 ? (
        <div className="card p-6 text-sm text-ink-500">{t('admin.noCategories')}</div>
      ) : (
        <div className="card overflow-hidden">
          <div className="divide-y divide-ink-100">
            {parents.map((p) => (
              <div key={p.id}>
                <div className="flex items-center gap-3 p-4 hover:bg-ink-50/50">
                  <span className="h-9 w-9 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center text-sm font-bold">{p.name?.[0]?.toUpperCase() ?? 'C'}</span>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-ink-900">{p.name} {p.name_hi && <span className="text-ink-400 text-sm">· {p.name_hi}</span>}</p>
                    <p className="text-xs text-ink-400">/{p.slug} · {timeAgo(p.created_at)}</p>
                  </div>
                  <button onClick={() => openEdit(p)} className="h-8 w-8 rounded-lg bg-ink-100 text-ink-600 hover:bg-primary-50 hover:text-primary-700 flex items-center justify-center"><Pencil className="h-4 w-4" /></button>
                  <button onClick={() => remove(p)} className="h-8 w-8 rounded-lg bg-ink-100 text-ink-600 hover:bg-error-500 hover:text-white flex items-center justify-center"><Trash2 className="h-4 w-4" /></button>
                </div>
                {childrenOf(p.id).length > 0 && (
                  <div className="pl-12 pb-2">
                    {childrenOf(p.id).map((ch) => (
                      <div key={ch.id} className="flex items-center gap-3 py-2 px-3 hover:bg-ink-50/50 rounded-lg">
                        <ChevronRight className="h-3.5 w-3.5 text-ink-300" />
                        <span className="text-sm text-ink-700 flex-1">{ch.name} {ch.name_hi && <span className="text-ink-400">· {ch.name_hi}</span>}</span>
                        <button onClick={() => openEdit(ch)} className="h-7 w-7 rounded-lg bg-ink-100 text-ink-600 hover:bg-primary-50 hover:text-primary-700 flex items-center justify-center"><Pencil className="h-3.5 w-3.5" /></button>
                        <button onClick={() => remove(ch)} className="h-7 w-7 rounded-lg bg-ink-100 text-ink-600 hover:bg-error-500 hover:text-white flex items-center justify-center"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/50 backdrop-blur-sm animate-fade-in" onClick={() => setShowForm(false)}>
          <div className="card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-lg text-ink-900">{editing ? t('admin.editCategory') : t('admin.newCategory')}</h3>
              <button onClick={() => setShowForm(false)} className="btn-ghost p-1.5"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={submit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.categoryName')}</label>
                <input value={form.name ?? ''} onChange={(e) => setForm({ ...form, name: e.target.value })} required className="input" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.categoryNameHi')}</label>
                <input value={form.name_hi ?? ''} onChange={(e) => setForm({ ...form, name_hi: e.target.value })} className="input" dir="auto" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.categorySlug')}</label>
                <input value={form.slug ?? ''} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/\s+/g, '-') })} required className="input" placeholder="e.g. electronics" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.categoryIcon')}</label>
                <select value={form.icon ?? 'Tag'} onChange={(e) => setForm({ ...form, icon: e.target.value })} className="input">
                  {ICON_OPTIONS.map((ic) => <option key={ic} value={ic}>{ic}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.categoryParent')}</label>
                <select value={form.parent_id ?? ''} onChange={(e) => setForm({ ...form, parent_id: e.target.value || null })} className="input">
                  <option value="">None (top-level)</option>
                  {parents.filter((p) => p.id !== editing?.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? '...' : t('common.save')}</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
