import type { Application, GapDecision, GapItem, GapReport } from '../../contracts';
import { now, type Db } from '../../db';
import { atsMatch, containsTerm, latexToText, termKey } from '../cvs/check';
import { insertItem, isClaimable, itemText, listItems, updateItem } from '../profile/items';

export function decisionsOf(db: Db, userId: string): Map<string, GapDecision> {
  const rows = db.prepare('SELECT term_key, decision FROM gap_decisions WHERE user_id = ?').all(userId) as unknown as {
    term_key: string;
    decision: GapDecision;
  }[];
  return new Map(rows.map((r) => [r.term_key, r.decision]));
}

/**
 * Each requirement of the job, and where the candidate shows it: in the CV, only in the master
 * profile (tailoring can bring it in), or nowhere (the candidate decides: have it / learning / skip).
 */
export function gapReport(db: Db, userId: string, a: Application, cv: { id: string; title: string; source: string } | undefined): GapReport {
  const ats = atsMatch(cv ? latexToText(cv.source) : '', a.analysis, a.jobDescription ?? '');
  const items = listItems(db, userId).filter(isClaimable);
  const decisions = decisionsOf(db, userId);
  const out: GapItem[] = ats.keywords.map((k) => {
    const decision = decisions.get(termKey(k.term)) ?? null;
    if (k.found) return { term: k.term, weight: k.weight, status: 'in_cv', decision, profileItem: null };
    const hit = items.find((i) => containsTerm(itemText(i), k.term));
    return {
      term: k.term,
      weight: k.weight,
      status: hit ? 'in_profile' : 'missing',
      decision,
      profileItem: hit ? { id: hit.id, title: hit.title, kind: hit.kind } : null,
    };
  });
  const order = { missing: 0, in_profile: 1, in_cv: 2 } as const;
  const weight = { must: 0, keyword: 1, nice: 2 } as const;
  out.sort((x, y) => order[x.status] - order[y.status] || weight[x.weight] - weight[y.weight]);
  return {
    applicationId: a.id,
    cvId: cv?.id ?? null,
    cvTitle: cv?.title ?? null,
    items: out,
    inCv: out.filter((i) => i.status === 'in_cv').length,
    inProfile: out.filter((i) => i.status === 'in_profile').length,
    missing: out.filter((i) => i.status === 'missing').length,
  };
}

/**
 * Records the candidate's answer for a missing requirement. "have" and "learning" add it to the
 * master profile as a skill ("learning" ones are never put on a CV); null clears the answer.
 */
export function decideGap(db: Db, userId: string, term: string, decision: GapDecision | null) {
  const key = termKey(term);
  if (!decision) {
    db.prepare('DELETE FROM gap_decisions WHERE user_id = ? AND term_key = ?').run(userId, key);
    return;
  }
  db.prepare(
    `INSERT INTO gap_decisions (user_id, term_key, term, decision, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (user_id, term_key) DO UPDATE SET decision = excluded.decision, term = excluded.term`,
  ).run(userId, key, term, decision, now());
  if (decision === 'skip') return;
  const skill = listItems(db, userId).find((i) => i.kind === 'skill' && termKey(i.title) === key);
  const level = decision === 'learning' ? 'learning' : null;
  if (!skill) insertItem(db, userId, { kind: 'skill', title: term, bullets: [], skills: [], tags: [], level });
  else if ((skill.level?.toLowerCase() === 'learning') !== (decision === 'learning')) updateItem(db, userId, skill.id, { level });
}
