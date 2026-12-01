import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import {
  AlarmClock,
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  HelpCircle,
  ListChecks,
  Mail,
  MessagesSquare,
  Mic,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { APPLICATION_STATUSES, type Application, type ApplicationInput, type InterviewPrep } from '@/lib/contracts';
import { EmailComposer } from '@/components/EmailComposer';
import { GapReport } from '@/components/GapReport';
import { MatchCard } from '@/components/MatchScore';
import { TaskForm, TaskRow } from '@/components/Tasks';
import { Card, Page } from '@/components/Page';
import { StatusChip, statusMeta } from '@/components/StatusChip';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { FullScreenLoader } from '@/layout/AppShell';
import { showAiError } from '@/lib/ai-errors';
import { cn } from '@/lib/cn';
import { fmtDay, relativeDay } from '@/lib/format';
import { useLocale, useT } from '@/lib/i18n';
import { useApplication, useCvs, useDeleteApplication, useEmails, useInterviewPrep, useSavedInterviewPrep, useTasks, useUpdateApplication } from '@/lib/queries';
import { AnalysisChips } from './NewApplication';
import { BriefButton, CoverLetterButton, FollowUpButton, MockInterview, OfferCard, SentVersions } from './application/Extras';

/** Text field that saves when you leave it (no save button to forget). */
function SavedOnBlur({
  id,
  label,
  value,
  onSave,
  multiline,
  type = 'text',
  placeholder,
}: {
  id: string;
  label: string;
  value: string | null;
  onSave: (v: string) => void;
  multiline?: boolean;
  type?: string;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState(value ?? '');
  const commit = () => draft !== (value ?? '') && onSave(draft);
  return (
    <Field id={id} label={label}>
      {multiline ? (
        <Textarea id={id} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} placeholder={placeholder} className="h-32 text-sm" />
      ) : (
        <Input id={id} type={type} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} placeholder={placeholder} />
      )}
    </Field>
  );
}

