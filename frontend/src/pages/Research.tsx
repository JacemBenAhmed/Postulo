import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Building2,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Globe,
  Info,
  Mail,
  MapPin,
  Newspaper,
  Search,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { researchRequestSchema, type ResearchContact, type ResearchResult } from '@/lib/contracts';
import { Avatar } from '@/components/Avatar';
import { ConfidenceMeter, confidenceLevel } from '@/components/ConfidenceMeter';
import { Card, EmptyState, Page, PageHeader } from '@/components/Page';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { showAiError } from '@/lib/ai-errors';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useDeleteResearch, useResearchItem, useResearchList, useRunResearch } from '@/lib/queries';
import { zodFieldErrors } from './auth/form';
import { tk, useT } from '@/lib/i18n';

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

const LinkedinIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
    <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" />
  </svg>
);

/* ------------------------------------------------------------------ form */
function ResearchForm({ onDone, prefill }: { onDone: (id: string) => void; prefill: Record<string, string> }) {
  const t = useT();
  const run = useRunResearch();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = researchRequestSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    setErrors({});
    run.mutate(parsed.data, {
      onSuccess: ({ result }) => onDone(result.id),
      onError: (err) => showAiError(err, navigate),
    });
  };

  return (
    <Card title={t('New research')}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field id="company" label={t('Company')} error={errors.company}>
          <Input id="company" name="company" defaultValue={prefill.company} placeholder={t('e.g. Doctolib')} aria-invalid={!!errors.company} />
        </Field>
        <Field id="website" label={t('Website')} optional hint={t('Helps find the right company and email domain.')}>
          <Input id="website" name="website" placeholder={t('doctolib.fr')} />
        </Field>
        <Field id="role" label={t('Role you\'re applying for')} optional>
          <Input id="role" name="role" defaultValue={prefill.role} placeholder={t('Full-stack developer')} />
        </Field>
        <Field id="location" label={t('Location')} optional>
          <Input id="location" name="location" defaultValue={prefill.location} placeholder={t('Paris')} />
        </Field>
        <Button type="submit" variant="primary" className="w-full justify-center" loading={run.isPending}>
          {!run.isPending && <Search />} {run.isPending ? t('Researching…') : t('Research company')}
        </Button>
      </form>
      {run.isPending && <ResearchProgress />}
      {run.error instanceof ApiError && run.error.isKeyProblem && (
        <div className="mt-4 rounded-lg bg-warning-soft p-3 text-sm text-fg">
          {run.error.message}{' '}
          <Link to="/settings/keys" className="font-medium text-brand hover:underline">
            {t('Open API keys')}
          </Link>
        </div>
      )}
    </Card>
  );
}

const STEPS = [
  { at: 0, text: tk('Searching the web…') },
  { at: 8, text: tk('Reading company pages and profiles…') },
  { at: 20, text: tk('Checking the email domain and sources…') },
  { at: 35, text: tk('Scoring each contact…') },
];

