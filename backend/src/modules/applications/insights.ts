import type { Application, Bi, InsightRow, Insights } from '../../contracts';
import type { Db } from '../../db';
import { country } from '../countries/data';
import { atsMatch, latexToText, termKey } from '../cvs/check';
import { readTemplateOptions } from '../cvs/templates';

/** Below this many applications in a group, no rate is shown: too few to tell anything. */
export const MIN_SAMPLE = 3;

const POSITIVE = new Set(['interview', 'offer']);
const ANSWERED = new Set(['interview', 'offer', 'rejected']);
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

interface Sent {
  app: Application;
  /** The CV as it was sent (snapshot), else the CV linked today. */
  source: string | null;
  emailed: boolean;
}

function group(sent: Sent[], keyOf: (s: Sent) => { key: string; label: string } | null, order?: string[]): InsightRow[] {
  const rows = new Map<string, InsightRow>();
  for (const s of sent) {
    const k = keyOf(s);
    if (!k) continue;
    const row = rows.get(k.key) ?? { key: k.key, label: k.label, sent: 0, answered: 0, positive: 0, rate: null };
    row.sent++;
    if (ANSWERED.has(s.app.status)) row.answered++;
    if (POSITIVE.has(s.app.status)) row.positive++;
    rows.set(k.key, row);
  }
  const out = [...rows.values()].map((r) => ({ ...r, rate: r.sent >= MIN_SAMPLE ? Math.round((100 * r.positive) / r.sent) : null }));
  return order ? out.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)) : out.sort((a, b) => b.sent - a.sent);
}

const scoreBucket = (score: number) =>
  score >= 85 ? { key: '85+', label: '85–100' } : score >= 70 ? { key: '70', label: '70–84' } : score >= 50 ? { key: '50', label: '50–69' } : { key: '0', label: '0–49' };

export function computeInsights(db: Db, userId: string, apps: Application[], cvSource: (a: Application) => string | null): Insights {
  const snap = db.prepare('SELECT source FROM cv_snapshots WHERE application_id = ? ORDER BY created_at ASC LIMIT 1');
  const emailed = new Set(
    (db.prepare("SELECT DISTINCT application_id FROM emails WHERE user_id = ? AND kind IN ('application', 'spontaneous') AND application_id IS NOT NULL").all(userId) as unknown as {
      application_id: string;
    }[]).map((r) => r.application_id),
  );
  const sent: Sent[] = apps
    .filter((a) => a.status !== 'saved' && a.appliedAt)
    .map((app) => ({ app, source: (snap.get(app.id) as { source: string } | undefined)?.source ?? cvSource(app), emailed: emailed.has(app.id) }));

  const scores = new Map<string, ReturnType<typeof atsMatch>>();
  for (const s of sent) {
    if (!s.source || (!s.app.analysis && !s.app.jobDescription)) continue;
    const m = atsMatch(latexToText(s.source), s.app.analysis, s.app.jobDescription ?? '');
    if (m.keywords.length) scores.set(s.app.id, m);
  }

  const byScore = group(sent, (s) => (scores.has(s.app.id) ? scoreBucket(scores.get(s.app.id)!.score) : null), ['0', '50', '70', '85+']);
  const options = (s: Sent) => (s.source ? readTemplateOptions(s.source) : null);
  const byLayout = group(sent, (s) => {
    const layout = options(s)?.layout;
    return layout ? { key: layout, label: layout[0]!.toUpperCase() + layout.slice(1) } : s.source ? { key: 'custom', label: 'Own LaTeX' } : null;
  });
  const byCountry = group(sent, (s) => {
    const id = options(s)?.country;
    if (!id) return null;
    try {
      return { key: id, label: country(id).name.en };
    } catch {
      return null;
    }
  });
  const byWeekday = group(
    sent,
    (s) => {
      const d = new Date(`${s.app.appliedAt}T12:00:00Z`).getUTCDay();
      return { key: String(d), label: WEEKDAYS[d]! };
    },
    ['1', '2', '3', '4', '5', '6', '0'],
  );
  const byFollowUps = group(
    sent,
    (s) => (s.app.followUpCount >= 2 ? { key: '2', label: '2 or more' } : { key: String(s.app.followUpCount), label: String(s.app.followUpCount) }),
    ['0', '1', '2'],
  );
  const byEmail = group(sent, (s) => (s.emailed ? { key: 'yes', label: 'With an application email' } : { key: 'no', label: 'Without' }), ['yes', 'no']);

  // Keywords the CV lacked: how often in rejected vs. positive applications.
  const missing = new Map<string, { term: string; rejected: number; positive: number }>();
  for (const s of sent) {
    const m = scores.get(s.app.id);
    if (!m || !(s.app.status === 'rejected' || POSITIVE.has(s.app.status))) continue;
    for (const k of m.keywords) {
      if (k.found || k.weight === 'nice') continue;
      const key = termKey(k.term);
      const row = missing.get(key) ?? { term: k.term, rejected: 0, positive: 0 };
      if (s.app.status === 'rejected') row.rejected++;
      else row.positive++;
      missing.set(key, row);
    }
  }
  const missingInRejected = [...missing.values()]
    .filter((r) => r.rejected >= 2 && r.rejected > r.positive)
    .sort((a, b) => b.rejected - b.positive - (a.rejected - a.positive))
    .slice(0, 8);

  const positive = sent.filter((s) => POSITIVE.has(s.app.status)).length;
  return {
    sent: sent.length,
    positive,
    minSample: MIN_SAMPLE,
    byScore,
    byLayout,
    byCountry,
    byWeekday,
    byFollowUps,
    byEmail,
    missingInRejected,
    tips: tips({ byScore, byWeekday, byFollowUps, byEmail, missingInRejected, sent: sent.length }),
  };
}

