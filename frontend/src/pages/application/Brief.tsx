import { Link, Navigate, useParams } from 'react-router';
import { ArrowLeft, Printer } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FullScreenLoader } from '@/layout/AppShell';
import { fmtDay } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useApplication, useGaps, useMe, useResearchItem, useResearchList, useSavedInterviewPrep, useTasks } from '@/lib/queries';

const fold = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * One printable page for the day of the interview: who you meet, what they want, what you can show,
 * your stories, their likely questions and yours. Built from what Postulo already has.
 */
export default function Brief() {
  const t = useT();
  const { id } = useParams();
  const { data: me, isLoading: meLoading } = useMe();
  const { data: a, isLoading } = useApplication(me ? id : undefined);
  const { data: prep } = useSavedInterviewPrep(me ? id : undefined);
  const { data: gaps } = useGaps(me ? id : undefined);
  const { data: tasks } = useTasks();
  const { data: researchList } = useResearchList();
  const researchId = a ? researchList?.find((r) => fold(r.company) === fold(a.company))?.id ?? null : null;
  const { data: research } = useResearchItem(researchId);

  if (meLoading) return <FullScreenLoader />;
  if (!me) return <Navigate to="/login" replace />;
  if (isLoading || !a) return <FullScreenLoader />;

  const interview = tasks?.filter((x) => x.applicationId === a.id && x.kind === 'interview' && !x.doneAt).sort((x, y) => x.dueAt.localeCompare(y.dueAt))[0];
  const missing = gaps?.items.filter((g) => g.status !== 'in_cv' && g.weight === 'must') ?? [];

  return (
    <div className="mx-auto max-w-3xl bg-surface px-8 py-8 text-[13px] leading-5 text-fg print:max-w-none print:p-0">
      <div className="mb-6 flex items-center gap-2 print:hidden">
        <Button size="sm" variant="ghost" asChild>
          <Link to={`/applications/${a.id}?tab=interview`}>
            <ArrowLeft /> {t('Back')}
          </Link>
        </Button>
        <Button size="sm" variant="primary" className="ml-auto" onClick={() => window.print()}>
          <Printer /> {t('Print / save as PDF')}
        </Button>
      </div>

      <header className="border-b border-border pb-3">
        <p className="text-xs tracking-wide text-fg-3 uppercase">{t('Interview brief')}</p>
        <h1 className="text-2xl font-semibold">
          {a.role} · {a.company}
        </h1>
        <p className="text-fg-2">
          {[
            interview && new Date(interview.dueAt).toLocaleString(undefined, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }),
            a.location,
            a.contactName && `${t('with')} ${a.contactName}`,
            a.appliedAt && t('applied {date}', { date: fmtDay(a.appliedAt) }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </header>

      {research && (
        <Section title={t('The company')}>
          {research.company.summary && <p>{research.company.summary}</p>}
          <p className="mt-1 text-fg-2">
            {[research.company.industry, research.company.size, research.company.headquarters].filter(Boolean).join(' · ')}
          </p>
          {research.company.recentNews.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-fg-2">
              {research.company.recentNews.slice(0, 3).map((n) => (
                <li key={n.title}>
                  {n.title}
                  {n.date && ` (${n.date})`}
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      {a.analysis && (
        <Section title={t('What they want')}>
          {a.analysis.summary && <p>{a.analysis.summary}</p>}
          {a.analysis.mustHave.length > 0 && (
            <p className="mt-1">
              <span className="font-medium">{t('Must-haves')}:</span> {a.analysis.mustHave.join(' · ')}
            </p>
          )}
          {missing.length > 0 && (
            <p className="mt-1 text-warning">
              <span className="font-medium">{t('Be ready to address')}:</span> {missing.map((m) => m.term).join(', ')}
            </p>
          )}
        </Section>
      )}

      {prep ? (
        <>
          {prep.stories.length > 0 && (
            <Section title={t('Your stories')}>
              <div className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">
                {prep.stories.map((s) => (
                  <div key={s.title} className="break-inside-avoid rounded border border-border p-2.5">
                    <p className="font-semibold">{s.title}</p>
                    <p className="mt-0.5 text-fg-2">
                      <b>S</b> {s.situation} <b>T</b> {s.task} <b>A</b> {s.action} <b>R</b> {s.result}
                    </p>
                  </div>
                ))}
              </div>
            </Section>
          )}
          <Section title={t('Questions they will likely ask')}>
            <ol className="list-decimal space-y-1 pl-5">
              {prep.questions.map((q) => (
                <li key={q.question}>
                  <span className="font-medium">{q.question}</span>
                  <span className="block text-fg-2">→ {q.hint}</span>
                </li>
              ))}
            </ol>
          </Section>
          <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
            <Section title={t('Your questions for them')}>
              <ul className="list-disc space-y-0.5 pl-5">
                {prep.questionsToAsk.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </Section>
            {prep.weakSpots.length > 0 && (
              <Section title={t('What they will probe')}>
                <ul className="list-disc space-y-0.5 pl-5">
                  {prep.weakSpots.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </Section>
            )}
          </div>
        </>
      ) : (
        <p className="mt-6 rounded-lg bg-surface-2 p-4 text-fg-2 print:hidden">
          {t('Prepare the interview first (Interview prep tab) to add likely questions and your stories to this brief.')}
        </p>
      )}

      {a.notes && (
        <Section title={t('Your notes')}>
          <p className="whitespace-pre-line">{a.notes}</p>
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5 break-inside-avoid">
      <h2 className="mb-1.5 text-xs font-semibold tracking-wide text-brand uppercase">{title}</h2>
      {children}
    </section>
  );
}
