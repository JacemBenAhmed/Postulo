import { NavLink, useNavigate } from 'react-router';
import {
  ChevronsUpDown,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { Avatar } from '@/components/Avatar';
import { LanguageSwitch } from '@/components/LanguageSwitch';
import { Logo } from '@/components/Logo';
import { Kbd } from '@/components/ui/Kbd';
import { Tooltip } from '@/components/ui/Tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { cn } from '@/lib/cn';
import { navGroups, settingsItem, type NavItem } from '@/lib/nav';
import { modKey } from '@/lib/platform';
import { useKeyHealth, useLogout, useMe } from '@/lib/queries';
import { useUi, type ThemePref } from '@/lib/ui-store';
import { useT } from '@/lib/i18n';

function NavEntry({ item, collapsed, alert }: { item: NavItem; collapsed: boolean; alert?: boolean }) {
  const t = useT();
  const link = (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      className={({ isActive }) =>
        cn(
          'relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-colors',
          collapsed && 'justify-center px-0',
          isActive ? 'bg-brand-soft text-brand-ink' : 'text-fg-2 hover:bg-surface-2 hover:text-fg',
        )
      }
    >
      {({ isActive }) => (
        <>
          <item.icon className={cn('size-[18px] shrink-0', isActive ? 'text-brand' : 'text-fg-3')} strokeWidth={1.9} />
          {!collapsed && <span className="truncate">{t(item.label)}</span>}
          {alert && (
            <span
              className={cn('size-2 rounded-full bg-danger', collapsed ? 'absolute top-1.5 right-1.5' : 'ml-auto')}
              aria-label={t('needs attention')}
            />
          )}
        </>
      )}
    </NavLink>
  );
  return collapsed ? (
    <Tooltip content={t(item.label)} shortcut={item.shortcut} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  );
}

const themeOptions: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

function UserMenu({ collapsed }: { collapsed: boolean }) {
  const t = useT();
  const { data: user } = useMe();
  const logout = useLogout();
  const navigate = useNavigate();
  const { theme, setTheme } = useUi();
  if (!user) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className={cn(
            'flex w-full cursor-pointer items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-surface-2',
            collapsed && 'justify-center',
          )}
          aria-label={t('Account menu')}
        >
          <Avatar name={user.name} size="sm" />
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-fg">{user.name}</span>
                <span className="block truncate text-xs text-fg-3">{user.email}</span>
              </span>
              <ChevronsUpDown className="size-4 text-fg-3" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-60">
        <DropdownMenuItem icon={<Settings />} onSelect={() => navigate('/settings')}>
          {t('Settings')}
        </DropdownMenuItem>
        <DropdownMenuItem icon={<KeyRound />} onSelect={() => navigate('/settings/keys')}>
          {t('API keys')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{t('Theme')}</DropdownMenuLabel>
        {themeOptions.map((o) => (
          <DropdownMenuItem key={o.value} icon={<o.icon />} onSelect={() => setTheme(o.value)}>
            <span className="flex-1">{t(o.label)}</span>
            {theme === o.value && <span className="size-1.5 rounded-full bg-brand" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem icon={<LogOut />} onSelect={() => logout.mutate(undefined, { onSuccess: () => navigate('/login') })}>
          {t('Log out')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Sidebar() {
  const t = useT();
  const { sidebarCollapsed: collapsed, toggleSidebar, setPaletteOpen } = useUi();
  const { broken, hasUsable, isLoading } = useKeyHealth();
  const keysNeedAttention = !isLoading && (broken.length > 0 || !hasUsable);

  return (
    <aside
      className={cn(
        'flex h-full shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-150',
        collapsed ? 'w-[68px]' : 'w-[256px]',
      )}
    >
      <div className={cn('flex h-16 items-center px-4', collapsed ? 'justify-center' : 'justify-between')}>
        <Logo collapsed={collapsed} />
        {!collapsed && (
          <Tooltip content={t('Collapse sidebar')} shortcut={[modKey, 'B']}>
            <button
              onClick={toggleSidebar}
              className="cursor-pointer rounded-lg p-1.5 text-fg-3 hover:bg-surface-2 hover:text-fg"
              aria-label={t('Collapse sidebar')}
            >
              <PanelLeftClose className="size-[18px]" strokeWidth={1.9} />
            </button>
          </Tooltip>
        )}
      </div>

      <div className="px-3 pb-3">
        {collapsed ? (
          <Tooltip content={t('Search')} shortcut={[modKey, 'K']} side="right">
            <button
              onClick={() => setPaletteOpen(true)}
              className="flex h-9 w-full cursor-pointer items-center justify-center rounded-lg text-fg-2 hover:bg-surface-2"
              aria-label={t('Open search')}
            >
              <Search className="size-[18px]" strokeWidth={1.9} />
            </button>
          </Tooltip>
        ) : (
          <button
            onClick={() => setPaletteOpen(true)}
            className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-lg bg-surface-2 px-3 text-sm text-fg-3 transition-colors hover:bg-surface-3"
          >
            <Search className="size-4" strokeWidth={1.9} />
            <span className="flex-1 text-left">{t('Search…')}</span>
            <span className="flex gap-0.5">
              <Kbd>{modKey}</Kbd>
              <Kbd>K</Kbd>
            </span>
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 pt-1" aria-label={t('Main')}>
        {navGroups.map((group) => (
          <div key={group.label}>
            {!collapsed && <p className="mb-1.5 px-2.5 text-xs font-medium text-fg-3">{t(group.label)}</p>}
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavEntry key={item.to} item={item} collapsed={collapsed} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="space-y-1 border-t border-border p-3">
        <NavEntry item={settingsItem} collapsed={collapsed} alert={keysNeedAttention} />
        {collapsed && (
          <Tooltip content={t('Expand sidebar')} shortcut={[modKey, 'B']} side="right">
            <button
              onClick={toggleSidebar}
              className="flex h-9 w-full cursor-pointer items-center justify-center rounded-lg text-fg-3 hover:bg-surface-2 hover:text-fg"
              aria-label={t('Expand sidebar')}
            >
              <PanelLeftOpen className="size-[18px]" strokeWidth={1.9} />
            </button>
          </Tooltip>
        )}
        {!collapsed && <LanguageSwitch className="mb-1 w-full justify-center" />}
        <UserMenu collapsed={collapsed} />
      </div>
    </aside>
  );
}
