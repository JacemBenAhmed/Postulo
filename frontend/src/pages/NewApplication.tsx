import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { AlertTriangle, Building2, FileText, Link2, Mail, ScanText, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { applicationInputSchema, type JobAnalysis, type Language } from '@/lib/contracts';
import { Card, Page, PageHeader } from '@/components/Page';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Input';
import { Segmented, Select } from '@/components/ui/Select';
import { showAiError } from '@/lib/ai-errors';
import { ApiError } from '@/lib/api';
import { useAnalyzeJob, useCreateApplication, useCvs, useDuplicates, useFetchJob, useProfile } from '@/lib/queries';
import { StatusChip } from '@/components/StatusChip';
import { CopyButton } from '@/components/EmailComposer';
import { fmtDay } from '@/lib/format';
import { zodFieldErrors } from './auth/form';
import { useT } from '@/lib/i18n';

interface Form {
  company: string;
  role: string;
  location: string;
  jobUrl: string;
  jobDescription: string;
  language: Language;
  status: 'saved' | 'applied';
  cvId: string;
}

export function AnalysisChips({ analysis }: { analysis: JobAnalysis }) {
  const t = useT();
  const facts = [analysis.seniority, analysis.contract, analysis.remote, analysis.salary].filter(Boolean);
  return (
    <div className="space-y-4">
      {analysis.summary && <p className="text-sm text-fg-2">{analysis.summary}</p>}
      {facts.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {facts.map((f) => (
            <Badge key={f}>{f}</Badge>
          ))}
        </div>
      )}
      {analysis.mustHave.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs text-fg-3">{t('Must-have')}</p>
          <div className="flex flex-wrap gap-1.5">
            {analysis.mustHave.map((k) => (
              <Badge key={k} tone="brand">
                {k}
              </Badge>
            ))}
          </div>
        </div>
      )}
      {analysis.niceToHave.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs text-fg-3">{t('Nice to have')}</p>
          <div className="flex flex-wrap gap-1.5">
            {analysis.niceToHave.map((k) => (
              <Badge key={k}>{k}</Badge>
            ))}
          </div>
        </div>
      )}
      {analysis.keywords.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs text-fg-3">{t('Keywords to have in your CV')}</p>
          <p className="text-sm text-fg-2">{analysis.keywords.join(' · ')}</p>
        </div>
      )}
    </div>
  );
}

