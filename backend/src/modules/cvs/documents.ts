import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import {
  CV_LANGUAGE_NAMES,
  coverLetterSchema,
  createSnapshotSchema,
  cvImportSchema,
  docxTextSchema,
  profileItemSchema,
  templateOptionsSchema,
  type AiProviderId,
  type Application,
  type Cv,
  type CvLanguage,
  type CvShare,
  type CvSnapshot,
  type ProfileItemInput,
  type TemplateOptions,
} from '../../contracts';
import { now, type Db } from '../../db';
import { callAi, type KeyEvent } from '../../lib/ai-client';
import { newId, newToken } from '../../lib/crypto';
import { docxToText } from '../../lib/docx';
import { HttpError, parseBody } from '../../lib/errors';
import { getApplication } from '../applications/routes';
import { requireUser } from '../auth/sessions';
import { country, rulesForPrompt } from '../countries/data';
import type { KeyStore } from '../keys/store';
import { compileLatex } from '../latex/engine';
import { insertItem, listItems, profileForPrompt } from '../profile/items';
import { getProfile } from '../profile/routes';
import { latexToText } from './check';
import { SECTION_TITLES } from './templates/content';
import { readTemplateOptions, renderTemplate } from './templates';
import { isPostuloCv, parseBody as parseCvBody } from './templates/restyle';

/* ------------------------------------------------------------------ compiling with the CV's files */
type Asset = { name: string; data: Uint8Array };
const assetsOf = (db: Db, cvId: string | null) =>
  cvId ? (db.prepare('SELECT name, data FROM cv_assets WHERE cv_id = ?').all(cvId) as unknown as Asset[]) : [];

/** Recent PDFs by source hash (shared links are opened again and again). */
const pdfCache = new Map<string, Buffer>();

export async function compileToPdf(db: Db, source: string, cvId: string | null): Promise<Buffer> {
  const key = createHash('sha1').update(source).update(cvId ?? '').digest('hex');
  const hit = pdfCache.get(key);
  if (hit) return hit;
  const result = await compileLatex(source, assetsOf(db, cvId));
  if (!result.ok) {
    throw new HttpError(result.reason === 'no_engine' ? 503 : 422, result.reason === 'no_engine' ? 'latex_engine_missing' : 'latex_error', 'This document does not compile.');
  }
  pdfCache.set(key, result.pdf);
  while (pdfCache.size > 40) pdfCache.delete(pdfCache.keys().next().value!);
  return result.pdf;
}

/* ------------------------------------------------------------------ snapshots */
interface SnapshotRow {
  id: string;
  cv_id: string | null;
  application_id: string | null;
  title: string;
  note: string | null;
  has_pdf: number;
  created_at: string;
}
const SNAPSHOT_COLS = 'id, cv_id, application_id, title, note, pdf IS NOT NULL AS has_pdf, created_at';
const toSnapshot = (r: SnapshotRow): CvSnapshot => ({
  id: r.id,
  cvId: r.cv_id,
  applicationId: r.application_id,
  title: r.title,
  note: r.note,
  hasPdf: Boolean(r.has_pdf),
  createdAt: r.created_at,
});

/** Compile snapshot PDFs right away (off in tests: the PDF is then compiled when first opened). */
let compileSnapshotsInBackground = true;
export const setSnapshotBackgroundCompile = (on: boolean) => {
  compileSnapshotsInBackground = on;
};

