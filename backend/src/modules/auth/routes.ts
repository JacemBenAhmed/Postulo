import type { FastifyInstance } from 'fastify';
import {
  changePasswordSchema,
  deleteAccountSchema,
  loginSchema,
  recoverAccountSchema,
  regenerateCodesSchema,
  registerSchema,
  updateAccountSchema,
} from '../../contracts';
import { now, type Db } from '../../db';
import { DUMMY_PASSWORD_HASH, hashPassword, newId, verifyPassword } from '../../lib/crypto';
import { HttpError, parseBody } from '../../lib/errors';
import { createFailureLimiter } from '../../lib/rate-limit';
import { endSession, requireUser, startSession, toUser, userFromRequest, type UserRow } from './sessions';
import { issueRecoveryCodes, recoveryCodesLeft, useRecoveryCode } from './tokens';

/** 8 failed logins per IP + email per 15 minutes. */
const loginLimiter = createFailureLimiter(8, 15 * 60_000);
/** Recovery attempts: 5 wrong codes per IP + email per hour. */
const recoverLimiter = createFailureLimiter(5, 60 * 60_000);

const USER_COLUMNS = 'id, name, email, created_at';

const tooMany = (wait: number) =>
  new HttpError(429, 'too_many_attempts', `Too many failed attempts. Try again in ${Math.ceil(wait / 60)} minute${wait > 60 ? 's' : ''}.`);