export default function NewApplication() {
  const t = useT();
  const navigate = useNavigate();
  const { data: cvs } = useCvs();
  const { data: profile } = useProfile();
  const analyze = useAnalyzeJob();
  const create = useCreateApplication();
  const [analysis, setAnalysis] = useState<JobAnalysis | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Opened from the browser extension / bookmarklet: ?url=…&text=… (selected text, if any).
  const [initialParams] = useSearchParams();
  const [form, setForm] = useState<Form>({
    company: '',
    role: '',
    location: '',
    jobUrl: initialParams.get('url') ?? '',
    jobDescription: (initialParams.get('text') ?? '').trim().length >= 40 ? initialParams.get('text')! : '',
    language: profile?.defaultLanguage ?? 'fr',
    status: 'saved',
    cvId: '',
  });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const words = form.jobDescription.trim() ? form.jobDescription.trim().split(/\s+/).length : 0;
  const fetchJob = useFetchJob();
  const params = initialParams;
  const [link, setLink] = useState(params.get('url') ?? '');
  const realCvs = cvs?.filter((c) => c.kind === 'cv') ?? [];

  // Duplicate check, once the user stops typing.
  const [probe, setProbe] = useState({ company: '', role: '', url: '' });
  useEffect(() => {
    const timer = setTimeout(() => setProbe({ company: form.company, role: form.role, url: form.jobUrl }), 500);
    return () => clearTimeout(timer);
  }, [form.company, form.role, form.jobUrl]);
  const { data: duplicates } = useDuplicates(probe);

  const runAnalysis = (text = form.jobDescription) =>
    analyze.mutate(text, {
      onSuccess: ({ analysis: a }) => {
        setAnalysis(a);
        // Fill only what's empty: never overwrite what the user typed.
        setForm((f) => ({
          ...f,
          company: f.company || a.company || '',
          role: f.role || a.role || '',
          location: f.location || a.location || '',
          language: a.language ?? f.language,
        }));
        toast.success(t('Job read'), { description: t('Company, role and location filled in. Check them.') });
      },
      onError: (err) => showAiError(err, navigate),
    });

  /** Reads the job offer from its link (works with most job boards and career pages), then analyses it. */
  const importLink = (url = link.trim()) => {
    if (!/^https?:\/\//i.test(url)) return toast.error(t('Enter the full link, starting with https://'));
    fetchJob.mutate(url, {
      onSuccess: ({ job }) => {
        setForm((f) => ({
          ...f,
          jobDescription: job.text,
          jobUrl: job.url,
          company: f.company || job.company || '',
          role: f.role || job.title || '',
          location: f.location || job.location || '',
        }));
        runAnalysis(job.text);
      },
      onError: (err) => toast.error(err.message),
    });
  };

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const url = params.get('url');
    const text = params.get('text');
    if (text && text.trim().length >= 40) runAnalysis(text);
    else if (url) importLink(url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const payload = { ...form, cvId: form.cvId || realCvs[0]?.id || null, analysis };
    const parsed = applicationInputSchema.safeParse(payload);
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    setErrors({});
    create.mutate(parsed.data, {
      onSuccess: ({ application }) => {
        toast.success(t('Application saved'));
        navigate(`/applications/${application.id}`);
      },
      onError: (err) => err instanceof ApiError && toast.error(err.message),
    });
  };

  return (
    <Page wide>
      <PageHeader
        title={t('New application')}
        description={t('Paste the job offer. Postulo reads it and fills in the details; then tailor your CV and write the email from the application page.')}
      />
      <form onSubmit={submit} noValidate className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Card>
          <div className="space-y-5">
            <div className="flex flex-wrap items-start gap-2">
              <div className="min-w-60 flex-1">
                <Field id="link" label={t('Import from a link')} hint={t('Most job boards and career pages work (Welcome to the Jungle, Indeed, Greenhouse, Lever, Workday…). LinkedIn blocks it: paste the text instead.')}>
                  <Input
                    id="link"
                    type="url"
                    value={link}
                    onChange={(e) => setLink(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        importLink();
                      }
                    }}
                    placeholder="https://jobs.example.com/…"
                  />
                </Field>
              </div>
              <Button type="button" variant="secondary" loading={fetchJob.isPending} disabled={!link.trim()} className="mt-7" onClick={() => importLink()}>
                {!fetchJob.isPending && <Link2 />} {t('Import')}
              </Button>
            </div>
            <Field
              id="jd"
              label={t('Job description')}
              hint={words ? t('{n} words', { n: words }) : t('Paste everything: title, company, location, missions, requirements.')}
            >
              <Textarea
                id="jd"
                value={form.jobDescription}
                onChange={(e) => set('jobDescription', e.target.value)}
                placeholder={t('Paste the full job posting here…')}
                className="h-[300px] text-sm"
              />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-2 p-3">
              <p className="text-sm text-fg-2">{t('Let the AI read the offer and fill in the fields below.')}</p>
              <Button
                type="button"
                variant="soft"
                onClick={() => runAnalysis()}
                loading={analyze.isPending}
                disabled={form.jobDescription.trim().length < 40}
              >
                {!analyze.isPending && <ScanText />} {analyze.isPending ? t('Reading…') : t('Analyze with AI')}
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="company" label={t('Company')} error={errors.company}>
                <Input id="company" value={form.company} onChange={(e) => set('company', e.target.value)} aria-invalid={!!errors.company} />
              </Field>
              <Field id="role" label={t('Role')} error={errors.role}>
                <Input id="role" value={form.role} onChange={(e) => set('role', e.target.value)} aria-invalid={!!errors.role} />
              </Field>
              <Field id="location" label={t('Location')} optional>
                <Input id="location" value={form.location} onChange={(e) => set('location', e.target.value)} placeholder={t('Paris, hybrid')} />
              </Field>
              <Field id="url" label={t('Job posting URL')} optional>
                <Input id="url" value={form.jobUrl} onChange={(e) => set('jobUrl', e.target.value)} placeholder="https://…" />
              </Field>
              <Field id="cv" label={t('CV to use')} optional>
                <Select id="cv" value={form.cvId} onChange={(e) => set('cvId', e.target.value)}>
                  {!realCvs.length && <option value="">{t('No CV yet')}</option>}
                  {realCvs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </Select>
              </Field>
              <div>
                <p className="mb-1.5 text-sm font-medium">{t('Language of the application')}</p>
                <Segmented
                  label={t('Language')}
                  value={form.language}
                  onChange={(v) => set('language', v)}
                  options={[
                    { value: 'fr', label: 'Français' },
                    { value: 'en', label: 'English' },
                  ]}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
              <Segmented
                label={t('Status')}
                value={form.status}
                onChange={(v) => set('status', v)}
                options={[
                  { value: 'saved', label: t('Not sent yet') },
                  { value: 'applied', label: t('Already applied') },
                ]}
              />
              <Button type="submit" variant="primary" size="lg" loading={create.isPending}>
                {t('Save application')}
              </Button>
            </div>
          </div>
        </Card>

        <div className="space-y-6 xl:sticky xl:top-6">
          {duplicates && duplicates.length > 0 && (
            <Card
              title={
                <span className="flex items-center gap-2">
                  <AlertTriangle className="size-4 text-warning" />
                  {duplicates[0]!.kind === 'same_role' ? t('You may have applied already') : t('Already in your tracker')}
                </span>
              }
            >
              <ul className="space-y-2">
                {duplicates.map(({ application: d, kind }) => (
                  <li key={d.id}>
                    <Link to={`/applications/${d.id}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-2">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{d.role}</span>
                        <span className="text-xs text-fg-3">
                          {d.company}
                          {d.appliedAt ? ` · ${t('applied {date}', { date: fmtDay(d.appliedAt) })}` : ''}
                          {kind === 'same_role' ? ` · ${t('same job')}` : ''}
                        </span>
                      </span>
                      <StatusChip status={d.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {analysis ? (
            <Card title={t('What the offer asks for')}>
              <AnalysisChips analysis={analysis} />
            </Card>
          ) : (
            <Card title={t('After you save')}>
              <ul className="space-y-4 text-sm">
                {[
                  { icon: FileText, t: t('Tailor your CV'), d: t('The AI adapts your LaTeX CV to this offer; you review every change.') },
                  { icon: Mail, t: t('Write the email'), d: t('Subject and email in French or English, in your own style.') },
                  { icon: Building2, t: t('Research the company'), d: t('Who to contact, with LinkedIn and email, scored for reliability.') },
                  { icon: Sparkles, t: t('Follow up on time'), d: t('A reminder 7 days after you apply, with a follow-up email ready.') },
                ].map((x) => (
                  <li key={x.t} className="flex gap-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                      <x.icon className="size-4" />
                    </span>
                    <span>
                      <span className="block font-medium">{x.t}</span>
                      <span className="text-fg-2">{x.d}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </form>
      <BookmarkletCard />
    </Page>
  );
}

/**
 * Save a job from any site in one click: a bookmark that opens this page with the job's link
 * (and the selected text). The browser extension in extension/ does the same with a button.
 */
function BookmarkletCard() {
  const t = useT();
  const code = `javascript:(()=>{const s=String(getSelection()).trim();const p=new URLSearchParams({url:location.href});if(s.length>=40)p.set('text',s.slice(0,6000));open('${window.location.origin}/new?'+p)})()`;
  return (
    <Card title={t('Save jobs in one click')} className="mt-6" description={t('While you browse job boards, send any offer to Postulo without copying anything.')}>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-fg-2">
        <li>{t('Copy the bookmarklet and create a new bookmark with it as the address (name it "Postulo").')}</li>
        <li>{t('On a job offer, click the bookmark. Select the job text first on sites like LinkedIn.')}</li>
      </ol>
      <div className="mt-3 flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded bg-surface-2 px-2 py-1.5 text-xs text-fg-3">{code}</code>
        <CopyButton text={code} label={t('Copy')} />
      </div>
      <p className="mt-2 text-xs text-fg-3">{t('Prefer a button? Install the browser extension from the extension/ folder (see its README).')}</p>
    </Card>
  );
}
