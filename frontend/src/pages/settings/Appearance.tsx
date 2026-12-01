import { Monitor, Moon, Sun } from 'lucide-react';
import { Card } from '@/components/Page';
import { cn } from '@/lib/cn';
import { useLocale, useT, type Locale } from '@/lib/i18n';
import { useUi, type ThemePref } from '@/lib/ui-store';

const themes: { value: ThemePref; label: string; icon: typeof Sun; preview: string }[] = [
  { value: 'light', label: 'Light', icon: Sun, preview: 'bg-[#f7f8fa]' },
  { value: 'dark', label: 'Dark', icon: Moon, preview: 'bg-[#0b0f14]' },
  { value: 'system', label: 'System', icon: Monitor, preview: 'bg-[linear-gradient(90deg,#f7f8fa_50%,#0b0f14_50%)]' },
];

const languages: { value: Locale; label: string; sample: string }[] = [
  { value: 'en', label: 'English', sample: 'Write the email · Tailor to a job' },
  { value: 'fr', label: 'Français', sample: "Écrire l'email · Adapter à une offre" },
];

export default function Appearance() {
  const t = useT();
  const { theme, setTheme } = useUi();
  const { locale, setLocale } = useLocale();
  return (
    <div className="space-y-6">
      <Card title={t('Language')} description={t('Language of the interface. Your CVs and emails have their own language, chosen when you write them.')}>
        <div role="radiogroup" className="grid grid-cols-2 gap-3">
          {languages.map((l) => (
            <button
              key={l.value}
              role="radio"
              aria-checked={locale === l.value}
              onClick={() => setLocale(l.value)}
              className={cn('cursor-pointer rounded-xl border-2 p-4 text-left transition-colors', locale === l.value ? 'border-brand' : 'border-border hover:border-border-strong')}
            >
              <span className="block font-medium">{l.label}</span>
              <span className="mt-1 block text-xs text-fg-3">{l.sample}</span>
            </button>
          ))}
        </div>
      </Card>
      <Card title={t('Theme')} description={t('System follows your device setting.')}>
        <div role="radiogroup" className="grid grid-cols-3 gap-3">
          {themes.map((th) => (
            <button
              key={th.value}
              role="radio"
              aria-checked={theme === th.value}
              onClick={() => setTheme(th.value)}
              className={cn('cursor-pointer rounded-xl border-2 p-2 text-left transition-colors', theme === th.value ? 'border-brand' : 'border-border hover:border-border-strong')}
            >
              <div className={cn('h-16 rounded-lg border border-border', th.preview)} />
              <span className="mt-2 flex items-center gap-2 px-1 text-sm font-medium">
                <th.icon className="size-4 text-fg-3" />
                {t(th.label)}
              </span>
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
}
