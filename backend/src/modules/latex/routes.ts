import type { FastifyInstance } from 'fastify';
import { compileSchema, synctexSchema } from '../../contracts';
import type { Db } from '../../db';
import { newId } from '../../lib/crypto';
import { HttpError, parseBody } from '../../lib/errors';
import { requireUser } from '../auth/sessions';
import { compileLatex, findEngine } from './engine';
import { lineAt, type SyncIndex } from './synctex';

/**
 * The position map (SyncTeX) of recent compiles, kept in memory so a click in the PDF can be
 * turned into a line. Small and short-lived: the newest 300 compiles, 2 hours each.
 */
const syncCache = new Map<string, { userId: string; index: SyncIndex; at: number }>();
const MAX_ENTRIES = 300;
const TTL_MS = 2 * 3_600_000;

function remember(userId: string, index: SyncIndex): string {
  const id = newId();
  syncCache.set(id, { userId, index, at: Date.now() });
  while (syncCache.size > MAX_ENTRIES) syncCache.delete(syncCache.keys().next().value!);
  return id;
}

export async function latexRoutes(app: FastifyInstance, { db }: { db: Db }) {
  app.addHook('preHandler', requireUser(db));

  /** Which engine is available; the editor shows setup help when there is none. */
  app.get('/api/latex/status', async () => ({ engine: findEngine()?.kind ?? null }));

  /** LaTeX → PDF. Compiles the source sent (the editor's current text, saved or not). */
  app.post('/api/latex/compile', async (req, reply) => {
    const { source, cvId } = parseBody(compileSchema, req.body);
    // The CV's own files (its photo), only if this user owns the CV.
    const files = cvId
      ? (db
          .prepare('SELECT a.name, a.data FROM cv_assets a JOIN cvs c ON c.id = a.cv_id WHERE a.cv_id = ? AND c.user_id = ?')
          .all(cvId, req.user!.id) as unknown as { name: string; data: Uint8Array }[])
      : [];
    const result = await compileLatex(source, files);
    if (result.ok) {
      const compileId = result.sync ? remember(req.user!.id, result.sync) : '';
      return reply
        .header('Content-Type', 'application/pdf')
        .header('X-Compile-Ms', String(result.ms))
        .header('X-Compile-Id', compileId)
        .header('X-Latex-Engine', result.engine)
        // Font fixes made before compiling (see fonts.ts); URI-encoded JSON so the header stays ASCII.
        .header('X-Latex-Fixes', encodeURIComponent(JSON.stringify(result.fixes)))
        .send(result.pdf);
    }
    if (result.reason === 'no_engine') {
      throw new HttpError(
        503,
        'latex_engine_missing',
        'No LaTeX engine is installed on the server. Run `npm run setup:latex` in backend/, then restart it.',
      );
    }
    if (result.reason === 'timeout') {
      throw new HttpError(504, 'latex_timeout', 'Compiling took too long. The first compile downloads packages; try again.', {
        log: result.log,
      });
    }
    throw new HttpError(422, 'latex_error', result.problems[0]?.message ?? 'LaTeX error', {
      problems: result.problems,
      log: result.log,
    });
  });

  /** A click in the PDF (page + position) → the line of main.tex that produced it. */
  app.post('/api/latex/synctex', async (req) => {
    const { compileId, page, x, y } = parseBody(synctexSchema, req.body);
    const entry = syncCache.get(compileId);
    if (!entry || entry.userId !== req.user!.id || Date.now() - entry.at > TTL_MS) {
      throw new HttpError(404, 'not_found', 'Compile again to enable click-to-code.');
    }
    return { line: lineAt(entry.index, page, x, y) };
  });
}
