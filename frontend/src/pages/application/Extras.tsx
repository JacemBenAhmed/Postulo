import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { CheckCircle2, ExternalLink, FileSignature, Mic, MicOff, Printer, RotateCcw, Send, SendHorizontal, Sparkles, Star, Trophy } from 'lucide-react';
import type { Application, MockFeedback, Offer } from '@/lib/contracts';
import { Card } from '@/components/Page';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Input';
import { showAiError } from '@/lib/ai-errors';
import { cn } from '@/lib/cn';
import { dateLocale, useLocale, useT } from '@/lib/i18n';
import { useApplicationSnapshots, useCoverLetter, useCvs, useFollowUpSent, useMockInterview, useProfile, useUpdateApplication } from '@/lib/queries';
import { openSnapshotPdf } from '../editor/VersionsDialog';

/* ========================================================================== exact CV sent */
export function SentVersions({ a }: { a: Application }) {
  const t = useT();
  const { data: snaps } = useApplicationSnapshots(a.id);
  if (!snaps?.length) return null;
  return (
    <Card title={t('CV sent')} description={t('The exact version, frozen when you applied: open it before an interview.')}>
      <ul className="space-y-1.5">
        {snaps.map((s) => (
          <li key={s.id} className="flex items-center gap-2 text-sm">
            <Send className="size-3.5 shrink-0 text-brand" />
            <span className="min-w-0 flex-1 truncate">{s.title}</span>
            <span className="text-xs text-fg-3">{new Date(s.createdAt).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' })}</span>
            <Button size="sm" variant="ghost" onClick={() => openSnapshotPdf(s.id)}>
              <ExternalLink /> PDF
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ========================================================================== cover letter */
export function CoverLetterButton({ a }: { a: Application }) {
  const t = useT();
  const navigate = useNavigate();
  const letter = useCoverLetter();
  const { data: cvs } = useCvs();
  const existing = cvs?.filter((c) => c.kind === 'letter' && c.title.endsWith(`· ${a.company}`)) ?? [];
  return (
    <div className="space-y-2">
      <Button
        size="sm"
        variant="soft"
        loading={letter.isPending}
        onClick={() =>
          letter.mutate(
            { id: a.id },
            {
              onSuccess: ({ cv }) => {
                toast.success(t('Cover letter written'), { description: t('It uses your CV\'s layout. Review it, then compile.') });
                navigate(`/editor/${cv.id}`);
              },
              onError: (e) => showAiError(e, navigate),
            },
          )
        }
      >
        {!letter.isPending && <FileSignature />} {letter.isPending ? t('Writing… (15–40 s)') : t('Write a cover letter')}
      </Button>
      {existing.map((c) => (
        <Link key={c.id} to={`/editor/${c.id}`} className="flex items-center gap-1.5 text-xs text-brand hover:underline">
          <FileSignature className="size-3.5" /> {c.title}
        </Link>
      ))}
    </div>
  );
}

/* ========================================================================== follow-up sequence */
export function FollowUpButton({ a }: { a: Application }) {
  const t = useT();
  const sent = useFollowUpSent();
  const { data: profile } = useProfile();
  if (a.status !== 'applied') return null;
  const total = profile?.followUpSequence.length ?? 2;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="secondary"
        loading={sent.isPending}
        onClick={() =>
          sent.mutate(a.id, {
            onSuccess: ({ application }) =>
              toast.success(
                application.followUpAt ? t('Follow-up noted. Next one {date}.', { date: application.followUpAt }) : t('Follow-up noted. That was the last one planned.'),
              ),
          })
        }
      >
        <CheckCircle2 /> {t('I sent a follow-up')}
      </Button>
      <span className="text-xs text-fg-3">{t('{n} of {total} sent', { n: a.followUpCount, total })}</span>
    </div>
  );
}

/* ========================================================================== offer details */
export function OfferCard({ a }: { a: Application }) {
  const t = useT();
  const update = useUpdateApplication();
  const [o, setO] = useState<Offer>(a.offer ?? {});
  const save = (next: Offer) => {
    setO(next);
    update.mutate({ id: a.id, offer: next }, { onSuccess: () => toast.success(t('Saved'), { duration: 1000 }) });
  };
  const num = (v: string) => (v.trim() === '' ? null : Number(v));
  if (a.status !== 'offer' && a.status !== 'interview' && !a.offer) return null;

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <Trophy className="size-4 text-brand" /> {t('Offer details')}
        </span>
      }
      description={t('Fill this in when an offer comes: Postulo compares your offers side by side.')}
      actions={
        <Link to="/offers" className="text-xs text-brand hover:underline">
          {t('Compare offers')}
        </Link>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="o-salary" label={t('Base salary (yearly)')}>
          <Input id="o-salary" type="number" min={0} defaultValue={o.baseSalary ?? ''} onBlur={(e) => num(e.target.value) !== (o.baseSalary ?? null) && save({ ...o, baseSalary: num(e.target.value) })} />
        </Field>
        <Field id="o-cur" label={t('Currency')}>
          <Input id="o-cur" defaultValue={o.currency ?? ''} placeholder="EUR" onBlur={(e) => e.target.value !== (o.currency ?? '') && save({ ...o, currency: e.target.value.toUpperCase() || null })} />
        </Field>
        <Field id="o-bonus" label={t('Bonus / equity')}>
          <Input id="o-bonus" defaultValue={o.bonus ?? ''} onBlur={(e) => e.target.value !== (o.bonus ?? '') && save({ ...o, bonus: e.target.value || null })} />
        </Field>
        <Field id="o-remote" label={t('Remote days / week')}>
          <Input id="o-remote" type="number" min={0} max={5} defaultValue={o.remoteDays ?? ''} onBlur={(e) => num(e.target.value) !== (o.remoteDays ?? null) && save({ ...o, remoteDays: num(e.target.value) })} />
        </Field>
        <Field id="o-vac" label={t('Paid leave (days)')}>
          <Input id="o-vac" type="number" min={0} defaultValue={o.vacationDays ?? ''} onBlur={(e) => num(e.target.value) !== (o.vacationDays ?? null) && save({ ...o, vacationDays: num(e.target.value) })} />
        </Field>
        <Field id="o-deadline" label={t('Answer before')}>
          <Input id="o-deadline" type="date" defaultValue={o.deadline ?? ''} onBlur={(e) => e.target.value !== (o.deadline ?? '') && save({ ...o, deadline: e.target.value || null })} />
        </Field>
      </div>
      <div className="mt-3">
        <Field id="o-benefits" label={t('Benefits, notes')}>
          <Textarea id="o-benefits" className="h-20 text-sm" defaultValue={o.benefits ?? ''} onBlur={(e) => e.target.value !== (o.benefits ?? '') && save({ ...o, benefits: e.target.value || null })} />
        </Field>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <span className="text-sm text-fg-2">{t('How much do you like it?')}</span>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onClick={() => save({ ...o, rating: o.rating === n ? null : n })} className="cursor-pointer" aria-label={t('{n} out of 5', { n })}>
            <Star className={cn('size-5', (o.rating ?? 0) >= n ? 'fill-warning text-warning' : 'text-fg-3')} />
          </button>
        ))}
      </div>
    </Card>
  );
}

/* ========================================================================== mock interview */
type Turn = { question: string; answer: string; feedback?: MockFeedback | null };

/** Browser speech recognition, when available (Chrome, Edge, Safari). */
type Recognition = { start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; lang: string; continuous: boolean; interimResults: boolean };
const SpeechRecognition: (new () => Recognition) | undefined =
  typeof window !== 'undefined' ? ((window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => Recognition) | undefined : undefined;

export function MockInterview({ a }: { a: Application }) {
  const t = useT();
  const navigate = useNavigate();
  const locale = useLocale((s) => s.locale);
  const mock = useMockInterview();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState<string | null>(null);
  const [answer, setAnswer] = useState('');
  const [summary, setSummary] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const recRef = useRef<Recognition | null>(null);
  const baseRef = useRef('');

  useEffect(() => () => recRef.current?.stop(), []);

  const ask = (history: Turn[], finish = false) =>
    mock.mutate(
      { id: a.id, language: locale, history: history.map(({ question, answer }) => ({ question, answer })), finish },
      {
        onSuccess: ({ result }) => {
          if (history.length) setTurns(history.map((x, i) => (i === history.length - 1 ? { ...x, feedback: result.feedback } : x)));
          setQuestion(result.nextQuestion);
          setSummary(result.summary);
          setAnswer('');
        },
        onError: (e) => showAiError(e, navigate),
      },
    );

  const submit = (finish = false) => {
    if (!question) return;
    recRef.current?.stop();
    const history = [...turns, { question, answer: answer.trim() }];
    setTurns(history);
    setQuestion(null);
    ask(history, finish);
  };

  const toggleMic = () => {
    if (!SpeechRecognition) return;
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = new SpeechRecognition();
    rec.lang = locale === 'fr' ? 'fr-FR' : 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    baseRef.current = answer ? `${answer.trim()} ` : '';
    rec.onresult = (e) => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) text += e.results[i]![0]!.transcript;
      setAnswer(baseRef.current + text);
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    rec.start();
    setListening(true);
  };

  const restart = () => {
    setTurns([]);
    setQuestion(null);
    setSummary(null);
    setAnswer('');
  };

  const started = turns.length > 0 || question !== null || summary !== null;
  const avg = turns.filter((x) => x.feedback).reduce((n, x, _, arr) => n + x.feedback!.score / arr.length, 0);

  if (!started && !mock.isPending) {
    return (
      <Card>
        <div className="flex flex-col items-center px-6 py-8 text-center">
          <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <Mic className="size-6" />
          </div>
          <p className="text-base font-semibold">{t('Mock interview')}</p>
          <p className="mt-1.5 max-w-lg text-sm text-fg-2">
            {t('An AI hiring manager for this job asks one question at a time. Answer by typing or out loud: after each answer you get a score, what was missing (STAR) and a stronger version of your own answer.')}
          </p>
          <Button variant="primary" className="mt-5" onClick={() => ask([])}>
            <Sparkles /> {t('Start the interview')}
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {turns.map((turn, i) => (
        <Card key={i}>
          <p className="text-sm font-semibold">
            <span className="mr-2 text-fg-3">{i + 1}.</span>
            {turn.question}
          </p>
          <p className="mt-2 rounded-lg bg-surface-2 p-3 text-sm whitespace-pre-line text-fg-2">{turn.answer || <em className="text-fg-3">{t('(no answer)')}</em>}</p>
          {turn.feedback && <Feedback f={turn.feedback} />}
        </Card>
      ))}

      {mock.isPending && <p className="text-sm text-fg-3">{t('The interviewer is thinking…')}</p>}

      {question && (
        <Card>
          <p className="text-base font-semibold">
            <span className="mr-2 text-fg-3">{turns.length + 1}.</span>
            {question}
          </p>
          <Textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            className="mt-3 h-36 text-sm"
            placeholder={t('Answer as you would out loud. Tip: situation, task, what YOU did, and the result.')}
            aria-label={t('Your answer')}
            autoFocus
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {SpeechRecognition && (
              <Button variant={listening ? 'danger' : 'secondary'} size="sm" onClick={toggleMic}>
                {listening ? <MicOff /> : <Mic />} {listening ? t('Stop') : t('Speak')}
              </Button>
            )}
            <Button variant="ghost" size="sm" className="ml-auto" onClick={() => submit(true)} disabled={!answer.trim()}>
              {t('Answer and finish')}
            </Button>
            <Button variant="primary" size="sm" onClick={() => submit(false)} disabled={!answer.trim()}>
              <SendHorizontal /> {t('Answer')}
            </Button>
          </div>
        </Card>
      )}

      {summary && (
        <Card title={t('How it went')} actions={turns.some((x) => x.feedback) && <Badge tone="brand">{t('Average {n}/5', { n: avg.toFixed(1) })}</Badge>}>
          <p className="text-sm leading-6 text-fg-2">{summary}</p>
        </Card>
      )}

      {started && !mock.isPending && (
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={restart}>
            <RotateCcw /> {t('Start over')}
          </Button>
        </div>
      )}
    </div>
  );
}

function Feedback({ f }: { f: MockFeedback }) {
  const t = useT();
  const star = [
    ['situation', 'S'],
    ['task', 'T'],
    ['action', 'A'],
    ['result', 'R'],
  ] as const;
  return (
    <div className="mt-3 space-y-2 border-t border-border pt-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={f.score >= 4 ? 'success' : f.score >= 3 ? 'warning' : 'danger'}>{t('{n}/5', { n: f.score })}</Badge>
        {star.map(([k, l]) => (
          <span key={k} title={t(k === 'situation' ? 'Situation' : k === 'task' ? 'Task' : k === 'action' ? 'Action' : 'Result')} className={cn('flex size-6 items-center justify-center rounded text-xs font-semibold', f.star[k] ? 'bg-brand-soft text-brand-ink' : 'bg-surface-2 text-fg-3 line-through')}>
            {l}
          </span>
        ))}
      </div>
      {f.strengths.length > 0 && <p className="text-fg-2"><span className="font-medium text-success">+</span> {f.strengths.join(' · ')}</p>}
      {f.improve.length > 0 && (
        <ul className="space-y-0.5 text-fg-2">
          {f.improve.map((x, i) => (
            <li key={i}>
              <span className="font-medium text-warning">→</span> {x}
            </li>
          ))}
        </ul>
      )}
      {f.betterAnswer && (
        <details className="rounded-lg bg-surface-2 p-3">
          <summary className="cursor-pointer text-xs font-medium text-fg-2">{t('A stronger version of your answer')}</summary>
          <p className="mt-2 leading-6 text-fg-2">{f.betterAnswer}</p>
        </details>
      )}
    </div>
  );
}

/** Opens the printable one-page brief for the day of the interview. */
export function BriefButton({ a }: { a: Application }) {
  const t = useT();
  return (
    <Button size="sm" variant="ghost" asChild>
      <Link to={`/applications/${a.id}/brief`}>
        <Printer /> {t('Interview brief')}
      </Link>
    </Button>
  );
}
