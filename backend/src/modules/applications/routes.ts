import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  APPLICATION_STATUSES,
  gapDecisionSchema,
  mockInterviewSchema,
  type DuplicateMatch,
  type MockTurn,
  type Offer,
  applicationInputSchema,
  applicationPatchSchema,
  type Application,
  type ApplicationStatus,
  interviewPrepSchema,
  type DashboardStats,
  type InterviewPrep,
  type MatchScore,
  type JobAnalysis,
} from '../../contracts';
import { now, type Db } from '../../db';
import { callAi, type KeyEvent } from '../../lib/ai-client';
import { newId } from '../../lib/crypto';
import { HttpError, parseBody, parsePatch } from '../../lib/errors';
import { requireUser } from '../auth/sessions';
import { cacheGet, cacheSet } from '../../lib/cache';
import { atsMatch, latexToText } from '../cvs/check';
import { snapshotForApplication } from '../cvs/documents';
import type { KeyStore } from '../keys/store';
import { listItems, profileForPrompt } from '../profile/items';
import { getProfile } from '../profile/routes';
import { decideGap, gapReport } from './gaps';
import { computeInsights } from './insights';

interface Row {
  id: string;
  company: string;
  role: string;
  location: string | null;
  job_url: string | null;
  job_description: string | null;
  language: string | null;
  status: ApplicationStatus;
  cv_id: string | null;
  contact_name: string | null;
  contact_email: string | null;
  notes: string | null;
  applied_at: string | null;
  follow_up_at: string | null;
  analysis_json: string | null;
  salary: string | null;
  offer_json: string | null;
  follow_up_count: number;
  created_at: string;
  updated_at: string;
}

