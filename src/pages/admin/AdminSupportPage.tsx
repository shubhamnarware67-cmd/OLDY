import { useEffect, useState } from 'react';
import { Ticket, X, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { SupportTicket } from '@/lib/types';
import { useI18n } from '@/lib/i18n-provider';
import { timeAgo } from '@/lib/format';

type StatusFilter = 'all' | 'open' | 'pending' | 'resolved' | 'closed';
const STATUS_FILTERS: StatusFilter[] = ['all', 'open', 'pending', 'resolved', 'closed'];

const PRIORITY_STYLE: Record<SupportTicket['priority'], string> = {
  low: 'bg-ink-100 text-ink-600',
  normal: 'bg-primary-50 text-primary-700',
  high: 'bg-error-50 text-error-600',
};

const STATUS_STYLE: Record<SupportTicket['status'], string> = {
  open: 'bg-error-50 text-error-600',
  pending: 'bg-warning-50 text-warning-600',
  resolved: 'bg-success-50 text-success-600',
  closed: 'bg-ink-100 text-ink-600',
};

interface AdminTicket extends SupportTicket {
  user?: { name: string } | null;
}

export function AdminSupportPage() {
  const { t } = useI18n();
  const [tickets, setTickets] = useState<AdminTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [active, setActive] = useState<AdminTicket | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    let q = supabase.from('support_tickets')
      .select('*, user:profiles!support_tickets_user_id_fkey(name)')
      .order('created_at', { ascending: false });
    if (filter !== 'all') q = q.eq('status', filter);
    const { data } = await q.limit(50);
    setTickets((data as AdminTicket[]) ?? []);
    setLoading(false);
  }

  useEffect(() => { load(); }, [filter]);

  async function setStatus(id: string, status: SupportTicket['status']) {
    setBusy(true);
    const update: Partial<SupportTicket> = { status, resolved_at: status === 'resolved' || status === 'closed' ? new Date().toISOString() : null };
    await supabase.from('support_tickets').update(update).eq('id', id);
    setTickets((prev) => prev.map((x) => x.id === id ? { ...x, ...update } : x));
    if (active?.id === id) setActive({ ...active, ...update });
    setBusy(false);
  }

  async function setPriority(id: string, priority: SupportTicket['priority']) {
    await supabase.from('support_tickets').update({ priority }).eq('id', id);
    setTickets((prev) => prev.map((x) => x.id === id ? { ...x, priority } : x));
    if (active?.id === id) setActive({ ...active, priority });
  }

  const openCount = tickets.filter((x) => x.status === 'open' || x.status === 'pending').length;

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
        <div>
          <h2 className="font-display font-bold text-2xl text-ink-900 inline-flex items-center gap-2">
            <Ticket className="h-5 w-5 text-primary-500" /> {t('admin.support')}
          </h2>
          <p className="text-sm text-ink-500 mt-0.5">
            {tickets.length} tickets · <span className="text-warning-600 font-medium">{openCount} {t('admin.pendingTickets').toLowerCase()}</span>
          </p>
        </div>
      </div>

      <div className="card p-3 mb-4 inline-flex items-center gap-1 flex-wrap">
        {STATUS_FILTERS.map((f) => (
          <button key={f} onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${filter === f ? 'bg-primary-600 text-white' : 'bg-ink-100 text-ink-600 hover:bg-ink-200'}`}>
            {f}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card p-6 text-sm text-ink-400">{t('common.loading')}</div>
      ) : tickets.length === 0 ? (
        <div className="card p-6 text-sm text-ink-500">{t('admin.noTickets')}</div>
      ) : (
        <div className="space-y-2">
          {tickets.map((tk) => (
            <button
              key={tk.id}
              onClick={() => setActive(tk)}
              className="card p-4 w-full text-left hover:shadow-soft transition-all flex items-center gap-3"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-semibold text-ink-900 truncate">{tk.subject}</p>
                  <span className={`chip text-[10px] ${PRIORITY_STYLE[tk.priority]}`}>{tk.priority}</span>
                </div>
                <p className="text-xs text-ink-500 mt-0.5 truncate">
                  {tk.user?.name ?? 'User'} · {timeAgo(tk.created_at)}
                </p>
              </div>
              <span className={`chip ${STATUS_STYLE[tk.status]} capitalize`}>{tk.status}</span>
            </button>
          ))}
        </div>
      )}

      {active && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/50 backdrop-blur-sm animate-fade-in" onClick={() => setActive(null)}>
          <div className="card p-6 w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-lg text-ink-900">{active.subject}</h3>
              <button onClick={() => setActive(null)} className="btn-ghost p-1.5"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex items-center gap-2 text-xs text-ink-500 mb-3">
              <span>{active.user?.name ?? 'User'}</span>
              <span>·</span>
              <span>{timeAgo(active.created_at)}</span>
              <span className={`chip ml-auto ${STATUS_STYLE[active.status]} capitalize`}>{active.status}</span>
            </div>
            <div className="rounded-xl bg-ink-50 p-4 text-sm text-ink-700 whitespace-pre-line">
              {active.body || <span className="text-ink-400 inline-flex items-center gap-1"><AlertCircle className="h-3.5 w-3.5" /> No detail provided</span>}
            </div>

            <div className="mt-4">
              <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.ticketPriority')}</label>
              <div className="inline-flex gap-1">
                {(['low', 'normal', 'high'] as const).map((p) => (
                  <button key={p} onClick={() => setPriority(active.id, p)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${active.priority === p ? 'bg-primary-600 text-white' : 'bg-ink-100 text-ink-600 hover:bg-ink-200'}`}>
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 flex gap-2 flex-wrap">
              {active.status !== 'resolved' && (
                <button onClick={() => setStatus(active.id, 'resolved')} disabled={busy} className="btn-outline text-success-600 border-success-500/30">
                  {t('admin.resolve')}
                </button>
              )}
              {active.status !== 'closed' && (
                <button onClick={() => setStatus(active.id, 'closed')} disabled={busy} className="btn-outline">
                  {t('admin.markClosed')}
                </button>
              )}
              {active.status !== 'pending' && (
                <button onClick={() => setStatus(active.id, 'pending')} disabled={busy} className="btn-outline text-warning-600 border-warning-500/30">
                  {t('admin.reviewing')}
                </button>
              )}
              {active.status !== 'open' && (
                <button onClick={() => setStatus(active.id, 'open')} disabled={busy} className="btn-outline text-error-600 border-error-500/30">
                  Reopen
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
