import { createHash } from 'node:crypto';
import { now, type Db } from '../db';

/**
 * Per-user cache of AI answers, so the same question (same job description, same company) does not
 * spend the user's free-tier quota twice. Entries expire after `maxAgeDays`.
 */
export const cacheKey = (kind: string, ...parts: unknown[]) =>
  `${kind}:${createHash('sha256').update(JSON.stringify(parts)).digest('base64url').slice(0, 32)}`;

export function cacheGet<T>(db: Db, userId: string, key: string, maxAgeDays: number): T | null {
  const row = db.prepare('SELECT value_json, created_at FROM ai_cache WHERE user_id = ? AND key = ?').get(userId, key) as
    | { value_json: string; created_at: string }
    | undefined;
  if (!row) return null;
  if (Date.now() - Date.parse(row.created_at) > maxAgeDays * 86_400_000) {
    db.prepare('DELETE FROM ai_cache WHERE user_id = ? AND key = ?').run(userId, key);
    return null;
  }
  return JSON.parse(row.value_json) as T;
}

export function cacheSet(db: Db, userId: string, key: string, value: unknown) {
  db.prepare(
    `INSERT INTO ai_cache (user_id, key, value_json, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (user_id, key) DO UPDATE SET value_json = excluded.value_json, created_at = excluded.created_at`,
  ).run(userId, key, JSON.stringify(value), now());
}
