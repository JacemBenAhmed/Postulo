import { NavLink, Outlet } from 'react-router';
import { Page, PageHeader } from '@/components/Page';
import { cn } from '@/lib/cn';
import { useKeyHealth } from '@/lib/queries';
import { tk, useT } from '@/lib/i18n';

const tabs = [
  { to: '/settings', label: tk('Account'), end: true },
  { to: '/settings/keys', label: tk('API keys') },
  { to: '/settings/appearance', label: tk('Appearance & language') },
];

export default function Settings() {
  const t = useT();
  const { broken, hasUsable, isLoading } = useKeyHealth();
  const keysAlert = !isLoading && (broken.length > 0 || !hasUsable);

  return (
    <Page className="max-w-3xl">
      <PageHeader title={t('Settings')} />
      <nav className="mb-8 flex gap-1 border-b border-border" aria-label={t('Settings sections')}>
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              cn(
                '-mb-px flex items-center gap-2 border-b-2 px-3 pb-3 text-sm font-medium transition-colors',
                isActive ? 'border-brand text-fg' : 'border-transparent text-fg-2 hover:text-fg',
              )
            }
          >
            {t(tab.label)}
            {tab.to === '/settings/keys' && keysAlert && <span className="size-2 rounded-full bg-danger" />}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </Page>
  );
}
