import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import type { HealthResponse } from './contracts';
import type { Db } from './db';
import { registerErrorHandler } from './lib/errors';
import { agendaRoutes } from './modules/agenda/routes';
import { applicationRoutes } from './modules/applications/routes';
import { authRoutes } from './modules/auth/routes';
import { documentRoutes } from './modules/cvs/documents';
import { cvRoutes } from './modules/cvs/routes';
import { emailRoutes } from './modules/emails/routes';
import { jobRoutes } from './modules/jobs/routes';
import { keyRoutes } from './modules/keys/routes';
import { KeyStore } from './modules/keys/store';
import { latexRoutes } from './modules/latex/routes';
import { profileRoutes } from './modules/profile/routes';
import { publicRoutes } from './modules/public/routes';
import { researchRoutes } from './modules/research/routes';
import { usageRoutes } from './modules/usage/routes';

export interface AppOptions {
  db: Db;
  secret: Buffer;
  version: string;
  logger?: boolean;
}

/** Builds the server without starting it, so tests can call routes with app.inject(). */
export async function buildApp({ db, secret, version, logger = true }: AppOptions) {
  const app = Fastify({
    logger: logger && {
      transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } },
      // Never log cookies or keys.
      redact: ['req.headers.cookie', 'req.headers.authorization'],
    },
    bodyLimit: 1_000_000,
  });

  app.decorateRequest('user', null);
  await app.register(cookie);
  registerErrorHandler(app);

  const keys = new KeyStore(db, secret);

  app.get('/api/health', async (): Promise<HealthResponse> => ({
    status: 'ok',
    version,
    uptimeSeconds: Math.round(process.uptime()),
  }));

  await app.register(authRoutes, { db });
  await app.register(keyRoutes, { db, keys });
  await app.register(researchRoutes, { db, keys });
  await app.register(cvRoutes, { db, keys });
  await app.register(latexRoutes, { db });
  await app.register(profileRoutes, { db, keys });
  await app.register(applicationRoutes, { db, keys });
  await app.register(emailRoutes, { db, keys });
  await app.register(agendaRoutes, { db });
  await app.register(documentRoutes, { db, keys });
  await app.register(jobRoutes, { db });
  await app.register(usageRoutes, { db });
  // No login: secret links (shared CV, calendar feed).
  await app.register(publicRoutes, { db });

  return app;
}
