import { Link, useNavigate } from 'react-router-dom';
import { Heart, Home as HomeIcon, LayoutGrid, Plus, LogOut, User, Menu, X, MessageCircle, Shield, BadgeCheck, Rocket } from 'lucide-react';
import { useState } from 'react';
import { Logo } from './Logo';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n-provider';
import { NotificationBell } from './NotificationBell';

export function Header() {
  const { session, admin, signOut } = useAuth();
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-ink-100">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex h-16 items-center justify-between gap-4">
          <Link to="/" className="shrink-0" aria-label="OLDY home">
            <Logo />
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            <NavLink to="/" icon={<HomeIcon className="h-4 w-4" />} label={t('nav.home')} />
            <NavLink to="/browse" icon={<LayoutGrid className="h-4 w-4" />} label={t('nav.browse')} />
            {session && <NavLink to="/messages" icon={<MessageCircle className="h-4 w-4" />} label={t('nav.messages')} />}
            {session && <NavLink to="/favorites" icon={<Heart className="h-4 w-4" />} label={t('nav.favorites')} />}
            {session && <NavLink to="/dashboard" icon={<User className="h-4 w-4" />} label={t('nav.dashboard')} />}
            {session && <NavLink to="/profile" icon={<BadgeCheck className="h-4 w-4" />} label={t('nav.profile')} />}
            {session && <NavLink to="/boost" icon={<Rocket className="h-4 w-4" />} label={t('checkout.title')} />}
            {admin && <NavLink to="/admin" icon={<Shield className="h-4 w-4" />} label={t('nav.admin')} />}
          </nav>

          <div className="flex items-center gap-2">
            {session && <NotificationBell />}
            <button
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="hidden sm:inline-flex btn-ghost text-sm font-semibold px-3 py-2"
              aria-label="Switch language"
            >
              {lang === 'en' ? 'हिं' : 'EN'}
            </button>

            <Link to="/sell" className="btn-accent px-4 py-2.5 text-sm">
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">{t('nav.sell')}</span>
            </Link>

            {session ? (
              <button onClick={handleLogout} className="btn-ghost px-3 py-2.5" aria-label={t('nav.logout')}>
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">{t('nav.logout')}</span>
              </button>
            ) : (
              <Link to="/login" className="btn-outline px-4 py-2.5 text-sm">{t('nav.login')}</Link>
            )}

            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="md:hidden btn-ghost p-2"
              aria-label="Menu"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="md:hidden py-3 border-t border-ink-100 animate-fade-in">
            <nav className="flex flex-col gap-1">
              <MobileLink to="/" icon={<HomeIcon className="h-4 w-4" />} label={t('nav.home')} onClick={() => setMenuOpen(false)} />
              <MobileLink to="/browse" icon={<LayoutGrid className="h-4 w-4" />} label={t('nav.browse')} onClick={() => setMenuOpen(false)} />
              {session && <MobileLink to="/messages" icon={<MessageCircle className="h-4 w-4" />} label={t('nav.messages')} onClick={() => setMenuOpen(false)} />}
              {session && <MobileLink to="/favorites" icon={<Heart className="h-4 w-4" />} label={t('nav.favorites')} onClick={() => setMenuOpen(false)} />}
              {session && <MobileLink to="/dashboard" icon={<User className="h-4 w-4" />} label={t('nav.dashboard')} onClick={() => setMenuOpen(false)} />}
              {session && <MobileLink to="/profile" icon={<BadgeCheck className="h-4 w-4" />} label={t('nav.profile')} onClick={() => setMenuOpen(false)} />}
              {admin && <MobileLink to="/admin" icon={<Shield className="h-4 w-4" />} label={t('nav.admin')} onClick={() => setMenuOpen(false)} />}
              <button
                onClick={() => { setLang(lang === 'en' ? 'hi' : 'en'); setMenuOpen(false); }}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-ink-700 hover:bg-ink-100"
              >
                {lang === 'en' ? 'हिंदी' : 'English'}
              </button>
            </nav>
          </div>
        )}
      </div>
    </header>
  );
}

function NavLink({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link to={to} className="flex items-center gap-2 px-3 py-2 rounded-xl text-ink-700 hover:text-primary-700 hover:bg-primary-50 font-medium text-sm transition-colors">
      {icon}
      {label}
    </Link>
  );
}

function MobileLink({ to, icon, label, onClick }: { to: string; icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <Link to={to} onClick={onClick} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-ink-700 hover:bg-ink-100">
      {icon}
      {label}
    </Link>
  );
}
