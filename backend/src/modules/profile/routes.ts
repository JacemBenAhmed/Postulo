import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  profileImportSchema,
  profileItemSchema,
  profileItemsBulkSchema,
  profileSchema,
  type AiProviderId,
  type Profile,
  type ProfileItemInput,
} from '../../contracts';
import { now, type Db } from '../../db';
import { callAi, type KeyEvent } from '../../lib/ai-client';
import { HttpError, parseBody, parsePatch } from '../../lib/errors';
import { requireUser } from '../auth/sessions';
import type { KeyStore } from '../keys/store';
import { getItem, insertItem, listItems, updateItem } from './items';

const DEFAULTS: Profile = profileSchema.parse({});

/** The user's profile, with defaults for anything never set. */
export function getProfile(db: Db, userId: string): Profile {
  const row = db.prepare('SELECT data_json FROM profiles WHERE user_id = ?').get(userId) as { data_json: string } | undefined;
  if (!row) return DEFAULTS;
  const parsed = profileSchema.safeParse(JSON.parse(row.data_json));
  return parsed.success ? parsed.data : DEFAULTS;
}

const reorderSchema = z.object({ ids: z.array(z.string().max(64)).max(300) });

export async function profileRoutes(app: FastifyInstance, { db, keys }: { db: Db; keys: KeyStore }) {
  app.addHook('preHandler', requireUser(db));

  app.get('/api/profile', async (req) => ({ profile: getProfile(db, req.user!.id) }));

  app.put('/api/profile', async (req) => {
    const profile = parseBody(profileSchema, req.body);
    db.prepare(
      `INSERT INTO profiles (user_id, data_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`,
    ).run(req.user!.id, JSON.stringify(profile), now());
    return { profile };
  });

  /* ---------------------------------------------------------------- master profile items */
  app.get('/api/profile/items', async (req) => ({ items: listItems(db, req.user!.id) }));

  app.post('/api/profile/items', async (req, reply) => {
    const input = parseBody(profileItemSchema, req.body);
    return reply.status(201).send({ item: insertItem(db, req.user!.id, input) });
  });

  /** Save many at once (after an import was reviewed). */
  app.post('/api/profile/items/bulk', async (req, reply) => {
    const { items, replace } = parseBody(profileItemsBulkSchema, req.body);
    const userId = req.user!.id;
    db.exec('BEGIN');
    try {
      if (replace) db.prepare('DELETE FROM profile_items WHERE user_id = ?').run(userId);
      for (const item of items) insertItem(db, userId, item);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return reply.status(201).send({ items: listItems(db, userId) });
  });

  app.patch<{ Params: { id: string } }>('/api/profile/items/:id', async (req) => {
    const patch = parsePatch(profileItemSchema.partial(), req.body);
    return { item: updateItem(db, req.user!.id, req.params.id, patch) };
  });

  app.delete<{ Params: { id: string } }>('/api/profile/items/:id', async (req) => {
    getItem(db, req.user!.id, req.params.id);
    db.prepare('DELETE FROM profile_items WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    return { ok: true };
  });

  /** New order within a kind: ids in the order to show. */
  app.post('/api/profile/items/reorder', async (req) => {
    const { ids } = parseBody(reorderSchema, req.body);
    const stmt = db.prepare('UPDATE profile_items SET position = ? WHERE id = ? AND user_id = ?');
    ids.forEach((id, i) => stmt.run(i, id, req.user!.id));
    return { items: listItems(db, req.user!.id) };
  });

  /** Read a CV into profile entries with AI. Nothing is saved: the user reviews them first. */
  app.post('/api/profile/import', async (req) => {
    const input = parseBody(profileImportSchema, req.body);
    const userId = req.user!.id;
    const text = input.text ?? '';
    let latex: string | null = null;
    if (input.cvId) {
      const row = db.prepare('SELECT source FROM cvs WHERE id = ? AND user_id = ?').get(input.cvId, userId) as { source: string } | undefined;
      if (!row) throw new HttpError(404, 'not_found', 'This CV does not exist.');
      latex = row.source;
    }
    if (!latex && text.length < 80) throw new HttpError(400, 'validation', 'Choose a CV, or paste at least a few lines of your CV.');
    const { result } = await callAi<{ result: { items: ProfileItemInput[]; provider: AiProviderId; model: string }; keyEvents: KeyEvent[] }>(
      '/v1/profile/extract',
      { keys: keys.keysFor(userId), latex, text: latex ? null : text },
      { onKeyEvents: keys.track(userId, 'profile_import') },
    );
    // Keep only entries that pass validation (the AI can return odd shapes).
    const items = result.items.map((i) => profileItemSchema.safeParse(i)).flatMap((p) => (p.success ? [p.data] : []));
    return { items, provider: result.provider, model: result.model };
  });
}
