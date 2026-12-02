import { useEffect, useState } from 'react';
import { Settings, Save, CheckCircle2, ToggleLeft, ToggleRight, Image, Wrench, Flag } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n-provider';

interface MaintenanceValue { enabled: boolean; message: string }
interface FeatureFlagsValue { visualSearch: boolean; wallet: boolean; coupons: boolean }
interface BannerValue { title: string; subtitle: string; image_url: string; link_url: string }

const FLAG_KEYS: { key: keyof FeatureFlagsValue; label: string }[] = [
  { key: 'visualSearch', label: 'flagVisualSearch' },
  { key: 'wallet', label: 'flagWallet' },
  { key: 'coupons', label: 'flagCoupons' },
];

export function AdminSettingsPage() {
  const { t } = useI18n();
  const [maintenance, setMaintenance] = useState<MaintenanceValue>({ enabled: false, message: '' });
  const [flags, setFlags] = useState<FeatureFlagsValue>({ visualSearch: false, wallet: false, coupons: true });
  const [banner, setBanner] = useState<BannerValue>({ title: '', subtitle: '', image_url: '', link_url: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('app_settings').select('*');
      for (const row of data ?? []) {
        if (row.key === 'maintenance_mode') setMaintenance(row.value as MaintenanceValue);
        if (row.key === 'feature_flags') {
          const value = row.value as Partial<FeatureFlagsValue>;
          setFlags({ visualSearch: Boolean(value.visualSearch), wallet: Boolean(value.wallet), coupons: value.coupons !== false });
        }
        if (row.key === 'homepage_banner') setBanner(row.value as BannerValue);
      }
      setLoading(false);
    })();
  }, []);

  async function save() {
    setSaving(true);
    await supabase.from('app_settings').upsert([
      { key: 'maintenance_mode', value: maintenance as unknown as Record<string, unknown> },
      { key: 'feature_flags', value: flags as unknown as Record<string, unknown> },
      { key: 'homepage_banner', value: banner as unknown as Record<string, unknown> },
    ]);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  if (loading) return <div className="card p-6 text-sm text-ink-400">{t('common.loading')}</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
        <div>
          <h2 className="font-display font-bold text-2xl text-ink-900 inline-flex items-center gap-2"><Settings className="h-5 w-5 text-primary-500" /> {t('admin.settings')}</h2>
          <p className="text-sm text-ink-500 mt-0.5">Platform-wide configuration</p>
        </div>
        <button onClick={save} disabled={saving} className="btn-primary">
          {saved ? <CheckCircle2 className="h-4 w-4" /> : <Save className="h-4 w-4" />}
          {saved ? t('admin.settingsSaved') : t('admin.saveSettings')}
        </button>
      </div>

      <div className="space-y-4">
        {/* Maintenance mode */}
        <div className="card p-5">
          <h3 className="font-semibold text-ink-900 inline-flex items-center gap-2 mb-3"><Wrench className="h-4 w-4 text-warning-500" /> {t('admin.maintenanceMode')}</h3>
          <button
            onClick={() => setMaintenance({ ...maintenance, enabled: !maintenance.enabled })}
            className="flex items-center gap-2 text-sm"
          >
            {maintenance.enabled
              ? <ToggleRight className="h-8 w-8 text-warning-500" />
              : <ToggleLeft className="h-8 w-8 text-ink-300" />}
            <span className={maintenance.enabled ? 'text-warning-600 font-semibold' : 'text-ink-600'}>{maintenance.enabled ? 'Enabled — site is read-only' : 'Disabled — site is live'}</span>
          </button>
          <div className="mt-3">
            <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.maintenanceMessage')}</label>
            <input value={maintenance.message} onChange={(e) => setMaintenance({ ...maintenance, message: e.target.value })} placeholder="We'll be back shortly..." className="input" />
          </div>
        </div>

        {/* Feature flags */}
        <div className="card p-5">
          <h3 className="font-semibold text-ink-900 inline-flex items-center gap-2 mb-3"><Flag className="h-4 w-4 text-primary-500" /> {t('admin.featureFlags')}</h3>
          <div className="grid sm:grid-cols-2 gap-2">
            {FLAG_KEYS.map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setFlags({ ...flags, [key]: !flags[key] })}
                className="flex items-center gap-2.5 p-3 rounded-xl border border-ink-200 hover:border-primary-300 transition-colors text-left"
              >
                {flags[key]
                  ? <ToggleRight className="h-7 w-7 text-primary-600 shrink-0" />
                  : <ToggleLeft className="h-7 w-7 text-ink-300 shrink-0" />}
                <span className={`text-sm font-medium ${flags[key] ? 'text-ink-900' : 'text-ink-500'}`}>{t(`admin.${label}` as any)}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Homepage banner */}
        <div className="card p-5">
          <h3 className="font-semibold text-ink-900 inline-flex items-center gap-2 mb-3"><Image className="h-4 w-4 text-accent-500" /> {t('admin.homepageBanner')}</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.bannerTitle')}</label>
              <input value={banner.title} onChange={(e) => setBanner({ ...banner, title: e.target.value })} className="input" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.bannerSubtitle')}</label>
              <input value={banner.subtitle} onChange={(e) => setBanner({ ...banner, subtitle: e.target.value })} className="input" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.bannerImage')}</label>
              <input value={banner.image_url} onChange={(e) => setBanner({ ...banner, image_url: e.target.value })} placeholder="https://..." className="input" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.bannerLink')}</label>
              <input value={banner.link_url} onChange={(e) => setBanner({ ...banner, link_url: e.target.value })} placeholder="/browse" className="input" />
            </div>
          </div>
          {banner.image_url && (
            <div className="mt-3 rounded-xl overflow-hidden border border-ink-100">
              <img src={banner.image_url} alt="banner preview" className="h-32 w-full object-cover" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
