import { dateLocale, t } from './i18n';

/** "12 Nov" for a YYYY-MM-DD or ISO date, in the interface language. */
export function fmtDay(date: string | null | undefined) {
  if (!date) return '—';
  const d = new Date(date.length === 10 ? `${date}T00:00:00` : date);
  return d.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' });
}

/** "Monday 1 December". */
export function fmtLongDay(d: Date = new Date()) {
  return d.toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
}

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Whole days from today to `date` (negative = in the past). */
export function daysFromToday(date: string) {
  const a = new Date(`${todayIso()}T00:00:00`).getTime();
  const b = new Date(`${date.slice(0, 10)}T00:00:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}

/** "today", "tomorrow", "in 3 days", "2 days ago". */
export function relativeDay(date: string) {
  const n = daysFromToday(date);
  if (n === 0) return t('today');
  if (n === 1) return t('tomorrow');
  if (n === -1) return t('yesterday');
  return n > 0 ? t('in {n} days', { n }) : t('{n} days ago', { n: -n });
}
