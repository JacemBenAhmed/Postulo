import { create } from 'zustand';

/** Recovery codes waiting to be shown (once: after sign-up, or after making new ones). Never persisted. */
export const useRecoveryCodes = create<{ codes: string[] | null; show: (codes: string[]) => void; clear: () => void }>()((set) => ({
  codes: null,
  show: (codes) => set({ codes }),
  clear: () => set({ codes: null }),
}));
