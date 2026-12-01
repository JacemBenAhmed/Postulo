import { Command } from 'cmdk';
import * as D from '@radix-ui/react-dialog';
import { useNavigate } from 'react-router';
import { KeyRound, Languages, LogOut, Monitor, Moon, PanelLeft, Search, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { Kbd } from '@/components/ui/Kbd';
import { allNavItems } from '@/lib/nav';
import { modKey } from '@/lib/platform';
import { useLogout } from '@/lib/queries';
import { useUi } from '@/lib/ui-store';
import { useLocale, useT } from '@/lib/i18n';

function Item({
  icon,
  children,
  shortcut,
  keywords,
  onSelect,
}: {
  icon: ReactNode;
  children: ReactNode;
  shortcut?: string[];
  keywords?: string[];
  onSelect: () => void;
}) {
  return (
    <Command.Item
      onSelect={onSelect}
      keywords={keywords}
      className="flex h-10 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm text-fg-2 data-[selected=true]:bg-brand-soft data-[selected=true]:text-brand-ink [&_svg]:size-4"
    >
      <span className="text-fg-3">{icon}</span>
      <span className="flex-1">{children}</span>
      {shortcut && (
        <span className="flex gap-0.5">
          {shortcut.map((k) => (
            <Kbd key={k}>{k}</Kbd>
          ))}
        </span>
      )}
    </Command.Item>
  );
}

const groupClass =
  '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-fg-3';

/** Ctrl/⌘+K: jump anywhere, run any action. */
export function CommandPalette() {
  const t = useT();
  const { locale, setLocale } = useLocale();
  const { paletteOpen, setPaletteOpen, setTheme, toggleSidebar } = useUi();
  const navigate = useNavigate();
  const logout = useLogout();

  const run = (fn: () => void) => () => {
    setPaletteOpen(false);
    fn();
  };

  return (
    <D.Root open={paletteOpen} onOpenChange={setPaletteOpen}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-[#101828]/30 dark:bg-black/60" />
        <D.Content
          className="fixed top-[12%] left-1/2 z-50 w-[min(600px,calc(100vw-32px))] -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-surface shadow-pop"
          aria-describedby={undefined}
        >
          <D.Title className="sr-only">{t('Search and commands')}</D.Title>
          <Command loop>
            <div className="flex items-center gap-3 border-b border-border px-4">
              <Search className="size-[18px] text-fg-3" />
              <Command.Input
                autoFocus
                placeholder={t('Search pages and actions…')}
                className="h-14 flex-1 bg-transparent text-base text-fg outline-none placeholder:text-fg-3"
              />
              <Kbd>Esc</Kbd>
            </div>
            <Command.List className="max-h-[400px] overflow-y-auto p-2">
              <Command.Empty className="px-3 py-8 text-center text-sm text-fg-3">{t('No results.')}</Command.Empty>
              <Command.Group heading={t('Go to')} className={groupClass}>
                {allNavItems.map((item) => (
                  <Item
                    key={item.to}
                    icon={<item.icon />}
                    shortcut={item.shortcut}
                    keywords={item.keywords}
                    onSelect={run(() => navigate(item.to))}
                  >
                    {t(item.label)}
                  </Item>
                ))}
                <Item icon={<KeyRound />} keywords={['groq', 'gemini', 'key']} onSelect={run(() => navigate('/settings/keys'))}>
                  {t('API keys')}
                </Item>
              </Command.Group>
              <Command.Group heading={t('Preferences')} className={groupClass}>
                <Item icon={<Sun />} keywords={['theme']} onSelect={run(() => setTheme('light'))}>
                  {t('Light theme')}
                </Item>
                <Item icon={<Moon />} keywords={['theme']} onSelect={run(() => setTheme('dark'))}>
                  {t('Dark theme')}
                </Item>
                <Item icon={<Monitor />} keywords={['theme']} onSelect={run(() => setTheme('system'))}>
                  {t('Match system theme')}
                </Item>
                <Item icon={<Languages />} keywords={['language', 'langue', 'french', 'english']} onSelect={run(() => setLocale(locale === 'fr' ? 'en' : 'fr'))}>
                  {locale === 'fr' ? 'Switch to English' : 'Passer en français'}
                </Item>
                <Item icon={<PanelLeft />} shortcut={[modKey, 'B']} onSelect={run(toggleSidebar)}>
                  {t('Toggle sidebar')}
                </Item>
                <Item
                  icon={<LogOut />}
                  keywords={['sign out']}
                  onSelect={run(() => logout.mutate(undefined, { onSuccess: () => navigate('/login') }))}
                >
                  {t('Log out')}
                </Item>
              </Command.Group>
            </Command.List>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
