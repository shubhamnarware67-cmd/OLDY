import { useEffect, useState } from 'react';
import { UserCog, Plus, Trash2, X, Shield } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Admin, AdminRole, Profile } from '@/lib/types';
import { useI18n } from '@/lib/i18n-provider';
import { timeAgo } from '@/lib/format';

const ROLES: AdminRole[] = ['superadmin', 'admin', 'moderator'];

const ROLE_STYLE: Record<AdminRole, string> = {
  superadmin: 'bg-primary-600 text-white',
  admin: 'bg-accent-500 text-white',
  moderator: 'bg-ink-600 text-white',
};

interface StaffRow extends Admin {
  profile?: { name: string; email?: string } | null;
}

export function AdminStaffPage() {
  const { t } = useI18n();
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [userId, setUserId] = useState('');
  const [role, setRole] = useState<AdminRole>('moderator');
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    const { data } = await supabase.from('admins')
      .select('*, profile:profiles!admins_id_fkey(name)')
      .order('created_at', { ascending: false });
    setStaff((data as StaffRow[]) ?? []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!userId.trim()) return;
    setBusy(true);
    setError('');
    const uid = userId.trim();
    const { data: existing } = await supabase.from('profiles').select('id, name').eq('id', uid).maybeSingle();
    if (!existing) {
      setError('No user found with that ID. The user must sign up first.');
      setBusy(false);
      return;
    }
    const { data, error: insErr } = await supabase.from('admins')
      .insert({ id: uid, role })
      .select('*, profile:profiles!admins_id_fkey(name)').single();
    if (insErr) {
      setError(insErr.code === '23505' ? 'This user is already staff.' : insErr.message);
      setBusy(false);
      return;
    }
    if (data) setStaff((prev) => [data as StaffRow, ...prev]);
    setBusy(false);
    setShowForm(false);
    setUserId('');
    setRole('moderator');
  }

  async function changeRole(s: StaffRow, newRole: AdminRole) {
    if (s.role === newRole) return;
    await supabase.from('admins').update({ role: newRole }).eq('id', s.id);
    setStaff((prev) => prev.map((x) => x.id === s.id ? { ...x, role: newRole } : x));
  }

  async function remove(s: StaffRow) {
    if (s.role === 'superadmin' && staff.filter((x) => x.role === 'superadmin').length <= 1) {
      alert('Cannot remove the last superadmin.');
      return;
    }
    if (!confirm(`Remove ${s.profile?.name ?? s.id} from staff?`)) return;
    await supabase.from('admins').delete().eq('id', s.id);
    setStaff((prev) => prev.filter((x) => x.id !== s.id));
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3">
        <div>
          <h2 className="font-display font-bold text-2xl text-ink-900 inline-flex items-center gap-2">
            <UserCog className="h-5 w-5 text-primary-500" /> {t('admin.staff')}
          </h2>
          <p className="text-sm text-ink-500 mt-0.5">{staff.length} staff members</p>
        </div>
        <button onClick={() => setShowForm(true)} className="btn-primary">
          <Plus className="h-4 w-4" /> {t('admin.addStaff')}
        </button>
      </div>

      {loading ? (
        <div className="card p-6 text-sm text-ink-400">{t('common.loading')}</div>
      ) : staff.length === 0 ? (
        <div className="card p-6 text-sm text-ink-500">{t('admin.noStaff')}</div>
      ) : (
        <div className="card overflow-hidden">
          <div className="divide-y divide-ink-100">
            {staff.map((s) => (
              <div key={s.id} className="flex items-center gap-3 p-4 hover:bg-ink-50/50">
                <div className="h-10 w-10 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-display font-bold">
                  {s.profile?.name?.[0]?.toUpperCase() ?? 'S'}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-ink-900 truncate">{s.profile?.name ?? 'Unknown'}</p>
                  <p className="text-xs text-ink-400 font-mono truncate">{s.id}</p>
                </div>
                <select
                  value={s.role}
                  onChange={(e) => changeRole(s, e.target.value as AdminRole)}
                  className={`text-xs font-semibold rounded-lg px-2.5 py-1.5 border-0 outline-none cursor-pointer ${ROLE_STYLE[s.role]}`}
                >
                  {ROLES.map((r) => <option key={r} value={r}>{t(`admin.role${r.charAt(0).toUpperCase() + r.slice(1)}` as any)}</option>)}
                </select>
                <span className="text-xs text-ink-400 hidden sm:inline">{timeAgo(s.created_at)}</span>
                <button onClick={() => remove(s)} className="h-8 w-8 rounded-lg bg-ink-100 text-ink-600 hover:bg-error-500 hover:text-white flex items-center justify-center">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/50 backdrop-blur-sm animate-fade-in" onClick={() => setShowForm(false)}>
          <div className="card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-lg text-ink-900 inline-flex items-center gap-2">
                <Shield className="h-5 w-5 text-primary-500" /> {t('admin.addStaff')}
              </h3>
              <button onClick={() => setShowForm(false)} className="btn-ghost p-1.5"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={submit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.staffUserId')}</label>
                <input
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  required
                  className="input font-mono text-sm"
                  placeholder="11111111-1111-1111-1111-111111111111"
                />
                <p className="mt-1.5 text-xs text-ink-400">Paste the user's auth ID. They must already have an account.</p>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1.5">{t('admin.staffRole')}</label>
                <select value={role} onChange={(e) => setRole(e.target.value as AdminRole)} className="input">
                  {ROLES.map((r) => <option key={r} value={r}>{t(`admin.role${r.charAt(0).toUpperCase() + r.slice(1)}` as any)}</option>)}
                </select>
              </div>
              {error && <p className="text-xs text-error-600 bg-error-50 rounded-lg p-2.5">{error}</p>}
              <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? '...' : t('common.save')}</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
