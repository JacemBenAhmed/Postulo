import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, KeyRound, X } from 'lucide-react';
import { PROVIDER_INFO } from '@/lib/contracts';
import { useKeyHealth } from '@/lib/queries';
import { useUi } from '@/lib/ui-store';
import { Button } from './ui/Button';
import { useT } from '@/lib/i18n';

/**
 * Whether the reminder is snoozed. Read once on mount, set on click,
 * and cleared by a timer when the snooze ends.
 */
function useSnooze(until: number, snoozeInStore: () => void) {
  const [snoozed, setSnoozed] = useState(() => until > Date.now());
  useEffect(() => {
    if (!snoozed) return;
    const left = Math.max(0, until - Date.now());
    const id = setTimeout(() => setSnoozed(false), Math.min(left, 2 ** 31 - 1));
    return () => clearTimeout(id);
  }, [snoozed, until]);
  const snooze = () => {
    snoozeInStore();
    setSnoozed(true);
  };
  return [snoozed, snooze] as const;
}

/**
 * Reminder bar at the top of every page:
 * - a key is broken (rejected / quota used up) → always shown, red
 * - no usable key at all → shown until snoozed ("Later" hides it for 4 hours)
 */
export function KeyReminder() {
  const t = useT();
  const { isLoading, hasUsable, broken, keys } = useKeyHealth();
  const snoozedUntil = useUi((s) => s.keyReminderSnoozedUntil);
  const [snoozed, snooze] = useSnooze(snoozedUntil, useUi((s) => s.snoozeKeyReminder));

  if (isLoading) return null;

  if (broken.length > 0) {
    const k = broken[0]!;
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-danger/20 bg-danger-soft px-5 py-2.5 sm:px-8">
        <AlertTriangle className="size-4 shrink-0 text-danger" />
        <p className="min-w-0 flex-1 text-sm text-fg">
          <span className="font-semibold">{t('{provider} key needs attention.', { provider: PROVIDER_INFO[k.provider].name })}</span>{' '}
          <span className="text-fg-2">{k.statusMessage ?? t('It stopped working.')}</span>
        </p>
        <Button size="sm" variant="danger" asChild>
          <Link to="/settings/keys">{t('Fix key')}</Link>
        </Button>
      </div>
    );
  }

  if (!hasUsable && !snoozed) {
    return (
      <div className="flex flex-wrap items-center gap-3 border-b border-brand-line bg-brand-soft px-5 py-2.5 sm:px-8">
        <KeyRound className="size-4 shrink-0 text-brand" />
        <p className="min-w-0 flex-1 text-sm text-brand-ink">
          <span className="font-semibold">
            {keys.length ? t('None of your API keys works right now.') : t('Add your free AI key to get started.')}
          </span>{' '}
          {t('Tailoring, reviews, emails and company research use your own Groq or Gemini key.')}
        </p>
        <Button size="sm" variant="primary" asChild>
          <Link to="/settings/keys">{t('Add API key')}</Link>
        </Button>
        <button
          onClick={snooze}
          className="cursor-pointer rounded-md p-1 text-brand-ink/70 hover:bg-brand-soft hover:text-brand-ink"
          aria-label={t('Remind me later')}
          title={t('Remind me later')}
        >
          <X className="size-4" />
        </button>
      </div>
    );
  }
  return null;
}
