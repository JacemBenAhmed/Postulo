import { useState } from 'react';
import { Link } from 'react-router';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Building2,
  CalendarClock,
  Check,
  Clock,
  FileText,
  Flame,
  Globe2,
  Lightbulb,
  Mail,
  MessagesSquare,
  Plus,
  Send,
  ShieldCheck,
  Target,
  type LucideIcon,
  Archive,
  TrendingUp,
} from 'lucide-react';
import type { DashboardStats } from '@/lib/contracts';
import { Card, EmptyState, Page } from '@/components/Page';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { fmtDay, fmtLongDay, relativeDay } from '@/lib/format';
import { dateLocale, tk, useT } from '@/lib/i18n';
import { useCvs, useKeyHealth, useMe, useProfile, useStats } from '@/lib/queries';

/* ========================================================================== tips */
/** What recruiters really do, one per day. */
const TIPS = [
  tk('Recruiters spend a few seconds on the first pass: job title, current employer, dates and the top third of page one decide it.'),
  tk('Most large companies filter CVs with an ATS: reuse the exact words of the job ad for skills you really have.'),
  tk('Apply in the first days after a job is posted: early applicants get read with more attention.'),
  tk('A referral from an employee is the most effective way in. Ask for advice, not for a job.'),
  tk('Numbers make bullets credible: users, %, time saved, team size, budget.'),
  tk('Follow up once after about 7 days, in the same email thread. Then move on.'),
  tk('Send a thank-you email within 24 hours of an interview, mentioning one topic you discussed.'),
  tk('Recruiters check LinkedIn after the CV: make your headline match the role you apply for.'),
  tk('Tailor the top of your CV (title + summary) to each job: it takes 5 minutes and changes the first impression.'),
  tk('Name your file Firstname_Lastname_CV.pdf: recruiters download dozens of "CV.pdf".'),
];

function greeting(t: (k: string) => string) {
  const h = new Date().getHours();
  return h < 12 ? t('Good morning') : h < 18 ? t('Good afternoon') : t('Good evening');
}

/* ========================================================================== setup */
/** First-run checklist. Disappears once every step is done. */
function SetupChecklist({ hasApplications }: { hasApplications: boolean }) {
  const t = useT();
  const { hasUsable } = useKeyHealth();
  const { data: cvs } = useCvs();
  const { data: profile } = useProfile();
  const steps = [
    { done: hasUsable, title: t('Add your AI key'), text: t('Free Groq or Gemini key, used by every AI feature.'), to: '/settings/keys', cta: t('Add key') },
    { done: Boolean(cvs?.length), title: t('Create your CV'), text: t('Pick your target country: the template follows its rules.'), to: '/templates', cta: t('Choose a template') },
    { done: Boolean(profile?.headline || profile?.phone), title: t('Fill your profile'), text: t('Headline, phone, links: used to sign your emails.'), to: '/profile', cta: t('Edit profile') },
    { done: hasApplications, title: t('Add an application'), text: t('Paste a job offer; Postulo fills in the rest.'), to: '/new', cta: t('Add one') },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;

  return (
    <Card
      title={t('Get set up')}
      description={t('{n} of {total} done', { n: doneCount, total: steps.length })}
      actions={
        <div className="flex gap-1">
          {steps.map((s, i) => (
            <span key={i} className={cn('h-1.5 w-7 rounded-full', s.done ? 'bg-brand' : 'bg-surface-3')} />
          ))}
        </div>
      }
      className="mb-6"
      bodyClassName="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
    >
      {steps.map((s) => (
        <div key={s.title} className={cn('flex flex-col rounded-lg border p-4', s.done ? 'border-brand-line bg-brand-soft/60' : 'border-border')}>
          <div className="flex items-center gap-2.5">
            <span className={cn('flex size-6 items-center justify-center rounded-full border-2', s.done ? 'border-brand bg-brand text-brand-fg' : 'border-border-strong')}>
              {s.done && <Check className="size-3.5" strokeWidth={3} />}
            </span>
            <p className={cn('font-medium', s.done && 'text-brand-ink')}>{s.title}</p>
          </div>
          <p className="mt-2 flex-1 text-sm text-fg-2">{s.text}</p>
          {!s.done && (
            <Link to={s.to} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
              {s.cta} <ArrowRight className="size-3.5" />
            </Link>
          )}
        </div>
      ))}
    </Card>
  );
}

/* ========================================================================== KPIs */
function Kpi({ icon: Icon, label, value, hint, trend }: { icon: LucideIcon; label: string; value: React.ReactNode; hint?: React.ReactNode; trend?: number | null }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-5 shadow-card">
      <div className="flex items-center justify-between">
        <p className="text-sm text-fg-2">{label}</p>
        <span className="flex size-8 items-center justify-center rounded-lg bg-brand-soft">
          <Icon className="size-4 text-brand" />
        </span>
      </div>
      <p className="tabular mt-2 flex items-baseline gap-2 text-2xl font-semibold tracking-tight">
        {value}
        {trend != null && trend !== 0 && (
          <span className={cn('flex items-center text-xs font-medium', trend > 0 ? 'text-success' : 'text-fg-3')}>
            {trend > 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
            {trend > 0 ? `+${trend}` : trend}
          </span>
        )}
      </p>
      {hint && <p className="mt-1 text-xs text-fg-3">{hint}</p>}
    </div>
  );
}

/* ========================================================================== charts */
/** Applications sent per day, last 28 days. One series, brand colour, hover for the exact value. */
function ActivityChart({ data, goal }: { data: DashboardStats['activity']; goal: number }) {
  const t = useT();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(goal, ...data.map((d) => d.count), 1);
  const H = 120;
  const total = data.reduce((n, d) => n + d.count, 0);
  const fmt = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <div>
      <div className="relative" onMouseLeave={() => setHover(null)}>
        {/* daily goal: one recessive dashed reference line */}
        <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-border-strong" style={{ bottom: `${(goal / max) * H}px` }}>
          <span className="absolute -top-4 right-0 text-[10px] text-fg-3">{t('daily goal')}</span>
        </div>
        <div className="flex items-end gap-[2px]" style={{ height: H }} role="img" aria-label={t('{n} applications sent in the last 4 weeks', { n: total })}>
          {data.map((d, i) => (
            <div key={d.date} className="flex h-full flex-1 cursor-default items-end" onMouseEnter={() => setHover(i)}>
              <div
                className={cn('w-full rounded-t-[4px] transition-opacity', d.count ? 'bg-brand' : 'bg-surface-3', hover !== null && hover !== i && 'opacity-50')}
                style={{ height: d.count ? Math.max(4, (d.count / max) * H) : 2 }}
              />
            </div>
          ))}
        </div>
        {hover !== null && (
          <div
            className="pointer-events-none absolute -top-9 z-10 -translate-x-1/2 rounded-md border border-border bg-surface px-2 py-1 text-xs whitespace-nowrap shadow-pop"
            style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}
          >
            <span className="text-fg-2">{fmt(data[hover]!.date)}</span> · <span className="tabular font-semibold">{t('{n} sent', { n: data[hover]!.count })}</span>
          </div>
        )}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-fg-3">
        <span>{fmt(data[0]!.date)}</span>
        <span>{t('today')}</span>
      </div>
    </div>
  );
}

