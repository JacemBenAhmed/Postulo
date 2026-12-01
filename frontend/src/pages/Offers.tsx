import { Link } from 'react-router';
import { Star, Trophy } from 'lucide-react';
import type { Application } from '@/lib/contracts';
import { Card, EmptyState, Page, PageHeader } from '@/components/Page';
import { Badge } from '@/components/ui/Badge';
import { FullScreenLoader } from '@/layout/AppShell';
import { cn } from '@/lib/cn';
import { fmtDay } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useApplications } from '@/lib/queries';

const money = (n: number | null | undefined, cur: string | null | undefined) =>
  n == null ? '—' : new Intl.NumberFormat(undefined, { style: cur ? 'currency' : 'decimal', currency: cur || undefined, maximumFractionDigits: 0 }).format(n);

/** Offers side by side. The best value of each numeric row is highlighted. */
export default function Offers() {
  const t = useT();
  const { data: apps, isLoading } = useApplications();
  if (isLoading) return <FullScreenLoader />;
  const offers = (apps ?? []).filter((a) => a.status === 'offer' || (a.offer && Object.values(a.offer).some((v) => v != null && v !== '')));

  if (!offers.length) {
    return (
      <Page>
        <PageHeader title={t('Compare offers')} />
        <Card>
          <EmptyState icon={<Trophy />} title={t('No offer yet')}>
            {t('When an application moves to "Offer", fill in its details on the application page and compare them here.')}
          </EmptyState>
        </Card>
      </Page>
    );
  }

  const best = (get: (a: Application) => number | null | undefined) => {
    const vals = offers.map((a) => get(a)).filter((v): v is number => typeof v === 'number');
    return vals.length > 1 ? Math.max(...vals) : null;
  };
  const rows: { label: string; render: (a: Application) => React.ReactNode; value?: (a: Application) => number | null | undefined }[] = [
    { label: t('Base salary'), render: (a) => money(a.offer?.baseSalary, a.offer?.currency), value: (a) => a.offer?.baseSalary },
    { label: t('Bonus / equity'), render: (a) => a.offer?.bonus || '—' },
    { label: t('Remote days / week'), render: (a) => a.offer?.remoteDays ?? '—', value: (a) => a.offer?.remoteDays },
    { label: t('Paid leave (days)'), render: (a) => a.offer?.vacationDays ?? '—', value: (a) => a.offer?.vacationDays },
    { label: t('Location'), render: (a) => a.location || '—' },
    { label: t('Contract'), render: (a) => a.analysis?.contract || '—' },
    { label: t('Answer before'), render: (a) => (a.offer?.deadline ? fmtDay(a.offer.deadline) : '—') },
    { label: t('Benefits, notes'), render: (a) => <span className="whitespace-pre-line">{a.offer?.benefits || '—'}</span> },
    {
      label: t('Your rating'),
      render: (a) => (
        <span className="flex gap-0.5" aria-label={t('{n} out of 5', { n: a.offer?.rating ?? 0 })}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Star key={n} className={cn('size-4', (a.offer?.rating ?? 0) >= n ? 'fill-warning text-warning' : 'text-fg-3')} />
          ))}
        </span>
      ),
      value: (a) => a.offer?.rating,
    },
  ];

  return (
    <Page wide>
      <PageHeader title={t('Compare offers')} description={t('Mixed currencies are not converted. The best value of each row is highlighted.')} />
      <Card bodyClassName="overflow-x-auto p-0">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="w-44 px-4 py-3" />
              {offers.map((a) => (
                <th key={a.id} className="px-4 py-3 text-left align-top">
                  <Link to={`/applications/${a.id}`} className="font-semibold hover:text-brand">{a.company}</Link>
                  <p className="font-normal text-fg-2">{a.role}</p>
                  {a.status !== 'offer' && <Badge className="mt-1">{t('not an offer yet')}</Badge>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const top = r.value ? best(r.value) : null;
              return (
                <tr key={r.label} className="border-b border-border last:border-0">
                  <th scope="row" className="px-4 py-2.5 text-left font-medium text-fg-2">{r.label}</th>
                  {offers.map((a) => (
                    <td key={a.id} className={cn('tabular px-4 py-2.5 align-top', top !== null && r.value!(a) === top && 'font-semibold text-success')}>
                      {r.render(a)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </Page>
  );
}
