import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, Loader2, RefreshCw, Sparkles, Target, UserSearch } from 'lucide-react';
import type { CheckItem, CountryId, CvCheckResult, CvReview } from '@/lib/contracts';
import { CountrySelect } from '@/components/TemplateDesigner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Input';
import { showAiError } from '@/lib/ai-errors';
import { cn } from '@/lib/cn';
import { useBi, useLocale, useT } from '@/lib/i18n';
import { useApplications, useCheckCv, useCountries, useReviewCv } from '@/lib/queries';
import { AtsTextPreview } from './AtsTextPreview';

const ICON: Record<CheckItem['severity'], React.ReactNode> = {
  error: <AlertCircle className="size-4 text-danger" />,
  warning: <AlertTriangle className="size-4 text-warning" />,
  info: <Info className="size-4 text-info" />,
  ok: <CheckCircle2 className="size-4 text-success" />,
};

/** Circular score, coloured by how good it is. */
export function ScoreRing({ value, label, size = 76 }: { value: number; label: string; size?: number }) {
  const r = (size - 10) / 2;
  const len = 2 * Math.PI * r;
  const color = value >= 80 ? 'var(--success)' : value >= 55 ? 'var(--warning)' : 'var(--danger)';
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={7} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={7} strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - value / 100)} className="transition-[stroke-dashoffset] duration-500" />
        </svg>
        <span className="tabular absolute inset-0 flex items-center justify-center text-lg font-semibold" style={{ color }}>
          {value}
        </span>
      </div>
      <span className="max-w-28 text-center text-xs text-fg-3">{label}</span>
    </div>
  );
}

/**
 * The "Check" tab of the editor: country rules (instant, no AI), job keyword match (instant),
 * and a recruiter's review (AI, on demand). Re-runs the instant checks after each compile.
 */
