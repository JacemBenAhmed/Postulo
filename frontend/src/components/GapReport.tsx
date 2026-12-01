import { useNavigate } from 'react-router';
import { CircleCheck, CircleDashed, CircleHelp, GraduationCap, UserRound, Wand2, X } from 'lucide-react';
import type { Application, GapDecision, GapItem } from '@/lib/contracts';
import { Card } from '@/components/Page';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Tooltip } from '@/components/ui/Tooltip';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { useDecideGap, useGaps } from '@/lib/queries';

/**
 * The job's requirements next to what you can show: on your CV, only in your master profile (tailoring
 * can bring it in), or nowhere. For the missing ones you decide — nothing is ever made up.
 */
export function GapReport({ a }: { a: Application }) {
  const t = useT();
  const navigate = useNavigate();
  const { data: report, isLoading } = useGaps(a.id);
  const decide = useDecideGap();
  if (isLoading || !report || !report.items.length) return null;

  const missing = report.items.filter((i) => i.status === 'missing');
  const inProfile = report.items.filter((i) => i.status === 'in_profile');
  const inCv = report.items.filter((i) => i.status === 'in_cv');
  const set = (term: string, decision: GapDecision | null) => decide.mutate({ term, decision });

  return (
    <Card
      title={t('Gap report')}
      description={
        report.cvTitle
          ? t('What the job asks for, compared with "{cv}" and your master profile.', { cv: report.cvTitle })
          : t('What the job asks for, compared with your master profile.')
      }
      actions={
        inProfile.length > 0 && (
          <Button size="sm" variant="soft" onClick={() => navigate(a.cvId ? `/editor/${a.cvId}` : '/editor', { state: { jobDescription: a.jobDescription } })}>
            <Wand2 /> {t('Tailor')}
          </Button>
        )
      }
    >
      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <Tally n={inCv.length} label={t('on your CV')} tone="text-success" />
        <Tally n={inProfile.length} label={t('in your profile only')} tone="text-info" />
        <Tally n={missing.length} label={t('missing')} tone={missing.length ? 'text-warning' : 'text-fg-3'} />
      </div>

      {inProfile.length > 0 && (
        <p className="mb-3 flex items-start gap-2 rounded-lg bg-info-soft px-3 py-2 text-sm text-fg-2">
          <UserRound className="mt-0.5 size-4 shrink-0 text-info" />
          {t('{terms}: you have them in your profile but not on this CV. Tailoring can add them.', { terms: inProfile.map((i) => i.term).join(', ') })}
        </p>
      )}

      {missing.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {missing.map((g) => (
            <GapRow key={g.term} g={g} onDecide={set} pending={decide.isPending} />
          ))}
        </ul>
      )}
      {missing.length > 0 && (
        <div className="mt-2">
          <GapHelp />
        </div>
      )}

      {inCv.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {inCv.map((g) => (
            <Badge key={g.term} tone="success">
              <CircleCheck /> {g.term}
            </Badge>
          ))}
        </div>
      )}
    </Card>
  );
}

function Tally({ n, label, tone }: { n: number; label: string; tone: string }) {
  return (
    <div className="rounded-lg bg-surface-2 px-2 py-2.5">
      <p className={cn('tabular text-xl font-semibold', tone)}>{n}</p>
      <p className="text-xs text-fg-3">{label}</p>
    </div>
  );
}

function GapRow({ g, onDecide, pending }: { g: GapItem; onDecide: (term: string, d: GapDecision | null) => void; pending: boolean }) {
  const t = useT();
  const choice = (d: GapDecision, icon: React.ReactNode, label: string, tip: string) => (
    <Tooltip content={tip}>
      <Button size="sm" variant={g.decision === d ? 'soft' : 'ghost'} disabled={pending} onClick={() => onDecide(g.term, g.decision === d ? null : d)} aria-pressed={g.decision === d}>
        {icon} {label}
      </Button>
    </Tooltip>
  );
  return (
    <li className={cn('flex flex-wrap items-center gap-2 px-3 py-2', g.decision === 'skip' && 'opacity-60')}>
      <span className="flex min-w-0 flex-1 items-center gap-2 text-sm">
        {g.decision === 'learning' ? <GraduationCap className="size-4 shrink-0 text-warning" /> : <CircleDashed className="size-4 shrink-0 text-fg-3" />}
        <span className="font-medium">{g.term}</span>
        {g.weight === 'must' && <Badge tone="danger" className="h-5">{t('required')}</Badge>}
        {g.weight === 'nice' && <span className="text-xs text-fg-3">{t('nice to have')}</span>}
      </span>
      <span className="flex gap-0.5">
        {choice('have', <CircleCheck />, t('I have it'), t('Adds it to your profile as a skill, so tailoring can use it. Add a project or bullet that proves it, too.'))}
        {choice('learning', <GraduationCap />, t('Learning'), t('Saved as "learning": never put on a CV, but your interview prep can mention it.'))}
        {choice('skip', <X />, t('Skip'), t('Not for you: Postulo stops asking for this one.'))}
      </span>
    </li>
  );
}

/** Small help line explaining the principle. */
function GapHelp() {
  const t = useT();
  return (
    <p className="flex items-center gap-1.5 text-xs text-fg-3">
      <CircleHelp className="size-3.5" /> {t('Postulo never adds a skill you did not confirm.')}
    </p>
  );
}
