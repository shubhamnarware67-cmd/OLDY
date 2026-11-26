import { useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ImagePlus, X, Loader2, CheckCircle2, AlertCircle, Tag } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Category, ListingCondition } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n-provider';

const MAX_IMAGES = 8;

export function SellPage() {
  const { t } = useI18n();
  const { session } = useAuth();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [condition, setCondition] = useState<ListingCondition>('used');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [isNegotiable, setIsNegotiable] = useState(true);
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    supabase.from('categories').select('*').order('name').then(({ data }) => setCategories(data ?? []));
  }, []);

  useEffect(() => {
    if (session?.user) {
      // prefill from profile
      supabase.from('profiles').select('city,state').eq('id', session.user.id).maybeSingle().then(({ data }) => {
        if (data) { setCity(data.city ?? ''); setState(data.state ?? ''); }
      });
    }
  }, [session?.user.id]);

  if (!session) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="card p-8">
          <Tag className="h-10 w-10 text-primary-500 mx-auto" />
          <h1 className="mt-4 font-display font-bold text-xl text-ink-900">{t('sell.loginFirst')}</h1>
          <Link to="/login" state={{ from: '/sell' }} className="btn-primary mt-5">{t('nav.login')}</Link>
        </div>
      </div>
    );
  }

  async function handleFiles(files: FileList | null) {
    if (!files || !session) return;
    if (images.length + files.length > MAX_IMAGES) {
      setError(`Max ${MAX_IMAGES} photos`);
      return;
    }
    setUploading(true);
    setError('');
    const uploaded: string[] = [];
    for (const file of Array.from(files)) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        setError('Only JPEG, PNG, WebP allowed');
        continue;
      }
      if (file.size > 5 * 1024 * 1024) { setError('Max 5MB per photo'); continue; }
      const ext = file.type.split('/')[1];
      const path = `${session.user.id}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('listings').upload(path, file, { cacheControl: '3600', upsert: false });
      if (upErr) { setError(upErr.message); continue; }
      const { data: pub } = supabase.storage.from('listings').getPublicUrl(path);
      uploaded.push(pub.publicUrl);
    }
    setImages((prev) => [...prev, ...uploaded].slice(0, MAX_IMAGES));
    setUploading(false);
  }

  function removeImage(idx: number) {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!title || !categoryId || !price || !description || !city || !state) {
      setError(t('sell.required'));
      return;
    }
    setSubmitting(true);
    const { data, error: insErr } = await supabase.from('listings').insert({
      title: title.trim(),
      category_id: categoryId,
      price: parseInt(price, 10),
      description: description.trim(),
      condition,
      city: city.trim(),
      state: state.trim(),
      is_negotiable: isNegotiable,
      image_urls: images,
      status: 'active',
    }).select('id').single();
    setSubmitting(false);
    if (insErr) { setError(insErr.message); return; }
    setSuccess(t('sell.success'));
    setTimeout(() => navigate(`/listing/${data.id}`), 800);
  }

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 py-8">
      <h1 className="font-display font-bold text-2xl text-ink-900">{t('sell.title')}</h1>
      <p className="text-sm text-ink-500 mt-1">{t('sell.subtitle')}</p>

      <form onSubmit={handleSubmit} className="mt-6 card p-6 space-y-5">
        {/* Images */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('sell.images')}</label>
          <p className="text-xs text-ink-400 mb-3">{t('sell.imagesHint')}</p>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {images.map((url, i) => (
              <div key={i} className="relative aspect-square rounded-xl overflow-hidden bg-ink-100 group">
                <img src={url} alt="" className="h-full w-full object-cover" />
                {i === 0 && <span className="absolute bottom-1 left-1 chip bg-primary-600 text-white text-[10px]">Cover</span>}
                <button type="button" onClick={() => removeImage(i)} className="absolute top-1 right-1 h-6 w-6 rounded-full bg-ink-900/70 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {images.length < MAX_IMAGES && (
              <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="aspect-square rounded-xl border-2 border-dashed border-ink-200 hover:border-primary-400 hover:bg-primary-50 flex flex-col items-center justify-center text-ink-400 hover:text-primary-600 transition-colors">
                {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
                <span className="text-[10px] mt-1">Add</span>
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => handleFiles(e.target.files)} />
        </div>

        <Field label={t('sell.titleField')}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} className="input" placeholder="e.g. iPhone 13 128GB — excellent condition" maxLength={80} />
        </Field>

        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t('sell.category')}>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="input">
              <option value="">Select...</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}{c.name_hi ? ` / ${c.name_hi}` : ''}</option>)}
            </select>
          </Field>
          <Field label={t('sell.price')}>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400">₹</span>
              <input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} className="input pl-8" placeholder="0" />
            </div>
          </Field>
        </div>

        <Field label={t('sell.description')}>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className="input resize-y" placeholder="Describe what you are selling — condition, age, included accessories, reason for selling..." maxLength={2000} />
        </Field>

        <div className="grid sm:grid-cols-3 gap-4">
          <Field label={t('sell.condition')}>
            <select value={condition} onChange={(e) => setCondition(e.target.value as ListingCondition)} className="input">
              <option value="new">New</option>
              <option value="like-new">Like New</option>
              <option value="used">Used</option>
            </select>
          </Field>
          <Field label={t('sell.city')}>
            <input value={city} onChange={(e) => setCity(e.target.value)} className="input" placeholder="Mumbai" />
          </Field>
          <Field label={t('sell.state')}>
            <input value={state} onChange={(e) => setState(e.target.value)} className="input" placeholder="Maharashtra" />
          </Field>
        </div>

        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={isNegotiable} onChange={(e) => setIsNegotiable(e.target.checked)} className="h-4 w-4 rounded text-primary-600 focus:ring-primary-500" />
          <span className="text-sm text-ink-700">{t('sell.negotiable')}</span>
        </label>

        {error && <div className="flex items-center gap-2 text-sm text-error-600 bg-error-50 rounded-xl p-3"><AlertCircle className="h-4 w-4" /> {error}</div>}
        {success && <div className="flex items-center gap-2 text-sm text-success-600 bg-success-50 rounded-xl p-3"><CheckCircle2 className="h-4 w-4" /> {success}</div>}

        <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : t('sell.submit')}
        </button>
      </form>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{label}</span>
      {children}
    </label>
  );
}
