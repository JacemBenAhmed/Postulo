import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  CV_LANGUAGE_NAMES,
  createCvSchema,
  cvCheckSchema,
  cvConvertSchema,
  cvEditSchema,
  cvReviewSchema,
  templateOptionsSchema,
  updateCvSchema,
  type AiProviderId,
  type Cv,
  type CvKind,
  type CvEditResult,
  type CvReview,
  type CvSummary,
} from '../../contracts';
import { now, type Db } from '../../db';
import { callAi, type KeyEvent } from '../../lib/ai-client';
import { newId } from '../../lib/crypto';
import { HttpError, parseBody } from '../../lib/errors';
import { getApplication } from '../applications/routes';
import { requireUser } from '../auth/sessions';
import { COUNTRIES, country, rulesForPrompt } from '../countries/data';
import type { KeyStore } from '../keys/store';
import { compileLatex } from '../latex/engine';
import { listItems, profileForPrompt } from '../profile/items';
import { checkCv } from './check';
import { SECTION_TITLES } from './templates/content';
import { catalog, presetOptions, renderTemplate } from './templates';
import { isPostuloCv, restyle } from './templates/restyle';

interface Row {
  id: string;
  title: string;
  source: string;
  kind: CvKind;
  created_at: string;
  updated_at: string;
}

