import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Briefcase, Clock, Columns3, Download, MoreHorizontal, Plus, Rows3, Search } from 'lucide-react';
import { APPLICATION_STATUSES, type Application, type ApplicationStatus } from '@/lib/contracts';
import { Card, EmptyState, Page, PageHeader } from '@/components/Page';
import { MatchBadge } from '@/components/MatchScore';
import { StatusChip, statusMeta } from '@/components/StatusChip';
import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Input } from '@/components/ui/Input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { cn } from '@/lib/cn';
import { daysFromToday, fmtDay } from '@/lib/format';
import { useApplications, useUpdateApplication } from '@/lib/queries';
import { useT } from '@/lib/i18n';

function StatusMenu({ a }: { a: Application }) {
  const t = useT();
  const update = useUpdateApplication();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="cursor-pointer rounded-md p-1 text-fg-3 hover:bg-surface-2 hover:text-fg"
          aria-label={t('Change status of {company}', { company: a.company })}
        >
          <MoreHorizontal className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>{t('Move to')}</DropdownMenuLabel>
        {APPLICATION_STATUSES.filter((s) => s !== a.status).map((s) => (
          <DropdownMenuItem key={s} onSelect={() => update.mutate({ id: a.id, status: s })}>
            <span className={cn('size-2 rounded-full', statusMeta[s].dot)} />
            {t(statusMeta[s].label)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function FollowUpHint({ a }: { a: Application }) {
  const t = useT();
  if (a.status !== 'applied' || !a.followUpAt) return null;
  const d = daysFromToday(a.followUpAt);
  if (d > 2) return null;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-warning">
      <Clock className="size-3" /> {d < 0 ? t('Follow-up overdue') : d === 0 ? t('Follow up today') : t('Follow up in {n}d', { n: d })}
    </span>
  );
}

function Board({ items }: { items: Application[] }) {
  const t = useT();
  return (
    <div className="-mx-5 flex gap-4 overflow-x-auto px-5 pb-4 sm:-mx-8 sm:px-8">
      {APPLICATION_STATUSES.map((status) => {
        const col = items.filter((a) => a.status === status);
        return (
          <div key={status} className="w-[280px] shrink-0">
            <div className="mb-3 flex items-center gap-2 px-1">
              <span className={cn('size-2 rounded-full', statusMeta[status].dot)} />
              <span className="text-sm font-semibold">{t(statusMeta[status].label)}</span>
              <span className="tabular rounded-full bg-surface-3 px-2 text-xs text-fg-2">{col.length}</span>
            </div>
            <div className="min-h-[120px] space-y-3 rounded-xl bg-surface-2 p-2.5">
              {col.map((a) => (
                <div key={a.id} className="relative rounded-lg border border-border bg-surface shadow-card transition-colors hover:border-border-strong">
                  <Link to={`/applications/${a.id}`} className="block p-4 pr-9">
                    <p className="leading-5 font-medium">{a.role}</p>
                    <p className="mt-1 text-sm text-fg-2">{a.company}</p>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-fg-3">{a.location ?? fmtDay(a.updatedAt)}</span>
                      <FollowUpHint a={a} />
                    </div>
                    <div className="mt-2">
                      <MatchBadge applicationId={a.id} />
                    </div>
                  </Link>
                  <div className="absolute top-2.5 right-2.5">
                    <StatusMenu a={a} />
                  </div>
                </div>
              ))}
              {col.length === 0 && <p className="py-8 text-center text-sm text-fg-3">{t('Nothing here')}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Table({ items }: { items: Application[] }) {
  const t = useT();
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-card">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-fg-3">
            {['Company', 'Role', 'Location', 'Status', 'Match', 'Applied', 'Follow-up', ''].map((h) => (
              <th key={h} className="px-5 py-3 font-medium">
                {h && t(h)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((a) => {
            const soon = a.status === 'applied' && a.followUpAt && daysFromToday(a.followUpAt) <= 2;
            return (
              <tr key={a.id} className="border-b border-border last:border-0 hover:bg-surface-2/60">
                <td className="px-5 py-3 font-medium whitespace-nowrap">
                  <Link to={`/applications/${a.id}`} className="hover:text-brand">
                    {a.company}
                  </Link>
                </td>
                <td className="px-5 py-3 text-fg-2">{a.role}</td>
                <td className="px-5 py-3 whitespace-nowrap text-fg-2">{a.location ?? '—'}</td>
                <td className="px-5 py-3">
                  <StatusChip status={a.status} />
                </td>
                <td className="px-5 py-3">
                  <MatchBadge applicationId={a.id} />
                </td>
                <td className="tabular px-5 py-3 text-fg-2">{fmtDay(a.appliedAt)}</td>
                <td className="px-5 py-3">
                  {soon ? <FollowUpHint a={a} /> : <span className="tabular text-fg-3">{a.status === 'applied' ? fmtDay(a.followUpAt) : '—'}</span>}
                </td>
                <td className="px-3 py-3 text-right">
                  <StatusMenu a={a} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function Tracker() {
  const t = useT();
  const { data: apps, isLoading } = useApplications();
  const [q, setQ] = useState('');
  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (apps ?? []).filter((a) => !needle || `${a.company} ${a.role} ${a.location ?? ''}`.toLowerCase().includes(needle));
  }, [apps, q]);
  const count = (s: ApplicationStatus) => apps?.filter((a) => a.status === s).length ?? 0;
  const plural = (n: number, w: string) => t(n === 1 ? `{n} ${w}` : `{n} ${w}s`, { n });

  return (
    <Page wide>
      <PageHeader
        title={t('Tracker')}
        description={
          apps?.length
            ? `${plural(apps.length, 'application')} · ${plural(count('interview'), 'interview')} · ${plural(count('offer'), 'offer')}`
            : t('Every application, its CV, its emails and where it stands.')
        }
        actions={
          <>
            {apps?.length ? (
              <Button asChild>
                <a href="/api/applications/export.csv" download>
                  <Download /> CSV
                </a>
              </Button>
            ) : null}
            <Button variant="primary" asChild>
              <Link to="/new">
                <Plus /> New application
              </Link>
            </Button>
          </>
        }
      />
      {isLoading ? (
        <div className="h-64 animate-pulse rounded-xl bg-surface-2" />
      ) : !apps?.length ? (
        <Card>
          <EmptyState
            icon={<Briefcase />}
            title={t('No applications yet')}
            action={
              <Button variant="primary" asChild>
                <Link to="/new">
                  <Plus /> Add your first application
                </Link>
              </Button>
            }
          >
            {t('Paste a job offer and Postulo fills in the company, role and location. Then move it along as you hear back.')}
          </EmptyState>
        </Card>
      ) : (
        <Tabs defaultValue="board">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <TabsList>
              <TabsTrigger value="board">
                <Columns3 /> Board
              </TabsTrigger>
              <TabsTrigger value="table">
                <Rows3 /> Table
              </TabsTrigger>
            </TabsList>
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute top-3 left-3 size-4 text-fg-3" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search company, role, city')} className="pl-9" aria-label={t('Search applications')} />
            </div>
          </div>
          <TabsContent value="board">
            <Board items={items} />
          </TabsContent>
          <TabsContent value="table">
            <Table items={items} />
          </TabsContent>
        </Tabs>
      )}
    </Page>
  );
}