/* ========================================================================== checklist */
/** What a recruiter will look for at this stage, ticked from what Postulo knows. */
function Checklist({ a, onTab }: { a: Application; onTab: (tab: string) => void }) {
  const t = useT();
  const { data: emails } = useEmails(a.id);
  const { data: prepared } = useSavedInterviewPrep(a.id);
  const sentKinds = new Set((emails ?? []).map((e) => e.kind));
  const items: { done: boolean; label: string; action?: React.ReactNode }[] = [
    { done: Boolean(a.jobDescription), label: t('Job description saved (for tailoring and keywords)') },
    {
      done: Boolean(a.cvId),
      label: t('A CV tailored to this job'),
      action: a.cvId ? (
        <Link to={`/editor/${a.cvId}`} className="text-xs text-brand hover:underline">
          {t('Check it')}
        </Link>
      ) : null,
    },
    { done: Boolean(a.contactName || a.contactEmail), label: t('A named person to write to') },
    { done: sentKinds.has('application') || sentKinds.has('spontaneous'), label: t('Application email written'), action: <button onClick={() => onTab('email')} className="cursor-pointer text-xs text-brand hover:underline">{t('Write')}</button> },
    { done: a.status !== 'saved', label: t('Marked as applied (starts the follow-up timer)') },
  ];
  if (a.status === 'applied') items.push({ done: a.followUpCount > 0 || sentKinds.has('follow_up'), label: t('Follow-up sent after ~7 days') });
  if (a.status === 'interview' || a.status === 'offer') {
    items.push({ done: Boolean(prepared), label: t('Interview prepared (questions, stories)'), action: <button onClick={() => onTab('interview')} className="cursor-pointer text-xs text-brand hover:underline">{t('Prepare')}</button> });
    items.push({ done: false, label: t('Practised out loud (mock interview)'), action: <button onClick={() => onTab('mock')} className="cursor-pointer text-xs text-brand hover:underline">{t('Practise')}</button> });
    items.push({ done: sentKinds.has('thank_you'), label: t('Thank-you email within 24 h') });
  }
  const done = items.filter((i) => i.done).length;
  return (
    <Card title={t('Checklist')} description={t('{n} of {total} done', { n: done, total: items.length })} actions={<ListChecks className="size-4 text-fg-3" />}>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-surface-3">
        <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${(100 * done) / items.length}%` }} />
      </div>
      <ul className="space-y-2">
        {items.map((i) => (
          <li key={i.label} className="flex items-start gap-2 text-sm">
            {i.done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" /> : <Circle className="mt-0.5 size-4 shrink-0 text-fg-3" />}
            <span className={cn('flex-1', i.done && 'text-fg-3 line-through')}>{i.label}</span>
            {!i.done && i.action}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ========================================================================== reminders */
function Reminders({ a }: { a: Application }) {
  const t = useT();
  const { data: tasks } = useTasks();
  const [adding, setAdding] = useState(false);
  const mine = (tasks ?? []).filter((x) => x.applicationId === a.id);
  return (
    <Card
      title={t('Reminders')}
      actions={
        !adding && (
          <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
            <AlarmClock /> {t('Add')}
          </Button>
        )
      }
    >
      {mine.length ? (
        <ul className="-mx-2 mb-2">
          {mine.map((x) => (
            <TaskRow key={x.id} task={x} showDay />
          ))}
        </ul>
      ) : (
        !adding && <p className="text-sm text-fg-3">{t('No reminder. Add one to be notified before a follow-up or an interview.')}</p>
      )}
      {adding && <TaskForm application={a} defaultKind={a.status === 'interview' ? 'interview' : a.status === 'saved' ? 'send' : 'check_answer'} compact onDone={() => setAdding(false)} />}
      <Link to="/agenda" className="mt-2 inline-block text-xs text-brand hover:underline">
        {t('Open the agenda')}
      </Link>
    </Card>
  );
}

/* ========================================================================== side column */
function Details({ a }: { a: Application }) {
  const t = useT();
  const update = useUpdateApplication();
  const navigate = useNavigate();
  const { data: cvs } = useCvs();
  const save = (patch: Partial<ApplicationInput>) => update.mutate({ id: a.id, ...patch }, { onSuccess: () => toast.success(t('Saved'), { duration: 1200 }) });

  return (
    <div className="space-y-6">
      <Card title="CV">
        <div className="space-y-3">
          <Select value={a.cvId ?? ''} onChange={(e) => save({ cvId: e.target.value || null })} aria-label={t('CV for this application')}>
            <option value="">{t('No CV linked')}</option>
            {cvs?.filter((c) => c.kind === 'cv').map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </Select>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="soft"
              size="sm"
              disabled={!a.jobDescription}
              title={a.jobDescription ? undefined : t('Add the job description first')}
              onClick={() => navigate(a.cvId ? `/editor/${a.cvId}` : '/editor', { state: { jobDescription: a.jobDescription } })}
            >
              <Wand2 /> {t('Tailor to this job')}
            </Button>
            {a.cvId && (
              <Button size="sm" variant="ghost" asChild>
                <Link to={`/editor/${a.cvId}`}>
                  <FileText /> {t('Open')}
                </Link>
              </Button>
            )}
          </div>
          <p className="text-xs text-fg-3">{t('The exact CV is saved automatically when you mark the application as sent, so you can always see what they received.')}</p>
          <CoverLetterButton a={a} />
        </div>
      </Card>

      <Card title={t('Dates')}>
        <div className="grid grid-cols-2 gap-3">
          <SavedOnBlur key={`ap-${a.appliedAt}`} id="applied" label={t('Applied on')} type="date" value={a.appliedAt} onSave={(v) => save({ appliedAt: v || null })} />
          <SavedOnBlur key={`fu-${a.followUpAt}`} id="follow" label={t('Follow up on')} type="date" value={a.followUpAt} onSave={(v) => save({ followUpAt: v || null })} />
        </div>
        {a.followUpAt && a.status === 'applied' && <p className="mt-2 text-xs text-fg-3">{t('Follow-up {when}.', { when: relativeDay(a.followUpAt) })}</p>}
        <FollowUpButton a={a} />
        <div className="mt-3">
          <SavedOnBlur id="salary" label={t('Salary range')} value={a.salary} onSave={(v) => save({ salary: v || null })} placeholder={a.analysis?.salary ?? t('e.g. 45–55k€')} />
        </div>
      </Card>

      <Card title={t('Contact')}>
        <div className="space-y-3">
          <SavedOnBlur id="cname" label={t('Name')} value={a.contactName} onSave={(v) => save({ contactName: v || null })} placeholder={t('Recruiter or hiring manager')} />
          <SavedOnBlur id="cemail" label={t('Email')} type="email" value={a.contactEmail} onSave={(v) => save({ contactEmail: v || null })} />
          <Button size="sm" variant="ghost" asChild>
            <Link to={`/research?company=${encodeURIComponent(a.company)}&role=${encodeURIComponent(a.role)}&location=${encodeURIComponent(a.location ?? '')}`}>
              <Building2 /> {t('Find who to contact')}
            </Link>
          </Button>
        </div>
      </Card>
    </div>
  );
}

/* ========================================================================== interview prep */
const CATEGORY_LABEL: Record<InterviewPrep['questions'][number]['category'], string> = {
  motivation: 'Motivation',
  technical: 'Technical',
  behavioral: 'Behavioural',
  situational: 'Situational',
  company: 'Company',
};

function InterviewTab({ a }: { a: Application }) {
  const t = useT();
  const navigate = useNavigate();
  const locale = useLocale((s) => s.locale);
  const prep = useInterviewPrep();
  const { data: saved } = useSavedInterviewPrep(a.id);
  const [fresh, setFresh] = useState<InterviewPrep | null>(null);
  const data = fresh ?? saved ?? null;
  const setData = setFresh;
  const [open, setOpen] = useState<number | null>(0);

  const run = () => prep.mutate({ id: a.id, language: locale }, { onSuccess: ({ result }) => setData(result), onError: (e) => showAiError(e, navigate) });

  if (!data) {
    return (
      <Card>
        <div className="flex flex-col items-center px-6 py-10 text-center">
          <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <MessagesSquare className="size-6" />
          </div>
          <p className="text-base font-semibold">{t('Prepare this interview')}</p>
          <p className="mt-1.5 max-w-lg text-sm text-fg-2">
            {t('The 10 questions this interviewer is most likely to ask, why they ask them, how to answer with facts from your CV, STAR stories ready to tell, and smart questions to ask back.')}
          </p>
          {!a.jobDescription && <p className="mt-3 text-xs text-warning">{t('Add the job description for much more specific questions.')}</p>}
          <Button variant="primary" className="mt-5" onClick={run} loading={prep.isPending}>
            {!prep.isPending && <Sparkles />} {prep.isPending ? t('Preparing… (20–40 s)') : t('Prepare my interview')}
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card
        title={t('Likely questions')}
        description={t('Click a question for why they ask it and how to answer.')}
        actions={
          <>
            <BriefButton a={a} />
            <Button size="sm" variant="ghost" onClick={run} loading={prep.isPending}>
              {t('Regenerate')}
            </Button>
          </>
        }
        bodyClassName="p-2"
      >
        <ul>
          {data.questions.map((q, i) => (
            <li key={i} className="border-t border-border first:border-0">
              <button onClick={() => setOpen(open === i ? null : i)} className="flex w-full cursor-pointer items-start gap-3 px-3 py-3 text-left hover:bg-surface-2/60">
                <span className="tabular mt-0.5 w-5 shrink-0 text-sm text-fg-3">{i + 1}.</span>
                <span className="flex-1 font-medium">{q.question}</span>
                <Badge>{t(CATEGORY_LABEL[q.category])}</Badge>
              </button>
              {open === i && (
                <div className="space-y-2 px-11 pb-4 text-sm">
                  <p className="flex gap-2 text-fg-2">
                    <HelpCircle className="mt-0.5 size-4 shrink-0 text-info" /> <span><span className="font-medium text-fg">{t('Why they ask')}:</span> {q.why}</span>
                  </p>
                  <p className="flex gap-2 text-fg-2">
                    <Sparkles className="mt-0.5 size-4 shrink-0 text-brand" /> <span><span className="font-medium text-fg">{t('How to answer')}:</span> {q.hint}</span>
                  </p>
                </div>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {data.stories.length > 0 && (
        <Card title={t('Your STAR stories')} description={t('Built only from your CV: Situation, Task, Action, Result.')}>
          <div className="grid gap-4 md:grid-cols-2">
            {data.stories.map((s, i) => (
              <div key={i} className="rounded-lg border border-border p-4 text-sm">
                <p className="mb-2 font-semibold">{s.title}</p>
                {(
                  [
                    ['S', s.situation],
                    ['T', s.task],
                    ['A', s.action],
                    ['R', s.result],
                  ] as const
                ).map(([k, v]) => (
                  <p key={k} className="mt-1 flex gap-2 text-fg-2">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded bg-brand-soft text-xs font-semibold text-brand-ink">{k}</span>
                    {v}
                  </p>
                ))}
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Card title={t('Questions to ask them')}>
          <ul className="space-y-2 text-sm text-fg-2">
            {data.questionsToAsk.map((q, i) => (
              <li key={i} className="flex gap-2">
                <HelpCircle className="mt-0.5 size-4 shrink-0 text-brand" /> {q}
              </li>
            ))}
          </ul>
        </Card>
        {data.weakSpots.length > 0 && (
          <Card title={t('What they will probe')}>
            <ul className="space-y-2 text-sm text-fg-2">
              {data.weakSpots.map((q, i) => (
                <li key={i} className="flex gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" /> {q}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}

/* ========================================================================== page */
export default function ApplicationDetail() {
  const t = useT();
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data: a, isLoading, error } = useApplication(id);
  const update = useUpdateApplication();
  const del = useDeleteApplication();
  const tab = params.get('tab') ?? 'overview';
  const setTab = (v: string) => setParams({ tab: v }, { replace: true });

  if (isLoading) return <FullScreenLoader />;
  if (error || !a) {
    return (
      <Page>
        <p className="text-fg-2">{t("This application doesn't exist.")}</p>
        <Link to="/tracker" className="text-brand hover:underline">
          {t('Back to the tracker')}
        </Link>
      </Page>
    );
  }

  return (
    <Page wide>
      <Link to="/tracker" className="mb-4 inline-flex items-center gap-1.5 text-sm text-fg-2 hover:text-fg">
        <ArrowLeft className="size-4" /> {t('Tracker')}
      </Link>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-lg font-semibold text-brand-ink">{a.company.slice(0, 1).toUpperCase()}</span>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-[-0.02em] sm:text-2xl">{a.role}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-fg-2">
              <span>{a.company}</span>
              {a.location && <span className="text-fg-3">· {a.location}</span>}
              {a.jobUrl && (
                <a href={a.jobUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-brand hover:underline">
                  {t('Job posting')} <ExternalLink className="size-3.5" />
                </a>
              )}
            </p>
            <p className="mt-2 text-xs text-fg-3">
              {t('Added {date}', { date: fmtDay(a.createdAt) })}
              {a.appliedAt ? ` · ${t('applied {date}', { date: fmtDay(a.appliedAt) })}` : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <StatusChip status={a.status} />
          <select
            value={a.status}
            onChange={(e) => update.mutate({ id: a.id, status: e.target.value as Application['status'] })}
            className="h-9 cursor-pointer rounded-lg border border-border bg-surface px-3 text-sm shadow-card"
            aria-label={t('Status')}
          >
            {APPLICATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(statusMeta[s].label)}
              </option>
            ))}
          </select>
          <Button
            variant="ghost"
            size="icon"
            className="hover:text-danger"
            aria-label={t('Delete application')}
            onClick={() => {
              if (confirm(t('Delete the application to {company}?', { company: a.company }))) del.mutate(a.id, { onSuccess: () => navigate('/tracker') });
            }}
          >
            <Trash2 />
          </Button>
        </div>
      </header>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="mb-5">
            <TabsTrigger value="overview">{t('Overview')}</TabsTrigger>
            <TabsTrigger value="email">
              <Mail /> {t('Emails')}
            </TabsTrigger>
            <TabsTrigger value="interview">
              <MessagesSquare /> {t('Interview prep')}
            </TabsTrigger>
            <TabsTrigger value="mock">
              <Mic /> {t('Mock interview')}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="space-y-6">
            <OfferCard key={`offer-${a.id}`} a={a} />
            <MatchCard a={a} />
            <GapReport a={a} />
            {a.analysis && (
              <Card title={t('What the offer asks for')} actions={<ShieldCheck className="size-4 text-fg-3" />}>
                <AnalysisChips analysis={a.analysis} />
              </Card>
            )}
            <Card title={t('Notes')}>
              <SavedOnBlur id="notes" label={t('Your notes')} value={a.notes} multiline onSave={(v) => update.mutate({ id: a.id, notes: v || null })} placeholder={t('Salary discussed, people met, next steps…')} />
            </Card>
            <Card title={t('Job description')}>
              {a.jobDescription ? (
                <p className="max-h-[480px] overflow-auto text-sm leading-6 whitespace-pre-line text-fg-2">{a.jobDescription}</p>
              ) : (
                <SavedOnBlur id="jd" label={t('Paste it to enable tailoring and better emails')} value={null} multiline onSave={(v) => update.mutate({ id: a.id, jobDescription: v || null })} />
              )}
            </Card>
          </TabsContent>
          <TabsContent value="email">
            <EmailComposer fixedApplication={a} defaults={{ kind: a.status === 'interview' ? 'thank_you' : a.status === 'applied' ? 'follow_up' : a.status === 'offer' ? 'accept_offer' : 'application' }} />
          </TabsContent>
          <TabsContent value="interview">
            <InterviewTab a={a} />
          </TabsContent>
          <TabsContent value="mock">
            <MockInterview a={a} />
          </TabsContent>
        </Tabs>
        <div className="space-y-6">
          <Checklist a={a} onTab={setTab} />
          <SentVersions a={a} />
          <Reminders a={a} />
          <Details key={a.updatedAt} a={a} />
        </div>
      </div>
    </Page>
  );
}