const toCv = (r: Row): Cv => ({
  id: r.id,
  title: r.title,
  source: r.source,
  kind: r.kind,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

/** Compiled previews of template options, kept in memory (they never change for the same options). */
const previews = new Map<string, Buffer>();
const MAX_PREVIEWS = 150;

const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': 'photo.jpg', 'image/png': 'photo.png' };
const photoSchema = z.object({ dataUrl: z.string().max(4_000_000) });

export async function cvRoutes(app: FastifyInstance, { db, keys }: { db: Db; keys: KeyStore }) {
  app.addHook('preHandler', requireUser(db));

  const own = (id: string, userId: string) => {
    const row = db.prepare('SELECT * FROM cvs WHERE id = ? AND user_id = ?').get(id, userId) as Row | undefined;
    if (!row) throw new HttpError(404, 'not_found', 'This CV does not exist.');
    return row;
  };

  /* ---------------------------------------------------------------- countries & templates */
  app.get('/api/countries', async () => ({ items: COUNTRIES }));

  app.get('/api/templates', async () => catalog());

  /** LaTeX for template options (the designer shows it, "Use" creates a CV from it). */
  app.post('/api/templates/render', async (req) => {
    const options = parseBody(templateOptionsSchema, req.body);
    return { source: renderTemplate(options).source };
  });

  /** A real PDF of the template with placeholder content. Cached per options. */
  app.post('/api/templates/preview', async (req, reply) => {
    const options = parseBody(templateOptionsSchema, req.body);
    const key = createHash('sha1').update(JSON.stringify(options)).digest('hex');
    let pdf = previews.get(key);
    if (!pdf) {
      const result = await compileLatex(renderTemplate(options).source);
      if (!result.ok) {
        throw new HttpError(result.reason === 'no_engine' ? 503 : 422, result.reason === 'no_engine' ? 'latex_engine_missing' : 'latex_error', 'Could not build the preview.', {
          problems: result.reason === 'no_engine' ? [] : result.problems,
        });
      }
      pdf = result.pdf;
      previews.set(key, pdf);
      while (previews.size > MAX_PREVIEWS) previews.delete(previews.keys().next().value!);
    }
    return reply.header('Content-Type', 'application/pdf').header('Cache-Control', 'private, max-age=86400').send(pdf);
  });

  /* ---------------------------------------------------------------- CRUD */
  app.get('/api/cvs', async (req) => {
    const rows = db
      .prepare('SELECT id, title, kind, created_at, updated_at FROM cvs WHERE user_id = ? ORDER BY updated_at DESC')
      .all(req.user!.id) as unknown as Omit<Row, 'source'>[];
    const items: CvSummary[] = rows.map((r) => ({ id: r.id, title: r.title, kind: r.kind, createdAt: r.created_at, updatedAt: r.updated_at }));
    return { items };
  });

  app.post('/api/cvs', async (req, reply) => {
    const input = parseBody(createCvSchema, req.body);
    const id = newId();
    const ts = now();
    const source = input.source?.trim() ? input.source : renderTemplate(input.template ?? presetOptions(input.templateId)).source;
    db.prepare('INSERT INTO cvs (id, user_id, title, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      id,
      req.user!.id,
      input.title,
      source,
      ts,
      ts,
    );
    return reply.status(201).send({ cv: toCv(own(id, req.user!.id)) });
  });

  app.get<{ Params: { id: string } }>('/api/cvs/:id', async (req) => ({ cv: toCv(own(req.params.id, req.user!.id)) }));

  /** Autosave target: title and/or source. */
  app.patch<{ Params: { id: string } }>('/api/cvs/:id', async (req) => {
    const row = own(req.params.id, req.user!.id);
    const input = parseBody(updateCvSchema, req.body);
    const ts = now();
    db.prepare('UPDATE cvs SET title = ?, source = ?, updated_at = ? WHERE id = ?').run(
      input.title ?? row.title,
      input.source ?? row.source,
      ts,
      row.id,
    );
    return { cv: { id: row.id, title: input.title ?? row.title, updatedAt: ts } };
  });

  app.delete<{ Params: { id: string } }>('/api/cvs/:id', async (req) => {
    own(req.params.id, req.user!.id);
    db.prepare('DELETE FROM cvs WHERE id = ?').run(req.params.id);
    return { ok: true };
  });

  /* ---------------------------------------------------------------- photo */
  app.get<{ Params: { id: string } }>('/api/cvs/:id/photo', async (req, reply) => {
    own(req.params.id, req.user!.id);
    const row = db.prepare("SELECT mime, data FROM cv_assets WHERE cv_id = ? AND name LIKE 'photo.%'").get(req.params.id) as
      | { mime: string; data: Uint8Array }
      | undefined;
    if (!row) throw new HttpError(404, 'not_found', 'No photo for this CV.');
    return reply.header('Content-Type', row.mime).header('Cache-Control', 'no-store').send(Buffer.from(row.data));
  });

  /** Upload as a data URL (JPEG or PNG, up to ~3 MB). Saved as photo.jpg / photo.png next to main.tex. */
  app.put<{ Params: { id: string } }>('/api/cvs/:id/photo', { bodyLimit: 4_500_000 }, async (req) => {
    own(req.params.id, req.user!.id);
    const { dataUrl } = parseBody(photoSchema, req.body);
    const m = /^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!m) throw new HttpError(400, 'validation', 'Use a JPEG or PNG image.');
    const data = Buffer.from(m[2]!, 'base64');
    if (data.length > 3_000_000) throw new HttpError(400, 'validation', 'The photo must be under 3 MB.');
    db.prepare("DELETE FROM cv_assets WHERE cv_id = ? AND name LIKE 'photo.%'").run(req.params.id);
    db.prepare('INSERT INTO cv_assets (cv_id, name, mime, data, updated_at) VALUES (?, ?, ?, ?, ?)').run(req.params.id, PHOTO_TYPES[m[1]!]!, m[1]!, data, now());
    return { ok: true };
  });

  app.delete<{ Params: { id: string } }>('/api/cvs/:id/photo', async (req) => {
    own(req.params.id, req.user!.id);
    db.prepare("DELETE FROM cv_assets WHERE cv_id = ? AND name LIKE 'photo.%'").run(req.params.id);
    return { ok: true };
  });

  /* ---------------------------------------------------------------- checks */
  /** Country rules + ATS hygiene + job keywords. Deterministic and instant (no AI). */
  app.post('/api/cvs/check', async (req) => {
    const input = parseBody(cvCheckSchema, req.body);
    const application = input.applicationId ? getApplication(db, input.applicationId, req.user!.id) : null;
    return {
      result: checkCv({
        source: input.source,
        country: country(input.country),
        pages: input.pages,
        analysis: application?.analysis ?? null,
        jobDescription: input.jobDescription || application?.jobDescription || null,
      }),
    };
  });

  /** A recruiter's read of the CV (AI), for a country and optionally a job. */
  app.post('/api/cvs/review', async (req) => {
    const input = parseBody(cvReviewSchema, req.body);
    const userId = req.user!.id;
    const { result } = await callAi<{ result: CvReview; keyEvents: KeyEvent[] }>(
      '/v1/cv/review',
      {
        keys: keys.keysFor(userId),
        latex: input.source,
        countryRules: rulesForPrompt(country(input.country)),
        jobDescription: input.jobDescription || null,
        language: input.language,
      },
      { onKeyEvents: (ev) => keys.applyEvents(userId, ev, 'cv_review') },
    );
    return { result };
  });

  /* ---------------------------------------------------------------- AI edit & convert */
  /** Ask the AI to edit the LaTeX (free instruction, or tailor to a job description). Nothing is saved:
   *  the editor shows a diff and the user accepts or rejects it. */
  app.post('/api/cvs/ai-edit', async (req) => {
    const input = parseBody(cvEditSchema, req.body);
    if (!input.instruction && !input.jobDescription) {
      throw new HttpError(400, 'validation', 'Tell the AI what to change, or paste a job description.');
    }
    const userId = req.user!.id;
    const profile = input.useProfile ? profileForPrompt(listItems(db, userId)) : '';
    const { result } = await callAi<{ result: CvEditResult; keyEvents: KeyEvent[] }>(
      '/v1/cv/edit',
      {
        keys: keys.keysFor(userId),
        latex: input.source,
        instruction: input.instruction || null,
        jobDescription: input.jobDescription || null,
        profile: profile || null,
        history: input.history ?? [],
      },
      { onKeyEvents: (ev) => keys.applyEvents(userId, ev, 'cv_edit') },
    );
    return { result };
  });

  /** Instant switch (no AI) for CVs already written with Postulo's macros: same text, new template. */
  app.post('/api/cvs/restyle', async (req) => {
    const input = parseBody(cvConvertSchema, req.body);
    if (!isPostuloCv(input.source)) {
      throw new HttpError(400, 'validation', 'This CV is not in a Postulo template yet: move it once with AI, then switching is instant.');
    }
    try {
      const { latex, changes } = restyle(input.source, input.options);
      const out: CvEditResult = { latex, changes, unchanged: latex.trim() === input.source.trim(), provider: 'gemini', model: 'instant' };
      return { result: out };
    } catch {
      throw new HttpError(400, 'validation', 'Could not read this CV\'s structure: use the AI move instead.');
    }
  });

  /** Move the CV into another template / country / language. The AI writes the body only; the
   *  template's own preamble goes in front, so the result uses tested LaTeX. Reviewed as a diff. */
  app.post('/api/cvs/convert', async (req) => {
    const input = parseBody(cvConvertSchema, req.body);
    const userId = req.user!.id;
    const target = renderTemplate(input.options);
    const c = country(input.options.country);
    const titles = { ...SECTION_TITLES[input.options.language], ...(input.options.language === c.languages[0] ? c.sectionTitles : {}) };
    const { result } = await callAi<{ result: { body: string; changes: string[]; provider: AiProviderId; model: string }; keyEvents: KeyEvent[] }>(
      '/v1/cv/convert',
      {
        keys: keys.keysFor(userId),
        latex: input.source,
        templateBody: target.body,
        countryRules: rulesForPrompt(c),
        sectionTitles: titles,
        languageName: CV_LANGUAGE_NAMES[input.options.language].en,
        translate: input.translate,
        photo: input.options.photo,
        instruction: input.instruction || null,
      },
      { onKeyEvents: (ev) => keys.applyEvents(userId, ev, 'cv_convert') },
    );
    const latex = `${target.preamble}\\begin{document}\n\n${result.body.trim()}\n\n\\end{document}\n`;
    const out: CvEditResult = { latex, changes: result.changes, unchanged: false, provider: result.provider, model: result.model };
    return { result: out };
  });
}
