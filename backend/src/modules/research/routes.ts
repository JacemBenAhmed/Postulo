import type { FastifyInstance } from 'fastify';
import {
  researchRequestSchema,
  type ResearchResult,
  type ResearchSummary,
} from '../../contracts';
import { now, type Db } from '../../db';
import { callAi, type KeyEvent } from '../../lib/ai-client';
import { newId } from '../../lib/crypto';
import { HttpError, parseBody } from '../../lib/errors';
import { requireUser } from '../auth/sessions';
import type { KeyStore } from '../keys/store';

interface Row {
  id: string;
  company: string;
  role: string | null;
  result_json: string;
  created_at: string;
}

export async function researchRoutes(app: FastifyInstance, { db, keys }: { db: Db; keys: KeyStore }) {
  app.addHook('preHandler', requireUser(db));

  /** Run a new research. Takes 10–60 s: the model searches the web. */
  app.post('/api/research', async (req, reply) => {
    const { force, ...request } = parseBody(researchRequestSchema, req.body);
    // Same company and role researched in the last 7 days: answer from history (no AI quota spent).
    if (!force) {
      const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
      const recent = db
        .prepare(
          `SELECT result_json FROM research WHERE user_id = ? AND created_at >= ? AND COALESCE(role, '') = ?
           ORDER BY created_at DESC LIMIT 20`,
        )
        .all(req.user!.id, since, request.role || '') as unknown as Pick<Row, 'result_json'>[];
      const fold = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const hit = recent
        .map((r) => JSON.parse(r.result_json) as ResearchResult)
        .find((r) => fold(r.request.company) === fold(request.company) || fold(r.company.name) === fold(request.company));
      if (hit) return { result: hit, cached: true };
    }
    // Cancel the AI call if the browser goes away. (The *request's* 'close' fires as soon as the
    // body is read in current Node, so watch the response instead.)
    const ac = new AbortController();
    reply.raw.on('close', () => {
      if (!reply.raw.writableFinished) ac.abort();
    });
    const userId = req.user!.id;
    const { result: out } = await callAi<{ result: Omit<ResearchResult, 'id' | 'request' | 'createdAt'>; keyEvents: KeyEvent[] }>(
      '/v1/research',
      {
        keys: keys.keysFor(userId),
        company: request.company,
        website: request.website || null,
        role: request.role || null,
        location: request.location || null,
      },
      { signal: ac.signal, onKeyEvents: (ev) => keys.applyEvents(userId, ev, 'research') },
    );
    const result: ResearchResult = { id: newId(), request, ...out, createdAt: now() };
    db.prepare('INSERT INTO research (id, user_id, company, role, result_json, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      result.id,
      req.user!.id,
      out.company.name,
      request.role || null,
      JSON.stringify(result),
      result.createdAt,
    );
    return { result };
  });

  app.get('/api/research', async (req) => {
    const rows = db
      .prepare('SELECT * FROM research WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(req.user!.id) as unknown as Row[];
    const items: ResearchSummary[] = rows.map((r) => {
      const res = JSON.parse(r.result_json) as ResearchResult;
      return {
        id: r.id,
        company: r.company,
        role: r.role,
        contacts: res.contacts.length,
        bestConfidence: res.contacts.reduce((m, c) => Math.max(m, c.confidence), 0),
        createdAt: r.created_at,
      };
    });
    return { items };
  });

  app.get<{ Params: { id: string } }>('/api/research/:id', async (req) => {
    const row = db
      .prepare('SELECT result_json FROM research WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user!.id) as Pick<Row, 'result_json'> | undefined;
    if (!row) throw new HttpError(404, 'not_found', 'This research does not exist.');
    return { result: JSON.parse(row.result_json) as ResearchResult };
  });

  app.delete<{ Params: { id: string } }>('/api/research/:id', async (req) => {
    db.prepare('DELETE FROM research WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    return { ok: true };
  });
}
