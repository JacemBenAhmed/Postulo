import type { FastifyInstance } from 'fastify';
import {
  analyzeJobSchema,
  emailExampleSchema,
  generateEmailSchema,
  type AiProviderId,
  type EmailExample,
  type GeneratedEmail,
  type JobAnalysis,
} from '../../contracts';
import { now, type Db } from '../../db';
import { callAi, type KeyEvent } from '../../lib/ai-client';
import { cacheGet, cacheKey, cacheSet } from '../../lib/cache';
import { newId } from '../../lib/crypto';
import { HttpError, parseBody } from '../../lib/errors';
import { getApplication } from '../applications/routes';
import { requireUser } from '../auth/sessions';
import type { KeyStore } from '../keys/store';
import { getProfile } from '../profile/routes';

interface EmailRow {
  id: string;
  application_id: string | null;
  kind: GeneratedEmail['kind'];
  language: GeneratedEmail['language'];
  subject: string;
  body: string;
  provider: AiProviderId;
  created_at: string;
}

const toEmail = (r: EmailRow): GeneratedEmail => ({
  id: r.id,
  applicationId: r.application_id,
  kind: r.kind,
  language: r.language,
  subject: r.subject,
  body: r.body,
  provider: r.provider,
  createdAt: r.created_at,
});

export async function emailRoutes(app: FastifyInstance, { db, keys }: { db: Db; keys: KeyStore }) {
  app.addHook('preHandler', requireUser(db));

  /* ------------------------------------------------------------ examples */
  app.get('/api/email-examples', async (req) => {
    const rows = db
      .prepare('SELECT id, name, language, body, created_at FROM email_examples WHERE user_id = ? ORDER BY created_at DESC')
      .all(req.user!.id) as unknown as { id: string; name: string; language: 'fr' | 'en'; body: string; created_at: string }[];
    const items: EmailExample[] = rows.map((r) => ({ id: r.id, name: r.name, language: r.language, body: r.body, createdAt: r.created_at }));
    return { items };
  });

  app.post('/api/email-examples', async (req, reply) => {
    const input = parseBody(emailExampleSchema, req.body);
    const id = newId();
    const createdAt = now();
    db.prepare('INSERT INTO email_examples (id, user_id, name, language, body, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      id,
      req.user!.id,
      input.name,
      input.language,
      input.body,
      createdAt,
    );
    return reply.status(201).send({ example: { id, ...input, createdAt } });
  });

  app.delete<{ Params: { id: string } }>('/api/email-examples/:id', async (req) => {
    db.prepare('DELETE FROM email_examples WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    return { ok: true };
  });

  /* ------------------------------------------------------------ generate */
  /** Writes an email + subject for a job (application, follow-up or thank-you), in FR or EN. */
  app.post('/api/emails/generate', async (req) => {
    const input = parseBody(generateEmailSchema, req.body);
    const userId = req.user!.id;
    const user = req.user!;
    const application = input.applicationId ? getApplication(db, input.applicationId, userId) : null;
    const profile = getProfile(db, userId);

    const company = input.company || application?.company;
    const role = input.role || application?.role;
    if (!company || !role) throw new HttpError(400, 'validation', 'Choose an application, or enter the company and the role.');

    // CV: the one asked for, else the application's, else the profile default, else the latest.
    const cvId = input.cvId || application?.cvId || profile.defaultCvId;
    const cvRow = (
      cvId
        ? db.prepare('SELECT source FROM cvs WHERE id = ? AND user_id = ?').get(cvId, userId)
        : db.prepare('SELECT source FROM cvs WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1').get(userId)
    ) as { source: string } | undefined;

    let example = input.exampleText || null;
    if (!example && input.exampleId) {
      const row = db.prepare('SELECT body FROM email_examples WHERE id = ? AND user_id = ?').get(input.exampleId, userId) as
        | { body: string }
        | undefined;
      example = row?.body ?? null;
    }

    const { result } = await callAi<{ result: { subject: string; body: string; provider: AiProviderId }; keyEvents: KeyEvent[] }>(
      '/v1/email/generate',
      {
        keys: keys.keysFor(userId),
        kind: input.kind,
        language: input.language,
        company,
        role,
        jobDescription: input.jobDescription || application?.jobDescription || null,
        recipientName: input.recipientName || application?.contactName || null,
        cvLatex: cvRow?.source ?? null,
        candidate: {
          name: user.name,
          email: user.email,
          phone: profile.phone ?? null,
          headline: profile.headline ?? null,
          linkedin: profile.linkedin ?? null,
          signature: profile.signature ?? null,
        },
        example,
        instructions: input.instructions || null,
        appliedAt: application?.appliedAt ?? null,
      },
      { onKeyEvents: (ev) => keys.applyEvents(userId, ev, 'email') },
    );

    const email: GeneratedEmail = {
      id: newId(),
      applicationId: application?.id ?? null,
      kind: input.kind,
      language: input.language,
      subject: result.subject,
      body: result.body,
      provider: result.provider,
      createdAt: now(),
    };
    db.prepare(
      'INSERT INTO emails (id, user_id, application_id, kind, language, subject, body, provider, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(email.id, userId, email.applicationId, email.kind, email.language, email.subject, email.body, email.provider, email.createdAt);
    return { email };
  });

  /** Generated emails, newest first; optionally for one application. */
  app.get<{ Querystring: { applicationId?: string } }>('/api/emails', async (req) => {
    const { applicationId } = req.query;
    const rows = (
      applicationId
        ? db.prepare('SELECT * FROM emails WHERE user_id = ? AND application_id = ? ORDER BY created_at DESC LIMIT 30').all(req.user!.id, applicationId)
        : db.prepare('SELECT * FROM emails WHERE user_id = ? ORDER BY created_at DESC LIMIT 30').all(req.user!.id)
    ) as unknown as EmailRow[];
    return { items: rows.map(toEmail) };
  });

  /* ------------------------------------------------------------ job analysis */
  /** Reads a job description: company, role, location, language, must-haves… to fill the form. */
  app.post('/api/jobs/analyze', async (req) => {
    const { jobDescription } = parseBody(analyzeJobSchema, req.body);
    const userId = req.user!.id;
    const key = cacheKey('job', jobDescription.replace(/\s+/g, ' ').trim());
    const cached = cacheGet<JobAnalysis>(db, userId, key, 30);
    if (cached) return { analysis: cached, cached: true };
    const { result } = await callAi<{ result: JobAnalysis; keyEvents: KeyEvent[] }>(
      '/v1/job/analyze',
      { keys: keys.keysFor(userId), jobDescription },
      { onKeyEvents: (ev) => keys.applyEvents(userId, ev, 'job_analysis') },
    );
    cacheSet(db, userId, key, result);
    return { analysis: result };
  });
}
