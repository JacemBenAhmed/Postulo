import { useCallback, useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Bi } from '@/lib/contracts';
import { FR } from '@/locales/fr';

/**
 * Interface language (English / French).
 * The English text is the key: t('Save') → 'Enregistrer' in French. A key missing from the French
 * dictionary falls back to English, so nothing ever shows a raw key. `npm run i18n:check` lists
 * the keys used in the code that have no French translation yet.
 */
export type Locale = 'en' | 'fr';
export type Vars = Record<string, string | number>;

const browserLocale = (): Locale =>
  typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('fr') ? 'fr' : 'en';

export const useLocale = create<{ locale: Locale; setLocale: (l: Locale) => void }>()(
  persist((set) => ({ locale: browserLocale(), setLocale: (locale) => set({ locale }) }), { name: 'postulo-locale' }),
);

export function translate(locale: Locale, key: string, vars?: Vars): string {
  const text = locale === 'fr' ? (FR[key] ?? key) : key;
  return vars ? text.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`)) : text;
}

/** Translation function for the current language; re-renders when the language changes. */
export function useT() {
  const locale = useLocale((s) => s.locale);
  return useCallback((key: string, vars?: Vars) => translate(locale, key, vars), [locale]);
}

/** Outside React (toasts in callbacks, helpers). */
export const t = (key: string, vars?: Vars) => translate(useLocale.getState().locale, key, vars);

/** Picks the right side of a { en, fr } text sent by the server. */
export function useBi() {
  const locale = useLocale((s) => s.locale);
  return useCallback((b: Bi | undefined | null) => (b ? b[locale] : ''), [locale]);
}

/** "1 page" / "3 pages": English key gets the singular/plural pair. */
export function plural(n: number, one: string, other: string, vars?: Vars) {
  return t(n === 1 ? one : other, { n, ...vars });
}

/** BCP-47 tag for dates and numbers. */
export const dateLocale = () => (useLocale.getState().locale === 'fr' ? 'fr-FR' : 'en-GB');

/** Keeps <html lang> in sync (screen readers, hyphenation, spell check). */
export function useApplyLocale() {
  const locale = useLocale((s) => s.locale);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
}

/** Marks a string stored in a constant as a translation key (identity; lets i18n:check find it). */
export const tk = <T extends string>(s: T) => s;