/** Everything the user stored in Postulo, as JSON (API keys and password excluded). */
export function exportUserData(db: Db, userId: string) {
  const all = (sql: string) => db.prepare(sql).all(userId) as Record<string, unknown>[];
  const parse = (rows: Record<string, unknown>[], ...jsonCols: string[]) =>
    rows.map((r) => {
      const out: Record<string, unknown> = { ...r };
      for (const c of jsonCols) if (typeof out[c] === 'string') out[c] = JSON.parse(out[c] as string);
      delete out.user_id;
      return out;
    });
  const user = db.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`).get(userId) as unknown as UserRow;
  return {
    exportedAt: now(),
    format: 'postulo-export-v1',
    user: toUser(user),
    profile: parse(all('SELECT * FROM profiles WHERE user_id = ?'), 'data_json')[0] ?? null,
    profileItems: parse(all('SELECT * FROM profile_items WHERE user_id = ? ORDER BY kind, position'), 'bullets_json', 'skills_json', 'tags_json'),
    cvs: parse(all('SELECT * FROM cvs WHERE user_id = ? ORDER BY created_at')),
    cvSnapshots: parse(all('SELECT id, cv_id, application_id, title, source, note, created_at FROM cv_snapshots WHERE user_id = ? ORDER BY created_at')),
    applications: parse(all('SELECT * FROM applications WHERE user_id = ? ORDER BY created_at'), 'analysis_json', 'offer_json'),
    applicationChecks: parse(all('SELECT * FROM application_checks WHERE user_id = ? ORDER BY date')),
    tasks: parse(all('SELECT * FROM tasks WHERE user_id = ? ORDER BY due_at')),
    emails: parse(all('SELECT * FROM emails WHERE user_id = ? ORDER BY created_at')),
    emailExamples: parse(all('SELECT * FROM email_examples WHERE user_id = ? ORDER BY created_at')),
    research: parse(all('SELECT * FROM research WHERE user_id = ? ORDER BY created_at'), 'result_json'),
    gapDecisions: parse(all('SELECT * FROM gap_decisions WHERE user_id = ?')),
  };
}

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
    // Shown once to the user: their way back in if they forget the password (there is no email reset).
    const recoveryCodes = issueRecoveryCodes(db, id);
    return reply.status(201).send({ user: { id, name: input.name, email: input.email, createdAt }, recoveryCodes });
  });

  app.post('/api/auth/login', async (req, reply) => {
    const input = parseBody(loginSchema, req.body);
    const limitKey = `${req.ip}|${input.email}`;
    const wait = loginLimiter.blockedFor(limitKey);
    if (wait) throw tooMany(wait);
    const row = db.prepare(`SELECT ${USER_COLUMNS}, password_hash FROM users WHERE email = ?`).get(input.email) as
      | (UserRow & { password_hash: string })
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

  /* ------------------------------------------------------------ forgotten password */
  /** Email + one recovery code → new password. The code is used up; every other session is logged out. */
  app.post('/api/auth/recover', async (req, reply) => {
    const { email, code, password } = parseBody(recoverAccountSchema, req.body);
    const limitKey = `${req.ip}|${email}`;
    const wait = recoverLimiter.blockedFor(limitKey);
    if (wait) throw tooMany(wait);
    const row = db.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE email = ?`).get(email) as UserRow | undefined;
    if (!row || !useRecoveryCode(db, row.id, code)) {
      recoverLimiter.fail(limitKey);
      throw new HttpError(400, 'validation', 'This email and recovery code do not match, or the code was already used.', { fields: { code: 'Wrong or used code' } });
    }
    recoverLimiter.reset(limitKey);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await hashPassword(password), row.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.id);
    startSession(db, reply, row.id);
    return { user: toUser(row), codesLeft: recoveryCodesLeft(db, row.id) };
  });

  /** How many unused recovery codes are left (the codes themselves are never shown again). */
  app.get('/api/account/recovery-codes', { preHandler: requireUser(db) }, async (req) => ({ left: recoveryCodesLeft(db, req.user!.id) }));

  /** New set of codes; the old ones stop working. Needs the password. */
  app.post('/api/account/recovery-codes', { preHandler: requireUser(db) }, async (req) => {
    const { password } = parseBody(regenerateCodesSchema, req.body);
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as { password_hash: string };
    if (!(await verifyPassword(password, row.password_hash))) {
      throw new HttpError(400, 'validation', 'Your password is incorrect.', { fields: { password: 'Incorrect password' } });
    }
    return { recoveryCodes: issueRecoveryCodes(db, req.user!.id) };
  });

  /* ------------------------------------------------------------ account */
  app.patch('/api/account', { preHandler: requireUser(db) }, async (req) => {
    const { name } = parseBody(updateAccountSchema, req.body);
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, req.user!.id);
    return { user: { ...req.user!, name } };
  });

  app.post('/api/account/password', { preHandler: requireUser(db) }, async (req, reply) => {
    const { current, password } = parseBody(changePasswordSchema, req.body);
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as { password_hash: string };
    if (!(await verifyPassword(current, row.password_hash))) {
      throw new HttpError(400, 'validation', 'Your current password is incorrect.', { fields: { current: 'Incorrect password' } });
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await hashPassword(password), req.user!.id);
    // Log out everywhere else, keep this browser logged in.
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.user!.id);
    startSession(db, reply, req.user!.id);
    return { ok: true };
  });

  /** Everything you stored, as one JSON file (GDPR: right of access and portability). */
  app.get('/api/account/export', { preHandler: requireUser(db) }, async (req, reply) => {
    const day = new Date().toISOString().slice(0, 10);
    return reply
      .header('Content-Type', 'application/json; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="postulo-export-${day}.json"`)
      .send(JSON.stringify(exportUserData(db, req.user!.id), null, 2));
  });

  /** Deletes the account and all its data (every table cascades from users). */
  app.delete('/api/account', { preHandler: requireUser(db) }, async (req, reply) => {
    const { password } = parseBody(deleteAccountSchema, req.body);
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as { password_hash: string };
    if (!(await verifyPassword(password, row.password_hash))) {
      throw new HttpError(400, 'validation', 'Your password is incorrect.', { fields: { password: 'Incorrect password' } });
    }
    db.prepare('DELETE FROM users WHERE id = ?').run(req.user!.id);
    endSession(db, req, reply);
    return { ok: true };
  });
}
