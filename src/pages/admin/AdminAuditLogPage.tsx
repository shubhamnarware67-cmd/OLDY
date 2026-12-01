import { useEffect, useMemo, useState } from 'react';
import {
  ScrollText, Filter, Download, Ban, ShieldCheck, ShieldOff,
  Flag, Settings, Ticket, Image, FileText, AlertTriangle,
  Calendar, X, Search, CalendarDays, CalendarRange,
  ChevronRight, Copy, Check, User, Hash, Clock, Braces, Target, ArrowLeft,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { AuditLog } from '@/lib/types';
import { useI18n } from '@/lib/i18n-provider';
import { timeAgo } from '@/lib/format';

interface AdminAuditRow extends AuditLog {
  actor?: { name: string } | null;
}

type ActionKey =
  | 'all'
  | 'user.ban' | 'user.verify' | 'user.unverify'
  | 'listing.moderation'
  | 'report.status'
  | 'setting.update';

type Severity = 'critical' | 'warning' | 'info' | 'success' | 'neutral';

const SEVERITY_META: Record<Severity, { label: string; dot: string; rowTint: string; rowBorder: string; legendChip: string }> = {
  critical: {
    label: 'Critical',
    dot: 'bg-error-500',
    rowTint: 'bg-error-50/40',
    rowBorder: 'border-l-4 border-error-500',
    legendChip: 'bg-error-100 text-error-700 border border-error-200',
  },
  warning: {
    label: 'Warning',
    dot: 'bg-warning-500',
    rowTint: 'bg-warning-50/40',
    rowBorder: 'border-l-4 border-warning-500',
    legendChip: 'bg-warning-100 text-warning-700 border border-warning-200',
  },
  info: {
    label: 'Info',
    dot: 'bg-primary-500',
    rowTint: 'bg-primary-50/30',
    rowBorder: 'border-l-4 border-primary-500',
    legendChip: 'bg-primary-50 text-primary-700',
  },
  success: {
    label: 'Positive',
    dot: 'bg-success-500',
    rowTint: 'bg-success-50/40',
    rowBorder: 'border-l-4 border-success-500',
    legendChip: 'bg-success-100 text-success-700 border border-success-200',
  },
  neutral: {
    label: 'Neutral',
    dot: 'bg-ink-300',
    rowTint: '',
    rowBorder: '',
    legendChip: 'bg-ink-100 text-ink-600',
  },
};

function severityFor(action: string): Severity {
  if (action === 'user.ban' || action === 'staff.remove' || action === 'listing.reject') return 'critical';
  if (action === 'user.unverify' || action === 'listing.moderation' || action === 'report.status') return 'warning';
  if (action === 'user.verify') return 'success';
  if (action === 'setting.update' || action === 'coupon' || action === 'banner' || action === 'staff.add' || action === 'staff.role') return 'info';
  return 'neutral';
}

const ACTION_FILTERS: ActionKey[] = [
  'all', 'user.ban', 'user.verify', 'user.unverify',
  'listing.moderation', 'report.status', 'setting.update',
];

interface BadgeStyle {
  label: string;
  icon: React.ReactNode;
  chip: string;
}

function badgeFor(action: string): BadgeStyle {
  switch (action) {
    case 'user.ban':
      return {
        label: 'User banned',
        icon: <Ban className="h-3.5 w-3.5" />,
        chip: 'bg-error-100 text-error-700 border border-error-200',
      };
    case 'user.verify':
      return {
        label: 'Seller verified',
        icon: <ShieldCheck className="h-3.5 w-3.5" />,
        chip: 'bg-success-100 text-success-700 border border-success-200',
      };
    case 'user.unverify':
      return {
        label: 'Verification removed',
        icon: <ShieldOff className="h-3.5 w-3.5" />,
        chip: 'bg-warning-100 text-warning-700 border border-warning-200',
      };
    case 'listing.moderation':
      return {
        label: 'Listing moderated',
        icon: <FileText className="h-3.5 w-3.5" />,
        chip: 'bg-primary-50 text-primary-700',
      };
    case 'report.status':
      return {
        label: 'Report updated',
        icon: <Flag className="h-3.5 w-3.5" />,
        chip: 'bg-accent-50 text-accent-700',
      };
    case 'setting.update':
      return {
        label: 'Settings changed',
        icon: <Settings className="h-3.5 w-3.5" />,
        chip: 'bg-ink-100 text-ink-700',
      };
    case 'coupon':
      return {
        label: 'Coupon',
        icon: <Ticket className="h-3.5 w-3.5" />,
        chip: 'bg-ink-100 text-ink-700',
      };
    case 'banner':
      return {
        label: 'Banner',
        icon: <Image className="h-3.5 w-3.5" />,
        chip: 'bg-ink-100 text-ink-700',
      };
    default:
      return {
        label: action,
        icon: <AlertTriangle className="h-3.5 w-3.5" />,
        chip: 'bg-ink-100 text-ink-600',
      };
  }
}

const FILTER_LABEL: Record<ActionKey, string> = {
  'all': 'All',
  'user.ban': 'Bans',
  'user.verify': 'Verifications',
  'user.unverify': 'Unverifications',
  'listing.moderation': 'Listing moderation',
  'report.status': 'Reports',
  'setting.update': 'Settings',
};

type DatePreset = 'all' | 'today' | '7d' | '30d' | 'custom';

function startOfDay(d: Date): string {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0).toISOString();
}
function endOfDay(d: Date): string {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).toISOString();
}

