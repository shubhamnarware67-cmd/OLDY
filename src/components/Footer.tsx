import { Link } from 'react-router-dom';
import { ShieldCheck, HelpCircle, Mail, FileText, Lock } from 'lucide-react';
import { Logo } from './Logo';
import { useI18n } from '@/lib/i18n-provider';

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="bg-ink-900 text-ink-200 mt-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="sm:col-span-2 lg:col-span-1">
            <Logo variant="light" />
            <p className="mt-4 text-sm text-ink-400 max-w-xs leading-relaxed">{t('footer.aboutDesc')}</p>
          </div>

          <div>
            <h3 className="text-white font-semibold text-sm uppercase tracking-wide mb-3">{t('footer.links')}</h3>
            <ul className="space-y-2 text-sm">
              <li><Link to="/browse" className="hover:text-white transition-colors">{t('nav.browse')}</Link></li>
              <li><Link to="/sell" className="hover:text-white transition-colors">{t('nav.sell')}</Link></li>
              <li><Link to="/favorites" className="hover:text-white transition-colors">{t('nav.favorites')}</Link></li>
              <li><Link to="/dashboard" className="hover:text-white transition-colors">{t('nav.dashboard')}</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-white font-semibold text-sm uppercase tracking-wide mb-3">{t('footer.safety')}</h3>
            <ul className="space-y-2 text-sm">
              <li><span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-success-500" /> {t('footer.safetyTips')}</span></li>
              <li><span className="inline-flex items-center gap-2"><HelpCircle className="h-4 w-4" /> {t('footer.howItWorks')}</span></li>
              <li><span className="inline-flex items-center gap-2"><Mail className="h-4 w-4" /> {t('footer.contact')}</span></li>
            </ul>
          </div>

          <div>
            <h3 className="text-white font-semibold text-sm uppercase tracking-wide mb-3">{t('footer.legal')}</h3>
            <ul className="space-y-2 text-sm">
              <li><span className="inline-flex items-center gap-2"><FileText className="h-4 w-4" /> {t('footer.terms')}</span></li>
              <li><span className="inline-flex items-center gap-2"><Lock className="h-4 w-4" /> {t('footer.privacy')}</span></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-ink-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-ink-400">
          <p>{t('footer.rights')}</p>
          <p className="text-ink-500">An original brand · Built with care in India</p>
        </div>
      </div>
    </footer>
  );
}
