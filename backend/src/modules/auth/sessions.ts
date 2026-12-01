import type { FastifyReply, FastifyRequest } from 'fastify';
import type { User } from '../../contracts';
import { config } from '../../config';
import { now, type Db } from '../../db';
import { hashToken, newToken } from '../../lib/crypto';
import { HttpError } from '../../lib/errors';

export const SESSION_COOKIE = 'postulo_session';

declare module 'fastify' {
  interface FastifyRequest {
    user: User | null;
  }
}

export interface UserRow {
  id: string;
  name: string;
  email: string;
  created_at: string;
}

export const toUser = (r: UserRow): User => ({
  id: r.id,
  name: r.name,
  email: r.email,
  createdAt: r.created_at,
});

export function startSession(db: Db, reply: FastifyReply, userId: string) {
  const token = newToken();
  const expires = new Date(Date.now() + config.sessionDays * 86_400_000);
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?)',
  ).run(hashToken(token), userId, now(), expires.toISOString(), now());
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict', // the cookie is never sent by other sites: protects against CSRF
    secure: config.isProduction,
    path: '/',
    expires,
  });
}

export function endSession(db: Db, req: FastifyRequest, reply: FastifyReply) {
  const token = req.cookies[SESSION_COOKIE];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  reply.clearCookie(SESSION_COOKIE, { path: '/' });
}

/** Resolves the cookie to a user, or null. Expired sessions are deleted on sight. */
export function userFromRequest(db: Db, req: FastifyRequest): User | null {
  const token = req.cookies[SESSION_COOKIE];
  if (!token) return null;
  const hash = hashToken(token);
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.created_at, s.expires_at, s.last_seen_at
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`,
    )
    .get(hash) as (UserRow & { expires_at: string; last_seen_at: string }) | undefined;
  if (!row) return null;
  if (row.expires_at < now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash);
    return null;
  }
  // Touch at most once an hour to avoid a write per request.
  if (Date.now() - Date.parse(row.last_seen_at) > 3_600_000) {
    db.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?').run(now(), hash);
  }
  return toUser(row);
}

/** preHandler for routes that need a logged-in user. */
export const requireUser = (db: Db) => async (req: FastifyRequest) => {
  req.user = userFromRequest(db, req);
  if (!req.user) throw new HttpError(401, 'unauthorized', 'Please log in.');
};