/** Saved → Applied → Interview → Offer, with the share that moved on. */
function Pipeline({ stats }: { stats: DashboardStats }) {
  const t = useT();
  const s = stats.byStatus;
  const reachedInterview = s.interview + s.offer;
  const sent = stats.sent;
  const rows = [
    { label: t('Saved'), n: stats.total, hint: null },
    { label: t('Sent'), n: sent, hint: stats.total ? `${Math.round((100 * sent) / stats.total)}%` : null },
    { label: t('Interview'), n: reachedInterview, hint: sent ? `${Math.round((100 * reachedInterview) / sent)}%` : null },
    { label: t('Offer'), n: s.offer, hint: reachedInterview ? `${Math.round((100 * s.offer) / reachedInterview)}%` : null },
  ];
  const max = Math.max(1, stats.total);
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[84px_minmax(0,1fr)_64px] items-center gap-3 text-sm" title={`${r.label}: ${r.n}`}>
          <span className="text-fg-2">{r.label}</span>
          <div className="h-6 rounded-[4px] bg-surface-2">
            <div className="h-full rounded-[4px] bg-brand" style={{ width: `${Math.max(r.n ? 3 : 0, (100 * r.n) / max)}%` }} />
          </div>
          <span className="tabular text-right">
            <span className="font-semibold">{r.n}</span> {r.hint && <span className="text-xs text-fg-3">{r.hint}</span>}
          </span>
        </div>
      ))}
      <p className="pt-1 text-xs text-fg-3">{t('Percentages: share that reached the next step.')} {s.rejected ? t('{n} rejected.', { n: s.rejected }) : ''}</p>
    </div>
  );
}

/* ========================================================================== next actions */
interface Action {
  icon: LucideIcon;
  tone: 'warning' | 'brand' | 'info';
  title: string;
  text: string;
  to: string;
  cta: string;
}

