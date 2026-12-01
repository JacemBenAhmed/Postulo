import type { FastifyInstance } from 'fastify';
import { profileSchema, type Profile } from '../../contracts';
import { now, type Db } from '../../db';
import { parseBody } from '../../lib/errors';
import { requireUser } from '../auth/sessions';

const DEFAULTS: Profile = profileSchema.parse({});

/** The user's profile, with defaults for anything never set. */
export function getProfile(db: Db, userId: string): Profile {
  const row = db.prepare('SELECT data_json FROM profiles WHERE user_id = ?').get(userId) as { data_json: string } | undefined;
  if (!row) return DEFAULTS;
  const parsed = profileSchema.safeParse(JSON.parse(row.data_json));
  return parsed.success ? parsed.data : DEFAULTS;
}

export async function profileRoutes(app: FastifyInstance, { db }: { db: Db }) {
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
}
