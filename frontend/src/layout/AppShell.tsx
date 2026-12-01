import { useEffect } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { KeyReminder } from '@/components/KeyReminder';
import { RecoveryCodesDialog } from '@/components/RecoveryCodes';
import { useReminderWatcher } from '@/components/Tasks';
import { LogoMark } from '@/components/Logo';
import { useMe } from '@/lib/queries';
import { useUi } from '@/lib/ui-store';
import { CommandPalette } from './CommandPalette';
import { Sidebar } from './Sidebar';

/** Global keyboard shortcuts, in one place so they never conflict. */
function useGlobalShortcuts() {
  const navigate = useNavigate();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const ui = useUi.getState();
      if (mod && key === 'k') {
        e.preventDefault();
        ui.setPaletteOpen(!ui.paletteOpen);
      } else if (mod && key === 'b') {
        e.preventDefault();
        ui.toggleSidebar();
      } else if (e.altKey && key === 'n') {
        e.preventDefault();
        navigate('/new');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);
}

export function FullScreenLoader() {
  return (
    <div className="flex h-full items-center justify-center">
      <LogoMark className="size-10 animate-pulse" />
    </div>
  );
}

/** Logged-in area: sidebar, key reminder, page. Sends logged-out visitors to /login. */
export function AppShell() {
  const { data: user, isLoading } = useMe();
  const location = useLocation();
  useGlobalShortcuts();
  useReminderWatcher();

  // Auto-collapse the sidebar on narrow screens.
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 960px)');
    const sync = () => {
      if (mq.matches && !useUi.getState().sidebarCollapsed) useUi.getState().toggleSidebar();
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  if (isLoading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <KeyReminder />
        <div className="min-h-0 flex-1 overflow-y-auto">
          <Outlet />
        </div>
      </main>
      <CommandPalette />
      <RecoveryCodesDialog />
    </div>
  );
}