/** Plain-language conclusions, only where the data supports them. */
function tips(d: Pick<Insights, 'byScore' | 'byWeekday' | 'byFollowUps' | 'byEmail' | 'missingInRejected' | 'sent'>): Bi[] {
  const out: Bi[] = [];
  if (d.sent < MIN_SAMPLE * 2) {
    out.push({
      en: `Insights get useful after about ${MIN_SAMPLE * 4} sent applications with an answer. Keep logging results in the tracker.`,
      fr: `Les enseignements deviennent utiles après environ ${MIN_SAMPLE * 4} candidatures envoyées avec une réponse. Continuez à noter les résultats.`,
    });
    return out;
  }
  const rated = (rows: InsightRow[]) => rows.filter((r) => r.rate !== null);
  const scores = rated(d.byScore);
  const hi = scores.find((r) => r.key === '85+' || r.key === '70');
  const lo = scores.find((r) => r.key === '0' || r.key === '50');
  if (hi && lo && hi.rate! > lo.rate! && lo.rate! >= 0) {
    const ratio = lo.rate! > 0 ? Math.round((hi.rate! / lo.rate!) * 10) / 10 : null;
    out.push({
      en: `Applications with a match score of ${hi.label} got interviews ${ratio ? `${ratio}× as often` : 'far more often'} as those at ${lo.label} (${hi.rate}% vs ${lo.rate}%). Tailor before you send.`,
      fr: `Les candidatures avec un score de ${hi.label} ont obtenu des entretiens ${ratio ? `${ratio} fois plus souvent` : 'bien plus souvent'} que celles à ${lo.label} (${hi.rate} % contre ${lo.rate} %). Adaptez avant d'envoyer.`,
    });
  }
  const days = rated(d.byWeekday).sort((a, b) => b.rate! - a.rate!);
  if (days.length >= 2 && days[0]!.rate! - days[days.length - 1]!.rate! >= 15) {
    const i = Number(days[0]!.key);
    out.push({
      en: `Your applications sent on ${WEEKDAYS[i]} do best (${days[0]!.rate}% interviews).`,
      fr: `Vos candidatures envoyées le ${WEEKDAYS_FR[i]} marchent le mieux (${days[0]!.rate} % d'entretiens).`,
    });
  }
  const f0 = d.byFollowUps.find((r) => r.key === '0' && r.rate !== null);
  const f1 = d.byFollowUps.find((r) => r.key !== '0' && r.rate !== null && r.rate > (f0?.rate ?? 100));
  if (f0 && f1) {
    out.push({
      en: `Following up pays off: ${f1.rate}% interviews with ${f1.label} follow-up(s) vs ${f0.rate}% without.`,
      fr: `Relancer paie : ${f1.rate} % d'entretiens avec ${f1.label} relance(s) contre ${f0.rate} % sans.`,
    });
  }
  const withMail = d.byEmail.find((r) => r.key === 'yes' && r.rate !== null);
  const without = d.byEmail.find((r) => r.key === 'no' && r.rate !== null);
  if (withMail && without && withMail.rate! - without.rate! >= 10) {
    out.push({
      en: `A personal application email helps: ${withMail.rate}% interviews vs ${without.rate}% without.`,
      fr: `Un email de candidature personnel aide : ${withMail.rate} % d'entretiens contre ${without.rate} % sans.`,
    });
  }
  if (d.missingInRejected.length) {
    const terms = d.missingInRejected.slice(0, 3).map((m) => m.term).join(', ');
    out.push({
      en: `Rejections often asked for ${terms}, which your CV did not show. If you have them, add them to your profile; if not, they are worth learning.`,
      fr: `Les refus demandaient souvent ${terms}, absents de votre CV. Si vous les maîtrisez, ajoutez-les à votre profil ; sinon, ils valent la peine d'être appris.`,
    });
  }
  if (!out.length) {
    out.push({
      en: 'No clear pattern yet: the differences between groups are small. Keep logging answers.',
      fr: 'Pas encore de tendance nette : les écarts entre groupes sont faibles. Continuez à noter les réponses.',
    });
  }
  return out;
}
