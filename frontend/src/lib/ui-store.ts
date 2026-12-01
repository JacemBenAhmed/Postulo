import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemePref = 'light' | 'dark' | 'system';

interface UiState {
  theme: ThemePref;
  sidebarCollapsed: boolean;
  paletteOpen: boolean;
  /** Key reminder hidden until this time (ms). "Later" hides it for 4 hours. */
  keyReminderSnoozedUntil: number;
  setTheme: (t: ThemePref) => void;
  toggleSidebar: () => void;
  setPaletteOpen: (open: boolean) => void;
  snoozeKeyReminder: () => void;
}

/** UI preferences, persisted in localStorage under "postulo-ui". */
export const useUi = create<UiState>()(
  persist(
    (set) => ({
      theme: 'light',
      sidebarCollapsed: false,
      paletteOpen: false,
      keyReminderSnoozedUntil: 0,
      setTheme: (theme) => set({ theme }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
      snoozeKeyReminder: () => set({ keyReminderSnoozedUntil: Date.now() + 4 * 3_600_000 }),
    }),
    {
      name: 'postulo-ui',
      partialize: (s) => ({
        theme: s.theme,
        sidebarCollapsed: s.sidebarCollapsed,
        keyReminderSnoozedUntil: s.keyReminderSnoozedUntil,
      }),
    },
  ),
);

const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;

/** Keeps <html data-theme> in sync with the preference and the OS setting. */
export function useApplyTheme() {
  const theme = useUi((s) => s.theme);
  useEffect(() => {
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && systemDark());
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    };
    apply();
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
}
