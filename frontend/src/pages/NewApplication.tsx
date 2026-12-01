import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Building2, FileText, Mail, ScanText, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { applicationInputSchema, type JobAnalysis, type Language } from '@/lib/contracts';
import { Card, Page, PageHeader } from '@/components/Page';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Input';
import { Segmented, Select } from '@/components/ui/Select';
import { showAiError } from '@/lib/ai-errors';
import { ApiError } from '@/lib/api';
import { useAnalyzeJob, useCreateApplication, useCvs, useProfile } from '@/lib/queries';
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
  const [form, setForm] = useState<Form>({
    company: '',
    role: '',
    location: '',
    jobUrl: '',
    jobDescription: '',
    language: profile?.defaultLanguage ?? 'fr',
    status: 'saved',
    cvId: '',
  });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const words = form.jobDescription.trim() ? form.jobDescription.trim().split(/\s+/).length : 0;

  const runAnalysis = () =>
    analyze.mutate(form.jobDescription, {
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

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const payload = { ...form, cvId: form.cvId || cvs?.[0]?.id || null, analysis };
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
                onClick={runAnalysis}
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
                  {!cvs?.length && <option value="">{t('No CV yet')}</option>}
                  {cvs?.map((c) => (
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
    </Page>
  );
}