/** Freezes a copy of the CV. The PDF is compiled in the background (best effort) so it can be opened later. */
export function createSnapshot(
  db: Db,
  userId: string,
  s: { cvId: string; title: string; source: string; applicationId?: string | null; note?: string | null },
): CvSnapshot {
  const id = newId();
  db.prepare('INSERT INTO cv_snapshots (id, user_id, cv_id, application_id, title, source, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
    id,
    userId,
    s.cvId,
    s.applicationId ?? null,
    s.title,
    s.source,
    s.note ?? null,
    now(),
  );
  if (compileSnapshotsInBackground) {
    void compileLatex(s.source, assetsOf(db, s.cvId))
      .then((r) => {
        if (r.ok) db.prepare('UPDATE cv_snapshots SET pdf = ? WHERE id = ?').run(r.pdf, id);
      })
      .catch(() => {});
  }
  return toSnapshot(db.prepare(`SELECT ${SNAPSHOT_COLS} FROM cv_snapshots WHERE id = ?`).get(id) as unknown as SnapshotRow);
}

/** Snapshot of the CV an application uses, when it is sent. Skipped if an identical one exists. */
export function snapshotForApplication(db: Db, userId: string, a: Application, cv: { id: string; title: string; source: string } | undefined) {
  if (!cv) return null;
  const last = db.prepare('SELECT source FROM cv_snapshots WHERE application_id = ? ORDER BY created_at DESC LIMIT 1').get(a.id) as
    | { source: string }
    | undefined;
  if (last?.source === cv.source) return null;
  return createSnapshot(db, userId, { cvId: cv.id, title: cv.title, source: cv.source, applicationId: a.id, note: `Sent to ${a.company}` });
}

/* ------------------------------------------------------------------ LaTeX helpers */
const escapeTex = (s: string) =>
  s
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');

const DATE_LOCALES: Record<CvLanguage, string> = { en: 'en-GB', fr: 'fr-FR', de: 'de-DE', es: 'es-ES', it: 'it-IT', pt: 'pt-PT', nl: 'nl-NL' };
const SUBJECT: Record<CvLanguage, string> = { en: 'Subject', fr: 'Objet', de: 'Betreff', es: 'Asunto', it: 'Oggetto', pt: 'Assunto', nl: 'Betreft' };

interface LetterText {
  subject: string;
  salutation: string;
  paragraphs: string[];
  closing: string;
  provider: AiProviderId;
  model: string;
}

