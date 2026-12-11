import { useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation, Link } from 'react-router-dom';
import {
  LayoutDashboard, ListChecks, Users, Flag, Shield, ArrowLeft, Tags, ScrollText,
  Settings, UserCog, Ticket, BadgePercent, Image, Menu, X, Activity,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n-provider';
import { Logo } from '@/components/Logo';
import type { AdminRole } from '@/lib/types';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
  roles?: AdminRole[];
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export function AdminLayout() {
  const { admin, loading } = useAuth();
  const { t } = useI18n();
  const loc = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (loading) {
    return <div className="min-h-[60vh] flex items-center justify-center text-ink-400">{t('common.loading')}</div>;
  }
  if (!admin) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="card p-8">
          <Shield className="h-10 w-10 text-ink-300 mx-auto" />
          <h1 className="mt-4 font-display font-bold text-xl text-ink-900">{t('admin.notAdmin')}</h1>
          <Link to="/" className="btn-primary mt-5">{t('nav.home')}</Link>
        </div>
      </div>
    );
  }

  const can = (roles?: AdminRole[]) => !roles || roles.includes(admin.role);

  const groups: NavGroup[] = [
    {
      title: t('admin.dashboard'),
      items: [
        { to: '/admin', label: t('admin.overview'), icon: <LayoutDashboard className="h-4 w-4" />, end: true },
      ],
    },
    {
      title: t('admin.groupManage'),
      items: [
        { to: '/admin/listings', label: t('admin.listings'), icon: <ListChecks className="h-4 w-4" /> },
        { to: '/admin/users', label: t('admin.users'), icon: <Users className="h-4 w-4" /> },
        { to: '/admin/reports', label: t('admin.reports'), icon: <Flag className="h-4 w-4" /> },
        { to: '/admin/categories', label: t('admin.categories'), icon: <Tags className="h-4 w-4" /> },
      ],
    },
    {
      title: t('admin.groupSupport'),
      items: [
        { to: '/admin/coupons', label: t('admin.coupons'), icon: <BadgePercent className="h-4 w-4" />, roles: ['superadmin', 'admin'] },
        { to: '/admin/support', label: t('admin.support'), icon: <Ticket className="h-4 w-4" /> },
        { to: '/admin/banners', label: t('admin.banners'), icon: <Image className="h-4 w-4" />, roles: ['superadmin', 'admin'] },
      ],
    },
    {
      title: t('admin.groupSystem'),
      items: [
        { to: '/admin/audit', label: t('admin.auditLog'), icon: <ScrollText className="h-4 w-4" /> },
        { to: '/admin/staff', label: t('admin.staff'), icon: <UserCog className="h-4 w-4" />, roles: ['superadmin'] },
        { to: '/admin/settings', label: t('admin.settings'), icon: <Settings className="h-4 w-4" />, roles: ['superadmin'] },
      ],
    },
  ];

  const filtered = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => can(i.roles)) }))
    .filter((g) => g.items.length > 0);

  const roleChip: Record<AdminRole, string> = {
    superadmin: 'bg-primary-600 text-white',
    admin: 'bg-accent-500 text-white',
    moderator: 'bg-ink-600 text-white',
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6">
      {/* Top bar */}
      <div className="flex items-center justify-between mb-6 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Logo showWordmark={false} className="h-9 w-9 shrink-0" />
          <div className="min-w-0">
            <h1 className="font-display font-bold text-xl text-ink-900 truncate">{t('admin.title')}</h1>
            <div className="flex items-center gap-2 text-xs text-ink-500">
              <span className={`chip ${roleChip[admin.role]} text-[10px] px-2 py-0.5`}>{admin.role}</span>
              <span className="inline-flex items-center gap-1"><Activity className="h-3 w-3" /> {t('admin.healthy')}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/" className="btn-ghost text-sm"><ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">{t('nav.home')}</span></Link>
          <button onClick={() => setMobileOpen(!mobileOpen)} className="lg:hidden btn-ghost p-2.5" aria-label="Menu">
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[240px_1fr] gap-6">
        {/* Sidebar (desktop + mobile drawer) */}
        <aside className={`${mobileOpen ? 'block' : 'hidden'} lg:block`}>
          <nav className="card p-3 sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto">
            {filtered.map((g, gi) => (
              <div key={g.title} className={gi > 0 ? 'mt-4 pt-4 border-t border-ink-100' : ''}>
                <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-ink-400">{g.title}</p>
                <div className="space-y-1">
                  {g.items.map((n) => (
                    <NavLink
                      key={n.to}
                      to={n.to}
                      end={n.end}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                          isActive || (n.end && loc.pathname === '/admin')
                            ? 'bg-primary-600 text-white shadow-soft'
                            : 'text-ink-700 hover:bg-ink-100'
                        }`
                      }
                    >
                      {n.icon}{n.label}
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}
          </nav>
        </aside>

        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

export function AdminIndexRedirect() {
  return <Navigate to="/admin" replace />;
}
