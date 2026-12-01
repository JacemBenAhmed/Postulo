import { Link } from 'react-router';
import { Lightbulb, TrendingUp } from 'lucide-react';
import type { InsightRow } from '@/lib/contracts';
import { Card, EmptyState, Page, PageHeader, Stat } from '@/components/Page';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FullScreenLoader } from '@/layout/AppShell';
import { useBi, useT } from '@/lib/i18n';
import { useInsights } from '@/lib/queries';

/**
 * One series per chart (interview rate), so a single hue, no legend: the card title names it and
 * every bar carries its label and value. Groups too small to say anything show "too few" instead.
 */
function RateBars({ rows, minSample }: { rows: InsightRow[]; minSample: number }) {
  const t = useT();
  if (!rows.length) return <p className="text-sm text-fg-3">{t('No data yet.')}</p>;
  const max = Math.max(...rows.map((r) => r.rate ?? 0), 1);
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{t('Interview rate by group')}</caption>
      <thead className="sr-only">
        <tr>
          <th>{t('Group')}</th>
          <th>{t('Interview rate')}</th>
          <th>{t('Sent')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const tip = t('{label}: {positive} interview(s) or offer(s) out of {sent} sent, {answered} answered', { label: t(r.label), positive: r.positive, sent: r.sent, answered: r.answered });
          return (
            <tr key={r.key} title={tip} className="group">
              <td className="w-32 py-1.5 pr-3 align-middle text-fg-2">{t(r.label)}</td>
              <td className="py-1.5 align-middle">
                {r.rate === null ? (
                  <span className="text-xs text-fg-3">{t('too few ({n} sent, need {min})', { n: r.sent, min: minSample })}</span>
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="h-3 flex-1 rounded-r-[4px] bg-transparent">
                      <div className="h-3 rounded-r-[4px] bg-[var(--series-1)] transition-opacity group-hover:opacity-80" style={{ width: `${Math.max(2, (100 * r.rate) / max)}%` }} />
                    </div>
                    <span className="tabular w-10 text-right font-medium text-fg">{r.rate}%</span>
                  </div>
                )}
              </td>
              <td className="tabular w-16 py-1.5 pl-3 text-right align-middle text-xs text-fg-3">{t('{n} sent', { n: r.sent })}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export default function Insights() {
  const t = useT();
  const bi = useBi();
  const { data, isLoading } = useInsights();
  if (isLoading || !data) return <FullScreenLoader />;

  if (!data.sent) {
    return (
      <Page>
        <PageHeader title={t('Insights')} />
        <Card>
          <EmptyState icon={<TrendingUp />} title={t('Nothing to learn from yet')} action={<Button asChild variant="primary"><Link to="/new">{t('New application')}</Link></Button>}>
            {t('Once you send applications and log the answers (interview, offer, rejection), Postulo shows what works best for you.')}
          </EmptyState>
        </Card>
      </Page>
    );
  }

  const charts: [string, string, InsightRow[]][] = [
    [t('By match score'), t('Job-keyword match of the CV you sent.'), data.byScore],
    [t('By day sent'), t('Day of the week you applied.'), data.byWeekday],
    [t('By follow-ups'), t('How many follow-ups you sent.'), data.byFollowUps],
    [t('With or without an email'), t('A personal application email written in Postulo.'), data.byEmail],
    [t('By CV layout'), t('Template of the CV you sent.'), data.byLayout],
    [t('By country rules'), t('Country the CV was written for.'), data.byCountry],
  ];

  return (
    <Page>
      <PageHeader title={t('Insights')} description={t('What gets you interviews, learned from your own applications. Rates are interviews or offers out of applications sent.')} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label={t('Applications sent')} value={data.sent} />
        <Stat label={t('Interviews or offers')} value={data.positive} />
        <Stat label={t('Interview rate')} value={`${Math.round((100 * data.positive) / data.sent)}%`} />
      </div>

      <Card title={<span className="flex items-center gap-2"><Lightbulb className="size-4 text-brand" /> {t('What the data says')}</span>} className="mb-6">
        <ul className="space-y-2 text-sm">
          {data.tips.map((tip, i) => (
            <li key={i} className="flex gap-2 text-fg-2">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" /> {bi(tip)}
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {charts.filter(([, , rows]) => rows.length).map(([title, desc, rows]) => (
          <Card key={title} title={title} description={desc}>
            <RateBars rows={rows} minSample={data.minSample} />
          </Card>
        ))}
      </div>

      {data.missingInRejected.length > 0 && (
        <Card title={t('Missing in rejected applications')} description={t('Requirements your CV did not show, and how often: in rejections vs in applications that got an interview.')} className="mt-6">
          <div className="flex flex-wrap gap-2">
            {data.missingInRejected.map((m) => (
              <Badge key={m.term} tone="warning" title={t('{r} rejected, {p} positive', { r: m.rejected, p: m.positive })}>
                {m.term} · {m.rejected}/{m.positive}
              </Badge>
            ))}
          </div>
          <p className="mt-3 text-xs text-fg-3">
            {t('Have them? Add them to your profile (Experience & skills). Otherwise, they may be worth learning.')}{' '}
            <Link to="/profile?tab=experience" className="text-brand hover:underline">{t('Open my profile')}</Link>
          </p>
        </Card>
      )}
    </Page>
  );
}
