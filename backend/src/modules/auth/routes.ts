import type { FastifyInstance } from 'fastify';
import { loginSchema, registerSchema, updateAccountSchema } from '../../contracts';
import { now, type Db } from '../../db';
import { DUMMY_PASSWORD_HASH, hashPassword, newId, verifyPassword } from '../../lib/crypto';
import { HttpError, parseBody } from '../../lib/errors';
import { createFailureLimiter } from '../../lib/rate-limit';
import { endSession, requireUser, startSession, toUser, userFromRequest } from './sessions';

/** 8 failed logins per IP + email per 15 minutes. */
const loginLimiter = createFailureLimiter(8, 15 * 60_000);

export async function authRoutes(app: FastifyInstance, { db }: { db: Db }) {
  app.post('/api/auth/register', async (req, reply) => {
    const input = parseBody(registerSchema, req.body);
    const exists = db.prepare('SELECT 1 FROM users WHERE email = ?').get(input.email);
    if (exists) {
      throw new HttpError(409, 'conflict', 'An account with this email already exists. Log in instead.', {
        fields: { email: 'Already registered' },
      });
    }
    const id = newId();
    const createdAt = now();
    db.prepare('INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)').run(
      id,
      input.name,
      input.email,
      await hashPassword(input.password),
      createdAt,
    );
    startSession(db, reply, id);
    return reply.status(201).send({ user: { id, name: input.name, email: input.email, createdAt } });
  });

  app.post('/api/auth/login', async (req, reply) => {
    const input = parseBody(loginSchema, req.body);
    const limitKey = `${req.ip}|${input.email}`;
    const wait = loginLimiter.blockedFor(limitKey);
    if (wait) {
      throw new HttpError(
        429,
        'too_many_attempts',
        `Too many failed attempts. Try again in ${Math.ceil(wait / 60)} minute${wait > 60 ? 's' : ''}.`,
      );
    }
    const row = db
      .prepare('SELECT id, name, email, created_at, password_hash FROM users WHERE email = ?')
      .get(input.email) as
      | { id: string; name: string; email: string; created_at: string; password_hash: string }
      | undefined;
    // Always run the hash check so response time does not reveal whether the email exists.
    const ok = await verifyPassword(input.password, row?.password_hash ?? DUMMY_PASSWORD_HASH);
    if (!row || !ok) {
      loginLimiter.fail(limitKey);
      throw new HttpError(401, 'unauthorized', 'Email or password is incorrect.');
    }
    loginLimiter.reset(limitKey);
    startSession(db, reply, row.id);
    return { user: toUser(row) };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    endSession(db, req, reply);
    return { ok: true };
  });

  /** The current user, or 401. The frontend calls this on load. */
  app.get('/api/auth/me', async (req) => {
    const user = userFromRequest(db, req);
    if (!user) throw new HttpError(401, 'unauthorized', 'Not logged in.');
    return { user };
  });

  app.patch('/api/account', { preHandler: requireUser(db) }, async (req) => {
    const { name } = parseBody(updateAccountSchema, req.body);
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, req.user!.id);
    return { user: { ...req.user!, name } };
  });
}
