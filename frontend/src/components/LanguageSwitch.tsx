import { Languages } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useLocale, type Locale } from '@/lib/i18n';

const OPTIONS: { value: Locale; label: string; title: string }[] = [
  { value: 'en', label: 'EN', title: 'English' },
  { value: 'fr', label: 'FR', title: 'Français' },
];

/** Compact EN / FR toggle for the interface language. */
export function LanguageSwitch({ className, compact }: { className?: string; compact?: boolean }) {
  const { locale, setLocale } = useLocale();
  return (
    <div role="radiogroup" aria-label="Language / Langue" className={cn('inline-flex items-center gap-1 rounded-lg bg-surface-2 p-0.5', className)}>
      {!compact && <Languages className="mx-1 size-3.5 text-fg-3" aria-hidden />}
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={locale === o.value}
          title={o.title}
          onClick={() => setLocale(o.value)}
          className={cn(
            'h-6 cursor-pointer rounded-md px-2 text-xs font-semibold transition-colors',
            locale === o.value ? 'bg-surface text-fg shadow-card' : 'text-fg-3 hover:text-fg',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