function useNextActions(stats: DashboardStats): Action[] {
  const t = useT();
  const { hasUsable } = useKeyHealth();
  const actions: Action[] = [];
  if (!hasUsable) actions.push({ icon: ShieldCheck, tone: 'warning', title: t('Add an AI key'), text: t('Every AI feature needs one (free).'), to: '/settings/keys', cta: t('Add key') });
  for (const a of stats.interviews.slice(0, 2)) {
    actions.push({ icon: MessagesSquare, tone: 'brand', title: t('Prepare the {company} interview', { company: a.company }), text: t('Likely questions and STAR stories from your CV.'), to: `/applications/${a.id}?tab=interview`, cta: t('Prepare') });
  }
  for (const a of stats.followUpsDue.slice(0, 3)) {
    actions.push({ icon: Clock, tone: 'warning', title: t('Follow up with {company}', { company: a.company }), text: t('{role} · due {when}', { role: a.role, when: relativeDay(a.followUpAt!) }), to: `/emails?application=${a.id}&kind=follow_up`, cta: t('Write') });
  }
  for (const a of stats.staleSaved.slice(0, 2)) {
    actions.push({ icon: Send, tone: 'info', title: t('Send your {company} application', { company: a.company }), text: t('Saved {when}. Early applicants get more attention.', { when: relativeDay(a.createdAt) }), to: `/applications/${a.id}`, cta: t('Open') });
  }
  for (const a of stats.toClose.slice(0, 2)) {
    actions.push({ icon: Archive, tone: 'info', title: t('Close the {company} application?', { company: a.company }), text: t('No answer since {when}, all follow-ups sent. Mark it rejected and move on.', { when: relativeDay(a.appliedAt!) }), to: `/applications/${a.id}`, cta: t('Open') });
  }
  if (stats.cvCount === 0) actions.push({ icon: FileText, tone: 'brand', title: t('Create your CV'), text: t('Start from your target country.'), to: '/templates', cta: t('Templates') });
  if (stats.sentToday < stats.dailyGoal) {
    actions.push({ icon: Target, tone: 'brand', title: t('{n} more to reach today\'s goal', { n: stats.dailyGoal - stats.sentToday }), text: t('Paste a job offer: Postulo reads it for you.'), to: '/new', cta: t('New application') });
  }
  return actions.slice(0, 6);
}

const TONE: Record<Action['tone'], string> = {
  warning: 'bg-warning-soft text-warning',
  brand: 'bg-brand-soft text-brand',
  info: 'bg-info-soft text-info',
};

/* ========================================================================== page */
export default function Dashboard() {
  const t = useT();
  const { data: user } = useMe();
  const { data: stats, isLoading } = useStats();
  const firstName = user?.name.split(' ')[0] ?? '';
  const [tip] = useState(() => TIPS[Math.floor(Date.now() / 86_400_000) % TIPS.length]!);

  return (
    <Page wide>
      {/* ------------------------------------------------ hero */}
      <header className="mb-6 overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
        <div className="flex flex-wrap items-center gap-6 bg-[radial-gradient(ellipse_at_top_left,var(--brand-soft),transparent_60%)] px-6 py-6 sm:px-8">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-fg-3 first-letter:uppercase">{fmtLongDay()}</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">
              {greeting(t)}, {firstName}
            </h1>
            <p className="mt-1.5 max-w-xl text-fg-2">
              {stats && stats.sentToday >= stats.dailyGoal
                ? t('Goal reached today. Use the time left to follow up or prepare interviews.')
                : t('Here is where your job search stands, and what to do next.')}
            </p>
          </div>
          {stats && (
            <div className="flex items-center gap-4 rounded-xl border border-border bg-surface/80 px-4 py-3">
              <GoalRing done={stats.sentToday} goal={stats.dailyGoal} />
              <div className="text-sm">
                <p className="font-medium">{t("Today's goal")}</p>
                <p className="text-fg-3">{t('{n} / {goal} sent', { n: stats.sentToday, goal: stats.dailyGoal })}</p>
                {stats.streakDays > 0 && (
                  <p className="mt-0.5 flex items-center gap-1 font-medium text-warning">
                    <Flame className="size-4" /> {t('{n}-day streak', { n: stats.streakDays })}
                  </p>
                )}
              </div>
            </div>
          )}
          <Button variant="primary" size="lg" asChild>
            <Link to="/new">
              <Plus /> {t('New application')}
            </Link>
          </Button>
        </div>
      </header>

      <SetupChecklist hasApplications={Boolean(stats?.total)} />

      {isLoading || !stats ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-xl bg-surface-2" />
          ))}
        </div>
      ) : (
        <Body stats={stats} tip={tip} />
      )}
    </Page>
  );
}

function GoalRing({ done, goal }: { done: number; goal: number }) {
  const size = 56;
  const r = 23;
  const len = 2 * Math.PI * r;
  const p = Math.min(1, done / Math.max(1, goal));
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={28} cy={28} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={6} />
        <circle cx={28} cy={28} r={r} fill="none" stroke="var(--brand)" strokeWidth={6} strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - p)} />
      </svg>
      <span className="tabular absolute inset-0 flex items-center justify-center text-sm font-semibold">{Math.round(p * 100)}%</span>
    </div>
  );
}

