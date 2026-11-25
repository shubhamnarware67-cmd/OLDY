import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { useI18n } from '@/lib/i18n-provider';

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <div className="mx-auto h-16 w-16 rounded-2xl bg-primary-50 text-primary-600 flex items-center justify-center">
        <Compass className="h-8 w-8" />
      </div>
      <h1 className="mt-5 font-display font-extrabold text-5xl text-ink-900">404</h1>
      <p className="mt-2 text-ink-500">This page wandered off. Let's get you back.</p>
      <Link to="/" className="btn-primary mt-6">{t('nav.home')}</Link>
    </div>
  );
}
