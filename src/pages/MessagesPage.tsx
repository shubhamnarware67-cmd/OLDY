import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Send, MessageCircle, ArrowLeft, LogIn } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Conversation, Message, Listing, Profile } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n-provider';
import { timeAgo } from '@/lib/format';
import { EmptyState } from '@/components/ListingGrid';

interface ConversationRow extends Conversation {
  listing?: Pick<Listing, 'id' | 'title' | 'image_urls'>;
  buyer?: Pick<Profile, 'id' | 'name'>;
  seller?: Pick<Profile, 'id' | 'name'>;
  last_message?: Pick<Message, 'body' | 'created_at'>;
}

export function MessagesPage() {
  const { session } = useAuth();
  const { t } = useI18n();
  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!session) { setLoading(false); return; }
    (async () => {
      const { data } = await supabase
        .from('conversations').select(`
          *,
          listing:listings(id, title, image_urls),
          buyer:profiles!conversations_buyer_id_fkey(id, name),
          seller:profiles!conversations_seller_id_fkey(id, name),
          last_message:messages(body, created_at)
        `)
        .or(`buyer_id.eq.${session.user.id},seller_id.eq.${session.user.id}`)
        .order('last_message_at', { ascending: false });
      setConversations((data as ConversationRow[]) ?? []);
      setLoading(false);
    })();
  }, [session?.user.id]);

  // real-time new messages
  useEffect(() => {
    if (!session) return;
    const channel = supabase
      .channel('messages-realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const msg = payload.new as Message;
        setMessages((prev) => [...prev, msg]);
        // refresh conversations list ordering
        setConversations((prev) => prev.map((c) => c.id === msg.conversation_id
          ? { ...c, last_message_at: msg.created_at, last_message: { body: msg.body, created_at: msg.created_at } }
          : c).sort((a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()));
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [session?.user.id]);

  // load messages for active conversation
  useEffect(() => {
    if (!activeId) { setMessages([]); return; }
    (async () => {
      const { data } = await supabase
        .from('messages').select('*').eq('conversation_id', activeId).order('created_at', { ascending: true });
      setMessages((data as Message[]) ?? []);
      // mark as read if I'm the recipient
      if (session) {
        await supabase.from('messages').update({ read_at: new Date().toISOString() })
          .eq('conversation_id', activeId).neq('sender_id', session.user.id).is('read_at', null);
      }
    })();
  }, [activeId, session?.user.id]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim() || !activeId || !session) return;
    const body = draft.trim();
    setDraft('');
    const { data } = await supabase.from('messages').insert({
      conversation_id: activeId, sender_id: session.user.id, body,
    }).select('*').single();
    if (data) {
      setMessages((prev) => [...prev, data as Message]);
      await supabase.from('conversations').update({ last_message_at: new Date().toISOString() }).eq('id', activeId);
    }
  }

  if (!session) {
    return <div className="mx-auto max-w-md px-4 py-16"><EmptyState title={t('messages.title')} subtitle={t('messages.login')} action={<Link to="/login" state={{ from: '/messages' }} className="btn-primary"><LogIn className="h-4 w-4" /> {t('nav.login')}</Link>} /></div>;
  }

  const active = conversations.find((c) => c.id === activeId);
  const otherName = active ? (session.user.id === active.buyer_id ? active.seller?.name : active.buyer?.name) ?? 'User' : '';

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6">
      <h1 className="font-display font-bold text-2xl text-ink-900 inline-flex items-center gap-2 mb-4"><MessageCircle className="h-6 w-6 text-primary-600" /> {t('messages.title')}</h1>

      {loading ? (
        <div className="card p-6 text-ink-500 text-sm">{t('common.loading')}</div>
      ) : conversations.length === 0 ? (
        <EmptyState title={t('messages.empty')} subtitle={t('messages.placeholder')} action={<Link to="/browse" className="btn-primary">{t('nav.browse')}</Link>} />
      ) : (
        <div className="grid md:grid-cols-[320px_1fr] gap-4 card overflow-hidden p-0 h-[70vh]">
          {/* conversation list */}
          <div className={`border-r border-ink-100 overflow-y-auto ${activeId ? 'hidden md:block' : ''}`}>
            {conversations.map((c) => {
              const other = session.user.id === c.buyer_id ? c.seller?.name : c.buyer?.name;
              return (
                <button
                  key={c.id}
                  onClick={() => setActiveId(c.id)}
                  className={`w-full text-left p-3 border-b border-ink-100 hover:bg-ink-50 transition-colors ${activeId === c.id ? 'bg-primary-50' : ''}`}
                >
                  <div className="flex items-start gap-3">
                    {c.listing?.image_urls?.[0] ? (
                      <img src={c.listing.image_urls[0]} alt="" className="h-11 w-11 rounded-lg object-cover shrink-0" />
                    ) : (
                      <div className="h-11 w-11 rounded-lg bg-ink-100 shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-ink-900 truncate">{other ?? 'User'}</p>
                      <p className="text-xs text-ink-500 truncate">{c.listing?.title}</p>
                      <p className="text-xs text-ink-400 mt-0.5 truncate">{c.last_message?.body ?? '—'}</p>
                    </div>
                    <span className="text-[10px] text-ink-400 shrink-0">{c.last_message?.created_at ? timeAgo(c.last_message.created_at) : ''}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* active chat */}
          <div className={`flex flex-col ${activeId ? '' : 'hidden md:flex'}`}>
            {active ? (
              <>
                <div className="flex items-center gap-3 p-3 border-b border-ink-100">
                  <button onClick={() => setActiveId(null)} className="md:hidden btn-ghost p-1"><ArrowLeft className="h-4 w-4" /></button>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-ink-900 truncate">{otherName}</p>
                    <Link to={`/listing/${active.listing_id}`} className="text-xs text-primary-600 hover:underline truncate block">{active.listing?.title}</Link>
                  </div>
                </div>
                <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-2 bg-ink-50">
                  {messages.map((m) => {
                    const mine = m.sender_id === session.user.id;
                    return (
                      <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm ${mine ? 'bg-primary-600 text-white rounded-br-sm' : 'bg-white border border-ink-100 text-ink-800 rounded-bl-sm'}`}>
                          {m.body}
                          <div className={`text-[10px] mt-0.5 ${mine ? 'text-primary-100' : 'text-ink-400'}`}>{timeAgo(m.created_at)}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <form onSubmit={sendMessage} className="flex items-center gap-2 p-3 border-t border-ink-100">
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={t('messages.type')}
                    className="input flex-1"
                  />
                  <button type="submit" disabled={!draft.trim()} className="btn-primary px-3 py-2.5">
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-ink-400 text-sm p-8 text-center">
                {t('messages.placeholder')}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Helper used by listing detail to create or open a conversation
export async function startConversation(listingId: string, sellerId: string, buyerId: string, listingTitle: string): Promise<string | null> {
  // try to find existing
  const { data: existing } = await supabase
    .from('conversations').select('id').eq('listing_id', listingId).eq('buyer_id', buyerId).maybeSingle();
  if (existing) return existing.id;
  const { data, error } = await supabase.from('conversations').insert({
    listing_id: listingId, buyer_id: buyerId, seller_id: sellerId,
  }).select('id').single();
  if (error) return null;
  return data.id;
}
