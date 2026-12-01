import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  Ban,
  Building2,
  Check,
  Copy,
  Handshake,
  History,
  Lightbulb,
  LogOut,
  Mail,
  MailPlus,
  PartyPopper,
  RefreshCw,
  Send,
  Sparkles,
  ThumbsUp,
  UserPlus,
  Users,
  Wand2,
  type LucideIcon,
} from 'lucide-react';
import type { Application, EmailKind, GeneratedEmail, Language } from '@/lib/contracts';
import { showAiError } from '@/lib/ai-errors';
import { cn } from '@/lib/cn';
import { fmtDay } from '@/lib/format';
import { tk, useT } from '@/lib/i18n';
import { useApplications, useCvs, useEmailExamples, useEmails, useGenerateEmail, useProfile } from '@/lib/queries';
import { Card } from './Page';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Field, Input, Textarea } from './ui/Input';
import { Segmented, Select } from './ui/Select';

/* ========================================================================== kinds */
export interface KindMeta {
  label: string;
  icon: LucideIcon;
  /** When to send it: shown under the card. */
  when: string;
  group: 'apply' | 'network' | 'after';
  /** Target length, to compare with the draft. */
  words: [number, number];
  /** What recruiters actually do with this kind of email. */
  tips: string[];
}

export const KIND_META: Record<EmailKind, KindMeta> = {
  application: {
    label: tk('Application'),
    icon: Send,
    when: tk('With your CV, for a job ad'),
    group: 'apply',
    words: [90, 150],
    tips: [
      tk('Recruiters read the subject and the first two lines on their phone: put the role and your strongest match there.'),
      tk('Attach the PDF named Firstname_Lastname_CV.pdf, never "cv_final2.pdf".'),
      tk('Send Tuesday to Thursday morning: emails sent at night or on weekends sink in the inbox.'),
    ],
  },
  spontaneous: {
    label: tk('Spontaneous application'),
    icon: MailPlus,
    when: tk('No job ad: you write first'),
    group: 'apply',
    words: [100, 160],
    tips: [
      tk('Write to a person (team lead, recruiter), not to jobs@: research the company first.'),
      tk('Say which kind of role you want; "anything" gets no answer.'),
      tk('One concrete reason for THIS company (a product, a recent news, their stack).'),
    ],
  },
  follow_up: {
    label: tk('Follow-up'),
    icon: RefreshCw,
    when: tk('About 7 days after applying, no answer'),
    group: 'apply',
    words: [45, 80],
    tips: [
      tk('Reply in the same thread as your application, so they see the context.'),
      tk('One follow-up after 7 days, a second after 14 at most. Then move on.'),
      tk('Add one new element (a result, your availability) instead of just "any news?".'),
    ],
  },
  networking: {
    label: tk('Networking'),
    icon: Users,
    when: tk('Ask someone inside for advice'),
    group: 'network',
    words: [60, 110],
    tips: [
      tk('Referred candidates are much more likely to be hired: networking is worth the effort.'),
      tk('Ask for 15 minutes or one piece of advice, never directly for a job.'),
      tk('On LinkedIn, the connection note is limited to 300 characters: keep the first version short.'),
    ],
  },
  referral: {
    label: tk('Referral request'),
    icon: UserPlus,
    when: tk('Ask a contact to refer you'),
    group: 'network',
    words: [70, 120],
    tips: [
      tk('Make it forwardable: your contact should be able to send your message as-is.'),
      tk('Include the job link and your CV, and make saying no easy.'),
    ],
  },
  thank_you: {
    label: tk('Thank you'),
    icon: ThumbsUp,
    when: tk('Within 24 h after an interview'),
    group: 'after',
    words: [60, 110],
    tips: [
      tk('Send it the same day or the next morning, to each interviewer if you have their emails.'),
      tk('Mention one specific topic from the conversation: it shows you listened.'),
    ],
  },
  accept_offer: {
    label: tk('Accept an offer'),
    icon: PartyPopper,
    when: tk('Confirm in writing'),
    group: 'after',
    words: [50, 100],
    tips: [tk('Restate start date and salary as agreed, so there is a written trace.'), tk('Ask about the contract and onboarding steps.')],
  },
  decline_offer: {
    label: tk('Decline an offer'),
    icon: Ban,
    when: tk('Politely, keep the door open'),
    group: 'after',
    words: [50, 90],
    tips: [tk('Answer quickly: the company may have a second candidate waiting.'), tk('A short honest reason is enough; no need to justify.')],
  },
  withdraw: {
    label: tk('Withdraw'),
    icon: LogOut,
    when: tk('Leave a process you no longer want'),
    group: 'after',
    words: [40, 80],
    tips: [tk('Withdraw as soon as you know: recruiters remember candidates who did not ghost them.')],
  },
};