function Body({ stats, tip }: { stats: DashboardStats; tip: string }) {
  const t = useT();
  const actions = useNextActions(stats);
  const weekTrend = stats.sentThisWeek - stats.sentLastWeek;

  return (
    <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi icon={Send} label={t('Sent this week')} value={stats.sentThisWeek} trend={weekTrend} hint={t('{n} last week · {total} in total', { n: stats.sentLastWeek, total: stats.sent })} />
        <Kpi
          icon={Mail}
          label={t('Response rate')}
          value={stats.responseRate === null ? '—' : `${stats.responseRate}%`}
          hint={stats.sent ? t('{n} of {total} answered', { n: stats.answered, total: stats.sent }) : t('No application sent yet')}
        />
        <Kpi icon={MessagesSquare} label={t('Interviews')} value={stats.byStatus.interview + stats.byStatus.offer} hint={t('{n} offer(s)', { n: stats.byStatus.offer })} />
        <Kpi
          icon={CalendarClock}
          label={t('Time to an answer')}
          value={stats.medianDaysToAnswer === null ? '—' : t('{n} d', { n: stats.medianDaysToAnswer })}
          hint={t('Median, from applying to an answer')}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title={t('Activity')} description={t('Applications sent per day, last 4 weeks')}>
              <ActivityChart data={stats.activity} goal={stats.dailyGoal} />
            </Card>
            <Card title={t('Pipeline')} description={t('Where your applications are')}>
              <Pipeline stats={stats} />
            </Card>
          </div>

          <Card
            title={t('Recent applications')}
            actions={
              <Button variant="ghost" size="sm" asChild>
                <Link to="/tracker">
                  {t('Tracker')} <ArrowRight />
                </Link>
              </Button>
            }
            bodyClassName="p-0 pt-3"
          >
            {stats.recent.length ? (
              <ul>
                {stats.recent.map((a) => (
                  <li key={a.id} className="border-t border-border first:border-0">
                    <Link to={`/applications/${a.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-surface-2/60">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-sm font-semibold text-fg-2">{a.company.slice(0, 1).toUpperCase()}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{a.role}</span>
                        <span className="block truncate text-sm text-fg-2">
                          {a.company}
                          {a.location ? ` · ${a.location}` : ''}
                        </span>
                      </span>
                      <StatusChip status={a.status} />
                      <span className="tabular hidden w-16 text-right text-sm text-fg-3 sm:block">{fmtDay(a.updatedAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={<Briefcase />} title={t('No applications yet')}>
                {t('Paste a job offer: Postulo reads it, fills in the details, and helps you tailor your CV and write the email.')}
              </EmptyState>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title={t('Next best actions')} description={t('Sorted by what moves your search forward')} bodyClassName="p-0 pt-3">
            {actions.length ? (
              <ul>
                {actions.map((a, i) => (
                  <li key={i} className="flex items-center gap-3 border-t border-border px-5 py-3 first:border-0">
                    <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', TONE[a.tone])}>
                      <a.icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{a.title}</span>
                      <span className="block truncate text-xs text-fg-3">{a.text}</span>
                    </span>
                    <Button size="sm" variant="soft" asChild>
                      <Link to={a.to}>{a.cta}</Link>
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 pb-5 text-sm text-fg-3">{t('All caught up. Nice work.')}</p>
            )}
          </Card>

          <Card title={t('Recruiter tip of the day')} actions={<Lightbulb className="size-4 text-warning" />}>
            <p className="text-sm leading-6 text-fg-2">{t(tip)}</p>
          </Card>

          <Card title={t('Your toolkit')} bodyClassName="grid grid-cols-2 gap-2 p-4">
            {[
              { to: '/editor', icon: FileText, label: t('CVs'), n: stats.cvCount },
              { to: '/emails?tab=history', icon: Mail, label: t('Emails'), n: stats.emailCount },
              { to: '/research', icon: Building2, label: t('Companies researched'), n: stats.researchCount },
              { to: '/templates?tab=guide', icon: Globe2, label: t('Country guide'), n: null },
              { to: '/insights', icon: TrendingUp, label: t('What works for you'), n: null },
              { to: '/offers', icon: Target, label: t('Compare offers'), n: stats.byStatus.offer || null },
            ].map((x) => (
              <Link key={x.to} to={x.to} className="flex items-center gap-3 rounded-lg border border-border p-3 hover:bg-surface-2">
                <x.icon className="size-4 shrink-0 text-brand" />
                <span className="min-w-0">
                  {x.n !== null && <span className="tabular block font-semibold">{x.n}</span>}
                  <span className="block truncate text-xs text-fg-2">{x.label}</span>
                </span>
              </Link>
            ))}
          </Card>
        </div>
      </div>
    </>
  );
}