export function CheckPanel({
  source,
  pages,
  compileCount,
  country,
  onCountry,
  onGoToLine,
  pdfData,
}: {
  source: () => string;
  pdfData: ArrayBuffer | null;
  pages: number | null;
  compileCount: number;
  country: CountryId;
  onCountry: (c: CountryId) => void;
  onGoToLine: (line: number) => void;
}) {
  const t = useT();
  const bi = useBi();
  const navigate = useNavigate();
  const locale = useLocale((s) => s.locale);
  const { data: countries } = useCountries();
  const { data: applications } = useApplications();
  const check = useCheckCv();
  const review = useReviewCv();
  const [applicationId, setApplicationId] = useState('');
  const [jd, setJd] = useState('');
  const [result, setResult] = useState<CvCheckResult | null>(null);
  const [aiReview, setAiReview] = useState<CvReview | null>(null);
  const [showOk, setShowOk] = useState(false);
  const runRef = useRef<() => void>(() => {});

  const run = () =>
    check.mutate(
      {
        source: source(),
        country,
        pages: pages ?? undefined,
        applicationId: applicationId || undefined,
        jobDescription: !applicationId && jd.trim().length > 40 ? jd.trim() : undefined,
      },
      { onSuccess: ({ result }) => setResult(result) },
    );
  useEffect(() => {
    runRef.current = run;
  });

  // Instant checks: on open, when the country/job changes, and after every compile.
  useEffect(() => {
    runRef.current();
  }, [country, applicationId, compileCount, pages]);

  const job = applications?.find((a) => a.id === applicationId);
  const c = countries?.find((x) => x.id === country);
  const issues = result?.items.filter((i) => i.severity !== 'ok') ?? [];
  const passed = result?.items.filter((i) => i.severity === 'ok') ?? [];

  return (
    <div className="space-y-5 p-4">
      {/* ------------------------------------------------ targets */}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-fg-3">{t('Country you apply to')}</span>
          {countries && <CountrySelect countries={countries} value={country} onChange={onCountry} />}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-fg-3">{t('Job (for keywords)')}</span>
          <Select value={applicationId} onChange={(e) => setApplicationId(e.target.value)}>
            <option value="">{t('None / paste below')}</option>
            {applications?.map((a) => (
              <option key={a.id} value={a.id}>
                {a.role} · {a.company}
              </option>
            ))}
          </Select>
        </label>
      </div>
      {!applicationId && (
        <Textarea
          value={jd}
          onChange={(e) => setJd(e.target.value)}
          onBlur={run}
          placeholder={t('…or paste a job description to see which of its keywords your CV has.')}
          className="h-20 text-xs"
          aria-label={t('Job description')}
        />
      )}

      {/* ------------------------------------------------ scores */}
      {result ? (
        <div className="flex flex-wrap items-center justify-around gap-4 rounded-xl border border-border bg-surface p-4">
          <ScoreRing value={result.complianceScore} label={t('{country} rules', { country: c ? `${c.flag} ${bi(c.name)}` : '' })} />
          {result.ats && <ScoreRing value={result.ats.score} label={t('Job keywords')} />}
          {aiReview && <ScoreRing value={aiReview.score} label={t('Recruiter (AI)')} />}
          <div className="space-y-1 text-xs text-fg-2">
            <p>
              <span className="tabular font-semibold text-fg">{result.stats.words}</span> {t('words')}
              {pages ? (
                <>
                  {' · '}
                  <span className="tabular font-semibold text-fg">{pages}</span> {t('page(s)')}
                </>
              ) : null}
            </p>
            <p>
              <span className="tabular font-semibold text-fg">
                {result.stats.bulletsWithNumbers}/{result.stats.bullets}
              </span>{' '}
              {t('bullets with a number')}
            </p>
            <p>
              <span className="tabular font-semibold text-fg">{result.stats.sections.length}</span> {t('sections')}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-sm text-fg-3">
          <Loader2 className="size-4 animate-spin" /> {t('Checking…')}
        </div>
      )}

      {/* ------------------------------------------------ issues */}
      {result && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">
              {issues.length ? t('{n} thing(s) to look at', { n: issues.length }) : t('Follows the rules of this country')}
            </h3>
            <button onClick={run} className="flex cursor-pointer items-center gap-1 text-xs text-fg-3 hover:text-fg" aria-label={t('Check again')}>
              <RefreshCw className={cn('size-3.5', check.isPending && 'animate-spin')} /> {t('Check again')}
            </button>
          </div>
          <ul className="space-y-1.5">
            {issues.map((i) => (
              <Item key={i.id} item={i} onGoToLine={onGoToLine} />
            ))}
          </ul>
          {passed.length > 0 && (
            <button onClick={() => setShowOk((v) => !v)} className="mt-2 cursor-pointer text-xs text-fg-3 hover:text-fg">
              {showOk ? t('Hide passed checks') : t('Show {n} passed checks', { n: passed.length })}
            </button>
          )}
          {showOk && (
            <ul className="mt-2 space-y-1.5">
              {passed.map((i) => (
                <Item key={i.id} item={i} onGoToLine={onGoToLine} />
              ))}
            </ul>
          )}
        </section>
      )}

      {/* ------------------------------------------------ job keywords */}
      {result?.ats && (
        <section>
          <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
            <Target className="size-4 text-brand" /> {t('Job keywords')}
            {job && <span className="font-normal text-fg-3">· {job.company}</span>}
          </h3>
          <p className="mb-2 text-xs text-fg-3">
            {t('ATS rank CVs by the job\'s own words. Add the missing ones you really have (in a bullet or the skills), never the others.')}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {result.ats.keywords.map((k) => (
              <Badge key={k.term} tone={k.found ? 'success' : k.weight === 'must' ? 'danger' : 'neutral'} title={t(k.weight === 'must' ? 'Required by the job' : k.weight === 'nice' ? 'Nice to have' : 'Keyword')}>
                {k.found ? '✓' : '✗'} {k.term}
                {k.weight === 'must' && !k.found && <span className="opacity-70">· {t('required')}</span>}
              </Badge>
            ))}
          </div>
        </section>
      )}

      {/* ------------------------------------------------ what an ATS extracts from the PDF */}
      <AtsTextPreview pdfData={pdfData} sections={result?.stats.sections ?? []} />

      {/* ------------------------------------------------ AI recruiter review */}
      <section className="rounded-xl border border-border bg-surface-2/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <UserSearch className="size-4 text-brand" /> {t("A recruiter's review")}
            </h3>
            <p className="text-xs text-fg-3">{t('How a recruiter in this country reads your CV in 6 seconds, and what to fix first.')}</p>
          </div>
          <Button
            size="sm"
            variant="soft"
            loading={review.isPending}
            onClick={() =>
              review.mutate(
                { source: source(), country, jobDescription: job?.jobDescription || (jd.trim().length > 40 ? jd.trim() : undefined), language: locale },
                { onSuccess: ({ result }) => setAiReview(result), onError: (e) => showAiError(e, navigate) },
              )
            }
          >
            {!review.isPending && <Sparkles />} {aiReview ? t('Review again') : t('Get a review')}
          </Button>
        </div>
        {aiReview && (
          <div className="mt-4 space-y-4 text-sm">
            <p className="rounded-lg bg-surface p-3 text-fg-2 italic">“{aiReview.firstImpression}”</p>
            {aiReview.strengths.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-medium text-fg-3">{t('Strengths')}</p>
                <ul className="space-y-1">
                  {aiReview.strengths.map((s, i) => (
                    <li key={i} className="flex gap-2">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> {s}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {aiReview.issues.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-medium text-fg-3">{t('To fix')}</p>
                <ul className="space-y-2">
                  {aiReview.issues.map((s, i) => (
                    <li key={i} className="rounded-lg border border-border bg-surface p-3">
                      <p className="flex items-start gap-2 font-medium">
                        <Badge tone={s.severity === 'high' ? 'danger' : s.severity === 'medium' ? 'warning' : 'neutral'}>{t(s.severity === 'high' ? 'High' : s.severity === 'medium' ? 'Medium' : 'Low')}</Badge>
                        {s.problem}
                      </p>
                      {s.fix && <p className="mt-1 pl-1 text-fg-2">→ {s.fix}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {aiReview.missingKeywords.length > 0 && (
              <p className="text-xs text-fg-2">
                <span className="font-medium">{t('Missing keywords')}:</span> {aiReview.missingKeywords.join(', ')}
              </p>
            )}
            <p className="text-xs text-fg-3">{t('Tip: ask the AI bar below the editor to apply a fix, e.g. "{example}".', { example: aiReview.issues[0]?.fix ?? t('Add numbers to my bullets') })}</p>
          </div>
        )}
      </section>
    </div>
  );
}

function Item({ item, onGoToLine }: { item: CheckItem; onGoToLine: (line: number) => void }) {
  const bi = useBi();
  return (
    <li
      className={cn('flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm', item.severity === 'error' ? 'border-danger/25 bg-danger-soft/50' : 'border-border', item.line && 'cursor-pointer hover:bg-surface-2')}
      onClick={() => item.line && onGoToLine(item.line)}
    >
      <span className="mt-0.5 shrink-0">{ICON[item.severity]}</span>
      <span className="min-w-0">
        <span className="block font-medium">{bi(item.title)}</span>
        <span className="block text-fg-2">{bi(item.detail)}</span>
      </span>
    </li>
  );
}