const GROUPS: { id: KindMeta['group']; label: string; icon: LucideIcon }[] = [
  { id: 'apply', label: tk('Applying'), icon: Send },
  { id: 'network', label: tk('Networking'), icon: Handshake },
  { id: 'after', label: tk('Interviews & offers'), icon: PartyPopper },
];

/** Kept for other pages: the short label of a kind. */
export const KIND_LABEL = Object.fromEntries(Object.entries(KIND_META).map(([k, v]) => [k, v.label])) as Record<EmailKind, string>;

export interface ComposerDefaults {
  applicationId?: string;
  kind?: EmailKind;
  company?: string;
  role?: string;
  recipientName?: string;
  to?: string;
}

/* ========================================================================== small parts */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={() =>
        navigator.clipboard.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        })
      }
    >
      {done ? <Check className="text-success" /> : <Copy />} {label}
    </Button>
  );
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** Links that open the email ready to send in a mail app, Gmail or Outlook. */
export function SendButtons({ to, subject, body }: { to: string; subject: string; body: string }) {
  const t = useT();
  const e = encodeURIComponent;
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="primary" asChild>
        <a href={`mailto:${e(to)}?subject=${e(subject)}&body=${e(body)}`}>
          <Mail /> {t('Open in my mail app')}
        </a>
      </Button>
      <Button asChild>
        <a href={`https://mail.google.com/mail/?view=cm&fs=1&to=${e(to)}&su=${e(subject)}&body=${e(body)}`} target="_blank" rel="noreferrer">
          Gmail
        </a>
      </Button>
      <Button asChild>
        <a href={`https://outlook.office.com/mail/deeplink/compose?to=${e(to)}&subject=${e(subject)}&body=${e(body)}`} target="_blank" rel="noreferrer">
          Outlook
        </a>
      </Button>
    </div>
  );
}

function Step({ n, title, children, hint }: { n: number; title: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <section className="relative pl-9">
      <span className="absolute top-0 left-0 flex size-6 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand-ink">{n}</span>
      <h3 className="mb-0.5 text-sm font-semibold">{title}</h3>
      {hint && <p className="mb-2.5 text-xs text-fg-3">{hint}</p>}
      <div className={cn(!hint && 'mt-2.5')}>{children}</div>
    </section>
  );
}

/* ========================================================================== composer */
/**
 * Four steps on the left (kind, job, recipient, style), the email on the right as it will be sent.
 * `fixedApplication`: inside an application page, where the job is already known.
 */
