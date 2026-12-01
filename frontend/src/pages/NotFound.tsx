import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { useT } from '@/lib/i18n';

export default function NotFound() {
  const t = useT();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
      <p className="text-sm font-semibold text-brand">404</p>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">{t("This page doesn't exist")}</h1>
      <p className="text-fg-2">{t('The link may be broken or the page was moved.')}</p>
      <Button variant="primary" className="mt-3" asChild>
        <Link to="/">{t('Back to home')}</Link>
      </Button>
    </div>
  );
}