export const toApplication = (r: Row): Application => ({
  id: r.id,
  company: r.company,
  role: r.role,
  location: r.location,
  jobUrl: r.job_url,
  jobDescription: r.job_description,
  language: r.language === 'fr' || r.language === 'en' ? r.language : null,
  status: r.status,
  cvId: r.cv_id,
  contactName: r.contact_name,
  contactEmail: r.contact_email,
  notes: r.notes,
  appliedAt: r.applied_at,
  followUpAt: r.follow_up_at,
  analysis: r.analysis_json ? (JSON.parse(r.analysis_json) as JobAnalysis) : null,
  salary: r.salary,
  offer: r.offer_json ? (JSON.parse(r.offer_json) as Offer) : null,
  followUpCount: r.follow_up_count ?? 0,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const blank = (v: string | null | undefined) => (v === undefined ? undefined : v?.trim() ? v.trim() : null);

/** Field → column. Only these can be written. */
const COLUMNS: Record<string, string> = {
  company: 'company',
  role: 'role',
  location: 'location',
  jobUrl: 'job_url',
  jobDescription: 'job_description',
  language: 'language',
  status: 'status',
  cvId: 'cv_id',
  contactName: 'contact_name',
  contactEmail: 'contact_email',
  notes: 'notes',
  appliedAt: 'applied_at',
  followUpAt: 'follow_up_at',
  salary: 'salary',
};

/** Days to the first follow-up after applying (null: no follow-ups planned). */
const firstFollowUp = (seq: number[]) => seq[0] ?? null;

/** The CV an application uses: its own, else the profile's main CV, else the latest CV. */
export function cvForApplication(db: Db, a: Application, userId: string) {
  type CvRow = { id: string; title: string; source: string } | undefined;
  const byId = (id: string) => db.prepare('SELECT id, title, source FROM cvs WHERE id = ? AND user_id = ?').get(id, userId) as CvRow;
  if (a.cvId) return byId(a.cvId);
  const main = getProfile(db, userId).defaultCvId;
  return (
    (main ? byId(main) : undefined) ??
    (db.prepare("SELECT id, title, source FROM cvs WHERE user_id = ? AND kind = 'cv' ORDER BY updated_at DESC LIMIT 1").get(userId) as CvRow)
  );
}

const fold = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const companyKey = (s: string) =>
  fold(s)
    .replace(/\b(sas|sa|sarl|gmbh|ltd|limited|inc|llc|plc|group|groupe|bv|ag|spa|srl)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
const words = (s: string) => new Set(fold(s).split(/[^a-z0-9+#]+/).filter((w) => w.length > 1 && !['h', 'f', 'm', 'w', 'x', 'd'].includes(w)));
/** Share of words two job titles have in common (0–1). */
const titleSimilarity = (a: string, b: string) => {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return 0;
  let common = 0;
  for (const w of x) if (y.has(w)) common++;
  return common / Math.max(x.size, y.size);
};

const duplicatesQuery = z.object({
  company: z.string().trim().max(120).default(''),
  role: z.string().trim().max(160).default(''),
  url: z.string().trim().max(2000).default(''),
  exclude: z.string().max(64).optional(),
});

export function getApplication(db: Db, id: string, userId: string): Application {
  const row = db.prepare('SELECT * FROM applications WHERE id = ? AND user_id = ?').get(id, userId) as Row | undefined;
  if (!row) throw new HttpError(404, 'not_found', 'This application does not exist.');
  return toApplication(row);
}

function ownCv(db: Db, cvId: string | null | undefined, userId: string) {
  if (!cvId) return;
  if (!db.prepare('SELECT 1 FROM cvs WHERE id = ? AND user_id = ?').get(cvId, userId)) {
    throw new HttpError(400, 'validation', 'That CV does not exist.');
  }
}

/** Consecutive days (ending today, or yesterday if nothing yet today) with at least one application sent. */
function streak(days: Set<string>): number {
  let d = days.has(today()) ? today() : addDays(today(), -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function applicationRoutes(app: FastifyInstance, { db, keys }: { db: Db; keys: KeyStore }) {
  app.addHook('preHandler', requireUser(db));

  app.get('/api/applications', async (req) => {
    const rows = db
      .prepare('SELECT * FROM applications WHERE user_id = ? ORDER BY updated_at DESC')
      .all(req.user!.id) as unknown as Row[];
    return { items: rows.map(toApplication) };
  });

  app.post('/api/applications', async (req, reply) => {
    const input = parseBody(applicationInputSchema, req.body);
    const userId = req.user!.id;
    ownCv(db, input.cvId, userId);
    const id = newId();
    const ts = now();
    // Sent now → date it today and plan a follow-up in 7 days.
    const appliedAt = blank(input.appliedAt) ?? (input.status !== 'saved' ? today() : null);
    const firstGap = firstFollowUp(getProfile(db, userId).followUpSequence);
    const followUpAt = blank(input.followUpAt) ?? (input.status === 'applied' && appliedAt && firstGap ? addDays(appliedAt, firstGap) : null);
    db.prepare(
      `INSERT INTO applications (id, user_id, company, role, location, job_url, job_description, language, status, cv_id,
        contact_name, contact_email, notes, applied_at, follow_up_at, analysis_json, salary, offer_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      userId,
      input.company,
      input.role,
      blank(input.location) ?? null,
      blank(input.jobUrl) ?? null,
      blank(input.jobDescription) ?? null,
      input.language ?? null,
      input.status,
      blank(input.cvId) ?? null,
      blank(input.contactName) ?? null,
      blank(input.contactEmail) ?? null,
      blank(input.notes) ?? null,
      appliedAt,
      followUpAt,
      input.analysis ? JSON.stringify(input.analysis) : null,
      blank(input.salary) ?? null,
      input.offer ? JSON.stringify(input.offer) : null,
      ts,
      ts,
    );
    const created = getApplication(db, id, userId);
    // Sent: freeze the exact CV that goes with it.
    if (created.status !== 'saved') snapshotForApplication(db, userId, created, cvForApplication(db, created, userId));
    return reply.status(201).send({ application: created });
  });

  app.get<{ Params: { id: string } }>('/api/applications/:id', async (req) => ({
    application: getApplication(db, req.params.id, req.user!.id),
  }));

  app.patch<{ Params: { id: string } }>('/api/applications/:id', async (req) => {
    const userId = req.user!.id;
    const current = getApplication(db, req.params.id, userId);
    const input = parsePatch(applicationPatchSchema, req.body);
    ownCv(db, input.cvId, userId);

    const sets: string[] = [];
    const values: (string | null)[] = [];
    for (const [field, column] of Object.entries(COLUMNS)) {
      if (!(field in input)) continue;
      const v = (input as Record<string, unknown>)[field];
      sets.push(`${column} = ?`);
      values.push(typeof v === 'string' ? (blank(v) ?? null) : ((v as string | null | undefined) ?? null));
    }
    if ('analysis' in input) {
      sets.push('analysis_json = ?');
      values.push(input.analysis ? JSON.stringify(input.analysis) : null);
    }
    if ('offer' in input) {
      sets.push('offer_json = ?');
      values.push(input.offer ? JSON.stringify(input.offer) : null);
    }
    // Moving to "applied" for the first time: date it and plan a follow-up.
    if (input.status === 'applied' && current.status === 'saved' && !current.appliedAt && !('appliedAt' in input)) {
      const firstGap = firstFollowUp(getProfile(db, userId).followUpSequence);
      sets.push('applied_at = ?', 'follow_up_at = COALESCE(follow_up_at, ?)');
      values.push(today(), firstGap ? addDays(today(), firstGap) : null);
    }
    // An answer arrived: no follow-up needed any more.
    if (input.status && ['interview', 'offer', 'rejected'].includes(input.status) && !('followUpAt' in input)) {
      sets.push('follow_up_at = NULL');
    }
    sets.push('updated_at = ?');
    values.push(now());
    db.prepare(`UPDATE applications SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`).run(...values, current.id, userId);
    const updated = getApplication(db, current.id, userId);
    if (current.status === 'saved' && updated.status !== 'saved') snapshotForApplication(db, userId, updated, cvForApplication(db, updated, userId));
    return { application: updated };
  });

  /** A follow-up was sent: count it and plan the next one from the profile's sequence. */
  app.post<{ Params: { id: string } }>('/api/applications/:id/follow-up-sent', async (req) => {
    const userId = req.user!.id;
    const a = getApplication(db, req.params.id, userId);
    const seq = getProfile(db, userId).followUpSequence;
    const count = a.followUpCount + 1;
    const next = seq[count] ? addDays(today(), seq[count]!) : null;
    db.prepare('UPDATE applications SET follow_up_count = ?, follow_up_at = ?, updated_at = ? WHERE id = ?').run(count, next, now(), a.id);
    return { application: getApplication(db, a.id, userId) };
  });

  /** Same company (and maybe the same job) already in the tracker. */
  app.get('/api/applications/duplicates', async (req) => {
    const q = duplicatesQuery.parse(req.query ?? {});
    const key = companyKey(q.company);
    if (!key && !q.url) return { items: [] };
    const rows = db.prepare('SELECT * FROM applications WHERE user_id = ?').all(req.user!.id) as unknown as Row[];
    const items: DuplicateMatch[] = [];
    for (const r of rows) {
      if (r.id === q.exclude) continue;
      const a = toApplication(r);
      const sameUrl = Boolean(q.url && a.jobUrl && a.jobUrl.replace(/[?#].*$/, '') === q.url.replace(/[?#].*$/, ''));
      const sameCompany = Boolean(key) && companyKey(a.company) === key;
      if (!sameUrl && !sameCompany) continue;
      const sameRole = sameUrl || (q.role ? titleSimilarity(a.role, q.role) >= 0.6 : false);
      items.push({ application: a, kind: sameRole ? 'same_role' : 'same_company' });
    }
    items.sort((x, y) => (x.kind === y.kind ? y.application.updatedAt.localeCompare(x.application.updatedAt) : x.kind === 'same_role' ? -1 : 1));
    return { items: items.slice(0, 5) };
  });

  app.delete<{ Params: { id: string } }>('/api/applications/:id', async (req) => {
    getApplication(db, req.params.id, req.user!.id);
    db.prepare('DELETE FROM applications WHERE id = ?').run(req.params.id);
    return { ok: true };
  });

  /** Spreadsheet export of the tracker. */
  app.get('/api/applications/export.csv', async (req, reply) => {
    const rows = db
      .prepare('SELECT * FROM applications WHERE user_id = ? ORDER BY created_at DESC')
      .all(req.user!.id) as unknown as Row[];
    const header = ['Company', 'Role', 'Location', 'Status', 'Applied', 'Follow-up', 'Contact', 'Contact email', 'Job URL', 'Notes', 'Created'];
    const lines = rows.map((r) =>
      [r.company, r.role, r.location, r.status, r.applied_at, r.follow_up_at, r.contact_name, r.contact_email, r.job_url, r.notes, r.created_at.slice(0, 10)]
        .map(csvCell)
        .join(','),
    );
    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="postulo-applications-${today()}.csv"`)
      .send('﻿' + [header.join(','), ...lines].join('\r\n')); // BOM: Excel opens accents correctly
  });

  /** Everything the Home page shows, computed from the user's real applications. */
  app.get('/api/stats', async (req): Promise<DashboardStats> => {
    const userId = req.user!.id;
    const rows = db
      .prepare('SELECT * FROM applications WHERE user_id = ? ORDER BY updated_at DESC')
      .all(userId) as unknown as Row[];
    const apps = rows.map(toApplication);
    const byStatus = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0])) as Record<ApplicationStatus, number>;
    for (const a of apps) byStatus[a.status]++;
    const sentApps = apps.filter((a) => a.status !== 'saved');
    const answered = apps.filter((a) => ['interview', 'offer', 'rejected'].includes(a.status)).length;
    const sentDays = new Set(sentApps.map((a) => a.appliedAt).filter((d): d is string => Boolean(d)));
    const since = addDays(today(), -13);

    // Activity: applications sent per day over the last 28 days.
    const perDay = new Map<string, number>();
    for (const a of sentApps) if (a.appliedAt) perDay.set(a.appliedAt, (perDay.get(a.appliedAt) ?? 0) + 1);
    const activity = Array.from({ length: 28 }, (_, i) => {
      const date = addDays(today(), i - 27);
      return { date, count: perDay.get(date) ?? 0 };
    });
    const sumDays = (from: number, to: number) => activity.slice(from, to).reduce((n, d) => n + d.count, 0);

    // Time to an answer: applied → last update of an answered application (the status change).
    const waits = apps
      .filter((a) => ['interview', 'offer', 'rejected'].includes(a.status) && a.appliedAt)
      .map((a) => Math.max(0, Math.round((Date.parse(a.updatedAt) - Date.parse(`${a.appliedAt}T00:00:00Z`)) / 86_400_000)))
      .sort((x, y) => x - y);
    const count = (sql: string) => (db.prepare(sql).get(userId) as { n: number }).n;
    const profile = getProfile(db, userId);

    return {
      total: apps.length,
      byStatus,
      sent: sentApps.length,
      answered,
      sentLast14Days: sentApps.filter((a) => a.appliedAt && a.appliedAt >= since).length,
      sentToday: sentApps.filter((a) => a.appliedAt === today()).length,
      dailyGoal: profile.dailyGoal,
      streakDays: streak(sentDays),
      responseRate: sentApps.length ? Math.round((answered / sentApps.length) * 100) : null,
      followUpsDue: apps
        .filter((a) => a.status === 'applied' && a.followUpAt && a.followUpAt <= addDays(today(), 2))
        .sort((a, b) => (a.followUpAt ?? '').localeCompare(b.followUpAt ?? '')),
      recent: apps.slice(0, 6),
      activity,
      sentThisWeek: sumDays(21, 28),
      sentLastWeek: sumDays(14, 21),
      staleSaved: apps.filter((a) => a.status === 'saved' && a.createdAt.slice(0, 10) <= addDays(today(), -3)).slice(0, 5),
      interviews: apps.filter((a) => a.status === 'interview').slice(0, 5),
      toClose: apps
        .filter(
          (a) =>
            a.status === 'applied' &&
            a.appliedAt &&
            a.appliedAt <= addDays(today(), -profile.closeAfterDays) &&
            a.followUpCount >= profile.followUpSequence.length &&
            (!a.followUpAt || a.followUpAt <= today()),
        )
        .slice(0, 5),
      medianDaysToAnswer: waits.length ? waits[Math.floor(waits.length / 2)]! : null,
      cvCount: count('SELECT COUNT(*) AS n FROM cvs WHERE user_id = ?'),
      emailCount: count('SELECT COUNT(*) AS n FROM emails WHERE user_id = ?'),
      researchCount: count('SELECT COUNT(*) AS n FROM research WHERE user_id = ?'),
    };
  });

  /* ------------------------------------------------------------------ CV ↔ job match */
  const cvFor = (a: Application, userId: string) => cvForApplication(db, a, userId);

  const matchOf = (a: Application, userId: string): MatchScore | null => {
    if (!a.analysis && !a.jobDescription) return null;
    const cv = cvFor(a, userId);
    if (!cv) return null;
    const ats = atsMatch(latexToText(cv.source), a.analysis, a.jobDescription ?? '');
    if (!ats.keywords.length) return null;
    return {
      applicationId: a.id,
      cvId: cv.id,
      cvTitle: cv.title,
      score: ats.score,
      found: ats.keywords.filter((k) => k.found).length,
      total: ats.keywords.length,
      keywords: ats.keywords,
    };
  };

  /** Match score of every application that has a job description (for the tracker). */
  app.get('/api/applications/match-scores', async (req) => {
    const userId = req.user!.id;
    const rows = db.prepare('SELECT * FROM applications WHERE user_id = ?').all(userId) as unknown as Row[];
    const items = rows
      .map((r) => matchOf(toApplication(r), userId))
      .filter((m): m is MatchScore => m !== null)
      .map(({ keywords: _k, ...m }) => m);
    return { items };
  });

  /** How well the application's CV matches its job: score + found / missing keywords. */
  app.get<{ Params: { id: string } }>('/api/applications/:id/match', async (req) => {
    const userId = req.user!.id;
    return { match: matchOf(getApplication(db, req.params.id, userId), userId) };
  });

  /** Likely questions, STAR stories from the CV, questions to ask (AI). */
  app.post<{ Params: { id: string } }>('/api/applications/:id/interview-prep', async (req) => {
    const userId = req.user!.id;
    const a = getApplication(db, req.params.id, userId);
    const { language } = parseBody(interviewPrepSchema, req.body ?? {});
    const cv = cvFor(a, userId);
    const { result } = await callAi<{ result: InterviewPrep; keyEvents: KeyEvent[] }>(
      '/v1/interview/prep',
      {
        keys: keys.keysFor(userId),
        company: a.company,
        role: a.role,
        jobDescription: a.jobDescription,
        cvLatex: cv?.source ?? null,
        notes: a.notes,
        language,
      },
      { onKeyEvents: (ev) => keys.applyEvents(userId, ev, 'interview_prep') },
    );
    cacheSet(db, userId, `prep:${a.id}`, result);
    return { result };
  });

  /** The last interview prep made for this application (kept 180 days), or null. */
  app.get<{ Params: { id: string } }>('/api/applications/:id/interview-prep', async (req) => {
    const a = getApplication(db, req.params.id, req.user!.id);
    return { result: cacheGet<InterviewPrep>(db, req.user!.id, `prep:${a.id}`, 180) };
  });

  /** Mock interview: feedback on the last answer and the next question (AI). */
  app.post<{ Params: { id: string } }>('/api/applications/:id/mock-interview', async (req) => {
    const userId = req.user!.id;
    const a = getApplication(db, req.params.id, userId);
    const input = parseBody(mockInterviewSchema, req.body ?? {});
    const cv = cvFor(a, userId);
    const { result } = await callAi<{ result: MockTurn; keyEvents: KeyEvent[] }>(
      '/v1/interview/mock',
      {
        keys: keys.keysFor(userId),
        company: a.company,
        role: a.role,
        jobDescription: a.jobDescription,
        cvLatex: cv?.source ?? null,
        profile: profileForPrompt(listItems(db, userId)) || null,
        history: input.history,
        finish: input.finish,
        language: input.language,
      },
      { onKeyEvents: keys.track(userId, 'mock_interview') },
    );
    return { result };
  });

  /* ------------------------------------------------------------------ gap report */
  app.get<{ Params: { id: string } }>('/api/applications/:id/gaps', async (req) => {
    const userId = req.user!.id;
    const a = getApplication(db, req.params.id, userId);
    if (!a.analysis && !a.jobDescription) return { report: null };
    return { report: gapReport(db, userId, a, cvFor(a, userId)) };
  });

  app.post('/api/gaps/decision', async (req) => {
    const { term, decision } = parseBody(gapDecisionSchema, req.body);
    decideGap(db, req.user!.id, term, decision);
    return { ok: true };
  });

  /* ------------------------------------------------------------------ insights */
  app.get('/api/insights', async (req) => {
    const userId = req.user!.id;
    const rows = db.prepare('SELECT * FROM applications WHERE user_id = ?').all(userId) as unknown as Row[];
    return computeInsights(db, userId, rows.map(toApplication), (a) => cvFor(a, userId)?.source ?? null);
  });
}
