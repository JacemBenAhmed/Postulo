import { Activity } from 'lucide-react';
import { PROVIDER_INFO } from '@/lib/contracts';
import { Card } from '@/components/Page';
import { dateLocale, tk, useT } from '@/lib/i18n';
import { useAiUsage } from '@/lib/queries';

const FEATURE_LABEL: Record<string, string> = {
  cv_edit: tk('CV edits & tailoring'),
  cv_review: tk('Recruiter reviews'),
  cv_convert: tk('Template moves'),
  cv_import: tk('CV imports'),
  email: tk('Emails'),
  job_analysis: tk('Job analysis'),
  research: tk('Company research'),
  interview_prep: tk('Interview prep'),
  mock_interview: tk('Mock interviews'),
  cover_letter: tk('Cover letters'),
  profile_import: tk('Profile imports'),
};

/** Free-tier daily request limits, as published by the providers (approximate; they change). */
const FREE_LIMIT: Record<'groq' | 'gemini', number> = { groq: 1000, gemini: 250 };
const COLOR = { groq: 'var(--series-1)', gemini: 'var(--series-2)' } as const;

/**
 * AI calls per provider: today against the free-tier limit, and the last 14 days as stacked bars
 * (two series → legend + per-provider numbers, so identity never depends on color alone).
 */
export function UsageCard() {
  const t = useT();
  const { data } = useAiUsage();
  if (!data) return null;
  const max = Math.max(1, ...data.days.map((d) => d.groq + d.gemini));
  const providers = (['groq', 'gemini'] as const).map((p) => data.providers.find((x) => x.provider === p)!);

  return (
    <Card title={<span className="flex items-center gap-2"><Activity className="size-4 text-brand" /> {t('AI usage')}</span>} description={t('Requests made with your keys. Free tiers have daily limits: this shows how close you are.')}>
      <div className="grid gap-4 sm:grid-cols-2">
        {providers.map((p) => {
          const pct = Math.min(100, Math.round((100 * p.today) / FREE_LIMIT[p.provider]));
          return (
            <div key={p.provider} className="rounded-lg border border-border p-3">
              <p className="flex items-center gap-2 text-sm font-medium">
                <span className="size-2.5 rounded-sm" style={{ background: COLOR[p.provider] }} aria-hidden />
                {PROVIDER_INFO[p.provider].name}
              </p>
              <p className="tabular mt-1 text-2xl font-semibold">
                {p.today} <span className="text-sm font-normal text-fg-3">{t('today')}</span>
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3" role="meter" aria-valuenow={p.today} aria-valuemax={FREE_LIMIT[p.provider]} aria-label={t('Share of the free daily limit')}>
                <div className={pct >= 80 ? 'h-full bg-warning' : 'h-full bg-brand'} style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-fg-3">
                {t('~{pct}% of the free daily limit (about {limit})', { pct, limit: FREE_LIMIT[p.provider] })}
                {p.failedToday > 0 && ` · ${t('{n} failed', { n: p.failedToday })}`}
              </p>
              <p className="text-xs text-fg-3">{t('{week} in 7 days · {month} in 30 days', { week: p.last7Days, month: p.last30Days })}</p>
            </div>
          );
        })}
      </div>

      <div className="mt-5">
        <div className="mb-2 flex items-center gap-4 text-xs text-fg-2">
          <span>{t('Last 14 days')}</span>
          {(['groq', 'gemini'] as const).map((p) => (
            <span key={p} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: COLOR[p] }} aria-hidden /> {PROVIDER_INFO[p].name}
            </span>
          ))}
        </div>
        <div className="flex h-24 items-end gap-[2px] border-b border-border" role="img" aria-label={t('AI requests per day, last 14 days')}>
          {data.days.map((d) => {
            const label = `${new Date(`${d.date}T12:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' })}: Groq ${d.groq}, Gemini ${d.gemini}`;
            return (
              <div key={d.date} className="group flex h-full flex-1 flex-col justify-end hover:bg-surface-2" title={label}>
                {d.gemini > 0 && <div className="rounded-t-[4px] border-b-2 border-surface" style={{ height: `${(100 * d.gemini) / max}%`, background: COLOR.gemini }} />}
                {d.groq > 0 && <div className={d.gemini > 0 ? '' : 'rounded-t-[4px]'} style={{ height: `${(100 * d.groq) / max}%`, background: COLOR.groq }} />}
              </div>
            );
          })}
        </div>
      </div>

      {data.byFeature.length > 0 && (
        <ul className="mt-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {data.byFeature.map((f) => (
            <li key={f.feature} className="flex justify-between text-fg-2">
              <span>{t(FEATURE_LABEL[f.feature] ?? f.feature)}</span>
              <span className="tabular text-fg">{f.count}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-fg-3">{t('Repeated job analyses and company research from the last days are answered from history, without using your quota.')}</p>
    </Card>
  );
}