export function AdminAuditLogPage() {
  const { t } = useI18n();
  const [rawRows, setRawRows] = useState<AdminAuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<ActionKey>('all');
  const [preset, setPreset] = useState<DatePreset>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<Severity | 'all'>('all');
  const [selectedRow, setSelectedRow] = useState<AdminAuditRow | null>(null);
  const [copied, setCopied] = useState(false);

  const SEVERITY_FILTERS: (Severity | 'all')[] = ['all', 'critical', 'warning', 'success', 'info', 'neutral'];

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(id);
  }, [search]);

  async function load() {
    setLoading(true);
    let q = supabase.from('audit_logs')
      .select('*, actor:profiles!audit_logs_actor_id_fkey(name)')
      .order('created_at', { ascending: false }).limit(250);
    if (filter !== 'all') q = (q as any).eq('action', filter);

    let fromIso: string | null = null;
    let toIso: string | null = null;
    const now = new Date();
    if (preset === 'today') {
      fromIso = startOfDay(now);
      toIso = endOfDay(now);
    } else if (preset === '7d') {
      fromIso = new Date(now.getTime() - 7 * 86400000).toISOString();
      toIso = endOfDay(now);
    } else if (preset === '30d') {
      fromIso = new Date(now.getTime() - 30 * 86400000).toISOString();
      toIso = endOfDay(now);
    } else if (preset === 'custom') {
      if (fromDate) fromIso = startOfDay(new Date(fromDate));
      if (toDate) toIso = endOfDay(new Date(toDate));
    }
    if (fromIso) q = q.gte('created_at', fromIso);
    if (toIso) q = q.lte('created_at', toIso);

    const { data } = await q;
    setRawRows((data as AdminAuditRow[]) ?? []);
    setLoading(false);
  }

  useEffect(() => { load(); }, [filter, preset, fromDate, toDate]);

  const rows = useMemo(() => {
    let out = rawRows;
    if (severityFilter !== 'all') {
      out = out.filter((r) => severityFor(r.action) === severityFilter);
    }
    if (!debouncedSearch) return out;
    const needle = debouncedSearch.toLowerCase();
    return out.filter((r) => {
      if ((r.actor?.name ?? '').toLowerCase().includes(needle)) return true;
      if (r.target_type.toLowerCase().includes(needle)) return true;
      if ((r.target_id ?? '').toLowerCase().includes(needle)) return true;
      if (r.action.toLowerCase().includes(needle)) return true;
      if (JSON.stringify(r.detail ?? {}).toLowerCase().includes(needle)) return true;
      return false;
    });
  }, [rawRows, debouncedSearch, severityFilter]);

  function clearDates() {
    setPreset('all');
    setFromDate('');
    setToDate('');
  }

  const hasDateFilter = preset !== 'all';
  const hasSearch = debouncedSearch.length > 0;
  const dateRangeLabel = (() => {
    if (preset === 'all') return '';
    if (preset === 'today') return 'Today';
    if (preset === '7d') return 'Last 7 days';
    if (preset === '30d') return 'Last 30 days';
    if (fromDate && toDate) return `${fromDate} → ${toDate}`;
    if (fromDate) return `From ${fromDate}`;
    if (toDate) return `Up to ${toDate}`;
    return 'Custom (no dates set)';
  })();

  function exportCsv() {
    const header = ['time', 'actor', 'action', 'target_type', 'target_id', 'detail'];
    const lines = rows.map((r) => [
      new Date(r.created_at).toISOString(),
      r.actor?.name ?? '',
      r.action,
      r.target_type,
      r.target_id ?? '',
      JSON.stringify(r.detail ?? {}),
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
    const csv = [header.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `oldy-audit-${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  // extract a short human-readable summary from the jsonb detail
  function summary(r: AdminAuditRow): string {
    const d = r.detail ?? {};
    if (r.action === 'user.ban') {
      const banned = Array.isArray(d.is_banned) ? d.is_banned[1] : undefined;
      const name = typeof d.name === 'string' ? d.name : '';
      const reason = typeof d.banned_reason === 'string' ? d.banned_reason : '';
      if (banned === false) return `${name || 'User'} unbanned${reason ? ` · was: "${reason}"` : ''}`;
      return `${name || 'User'} banned${reason ? ` · "${reason}"` : ''}`;
    }
    if (r.action === 'user.verify' || r.action === 'user.unverify') {
      const name = typeof d.name === 'string' ? d.name : '';
      const arr = Array.isArray(d.verified) ? d.verified : [];
      const from = arr[0];
      const to = arr[1];
      return `${name || 'User'}: ${from ? 'verified' : 'unverified'} → ${to ? 'verified' : 'unverified'}`;
    }
    if (r.action === 'listing.moderation') {
      const title = typeof d.title === 'string' ? d.title : '';
      const arr = Array.isArray(d.moderation_status) ? d.moderation_status : [];
      return `${title || 'Listing'}: ${arr[0] ?? '—'} → ${arr[1] ?? '—'}`;
    }
    if (r.action === 'report.status') {
      const arr = Array.isArray(d.status) ? d.status : [];
      return `Report: ${arr[0] ?? '—'} → ${arr[1] ?? '—'}`;
    }
    return JSON.stringify(d);
  }

  const highlightCount = rows.filter((r) => severityFor(r.action) === 'critical').length;
  const severityCounts = useMemo(() => {
    const m: Record<Severity, number> = { critical: 0, warning: 0, success: 0, info: 0, neutral: 0 };
    for (const r of rawRows) m[severityFor(r.action)]++;
    return m;
  }, [rawRows]);
  const hasSeverityFilter = severityFilter !== 'all';

  useEffect(() => {
    if (!selectedRow) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedRow(null);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [selectedRow]);

  function copyJson() {
    if (!selectedRow) return;
    navigator.clipboard.writeText(JSON.stringify(selectedRow.detail ?? {}, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
        <div>
          <h2 className="font-display font-bold text-2xl text-ink-900 inline-flex items-center gap-2">
            <ScrollText className="h-5 w-5 text-primary-500" /> {t('admin.auditLog')}
          </h2>
          <p className="text-sm text-ink-500 mt-0.5">
            {rows.length}{(hasSearch || hasSeverityFilter) && rawRows.length !== rows.length ? ` of ${rawRows.length}` : ''} entries
            {hasDateFilter && <> · <span className="text-primary-600 font-medium">{dateRangeLabel}</span></>}
            {highlightCount > 0 && (
              <>
                {' · '}
                <span className="text-error-600 font-medium">{highlightCount} critical</span>
              </>
            )}
          </p>
        </div>
        <button onClick={exportCsv} disabled={rows.length === 0} className="btn-outline">
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      {/* Search bar */}
      <div className="card p-3 mb-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by admin name, target, action, or keyword in details..."
            className="input pl-9 pr-9 py-2 text-sm"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-700"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {hasSearch && (
          <p className="mt-2 text-xs text-ink-400">
            {rows.length > 0
              ? <>Matching <span className="text-ink-700 font-medium">"{debouncedSearch}"</span> in {rows.length} {rows.length === 1 ? 'entry' : 'entries'}</>
              : <>No matches for <span className="text-ink-700 font-medium">"{debouncedSearch}"</span> in the current filter window</>}
          </p>
        )}
      </div>

      {/* Severity legend */}
      <div className="card p-3 mb-4 flex items-center gap-2 flex-wrap text-xs">
        <span className="text-ink-500 font-semibold uppercase tracking-wide">Severity:</span>
        {(['critical', 'warning', 'success', 'info', 'neutral'] as Severity[]).map((s) => {
          const m = SEVERITY_META[s];
          return (
            <span key={s} className={`chip ${m.legendChip}`}>
              <span className={`h-2 w-2 rounded-full ${m.dot}`} />
              {m.label}
              {severityCounts[s] > 0 && <span className="opacity-70">({severityCounts[s]})</span>}
            </span>
          );
        })}
      </div>

      {/* Severity filter */}
      <div className="card p-3 mb-4 inline-flex items-center gap-1 flex-wrap">
        <span className="text-xs text-ink-500 font-semibold uppercase tracking-wide mr-2">Filter severity:</span>
        {SEVERITY_FILTERS.map((s) => {
          const isActive = severityFilter === s;
          const label = s === 'all' ? 'All' : SEVERITY_META[s as Severity].label;
          const activeClass = s === 'critical' ? 'bg-error-600 text-white'
            : s === 'warning' ? 'bg-warning-500 text-white'
            : s === 'success' ? 'bg-success-600 text-white'
            : s === 'info' ? 'bg-primary-600 text-white'
            : s === 'neutral' ? 'bg-ink-600 text-white'
            : 'bg-primary-600 text-white';
          return (
            <button
              key={s}
              onClick={() => setSeverityFilter(s)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${isActive ? activeClass : 'bg-ink-100 text-ink-600 hover:bg-ink-200'}`}
            >
              {s !== 'all' && <span className={`h-2 w-2 rounded-full ${SEVERITY_META[s as Severity].dot}`} />}
              {label}
            </button>
          );
        })}
        {hasSeverityFilter && (
          <button onClick={() => setSeverityFilter('all')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-ink-100 text-ink-500 hover:bg-error-50 hover:text-error-600 transition-colors">
            <X className="h-3.5 w-3.5" /> Clear
          </button>
        )}
      </div>

      <div className="card p-3 mb-4 flex items-center gap-2 flex-wrap">
        {/* Action filter chips */}
        <div className="inline-flex items-center gap-1 flex-wrap">
          <Filter className="h-4 w-4 text-ink-400 mr-1" />
          {ACTION_FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${filter === f ? 'bg-primary-600 text-white' : 'bg-ink-100 text-ink-600 hover:bg-ink-200'}`}
            >
              {FILTER_LABEL[f]}
            </button>
          ))}
        </div>

        <div className="h-5 w-px bg-ink-200 mx-1 hidden sm:block" />

        {/* Date quick-select buttons */}
        <div className="inline-flex items-center gap-1.5 flex-wrap">
          <Calendar className="h-4 w-4 text-ink-400 mr-0.5" />
          <button
            onClick={() => setPreset('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${preset === 'all' ? 'bg-primary-600 text-white' : 'bg-ink-100 text-ink-600 hover:bg-ink-200'}`}
          >
            All time
          </button>
          <div className="h-4 w-px bg-ink-200 mx-0.5" />
          <QuickSelect active={preset === 'today'} onClick={() => setPreset('today')} icon={<CalendarDays className="h-3.5 w-3.5" />} label="Today" />
          <QuickSelect active={preset === '7d'} onClick={() => setPreset('7d')} icon={<CalendarRange className="h-3.5 w-3.5" />} label="Last 7 days" badge="7d" />
          <QuickSelect active={preset === '30d'} onClick={() => setPreset('30d')} icon={<CalendarRange className="h-3.5 w-3.5" />} label="Last 30 days" badge="30d" />
          <div className="h-4 w-px bg-ink-200 mx-0.5" />
          <button
            onClick={() => setPreset('custom')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${preset === 'custom' ? 'bg-primary-600 text-white' : 'bg-ink-100 text-ink-600 hover:bg-ink-200'}`}
          >
            Custom
          </button>
        </div>

        {hasDateFilter && (
          <button onClick={clearDates} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-ink-100 text-ink-500 hover:bg-error-50 hover:text-error-600 transition-colors">
            <X className="h-3.5 w-3.5" /> Clear dates
          </button>
        )}
      </div>

      {/* Custom date inputs */}
      {preset === 'custom' && (
        <div className="card p-4 mb-4 flex items-end gap-3 flex-wrap">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">From</label>
            <input
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => setFromDate(e.target.value)}
              className="input py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">To</label>
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => setToDate(e.target.value)}
              className="input py-2 text-sm"
            />
          </div>
          <p className="text-xs text-ink-400 pb-2.5">
            {fromDate || toDate
              ? <>Showing events <span className="text-ink-700 font-medium">{dateRangeLabel}</span></>
              : 'Pick a start and/or end date to narrow the results.'}
          </p>
        </div>
      )}

      {loading ? (
        <div className="card p-6 text-sm text-ink-400">{t('common.loading')}</div>
      ) : rows.length === 0 ? (
        <div className="card p-6 text-sm text-ink-500">
          {hasSearch ? <>No events match "{debouncedSearch}". Try a different keyword or clear the search.</> : hasSeverityFilter ? <>No {SEVERITY_META[severityFilter as Severity].label.toLowerCase()} events in the current filter window.</> : t('admin.noAudit')}
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-ink-50 text-ink-500 text-xs uppercase">
                <tr>
                  <th className="text-left p-3 font-semibold w-10"></th>
                  <th className="text-left p-3 font-semibold">{t('admin.auditTime')}</th>
                  <th className="text-left p-3 font-semibold">{t('admin.auditActor')}</th>
                  <th className="text-left p-3 font-semibold">{t('admin.auditAction')}</th>
                  <th className="text-left p-3 font-semibold">{t('admin.auditTarget')}</th>
                  <th className="text-left p-3 font-semibold">Summary</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const b = badgeFor(r.action);
                  const sev = severityFor(r.action);
                  const sm = SEVERITY_META[sev];
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedRow(r)}
                      className={`border-t border-ink-100 hover:bg-ink-50/50 cursor-pointer transition-colors ${sm.rowBorder} ${sm.rowTint}`}
                    >
                      <td className="p-3 text-center">
                        <span className={`inline-block h-2.5 w-2.5 rounded-full ${sm.dot}`} title={sm.label} />
                      </td>
                      <td className="p-3 text-xs text-ink-500 whitespace-nowrap">{timeAgo(r.created_at)}</td>
                      <td className="p-3 text-ink-800 font-medium">{r.actor?.name ?? 'System'}</td>
                      <td className="p-3">
                        <span className={`inline-flex items-center gap-1.5 chip text-[10px] font-semibold ${b.chip}`}>
                          {b.icon}{b.label}
                        </span>
                      </td>
                      <td className="p-3 text-ink-700">
                        {r.target_type}
                        {r.target_id ? <span className="text-ink-400 font-mono text-xs"> #{r.target_id.slice(0, 8)}</span> : ''}
                      </td>
                      <td className="p-3 text-xs text-ink-600 max-w-md truncate" title={summary(r)}>
                        {summary(r)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedRow && (
        <AuditDetailModal
          row={selectedRow}
          onClose={() => setSelectedRow(null)}
          onCopy={copyJson}
          copied={copied}
        />
      )}
    </div>
  );
}

function QuickSelect({ active, onClick, icon, label, badge }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; badge?: string }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${active
        ? 'bg-primary-600 text-white border-primary-600 shadow-soft'
        : 'bg-white text-ink-700 border-ink-200 hover:border-primary-300 hover:bg-primary-50'}`}
    >
      {icon}
      {label}
      {badge && (
        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${active ? 'bg-white/25 text-white' : 'bg-ink-100 text-ink-500'}`}>
          {badge}
        </span>
      )}
    </button>
  );
}

function MetaItem({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 p-3 rounded-lg bg-ink-50/60 border border-ink-100">
      <div className="mt-0.5 text-ink-400">{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-semibold uppercase tracking-wide text-ink-400 mb-0.5">{label}</div>
        <div className="text-sm text-ink-800 break-words">{children}</div>
      </div>
    </div>
  );
}

function AuditDetailModal({ row, onClose, onCopy, copied }: { row: AdminAuditRow; onClose: () => void; onCopy: () => void; copied: boolean }) {
  const b = badgeFor(row.action);
  const sev = severityFor(row.action);
  const sm = SEVERITY_META[sev];
  const detailJson = JSON.stringify(row.detail ?? {}, null, 2);
  const created = new Date(row.created_at);

  function downloadJson() {
    const blob = new Blob([detailJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-${row.action}-${row.id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/50 backdrop-blur-sm animate-[fadeIn_0.15s_ease-out]"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between p-5 border-b border-ink-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`shrink-0 h-3 w-3 rounded-full ${sm.dot} mt-1`} />
            <div className="min-w-0">
              <h3 className="font-display font-bold text-lg text-ink-900 truncate">{b.label}</h3>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <span className={`inline-flex items-center gap-1.5 chip text-[10px] font-semibold ${b.chip}`}>
                  {b.icon}{row.action}
                </span>
                <span className={`inline-flex items-center gap-1.5 chip text-[10px] font-semibold ${sm.legendChip}`}>
                  <span className={`h-2 w-2 rounded-full ${sm.dot}`} />
                  {sm.label}
                </span>
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 ml-2 p-2 rounded-lg text-ink-400 hover:bg-ink-100 hover:text-ink-700 transition-colors"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-3">
          {/* Admin metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <MetaItem icon={<User className="h-4 w-4" />} label="Admin (Actor)">
              {row.actor?.name ?? 'System'}
              {row.actor_id && <span className="text-ink-400 font-mono text-xs block mt-0.5">{row.actor_id}</span>}
            </MetaItem>
            <MetaItem icon={<Clock className="h-4 w-4" />} label="Timestamp">
              {created.toLocaleString()}
              <span className="text-ink-400 text-xs block mt-0.5">{timeAgo(row.created_at)}</span>
            </MetaItem>
            <MetaItem icon={<Target className="h-4 w-4" />} label="Target Type">
              {row.target_type || '—'}
            </MetaItem>
            <MetaItem icon={<Hash className="h-4 w-4" />} label="Target ID">
              {row.target_id ? <span className="font-mono text-xs">{row.target_id}</span> : '—'}
            </MetaItem>
          </div>

          {/* Event ID */}
          <MetaItem icon={<FileText className="h-4 w-4" />} label="Event ID">
            <span className="font-mono text-xs text-ink-500">{row.id}</span>
          </MetaItem>

          {/* Full JSON payload */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-ink-700">
                <Braces className="h-4 w-4 text-primary-500" />
                Detail Payload (JSON)
              </div>
              <button
                onClick={onCopy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-ink-100 text-ink-600 hover:bg-primary-50 hover:text-primary-700 transition-colors"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied!' : 'Copy'}
              </button>
              <button
                onClick={downloadJson}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-ink-100 text-ink-600 hover:bg-primary-50 hover:text-primary-700 transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
            </div>
            <pre className="bg-ink-900 text-ink-100 rounded-xl p-4 text-xs leading-relaxed overflow-x-auto font-mono max-h-72">
              {detailJson}
            </pre>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-4 border-t border-ink-100 bg-ink-50/50">
          <p className="text-xs text-ink-400 inline-flex items-center gap-1.5">
            <ArrowLeft className="h-3.5 w-3.5" />
            Click outside or press Esc to close
          </p>
          <button onClick={onClose} className="btn-outline py-2 text-sm">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
