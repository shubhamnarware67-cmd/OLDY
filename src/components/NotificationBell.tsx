import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n-provider';
import type { TranslationKey } from '@/lib/i18n';
import { timeAgo } from '@/lib/format';

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export function NotificationBell() {
  const { session } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);

  const enabled = !!session;

  useEffect(() => {
    if (!enabled) return;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function refresh() {
      const { data } = await supabase.from('notifications')
        .select('*').order('created_at', { ascending: false }).limit(15);
      const rows = (data as AppNotification[]) ?? [];
      setItems(rows);
      setUnread(rows.filter((r) => !r.read_at).length);
    }

    refresh();
    channel = supabase.channel('notifications-bell')
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications' },
        () => { refresh(); })
      .subscribe();

    return () => { if (channel) supabase.removeChannel(channel); };
  }, [enabled, session?.user.id]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  async function markAllRead() {
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
    setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })));
    setUnread(0);
  }

  async function markOneRead(n: AppNotification) {
    if (n.read_at) return;
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', n.id);
    setItems((prev) => prev.map((x) => x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x));
    setUnread((u) => Math.max(0, u - 1));
  }

  function openItem(n: AppNotification) {
    markOneRead(n);
    setOpen(false);
    if (n.link) navigate(n.link);
  }

  if (!enabled) return null;
  return (
    <div className="relative" ref={wrapRef}>
      <button onClick={() => setOpen(!open)} className="btn-ghost p-2 relative" aria-label={t('notif.title')}>
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-error-500 text-white text-[10px] font-bold flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 card p-0 overflow-hidden animate-fade-in z-50 max-w-[calc(100vw-2rem)]">
          <div className="flex items-center justify-between p-3 border-b border-ink-100">
            <p className="font-semibold text-sm text-ink-900">{t('notif.title')}</p>
            {unread > 0 && (
              <button onClick={markAllRead} className="text-xs text-primary-600 hover:underline inline-flex items-center gap-1">
                <CheckCheck className="h-3.5 w-3.5" /> {t('notif.markAll')}
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 ? (
              <p className="p-6 text-sm text-ink-400 text-center">{t('notif.empty')}</p>
            ) : items.map((n) => (
              <button key={n.id} onClick={() => openItem(n)}
                className={`w-full text-left p-3 border-b border-ink-50 last:border-0 hover:bg-ink-50 transition-colors ${!n.read_at ? 'bg-primary-50/40' : ''}`}>
                <div className="flex items-start gap-2">
                  {!n.read_at && <span className="mt-1.5 h-2 w-2 rounded-full bg-primary-500 shrink-0" />}
                  <div className="min-w-0">
                    <p className={`text-sm truncate ${n.read_at ? 'text-ink-700' : 'font-semibold text-ink-900'}`}>
                      {localizedTitle(n.type, t) ?? n.title}
                    </p>
                    <p className="text-xs text-ink-500 line-clamp-2">{n.body}</p>
                    <p className="text-[11px] text-ink-400 mt-0.5">{timeAgo(n.created_at)}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function localizedTitle(type: string, t: (k: TranslationKey) => string): string | null {
  const key = NOTIF_TYPE_KEYS[type];
  return key ? t(key as TranslationKey) : null;
}

const NOTIF_TYPE_KEYS: Record<string, TranslationKey> = {
  offer_received: 'notif.offerReceived',
  offer_accepted: 'notif.offerAccepted',
  offer_rejected: 'notif.offerRejected',
  listing_approved: 'notif.listingApproved',
  listing_rejected: 'notif.listingRejected',
  listing_sold: 'notif.listingSold',
  review_received: 'notif.reviewReceived',
  support_response: 'notif.supportResponse',
};
