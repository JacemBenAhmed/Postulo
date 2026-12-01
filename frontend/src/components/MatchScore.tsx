import { Link, useNavigate } from 'react-router';
import { FileText, Target, Wand2 } from 'lucide-react';
import type { Application } from '@/lib/contracts';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { useMatch, useMatchScores } from '@/lib/queries';
import { Card } from './Page';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';

const tone = (score: number) => (score >= 75 ? 'success' : score >= 50 ? 'warning' : 'danger');
const color = (score: number) => (score >= 75 ? 'var(--success)' : score >= 50 ? 'var(--warning)' : 'var(--danger)');

/** "72% match" in lists (tracker). Nothing when the application has no job description or no CV. */
export function MatchBadge({ applicationId }: { applicationId: string }) {
  const t = useT();
  const { data } = useMatchScores();
  const m = data?.get(applicationId);
  if (!m) return null;
  return (
    <Badge tone={tone(m.score)} title={t('{found} of {total} job keywords in "{cv}"', { found: m.found, total: m.total, cv: m.cvTitle })}>
      <Target /> {t('{n}% match', { n: m.score })}
    </Badge>
  );
}

/** Full score on the application page: ring, keywords found / missing, what to do. */
export function MatchCard({ a }: { a: Application }) {
  const t = useT();
  const navigate = useNavigate();
  const { data: m, isLoading } = useMatch(a.id);

  if (isLoading) return <div className="h-40 animate-pulse rounded-xl bg-surface-2" />;
  if (!m) {
    return (
      <Card title={t('CV ↔ job match')} actions={<Target className="size-4 text-fg-3" />}>
        <p className="text-sm text-fg-2">
          {a.jobDescription ? t('Create a CV first: the score compares it with this job.') : t('Paste the job description to see how well your CV matches it.')}
        </p>
      </Card>
    );
  }

  const r = 34;
  const len = 2 * Math.PI * r;
  const missingMust = m.keywords.filter((k) => !k.found && k.weight === 'must');
  return (
    <Card
      title={t('CV ↔ job match')}
      description={
        <>
          {t('Keywords of the job found in')}{' '}
          <Link to={`/editor/${m.cvId}`} className="inline-flex items-center gap-1 text-brand hover:underline">
            <FileText className="size-3" /> {m.cvTitle}
          </Link>
        </>
      }
      actions={<Target className="size-4 text-fg-3" />}
    >
      <div className="flex flex-wrap items-center gap-6">
        <div className="relative size-20 shrink-0">
          <svg width={80} height={80} className="-rotate-90" aria-hidden>
            <circle cx={40} cy={40} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={8} />
            <circle cx={40} cy={40} r={r} fill="none" stroke={color(m.score)} strokeWidth={8} strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - m.score / 100)} />
          </svg>
          <span className="tabular absolute inset-0 flex flex-col items-center justify-center text-xl font-semibold" style={{ color: color(m.score) }}>
            {m.score}%
          </span>
        </div>
        <div className="min-w-0 flex-1 space-y-1 text-sm">
          <p className="font-medium">
            {m.score >= 75 ? t('Strong match: recruiters and ATS will find what they look for.') : m.score >= 50 ? t('Partial match: add the missing keywords you really have.') : t('Weak match: tailor your CV before sending it.')}
          </p>
          <p className="text-fg-2">{t('{found} of {total} keywords found', { found: m.found, total: m.total })}{missingMust.length ? ` · ${t('{n} required missing', { n: missingMust.length })}` : ''}</p>
          <Button
            size="sm"
            variant="soft"
            className="mt-1"
            disabled={!a.jobDescription}
            onClick={() => navigate(`/editor/${m.cvId}`, { state: { jobDescription: a.jobDescription } })}
          >
            <Wand2 /> {t('Tailor to raise the score')}
          </Button>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {[...m.keywords].sort((x, y) => Number(x.found) - Number(y.found)).map((k) => (
          <Badge key={k.term} tone={k.found ? 'success' : k.weight === 'must' ? 'danger' : 'neutral'} className={cn(!k.found && 'opacity-90')}>
            {k.found ? '✓' : '✗'} {k.term}
          </Badge>
        ))}
      </div>
    </Card>
  );
}
