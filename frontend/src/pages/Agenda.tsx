import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import {
  AlarmClock,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock,
  Hourglass,
  ListTodo,
  MailQuestion,
  Send,
  type LucideIcon,
} from 'lucide-react';
import type { Application, ApplicationCheck, CheckResult, Task } from '@/lib/contracts';
import { Card, Page, PageHeader } from '@/components/Page';
import { CalendarFeedButton } from '@/components/CalendarFeed';
import { StatusChip } from '@/components/StatusChip';
import { localDay, NotificationPrompt, TaskForm, TaskRow, useNow } from '@/components/Tasks';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { dateLocale, tk, useT } from '@/lib/i18n';
import { useApplications, useCheckApplication, useChecks, useTasks } from '@/lib/queries';

const pad = (n: number) => String(n).padStart(2, '0');
const shift = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return localDay(d);
};
const ANSWERED = ['interview', 'offer', 'rejected'];

const CHECK_LABEL: Record<CheckResult, string> = {
  no_answer: tk('No answer yet'),
  interview: tk('Interview'),
  offer: tk('Offer'),
  rejected: tk('Rejected'),
};

/** Everything that happens on one day. */
interface DayItems {
  sent: Application[];
  toCheck: Application[];
  checks: ApplicationCheck[];
  tasks: Task[];
}

/* ========================================================================== stats */
function Stat({ icon: Icon, label, value, hint, tone = 'brand' }: { icon: LucideIcon; label: string; value: React.ReactNode; hint?: string; tone?: 'brand' | 'warning' | 'success' | 'info' | 'danger' }) {
  const tones = { brand: 'bg-brand-soft text-brand', warning: 'bg-warning-soft text-warning', success: 'bg-success-soft text-success', info: 'bg-info-soft text-info', danger: 'bg-danger-soft text-danger' };
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4 shadow-card">
      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', tones[tone])}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="tabular text-xl leading-6 font-semibold">{value}</p>
        <p className="truncate text-xs text-fg-2">{label}</p>
        {hint && <p className="truncate text-[11px] text-fg-3">{hint}</p>}
      </div>
    </div>
  );
}