function ResearchProgress() {
  const t = useT();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const step = [...STEPS].reverse().find((s) => seconds >= s.at)!;
  return (
    <div className="mt-4" aria-live="polite">
      <div className="h-1 overflow-hidden rounded-full bg-surface-3">
        <div className="h-full w-2/5 rounded-full bg-brand [animation:indeterminate_1.4s_ease-in-out_infinite]" />
      </div>
      <p className="mt-2 flex justify-between text-xs text-fg-2">
        <span>{t(step.text)}</span>
        <span className="tabular text-fg-3">{seconds}s</span>
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ history */
function History({ selected, onSelect }: { selected: string | null; onSelect: (id: string | null) => void }) {
  const t = useT();
  const { data: items, isLoading } = useResearchList();
  const del = useDeleteResearch();
  if (isLoading) return <div className="h-24 animate-pulse rounded-xl bg-surface-2" />;
  if (!items?.length) return null;
  return (
    <Card title={t('Recent')} bodyClassName="p-2">
      <ul>
        {items.map((it) => (
          <li key={it.id} className="group relative">
            <button
              onClick={() => onSelect(it.id)}
              className={cn(
                'flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors',
                selected === it.id ? 'bg-brand-soft' : 'hover:bg-surface-2',
              )}
            >
              <Avatar name={it.company} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{it.company}</span>
                <span className="block truncate text-xs text-fg-3">
                  {it.contacts} contact{it.contacts === 1 ? '' : 's'}
                  {it.role ? ` · ${it.role}` : ''}
                </span>
              </span>
              {it.contacts > 0 && (
                <span className={cn('tabular text-xs font-semibold', confidenceLevel(it.bestConfidence).text)}>
                  {it.bestConfidence}/10
                </span>
              )}
            </button>
            <button
              onClick={() => {
                del.mutate(it.id);
                if (selected === it.id) onSelect(null);
              }}
              className="absolute top-1/2 right-2 hidden -translate-y-1/2 cursor-pointer rounded-md bg-surface p-1.5 text-fg-3 shadow-card group-hover:block hover:text-danger"
              aria-label={t('Delete research on {company}', { company: it.company })}
            >
              <Trash2 className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ------------------------------------------------------------------ result */
function CopyButton({ value }: { value: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          toast.success(t('Email copied'));
          setTimeout(() => setCopied(false), 1500);
        });
      }}
      className="cursor-pointer rounded-md p-1 text-fg-3 hover:bg-surface-2 hover:text-fg"
      aria-label={t('Copy {value}', { value })}
    >
      {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
    </button>
  );
}

function ContactRow({ c, company, role }: { c: ResearchContact; company: string; role: string | null }) {
  const t = useT();
  const emailLink = `/emails?${new URLSearchParams({
    company,
    ...(role ? { role } : {}),
    recipient: c.name,
    ...(c.email ? { to: c.email } : {}),
  }).toString()}`;
  const [open, setOpen] = useState(false);
  return (
    <li className="border-b border-border px-5 py-4 last:border-0">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <Avatar name={c.name} />
        <div className="min-w-[200px] flex-1">
          <p className="font-semibold">{c.name}</p>
          <p className="text-sm text-fg-2">{c.title || 'Title unknown'}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {c.email && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-border py-1 pr-1 pl-2.5 text-sm">
                <Mail className="size-3.5 text-fg-3" />
                <span className="font-mono text-[13px]">{c.email}</span>
                <Badge tone={c.emailSource === 'found' ? 'success' : 'warning'} className="h-5 px-2">
                  {c.emailSource === 'found' ? t('Found') : t('Guessed')}
                </Badge>
                <CopyButton value={c.email} />
              </span>
            )}
            {c.linkedinUrl && (
              <a
                href={c.linkedinUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-sm text-fg-2 hover:border-border-strong hover:text-fg"
              >
                <LinkedinIcon className="size-3.5 text-[#0a66c2] dark:text-[#70b5f9]" /> LinkedIn
              </a>
            )}
            {!c.email && !c.linkedinUrl && <span className="text-sm text-fg-3">{t('No contact details found')}</span>}
            <Link
              to={emailLink}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-soft px-2.5 py-1 text-sm font-medium text-brand-ink hover:bg-brand-soft/70"
            >
              <Mail className="size-3.5" /> Write an email
            </Link>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <ConfidenceMeter score={c.confidence} />
          <button
            onClick={() => setOpen((o) => !o)}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-fg-2 hover:text-fg"
            aria-expanded={open}
          >
            {t('Why this score')}
            <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
          </button>
        </div>
      </div>
      {open && (
        <div className="mt-4 ml-[52px] rounded-lg bg-surface-2 p-4">
          <ul className="space-y-1.5">
            {c.reasons.map((r, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span
                  className={cn(
                    'tabular w-7 shrink-0 text-right font-semibold',
                    r.delta > 0 ? 'text-success' : r.delta < 0 ? 'text-danger' : 'text-fg-3',
                  )}
                >
                  {r.delta > 0 ? `+${r.delta}` : r.delta === 0 ? '·' : r.delta}
                </span>
                <span className="text-fg-2">{r.text}</span>
              </li>
            ))}
          </ul>
          {c.sources.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-3">
              {c.sources.map((s) => (
                <a
                  key={s}
                  href={s}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-md bg-surface px-2 py-1 text-xs text-fg-2 hover:text-fg"
                >
                  {host(s)} <ExternalLink className="size-3" />
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function Meta({ icon: Icon, label, children }: { icon: typeof Globe; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-fg-3" />
      <div className="min-w-0">
        <p className="text-xs text-fg-3">{label}</p>
        <div className="text-sm text-fg">{children}</div>
      </div>
    </div>
  );
}

function ResultView({ r }: { r: ResearchResult }) {
  const t = useT();
  const c = r.company;
  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-start gap-4">
          <Avatar name={c.name} size="lg" className="rounded-xl" />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold tracking-[-0.01em]">{c.name}</h2>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {c.website && (
                <a
                  href={/^https?:/.test(c.website) ? c.website : `https://${c.website}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-brand hover:underline"
                >
                  {c.domain ?? c.website} <ExternalLink className="size-3.5" />
                </a>
              )}
              {c.linkedinUrl && (
                <a href={c.linkedinUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-fg-2 hover:text-fg">
                  <LinkedinIcon className="size-3.5 text-[#0a66c2] dark:text-[#70b5f9]" /> Company page
                </a>
              )}
            </div>
          </div>
          <Badge tone="neutral" title={t('Model: {model}', { model: r.model })}>
            {t('via {provider}', { provider: r.provider === 'gemini' ? 'Gemini + Google Search' : 'Groq web search' })}
          </Badge>
        </div>
        {c.summary && <p className="mt-5 text-base leading-7 text-fg-2">{c.summary}</p>}
        <div className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <Meta icon={Building2} label={t('Industry')}>{c.industry ?? '—'}</Meta>
          <Meta icon={Users} label={t('Size')}>{c.size ?? '—'}</Meta>
          <Meta icon={MapPin} label={t('Headquarters')}>{c.headquarters ?? '—'}</Meta>
          <Meta icon={Mail} label={t('Email format')}>
            {c.emailPattern ? <span className="font-mono text-[13px]">{c.emailPattern}</span> : '—'}
            {c.domainAcceptsMail === true && (
              <span className="mt-0.5 flex items-center gap-1 text-xs text-success">
                <ShieldCheck className="size-3.5" /> Domain accepts email
              </span>
            )}
            {c.domainAcceptsMail === false && (
              <span className="mt-0.5 flex items-center gap-1 text-xs text-danger">
                <AlertTriangle className="size-3.5" /> No mail server on domain
              </span>
            )}
          </Meta>
        </div>
        {c.techStack.length > 0 && (
          <div className="mt-5 border-t border-border pt-5">
            <p className="mb-2 text-xs text-fg-3">{t('Tech stack')}</p>
            <div className="flex flex-wrap gap-1.5">
              {c.techStack.map((t) => (
                <Badge key={t} tone="brand">
                  {t}
                </Badge>
              ))}
            </div>
          </div>
        )}
        {c.recentNews.length > 0 && (
          <div className="mt-5 border-t border-border pt-5">
            <p className="mb-2 text-xs text-fg-3">{t('Recent news')}</p>
            <ul className="space-y-2">
              {c.recentNews.map((n, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <Newspaper className="mt-0.5 size-4 shrink-0 text-fg-3" />
                  <span>
                    {n.url ? (
                      <a href={n.url} target="_blank" rel="noreferrer" className="text-fg hover:text-brand hover:underline">
                        {n.title}
                      </a>
                    ) : (
                      n.title
                    )}
                    {n.date && <span className="ml-2 text-fg-3">{n.date}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card
        title={t('People to contact ({n})', { n: r.contacts.length })}
        description={t('Confidence: how sure Postulo is that the person works there and the contact details are right.')}
        bodyClassName="p-0 pt-2"
      >
        {r.contacts.length ? (
          <ul>
            {r.contacts.map((c) => (
              <ContactRow key={c.name} c={c} company={r.company.name} role={r.request.role || null} />
            ))}
          </ul>
        ) : (
          <EmptyState icon={<Users />} title={t('No public contacts found')}>
            {t('Try adding the company website or the role, or apply through the company\'s careers page.')}
          </EmptyState>
        )}
      </Card>

      {r.sources.length > 0 && (
        <Card title={t('Sources')} bodyClassName="flex flex-wrap gap-1.5 pt-3">
          {r.sources.map((s) => (
            <a
              key={s.url}
              href={s.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex max-w-full items-center gap-1 truncate rounded-md bg-surface-2 px-2.5 py-1 text-xs text-fg-2 hover:text-fg"
            >
              {s.title.length > 48 ? host(s.url) : s.title} <ExternalLink className="size-3 shrink-0" />
            </a>
          ))}
        </Card>
      )}

      <p className="flex gap-2 text-xs text-fg-3">
        <Info className="mt-px size-3.5 shrink-0" />
        {t('Built from public web pages by AI, so it can be wrong or out of date. Verify before you contact anyone, and follow privacy rules (like GDPR): contact people only about the job, and stop if they ask.')}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ page */
export default function Research() {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const selected = params.get('id');
  const { data: result, isLoading, error } = useResearchItem(selected);
  const select = (id: string | null) => setParams(id ? { id } : {});

  return (
    <Page wide>
      <PageHeader
        title={t('Company research')}
        description={t('Know the company before you apply, and find who to write to. Every contact comes with a 0–10 confidence score.')}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className="space-y-5 lg:sticky lg:top-6">
          <ResearchForm
            onDone={select}
            prefill={{ company: params.get('company') ?? '', role: params.get('role') ?? '', location: params.get('location') ?? '' }}
          />
          <History selected={selected} onSelect={select} />
        </div>
        <div>
          {selected && isLoading ? (
            <div className="space-y-5">
              <div className="h-64 animate-pulse rounded-xl bg-surface-2" />
              <div className="h-80 animate-pulse rounded-xl bg-surface-2" />
            </div>
          ) : result ? (
            <ResultView r={result} />
          ) : (
            <Card>
              <EmptyState icon={<Building2 />} title={error ? t('This research could not be loaded') : t('Research a company')}>
                {error
                  ? error.message
                  : t('Enter a company to get its profile, tech stack and recent news, plus recruiters and hiring managers with their LinkedIn and email, each scored for reliability.')}
              </EmptyState>
            </Card>
          )}
        </div>
      </div>
    </Page>
  );
}