/** A cover letter in the same layout, font and colour as the CV (Postulo template), with its header. */
export function renderLetter(opts: {
  options: TemplateOptions;
  header: { name: string; title: string; contacts: string } | null;
  fallbackName: string;
  company: string;
  place: string | null;
  recipient: string | null;
  letter: Omit<LetterText, 'provider' | 'model'>;
}): string {
  // The sidebar layout's header has no contact line: use "modern" for the letter.
  const options = { ...opts.options, layout: opts.options.layout === 'sidebar' ? 'modern' : opts.options.layout, photo: false } as TemplateOptions;
  const { preamble } = renderTemplate(options);
  const lang = options.language;
  const date = new Intl.DateTimeFormat(DATE_LOCALES[lang], { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  const header = opts.header
    ? `\\cvheader{${opts.header.name}}{${opts.header.title}}{${opts.header.contacts}}{}`
    : `\\cvheader{${escapeTex(opts.fallbackName)}}{}{}{}`;
  const recipient = [opts.recipient, opts.company].filter(Boolean).map((x) => escapeTex(x!)).join('\\\\\n');
  const body = [
    header,
    '\\vspace{20pt}',
    `\\noindent ${recipient}\\par`,
    '\\vspace{10pt}',
    `\\hfill ${opts.place ? `${escapeTex(opts.place)}, ` : ''}${escapeTex(date)}\\par`,
    '\\vspace{14pt}',
    `\\noindent\\textbf{${SUBJECT[lang]}: ${escapeTex(opts.letter.subject)}}\\par`,
    '\\vspace{12pt}',
    `\\noindent ${escapeTex(opts.letter.salutation)}\\par`,
    '\\vspace{6pt}',
    ...opts.letter.paragraphs.map((p) => `${escapeTex(p)}\\par\\vspace{6pt}`),
    `${escapeTex(opts.letter.closing)}\\par`,
    '\\vspace{22pt}',
    `\\noindent ${opts.header ? opts.header.name : escapeTex(opts.fallbackName)}`,
  ].join('\n');
  return `${preamble.replace(/^% Postulo template: .*$/m, '% Postulo cover letter')}\\begin{document}\n\\setlength{\\parindent}{0pt}\n\n${body}\n\n\\end{document}\n`;
}

/* ------------------------------------------------------------------ routes (logged in) */
export async function documentRoutes(app: FastifyInstance, { db, keys }: { db: Db; keys: KeyStore }) {
  app.addHook('preHandler', requireUser(db));

  const ownCv = (id: string, userId: string) => {
    const row = db.prepare('SELECT id, title, source, kind FROM cvs WHERE id = ? AND user_id = ?').get(id, userId) as
      | { id: string; title: string; source: string; kind: string }
      | undefined;
    if (!row) throw new HttpError(404, 'not_found', 'This CV does not exist.');
    return row;
  };
  const ownSnapshot = (id: string, userId: string) => {
    const row = db.prepare('SELECT * FROM cv_snapshots WHERE id = ? AND user_id = ?').get(id, userId) as
      | (SnapshotRow & { source: string; pdf: Uint8Array | null; cv_id: string | null })
      | undefined;
    if (!row) throw new HttpError(404, 'not_found', 'This version does not exist.');
    return row;
  };

  /* ---------------------------------------------------------------- snapshots */
  app.get<{ Params: { id: string } }>('/api/cvs/:id/snapshots', async (req) => {
    ownCv(req.params.id, req.user!.id);
    const rows = db.prepare(`SELECT ${SNAPSHOT_COLS} FROM cv_snapshots WHERE cv_id = ? ORDER BY created_at DESC LIMIT 100`).all(req.params.id) as unknown as SnapshotRow[];
    return { items: rows.map(toSnapshot) };
  });

  app.post<{ Params: { id: string } }>('/api/cvs/:id/snapshots', async (req, reply) => {
    const cv = ownCv(req.params.id, req.user!.id);
    const input = parseBody(createSnapshotSchema, req.body ?? {});
    if (input.applicationId) getApplication(db, input.applicationId, req.user!.id);
    const snapshot = createSnapshot(db, req.user!.id, { cvId: cv.id, title: cv.title, source: cv.source, applicationId: input.applicationId, note: input.note });
    return reply.status(201).send({ snapshot });
  });

  app.get<{ Params: { id: string } }>('/api/applications/:id/snapshots', async (req) => {
    getApplication(db, req.params.id, req.user!.id);
    const rows = db.prepare(`SELECT ${SNAPSHOT_COLS} FROM cv_snapshots WHERE application_id = ? ORDER BY created_at DESC`).all(req.params.id) as unknown as SnapshotRow[];
    return { items: rows.map(toSnapshot) };
  });

  app.get<{ Params: { id: string } }>('/api/snapshots/:id', async (req) => {
    const s = ownSnapshot(req.params.id, req.user!.id);
    return { snapshot: { ...toSnapshot({ ...s, has_pdf: s.pdf ? 1 : 0 }), source: s.source } };
  });

  app.get<{ Params: { id: string } }>('/api/snapshots/:id/pdf', async (req, reply) => {
    const s = ownSnapshot(req.params.id, req.user!.id);
    let pdf = s.pdf ? Buffer.from(s.pdf) : null;
    if (!pdf) {
      pdf = await compileToPdf(db, s.source, s.cv_id);
      db.prepare('UPDATE cv_snapshots SET pdf = ? WHERE id = ?').run(pdf, s.id);
    }
    const name = `${s.title.replace(/[^\w\- ]+/g, '').trim() || 'CV'} (${s.created_at.slice(0, 10)}).pdf`;
    return reply.header('Content-Type', 'application/pdf').header('Content-Disposition', `inline; filename="${name}"`).send(pdf);
  });

  app.delete<{ Params: { id: string } }>('/api/snapshots/:id', async (req) => {
    ownSnapshot(req.params.id, req.user!.id);
    db.prepare('DELETE FROM cv_snapshots WHERE id = ?').run(req.params.id);
    return { ok: true };
  });

  /* ---------------------------------------------------------------- read-only share links */
  const toShare = (r: { token: string; cv_id: string; created_at: string; revoked_at: string | null; views: number; last_viewed_at: string | null }): CvShare => ({
    token: r.token,
    cvId: r.cv_id,
    createdAt: r.created_at,
    revokedAt: r.revoked_at,
    views: r.views,
    lastViewedAt: r.last_viewed_at,
  });

  app.get<{ Params: { id: string } }>('/api/cvs/:id/shares', async (req) => {
    ownCv(req.params.id, req.user!.id);
    const rows = db.prepare('SELECT * FROM cv_shares WHERE cv_id = ? ORDER BY created_at DESC').all(req.params.id) as unknown as Parameters<typeof toShare>[0][];
    return { items: rows.map(toShare) };
  });

  app.post<{ Params: { id: string } }>('/api/cvs/:id/shares', async (req, reply) => {
    ownCv(req.params.id, req.user!.id);
    const token = newToken();
    db.prepare('INSERT INTO cv_shares (token, user_id, cv_id, created_at) VALUES (?, ?, ?, ?)').run(token, req.user!.id, req.params.id, now());
    const row = db.prepare('SELECT * FROM cv_shares WHERE token = ?').get(token) as Parameters<typeof toShare>[0];
    return reply.status(201).send({ share: toShare(row) });
  });

  app.delete<{ Params: { token: string } }>('/api/shares/:token', async (req) => {
    db.prepare('UPDATE cv_shares SET revoked_at = COALESCE(revoked_at, ?) WHERE token = ? AND user_id = ?').run(now(), req.params.token, req.user!.id);
    return { ok: true };
  });

  /* ---------------------------------------------------------------- import a CV file */
  /** Text of a Word file (PDF text is read in the browser with pdf.js). */
  app.post('/api/import/docx', { bodyLimit: 15_000_000 }, async (req) => {
    const { dataUrl } = parseBody(docxTextSchema, req.body);
    const m = /^data:[^;,]*;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!m) throw new HttpError(400, 'validation', 'Choose a .docx file.');
    try {
      return { text: docxToText(Buffer.from(m[1]!, 'base64')) };
    } catch {
      throw new HttpError(400, 'validation', 'Could not read this Word file. Save it as .docx (not .doc) and try again.');
    }
  });

  /** Plain text of a CV → a new CV in a Postulo template (AI), and optionally master-profile entries. */
  app.post('/api/cvs/import', async (req, reply) => {
    const input = parseBody(cvImportSchema, req.body);
    const userId = req.user!.id;
    const target = renderTemplate(input.options);
    const c = country(input.options.country);
    const titles = { ...SECTION_TITLES[input.options.language], ...(input.options.language === c.languages[0] ? c.sectionTitles : {}) };
    const track = keys.track(userId, 'cv_import');
    const [converted, extracted] = await Promise.all([
      callAi<{ result: { body: string; changes: string[] }; keyEvents: KeyEvent[] }>(
        '/v1/cv/convert',
        {
          keys: keys.keysFor(userId),
          latex: input.text,
          sourceIsText: true,
          templateBody: target.body,
          countryRules: rulesForPrompt(c),
          sectionTitles: titles,
          languageName: CV_LANGUAGE_NAMES[input.options.language].en,
          translate: false,
          photo: input.options.photo,
          instruction: null,
        },
        { onKeyEvents: track },
      ),
      input.fillProfile && listItems(db, userId).length === 0
        ? callAi<{ result: { items: ProfileItemInput[] }; keyEvents: KeyEvent[] }>(
            '/v1/profile/extract',
            { keys: keys.keysFor(userId), latex: null, text: input.text },
            { onKeyEvents: track },
          ).catch(() => null) // the CV matters most; the profile can be imported later
        : Promise.resolve(null),
    ]);
    const source = `${target.preamble}\\begin{document}\n\n${converted.result.body.trim()}\n\n\\end{document}\n`;
    const id = newId();
    const ts = now();
    db.prepare('INSERT INTO cvs (id, user_id, title, source, kind, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, userId, input.title, source, 'cv', ts, ts);
    let profileItems = 0;
    for (const raw of extracted?.result.items ?? []) {
      const p = profileItemSchema.safeParse(raw);
      if (p.success) {
        insertItem(db, userId, p.data);
        profileItems++;
      }
    }
    const cv: Cv = { id, title: input.title, source, kind: 'cv', createdAt: ts, updatedAt: ts };
    return reply.status(201).send({ cv, changes: converted.result.changes, profileItems });
  });

  /* ---------------------------------------------------------------- cover letter */
  app.post<{ Params: { id: string } }>('/api/applications/:id/cover-letter', async (req, reply) => {
    const userId = req.user!.id;
    const a = getApplication(db, req.params.id, userId);
    const input = parseBody(coverLetterSchema, req.body ?? {});
    const profile = getProfile(db, userId);
    const cvId = a.cvId || profile.defaultCvId;
    const cv = (
      cvId
        ? db.prepare("SELECT id, source FROM cvs WHERE id = ? AND user_id = ? AND kind = 'cv'").get(cvId, userId)
        : db.prepare("SELECT id, source FROM cvs WHERE user_id = ? AND kind = 'cv' ORDER BY updated_at DESC LIMIT 1").get(userId)
    ) as { id: string; source: string } | undefined;

    const read = cv ? readTemplateOptions(cv.source) : null;
    const language: CvLanguage = input.language ?? (read?.language as CvLanguage | undefined) ?? (a.language === 'en' ? 'en' : profile.defaultLanguage);
    const readOk = templateOptionsSchema.partial().safeParse(read ?? {});
    const options = templateOptionsSchema.parse({ ...(readOk.success ? readOk.data : {}), language, photo: false });
    const parsed = cv && isPostuloCv(cv.source) ? parseCvBody(cv.source.split('\\begin{document}')[1]?.split('\\end{document}')[0] ?? '') : null;

    const { result } = await callAi<{ result: LetterText; keyEvents: KeyEvent[] }>(
      '/v1/letter/generate',
      {
        keys: keys.keysFor(userId),
        company: a.company,
        role: a.role,
        jobDescription: a.jobDescription,
        cvText: cv ? latexToText(cv.source).slice(0, 12_000) : null,
        profile: profileForPrompt(listItems(db, userId)) || null,
        candidateName: req.user!.name,
        recipientName: a.contactName,
        languageName: CV_LANGUAGE_NAMES[language].en,
        countryRules: rulesForPrompt(country(options.country)),
        instructions: input.instructions || null,
      },
      { onKeyEvents: keys.track(userId, 'cover_letter') },
    );

    const source = renderLetter({
      options,
      header: parsed ? { name: parsed.name, title: parsed.title, contacts: parsed.contacts.join('\\cvsep ') } : null,
      fallbackName: req.user!.name,
      company: a.company,
      place: profile.location?.split(',')[0]?.trim() || null,
      recipient: a.contactName,
      letter: result,
    });
    const id = newId();
    const ts = now();
    const title = `Cover letter · ${a.company}`;
    db.prepare('INSERT INTO cvs (id, user_id, title, source, kind, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, userId, title, source, 'letter', ts, ts);
    const letter: Cv = { id, title, source, kind: 'letter', createdAt: ts, updatedAt: ts };
    return reply.status(201).send({ cv: letter, provider: result.provider });
  });
}
