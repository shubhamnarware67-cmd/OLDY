import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag, CheckCircle2, XCircle, Eye, ExternalLink } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Report, ReportStatus } from '@/lib/types';
import { useI18n } from '@/lib/i18n-provider';
import { timeAgo } from '@/lib/format';

interface AdminReport extends Report {
  reporter?: { name: string } | null;
  listing?: { id: string; title: string } | null;
  target_user?: { name: string } | null;
}

export function AdminReportsPage() {
  const { t } = useI18n();
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | ReportStatus>('all');
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    let query = supabase.from('reports')
      .select('*, reporter:profiles!reports_reporter_id_fkey(name), listing:listings(id, title), target_user:profiles!reports_target_user_id_fkey(name)')
      .order('created_at', { ascending: false });
    if (filter !== 'all') query = query.eq('status', filter);
    const { data } = await query.limit(50);
    setReports((data as AdminReport[]) ?? []);
    setLoading(false);
  }

  useEffect(() => { load(); }, [filter]);

  async function setStatus(id: string, status: ReportStatus) {
    setBusy(id);
    await supabase.from('reports').update({
      status, resolved_at: new Date().toISOString(),
    }).eq('id', id);
    setReports((prev) => prev.map((r) => r.id === id ? { ...r, status } : r));
    setBusy(null);
  }

  const statusChip: Record<ReportStatus, string> = {
    open: 'bg-error-50 text-error-600',
    reviewing: 'bg-warning-50 text-warning-600',
    resolved: 'bg-success-50 text-success-600',
    dismissed: 'bg-ink-100 text-ink-600',
  };

  return (
    <div>
      <h2 className="font-display font-bold text-2xl text-ink-900 mb-4">{t('admin.reports')}</h2>

      <div className="card p-3 mb-4 inline-flex items-center gap-1 flex-wrap">
        {(['all', 'open', 'reviewing', 'resolved', 'dismissed'] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${filter === f ? 'bg-primary-600 text-white' : 'bg-ink-100 text-ink-600 hover:bg-ink-200'}`}>
            {f}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card p-6 text-sm text-ink-400">{t('common.loading')}</div>
      ) : reports.length === 0 ? (
        <div className="card p-6 text-sm text-ink-500">No reports.</div>
      ) : (
        <div className="space-y-3">
          {reports.map((r) => (
            <div key={r.id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`chip ${statusChip[r.status]}`}>{r.status}</span>
                    <span className="chip bg-ink-100 text-ink-700"><Flag className="h-3 w-3" /> {r.reason}</span>
                    <span className="text-xs text-ink-400">{timeAgo(r.created_at)}</span>
                  </div>
                  {r.detail && <p className="mt-2 text-sm text-ink-700">{r.detail}</p>}
                  <div className="mt-2 text-xs text-ink-500">
                    <span>By <strong>{r.reporter?.name ?? 'User'}</strong></span>
                    {r.listing && <> · <Link to={`/listing/${r.listing.id}`} className="text-primary-600 hover:underline inline-flex items-center gap-0.5">{r.listing.title} <ExternalLink className="h-3 w-3" /></Link></>}
                    {r.target_user && <> · about <strong>{r.target_user.name}</strong></>}
                  </div>
                </div>
                {r.status === 'open' || r.status === 'reviewing' ? (
                  <div className="flex items-center gap-1 shrink-0">
                    {r.status === 'open' && (
                      <button onClick={() => setStatus(r.id, 'reviewing')} disabled={busy === r.id} className="chip bg-warning-50 text-warning-600 hover:bg-warning-500 hover:text-white">
                        <Eye className="h-3 w-3" /> {t('admin.reviewing')}
                      </button>
                    )}
                    <button onClick={() => setStatus(r.id, 'resolved')} disabled={busy === r.id} className="chip bg-success-50 text-success-600 hover:bg-success-500 hover:text-white">
                      <CheckCircle2 className="h-3 w-3" /> {t('admin.resolve')}
                    </button>
                    <button onClick={() => setStatus(r.id, 'dismissed')} disabled={busy === r.id} className="chip bg-ink-100 text-ink-600 hover:bg-ink-500 hover:text-white">
                      <XCircle className="h-3 w-3" /> {t('admin.dismiss')}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