/* ========================================================================== page */
export default function Agenda() {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const now = useNow();
  const today = localDay(new Date(now));
  const selected = params.get('day') ?? today;
  const [month, setMonth] = useState(() => selected.slice(0, 7));
  const select = (day: string) => setParams({ day }, { replace: true });

  // The 6-week grid of the month, Monday first.
  const grid = useMemo(() => {
    const first = new Date(`${month}-01T12:00:00`);
    const offset = (first.getDay() + 6) % 7;
    const start = shift(localDay(first), -offset);
    return Array.from({ length: 42 }, (_, i) => shift(start, i));
  }, [month]);
  const range = { from: grid[0]!, to: grid[41]! };

  const { data: applications = [] } = useApplications();
  const { data: tasks = [] } = useTasks(range);
  const { data: openTasks = [] } = useTasks();
  const { data: checks = [] } = useChecks(range);

  const byDay = useMemo(() => {
    const m = new Map<string, DayItems>();
    const get = (d: string) => {
      if (!m.has(d)) m.set(d, { sent: [], toCheck: [], checks: [], tasks: [] });
      return m.get(d)!;
    };
    for (const a of applications) {
      if (a.appliedAt) get(a.appliedAt).sent.push(a);
      if (a.followUpAt && a.status === 'applied') get(a.followUpAt < today ? today : a.followUpAt).toCheck.push(a);
    }
    for (const c of checks) get(c.date).checks.push(c);
    for (const tk of tasks) get(localDay(new Date(tk.dueAt))).tasks.push(tk);
    return m;
  }, [applications, checks, tasks, today]);

  /* ----- stats ----- */
  const sent = applications.filter((a) => a.status !== 'saved');
  const answered = applications.filter((a) => ANSWERED.includes(a.status));
  const waiting = applications.filter((a) => a.status === 'applied');
  const toCheckNow = waiting.filter((a) => a.followUpAt && a.followUpAt <= today);
  const thisMonth = sent.filter((a) => a.appliedAt?.startsWith(today.slice(0, 7))).length;
  const open = openTasks.filter((x) => !x.doneAt);
  const overdueTasks = open.filter((x) => Date.parse(x.dueAt) < now);

  const monthLabel = new Date(`${month}-01T12:00:00`).toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' });
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(dateLocale(), { weekday: 'short' }));
  const moveMonth = (n: number) => {
    const d = new Date(`${month}-01T12:00:00`);
    d.setMonth(d.getMonth() + n);
    setMonth(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  };

  return (
    <Page wide>
      <PageHeader
        title={t('Agenda')}
        description={t('When to check for answers, follow up and prepare: every application on a calendar, with reminders.')}
        actions={<CalendarFeedButton />}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat icon={ListTodo} label={t('Applications')} value={applications.length} hint={t('{n} saved, not sent', { n: applications.length - sent.length })} />
        <Stat icon={Send} label={t('Sent')} value={sent.length} hint={t('{n} this month', { n: thisMonth })} tone="info" />
        <Stat icon={CircleCheck} label={t('Answered')} value={answered.length} hint={sent.length ? t('{n}% response rate', { n: Math.round((100 * answered.length) / sent.length) }) : undefined} tone="success" />
        <Stat icon={Hourglass} label={t('Waiting for an answer')} value={waiting.length} tone="warning" />
        <Stat icon={MailQuestion} label={t('To check now')} value={toCheckNow.length} hint={t('follow-up date reached')} tone={toCheckNow.length ? 'danger' : 'warning'} />
        <Stat icon={AlarmClock} label={t('Open to-dos')} value={open.length} hint={overdueTasks.length ? t('{n} overdue', { n: overdueTasks.length }) : undefined} tone={overdueTasks.length ? 'danger' : 'brand'} />
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        {/* ------------------------------------------------ calendar */}
        <Card bodyClassName="p-3 sm:p-4">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="flex-1 text-lg font-semibold first-letter:uppercase">{monthLabel}</h2>
            <Button size="sm" variant="ghost" onClick={() => (setMonth(today.slice(0, 7)), select(today))}>
              {t('Today')}
            </Button>
            <Button size="icon" variant="ghost" onClick={() => moveMonth(-1)} aria-label={t('Previous month')}>
              <ChevronLeft />
            </Button>
            <Button size="icon" variant="ghost" onClick={() => moveMonth(1)} aria-label={t('Next month')}>
              <ChevronRight />
            </Button>
          </div>
          <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-border bg-border">
            {weekdays.map((w) => (
              <div key={w} className="bg-surface-2 px-2 py-1.5 text-center text-xs font-medium text-fg-3 first-letter:uppercase">
                {w}
              </div>
            ))}
            {grid.map((day) => {
              const it = byDay.get(day);
              const inMonth = day.startsWith(month);
              const chips: { key: string; cls: string; text: string }[] = [
                ...(it?.toCheck ?? []).map((a) => ({ key: `c${a.id}`, cls: a.followUpAt! < today ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning', text: `⏰ ${a.company}` })),
                ...(it?.tasks ?? []).map((x) => ({ key: `t${x.id}`, cls: x.doneAt ? 'bg-surface-2 text-fg-3 line-through' : 'bg-info-soft text-info', text: x.title })),
                ...(it?.sent ?? []).map((a) => ({ key: `s${a.id}`, cls: 'bg-brand-soft text-brand-ink', text: `↗ ${a.company}` })),
                ...(it?.checks ?? []).map((c) => ({ key: `k${c.id}`, cls: c.result === 'no_answer' ? 'bg-surface-2 text-fg-2' : 'bg-success-soft text-success', text: `✓ ${applications.find((a) => a.id === c.applicationId)?.company ?? ''}` })),
              ];
              return (
                <button
                  key={day}
                  onClick={() => select(day)}
                  className={cn(
                    'flex min-h-24 cursor-pointer flex-col gap-1 bg-surface p-1.5 text-left transition-colors hover:bg-surface-2/70 sm:min-h-28',
                    !inMonth && 'bg-surface-2/40 text-fg-3',
                    selected === day && 'ring-2 ring-brand ring-inset',
                  )}
                >
                  <span className={cn('tabular flex size-6 items-center justify-center rounded-full text-xs font-medium', day === today && 'bg-brand text-brand-fg')}>{Number(day.slice(8))}</span>
                  {chips.slice(0, 3).map((c) => (
                    <span key={c.key} className={cn('truncate rounded px-1.5 py-0.5 text-[11px] leading-4 font-medium', c.cls)}>
                      {c.text}
                    </span>
                  ))}
                  {chips.length > 3 && <span className="px-1 text-[11px] text-fg-3">{t('+{n} more', { n: chips.length - 3 })}</span>}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2">
            <Legend cls="bg-warning-soft" text={t('Check for an answer / follow up')} />
            <Legend cls="bg-danger-soft" text={t('Overdue')} />
            <Legend cls="bg-info-soft" text={t('To-do')} />
            <Legend cls="bg-brand-soft" text={t('Application sent')} />
            <Legend cls="bg-success-soft" text={t('Checked')} />
          </div>
        </Card>

        {/* ------------------------------------------------ selected day */}
        <DayPanel day={selected} today={today} items={byDay.get(selected)} applications={applications} />
      </div>
    </Page>
  );
}

function Legend({ cls, text }: { cls: string; text: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn('size-3 rounded', cls)} /> {text}
    </span>
  );
}

/* ========================================================================== day panel */
function DayPanel({ day, today, items, applications }: { day: string; today: string; items?: DayItems; applications: Application[] }) {
  const t = useT();
  const check = useCheckApplication();
  const label = new Date(`${day}T12:00:00`).toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
  const companyOf = (id: string) => applications.find((a) => a.id === id);
  const mark = (a: Application, result: CheckResult) =>
    check.mutate(
      { id: a.id, result, nextInDays: 3, date: day > today ? today : day },
      {
        onSuccess: () =>
          toast.success(result === 'no_answer' ? t('Checked: next check in 3 days') : t('{company} answered: {status}', { company: a.company, status: t(CHECK_LABEL[result]) })),
      },
    );
  const empty = !items || (!items.sent.length && !items.toCheck.length && !items.checks.length && !items.tasks.length);

  return (
    <div className="space-y-4 xl:sticky xl:top-6">
      <Card title={<span className="first-letter:uppercase">{label}</span>} description={day === today ? t('Today') : undefined} actions={<CalendarCheck2 className="size-4 text-fg-3" />}>
        <div className="space-y-5">
          {items?.toCheck.length ? (
            <section>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-fg-3">
                <Clock className="size-3.5" /> {t('Did they answer?')}
              </p>
              <ul className="space-y-2">
                {items.toCheck.map((a) => (
                  <li key={a.id} className="rounded-lg border border-border p-3">
                    <Link to={`/applications/${a.id}`} className="block text-sm font-medium hover:text-brand">
                      {a.company} <span className="font-normal text-fg-2">· {a.role}</span>
                    </Link>
                    <p className={cn('text-xs', a.followUpAt! < today ? 'text-danger' : 'text-fg-3')}>
                      {t('Sent {date}', { date: a.appliedAt ?? '—' })} · {a.followUpAt! < today ? t('check overdue') : t('check planned')}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Button size="sm" onClick={() => mark(a, 'no_answer')} loading={check.isPending && check.variables?.id === a.id && check.variables.result === 'no_answer'}>
                        {t('No answer yet')}
                      </Button>
                      <Button size="sm" variant="soft" onClick={() => mark(a, 'interview')}>
                        {t('Interview')}
                      </Button>
                      <Button size="sm" variant="soft" onClick={() => mark(a, 'offer')}>
                        {t('Offer')}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => mark(a, 'rejected')}>
                        {t('Rejected')}
                      </Button>
                      <Button size="sm" variant="ghost" asChild>
                        <Link to={`/emails?application=${a.id}&kind=follow_up`}>{t('Write a follow-up')}</Link>
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {items?.tasks.length ? (
            <section>
              <p className="mb-1 text-xs font-medium text-fg-3">{t('To-dos')}</p>
              <ul>
                {items.tasks.map((x) => (
                  <TaskRow key={x.id} task={x} applications={applications} />
                ))}
              </ul>
            </section>
          ) : null}

          {items?.checks.length ? (
            <section>
              <p className="mb-1.5 text-xs font-medium text-fg-3">{t('Checked this day')}</p>
              <ul className="space-y-1">
                {items.checks.map((c) => (
                  <li key={c.id} className="flex items-center gap-2 text-sm">
                    <CircleCheck className="size-4 text-success" />
                    <span className="flex-1 truncate">{companyOf(c.applicationId)?.company}</span>
                    <Badge tone={c.result === 'no_answer' ? 'neutral' : 'success'}>{t(CHECK_LABEL[c.result])}</Badge>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {items?.sent.length ? (
            <section>
              <p className="mb-1.5 text-xs font-medium text-fg-3">{t('Sent this day')}</p>
              <ul className="space-y-1.5">
                {items.sent.map((a) => (
                  <li key={a.id} className="flex items-center gap-2 text-sm">
                    <Link to={`/applications/${a.id}`} className="min-w-0 flex-1 truncate hover:text-brand">
                      {a.company} · <span className="text-fg-2">{a.role}</span>
                    </Link>
                    <StatusChip status={a.status} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {empty && <p className="text-sm text-fg-3">{t('Nothing planned this day.')}</p>}
        </div>
      </Card>

      <Card title={t('Add a reminder')} description={t('A to-do with a notification before it is due.')}>
        <TaskForm key={day} day={day < today ? today : day} compact />
        <div className="mt-3">
          <NotificationPrompt />
        </div>
      </Card>
    </div>
  );
}