export function EmailComposer({
  fixedApplication,
  defaults = {},
  loaded,
}: {
  fixedApplication?: Application;
  defaults?: ComposerDefaults;
  /** An email from the history to start from. */
  loaded?: GeneratedEmail | null;
}) {
  const t = useT();
  const navigate = useNavigate();
  const { data: applications } = useApplications();
  const { data: examples } = useEmailExamples();
  const { data: cvs } = useCvs();
  const { data: profile } = useProfile();
  const generate = useGenerateEmail();

  const [applicationId, setApplicationId] = useState(fixedApplication?.id ?? loaded?.applicationId ?? defaults.applicationId ?? '');
  const application = fixedApplication ?? applications?.find((a) => a.id === applicationId);
  const [kind, setKind] = useState<EmailKind>(loaded?.kind ?? defaults.kind ?? 'application');
  // null = follow the application / profile; set once the user picks explicitly.
  const [languageChoice, setLanguage] = useState<Language | null>(loaded?.language ?? null);
  const language: Language = languageChoice ?? application?.language ?? profile?.defaultLanguage ?? 'fr';
  const [company, setCompany] = useState(defaults.company ?? '');
  const [role, setRole] = useState(defaults.role ?? '');
  const [jobDescription, setJobDescription] = useState('');
  const [recipientChoice, setRecipientName] = useState<string | null>(defaults.recipientName ?? null);
  const recipientName = recipientChoice ?? application?.contactName ?? '';
  const [toChoice, setTo] = useState<string | null>(defaults.to ?? null);
  const to = toChoice ?? application?.contactEmail ?? '';
  // null = auto (the saved example in the email's language); '' none; an id; or 'paste'
  const [exampleSel, setExampleChoice] = useState<string | null>(null);
  const exampleChoice = exampleSel ?? examples?.find((e) => e.language === language)?.id ?? '';
  const [exampleText, setExampleText] = useState('');
  const [instructions, setInstructions] = useState('');
  const [cvId, setCvId] = useState('');
  const [subject, setSubject] = useState(loaded?.subject ?? '');
  const [body, setBody] = useState(loaded?.body ?? '');
  const [current, setCurrent] = useState<GeneratedEmail | null>(loaded ?? null);
  const { data: history } = useEmails(fixedApplication?.id);

  const meta = KIND_META[kind];
  const load = (e: GeneratedEmail) => {
    setCurrent(e);
    setSubject(e.subject);
    setBody(e.body);
  };

  const run = () => {
    generate.mutate(
      {
        applicationId: application?.id ?? null,
        kind,
        language,
        company: application ? undefined : company,
        role: application ? undefined : role,
        jobDescription: application ? undefined : jobDescription || undefined,
        recipientName: recipientName || undefined,
        cvId: cvId || undefined,
        exampleId: exampleChoice && exampleChoice !== 'paste' ? exampleChoice : undefined,
        exampleText: exampleChoice === 'paste' ? exampleText || undefined : undefined,
        instructions: instructions || undefined,
      },
      { onSuccess: ({ email }) => load(email), onError: (err) => showAiError(err, navigate) },
    );
  };

  const canRun = application ? true : Boolean(company.trim() && role.trim());
  const n = words(body);
  const lengthOk = n >= meta.words[0] * 0.8 && n <= meta.words[1] * 1.25;

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[440px_minmax(0,1fr)]">
      {/* -------------------------------------------------- settings */}
      <Card bodyClassName="space-y-7 p-5">
        <Step n={1} title={t('What kind of email?')}>
          <div className="space-y-3">
            {GROUPS.map((g) => (
              <div key={g.id}>
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-fg-3">
                  <g.icon className="size-3.5" /> {t(g.label)}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.keys(KIND_META) as EmailKind[])
                    .filter((k) => KIND_META[k].group === g.id)
                    .map((k) => {
                      const m = KIND_META[k];
                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setKind(k)}
                          className={cn(
                            'flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-left transition-colors',
                            kind === k ? 'border-brand bg-brand-soft/60 ring-1 ring-brand/30' : 'border-border hover:bg-surface-2',
                          )}
                        >
                          <m.icon className={cn('mt-0.5 size-4 shrink-0', kind === k ? 'text-brand' : 'text-fg-3')} />
                          <span className="min-w-0">
                            <span className="block text-sm font-medium">{t(m.label)}</span>
                            <span className="block text-xs leading-4 text-fg-3">{t(m.when)}</span>
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </Step>

        <Step n={2} title={t('Which job?')}>
          <div className="space-y-3">
            {fixedApplication ? (
              <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm">
                {fixedApplication.role} · <span className="text-fg-2">{fixedApplication.company}</span>
              </p>
            ) : (
              <Select id="em-app" value={applicationId} onChange={(e) => setApplicationId(e.target.value)} aria-label={t('Job')}>
                <option value="">{t('Not in my tracker: enter it below')}</option>
                {applications?.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.role} · {a.company}
                  </option>
                ))}
              </Select>
            )}
            {!application && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field id="em-company" label={t('Company')}>
                    <Input id="em-company" value={company} onChange={(e) => setCompany(e.target.value)} />
                  </Field>
                  <Field id="em-role" label={kind === 'networking' || kind === 'spontaneous' ? t('Role or field') : t('Role')}>
                    <Input id="em-role" value={role} onChange={(e) => setRole(e.target.value)} />
                  </Field>
                </div>
                <Field id="em-jd" label={t('Job description')} optional hint={t('Gives the AI what to match your CV against.')}>
                  <Textarea id="em-jd" value={jobDescription} onChange={(e) => setJobDescription(e.target.value)} className="h-20 text-sm" />
                </Field>
              </>
            )}
          </div>
        </Step>

        <Step
          n={3}
          title={t('To whom?')}
          hint={
            <>
              {t('A named person answers far more often than a generic inbox.')}{' '}
              <Link
                to={`/research${application ? `?company=${encodeURIComponent(application.company)}&role=${encodeURIComponent(application.role)}` : ''}`}
                className="inline-flex items-center gap-1 text-brand hover:underline"
              >
                <Building2 className="size-3" /> {t('Find who to contact')}
              </Link>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-3">
            <Field id="em-to-name" label={t('Name')} optional>
              <Input id="em-to-name" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} placeholder="Marie Dupont" />
            </Field>
            <Field id="em-to" label={t('Email')} optional>
              <Input id="em-to" value={to} onChange={(e) => setTo(e.target.value)} placeholder="name@company.com" />
            </Field>
          </div>
        </Step>

        <Step n={4} title={t('Language and style')}>
          <div className="space-y-3">
            <Segmented
              label={t('Language')}
              value={language}
              onChange={setLanguage}
              options={[
                { value: 'fr', label: 'Français' },
                { value: 'en', label: 'English' },
              ]}
            />
            <Field
              id="em-example"
              label={t('Write like this example')}
              optional
              hint={
                <>
                  {t('The AI copies its tone and structure, not its content.')}{' '}
                  <Link to="/emails?tab=style" className="text-brand hover:underline">
                    {t('Manage examples')}
                  </Link>
                </>
              }
            >
              <Select id="em-example" value={exampleChoice} onChange={(e) => setExampleChoice(e.target.value)}>
                <option value="">{t('No example')}</option>
                {examples?.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.language.toUpperCase()})
                  </option>
                ))}
                <option value="paste">{t('Paste one for this email…')}</option>
              </Select>
            </Field>
            {exampleChoice === 'paste' && (
              <Textarea
                value={exampleText}
                onChange={(e) => setExampleText(e.target.value)}
                placeholder={t('Paste an email you wrote and liked…')}
                className="h-28 text-sm"
                aria-label={t('Example email')}
              />
            )}
            {cvs && cvs.length > 1 && (
              <Field id="em-cv" label={t('CV to draw facts from')} optional>
                <Select id="em-cv" value={cvId} onChange={(e) => setCvId(e.target.value)}>
                  <option value="">{application?.cvId ? t("The application's CV") : t('Default / latest CV')}</option>
                  {cvs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field id="em-instr" label={t('Anything to add?')} optional>
              <Input id="em-instr" value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder={t("e.g. mention I'm available from March")} />
            </Field>
          </div>
        </Step>

        <div className="space-y-2 pl-9">
          <Button variant="primary" size="lg" className="w-full justify-center" onClick={run} loading={generate.isPending} disabled={!canRun}>
            {!generate.isPending && <Wand2 />} {generate.isPending ? t('Writing…') : body ? t('Write a new version') : t('Write the email')}
          </Button>
          {!canRun && <p className="text-xs text-fg-3">{t('Choose a job, or enter the company and the role.')}</p>}
          {!profile?.signature && !profile?.phone && (
            <p className="text-xs text-fg-3">
              {t('Tip: add your phone and signature in')}{' '}
              <Link to="/profile" className="text-brand hover:underline">
                {t('your profile')}
              </Link>{' '}
              {t('so emails are signed properly.')}
            </p>
          )}
        </div>
      </Card>

      {/* -------------------------------------------------- result */}
      <div className="space-y-6">
        <section className={cn('overflow-hidden rounded-xl border border-border bg-surface shadow-card', generate.isPending && 'opacity-60')}>
          <div className="flex items-center gap-2 border-b border-border bg-surface-2/60 px-5 py-3">
            <meta.icon className="size-4 text-brand" />
            <p className="text-sm font-semibold">{t(meta.label)}</p>
            {current && (
              <Badge tone="neutral">
                {current.language.toUpperCase()} · {current.provider === 'gemini' ? 'Gemini' : 'Groq'}
              </Badge>
            )}
            {body && (
              <div className="ml-auto flex gap-1">
                <CopyButton text={subject} label={t('Subject')} />
                <CopyButton text={body} label={t('Email')} />
              </div>
            )}
          </div>
          {body || generate.isPending ? (
            <div>
              <div className="divide-y divide-border border-b border-border text-sm">
                <label className="flex items-center gap-3 px-5 py-2.5">
                  <span className="w-16 shrink-0 text-fg-3">{t('To')}</span>
                  <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="name@company.com" className="flex-1 bg-transparent outline-none placeholder:text-fg-3" />
                </label>
                <label className="flex items-center gap-3 px-5 py-2.5">
                  <span className="w-16 shrink-0 text-fg-3">{t('Subject')}</span>
                  <input value={subject} onChange={(e) => setSubject(e.target.value)} className="flex-1 bg-transparent font-medium outline-none" />
                </label>
              </div>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="block h-[400px] w-full resize-y bg-transparent px-5 py-4 text-[15px] leading-7 outline-none"
                aria-label={t('Message')}
              />
              <div className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-3">
                <SendButtons to={to} subject={subject} body={body} />
                <Button onClick={run} loading={generate.isPending} variant="ghost">
                  {!generate.isPending && <RefreshCw />} {t('Another version')}
                </Button>
                <span className={cn('ml-auto text-xs', lengthOk ? 'text-fg-3' : 'text-warning')}>
                  {t('{n} words · target {a}–{b}', { n, a: meta.words[0], b: meta.words[1] })}
                </span>
              </div>
            </div>
          ) : (
            <div className="px-6 py-16 text-center">
              <Sparkles className="mx-auto mb-3 size-7 text-brand" />
              <p className="font-medium">{t('Your email will appear here')}</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-fg-2">
                {t('Short and specific: it picks the one or two facts from your CV that match this job, writes in your style, and avoids the phrases that make emails sound generated.')}
              </p>
            </div>
          )}
        </section>

        <Card title={t('What recruiters expect')} actions={<Lightbulb className="size-4 text-warning" />}>
          <ul className="space-y-2 text-sm text-fg-2">
            {meta.tips.map((tip) => (
              <li key={tip} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-brand" /> {t(tip)}
              </li>
            ))}
          </ul>
        </Card>

        {fixedApplication && history && history.length > 0 && (
          <Card title={t('Written before')} actions={<History className="size-4 text-fg-3" />} bodyClassName="p-2">
            <ul>
              {history.slice(0, 8).map((e) => (
                <li key={e.id}>
                  <button
                    onClick={() => load(e)}
                    className={cn('flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-surface-2', current?.id === e.id && 'bg-brand-soft')}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{e.subject}</span>
                      <span className="block truncate text-xs text-fg-3">{e.body.replace(/\s+/g, ' ').slice(0, 90)}</span>
                    </span>
                    <Badge>{t(KIND_META[e.kind]?.label ?? e.kind)}</Badge>
                    <span className="tabular text-xs text-fg-3">{fmtDay(e.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
