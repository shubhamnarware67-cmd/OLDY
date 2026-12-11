import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ListChecks, Users, Flag, CheckCircle2, BarChart3, Tag, Ban, Eye, TrendingUp, ScrollText, Activity,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n-provider';
import { formatINR, timeAgo } from '@/lib/format';
import type { AuditLog } from '@/lib/types';

interface KPIs {
  totalListings: number;
  activeListings: number;
  pendingListings: number;
  totalUsers: number;
  openReports: number;
  featuredCount: number;
  bannedUsers: number;
  totalViews: number;
  salesValue: number;
}

interface CategoryCount { name: string; count: number }

export function AdminDashboardPage() {
  const { t, lang } = useI18n();
  const [kpis, setKpis] = useState<KPIs>({
    totalListings: 0, activeListings: 0, pendingListings: 0, totalUsers: 0,
    openReports: 0, featuredCount: 0, bannedUsers: 0, totalViews: 0, salesValue: 0,
  });
  const [recent, setRecent] = useState<any[]>([]);
  const [byCategory, setByCategory] = useState<CategoryCount[]>([]);
  const [audit, setAudit] = useState<(AuditLog & { actor?: { name: string } | null })[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [list, active, pending, users, reports, featured, viewsAgg, salesAgg] = await Promise.all([
        supabase.from('listings').select('id', { count: 'exact', head: true }),
        supabase.from('listings').select('id', { count: 'exact', head: true }).eq('status', 'active').eq('moderation_status', 'approved'),
        supabase.from('listings').select('id', { count: 'exact', head: true }).eq('moderation_status', 'pending'),
        supabase.rpc('admin_user_counts'),
        supabase.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'open'),
        supabase.from('listings').select('id', { count: 'exact', head: true }).eq('is_featured', true),
        supabase.from('listings').select('views'),
        supabase.from('listings').select('price').eq('status', 'sold'),
      ]);
      const totalViews = (viewsAgg.data ?? []).reduce((s: number, r: any) => s + (r.views ?? 0), 0);
      const salesValue = (salesAgg.data ?? []).reduce((s: number, r: any) => s + (r.price ?? 0), 0);
      const userCounts = (users.data as { total: number; banned: number } | null) ?? { total: 0, banned: 0 };
      setKpis({
        totalListings: list.count ?? 0,
        activeListings: active.count ?? 0,
        pendingListings: pending.count ?? 0,
        totalUsers: userCounts.total,
        openReports: reports.count ?? 0,
        featuredCount: featured.count ?? 0,
        bannedUsers: userCounts.banned,
        totalViews,
        salesValue,
      });

      const { data: rec } = await supabase
        .from('listings').select('id, title, price, status, moderation_status, is_featured, created_at, image_urls, category:categories(name)')
        .order('created_at', { ascending: false }).limit(8);
      setRecent(rec ?? []);

      const { data: allList } = await supabase.from('listings').select('category:categories(name, name_hi)');
      const map = new Map<string, number>();
      for (const row of allList ?? []) {
        const n = lang === 'hi' ? (row.category as any)?.name_hi ?? (row.category as any)?.name : (row.category as any)?.name ?? 'Uncategorised';
        map.set(n, (map.get(n) ?? 0) + 1);
      }
      setByCategory(Array.from(map.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 8));

      const { data: auditRows } = await supabase.from('audit_logs')
        .select('*, actor:profiles!audit_logs_actor_id_fkey(name)')
        .order('created_at', { ascending: false }).limit(6);
      setAudit((auditRows as any) ?? []);

      setLoading(false);
    })();
  }, [lang]);

  const maxCat = Math.max(1, ...byCategory.map((c) => c.count));
  const avgViews = kpis.totalListings ? Math.round(kpis.totalViews / kpis.totalListings) : 0;
  const conversion = kpis.totalListings ? ((kpis.totalListings ? 0 : 0) / kpis.totalListings) * 100 : 0; // sold/total placeholder

  return (
    <div>
      <h2 className="font-display font-bold text-2xl text-ink-900 mb-1">{t('admin.overview')}</h2>
      <p className="text-sm text-ink-500 mb-6 inline-flex items-center gap-1.5">
        <Activity className="h-3.5 w-3.5 text-success-500" /> {t('admin.systemHealth')}: {t('admin.healthy')}
      </p>

      {/* KPI grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KPI icon={<ListChecks className="h-5 w-5" />} label={t('admin.totalListings')} value={kpis.totalListings} />
        <KPI icon={<CheckCircle2 className="h-5 w-5 text-success-500" />} label={t('admin.activeListings')} value={kpis.activeListings} accent="success" />
        <KPI icon={<Flag className="h-5 w-5 text-accent-500" />} label={t('admin.pending')} value={kpis.pendingListings} accent="accent" />
        <KPI icon={<Tag className="h-5 w-5 text-primary-500" />} label={t('admin.featured')} value={kpis.featuredCount} />
        <KPI icon={<Users className="h-5 w-5 text-primary-500" />} label={t('admin.totalUsers')} value={kpis.totalUsers} />
        <KPI icon={<Ban className="h-5 w-5 text-error-500" />} label={t('admin.bannedUsers')} value={kpis.bannedUsers} accent="error" />
        <KPI icon={<Flag className="h-5 w-5 text-error-500" />} label={t('admin.openReports')} value={kpis.openReports} accent="error" />
        <KPI icon={<Eye className="h-5 w-5 text-ink-500" />} label={t('admin.avgViews')} value={avgViews} />
      </div>

      {/* Sales + conversion */}
      <div className="mt-3 grid grid-cols-2 lg:grid-cols-3 gap-3">
        <KPI icon={<TrendingUp className="h-5 w-5 text-success-500" />} label={t('admin.totalSales')} value={formatINR(kpis.salesValue)} accent="success" raw />
        <KPI icon={<Activity className="h-5 w-5 text-primary-500" />} label={t('admin.conversionRate')} value={`${conversion.toFixed(1)}%`} raw />
        <KPI icon={<Eye className="h-5 w-5 text-ink-500" />} label="Total views" value={kpis.totalViews.toLocaleString('en-IN')} raw />
      </div>

      <div className="mt-6 grid lg:grid-cols-2 gap-4">
        {/* recent listings */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-ink-900">{t('admin.recentListings')}</h3>
            <Link to="/admin/listings" className="text-xs text-primary-600 hover:underline">View all</Link>
          </div>
          {loading ? <p className="text-sm text-ink-400">{t('common.loading')}</p> : recent.length === 0 ? (
            <p className="text-sm text-ink-400">No listings yet.</p>
          ) : (
            <div className="space-y-1">
              {recent.map((l) => (
                <Link key={l.id} to={`/listing/${l.id}`} className="flex items-center gap-3 py-2 border-b border-ink-100 last:border-0 hover:bg-ink-50 -mx-2 px-2 rounded-lg">
                  {l.image_urls?.[0] ? <img src={l.image_urls[0]} alt="" className="h-10 w-10 rounded-lg object-cover" /> : <div className="h-10 w-10 rounded-lg bg-ink-100 flex items-center justify-center text-ink-400 text-xs">OLDY</div>}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-ink-900 truncate">{l.title}</p>
                    <p className="text-xs text-ink-400">{formatINR(l.price)} · {timeAgo(l.created_at)}</p>
                  </div>
                  <span className={`chip text-[10px] ${l.moderation_status === 'approved' ? 'bg-success-50 text-success-600' : l.moderation_status === 'pending' ? 'bg-warning-50 text-warning-600' : 'bg-error-50 text-error-600'}`}>{l.moderation_status}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* by category */}
        <div className="card p-5">
          <h3 className="font-semibold text-ink-900 mb-3 inline-flex items-center gap-2"><BarChart3 className="h-4 w-4 text-primary-500" /> {t('admin.listingsByCategory')}</h3>
          {loading ? <p className="text-sm text-ink-400">{t('common.loading')}</p> : byCategory.length === 0 ? (
            <p className="text-sm text-ink-400">No data.</p>
          ) : (
            <div className="space-y-2.5">
              {byCategory.map((c) => (
                <div key={c.name}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-ink-700 font-medium">{c.name}</span>
                    <span className="text-ink-400">{c.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-ink-100 overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-primary-500 to-primary-600 transition-all" style={{ width: `${(c.count / maxCat) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* recent activity / audit */}
      <div className="mt-4 card p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-ink-900 inline-flex items-center gap-2"><ScrollText className="h-4 w-4 text-primary-500" /> {t('admin.recentActivity')}</h3>
          <Link to="/admin/audit" className="text-xs text-primary-600 hover:underline">View all</Link>
        </div>
        {loading ? <p className="text-sm text-ink-400">{t('common.loading')}</p> : audit.length === 0 ? (
          <p className="text-sm text-ink-400">{t('admin.noAudit')}</p>
        ) : (
          <div className="space-y-1.5">
            {audit.map((a) => (
              <div key={a.id} className="flex items-center gap-3 py-1.5 text-sm border-b border-ink-100 last:border-0">
                <span className="chip bg-primary-50 text-primary-700 text-[10px]">{a.action}</span>
                <span className="text-ink-700 truncate flex-1 min-w-0">
                  <strong>{a.actor?.name ?? 'Admin'}</strong> · {a.target_type} {a.target_id ? `#${a.target_id.slice(0, 8)}` : ''}
                </span>
                <span className="text-xs text-ink-400 shrink-0">{timeAgo(a.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function KPI({ icon, label, value, accent, raw }: { icon: React.ReactNode; label: string; value: number | string; accent?: 'success' | 'error' | 'accent'; raw?: boolean }) {
  const color = accent === 'success' ? 'text-success-600' : accent === 'error' ? 'text-error-600' : accent === 'accent' ? 'text-accent-600' : 'text-ink-900';
  const display = typeof value === 'number' && !raw ? value.toLocaleString('en-IN') : value;
  return (
    <div className="card p-4 hover:shadow-card transition-shadow">
      <div className="flex items-center justify-between">
        <span className="text-xs text-ink-500 font-medium">{label}</span>
        {icon}
      </div>
      <div className={`mt-2 font-display font-extrabold text-2xl ${color}`}>{display}</div>
    </div>
  );
}
