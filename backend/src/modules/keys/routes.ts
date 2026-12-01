import type { FastifyInstance } from 'fastify';
import { aiProviderSchema, saveKeySchema, type AiProviderId, type KeyStatus } from '../../contracts';
import type { Db } from '../../db';
import { AiServiceError, callAi } from '../../lib/ai-client';
import { HttpError, parseBody } from '../../lib/errors';
import { requireUser } from '../auth/sessions';
import type { KeyStore } from './store';

interface TestResult {
  status: KeyStatus;
  message: string | null;
}

/** Asks the ai-service to test a key. Throws (424) when the provider rejects it. */
const testKey = (provider: AiProviderId, key: string) =>
  callAi<TestResult>('/v1/keys/test', { provider, key }, { timeoutMs: 30_000 });

export async function keyRoutes(app: FastifyInstance, { db, keys }: { db: Db; keys: KeyStore }) {
  app.addHook('preHandler', requireUser(db));

  app.get('/api/keys', async (req) => ({ keys: keys.list(req.user!.id) }));

  /** Save or replace a key. It is tested first; a rejected key is never stored. */
  app.put<{ Params: { provider: string } }>('/api/keys/:provider', async (req) => {
    const provider = aiProviderSchema.parse(req.params.provider);
    const { key } = parseBody(saveKeySchema, req.body);
    const result = await testKey(provider, key);
    keys.save(req.user!.id, provider, key, result.status, result.message);
    return { key: keys.info(req.user!.id, provider) };
  });

  /** Re-test the stored key (e.g. after a rate limit has passed). */
  app.post<{ Params: { provider: string } }>('/api/keys/:provider/test', async (req) => {
    const provider = aiProviderSchema.parse(req.params.provider);
    const key = keys.get(req.user!.id, provider);
    if (!key) throw new HttpError(404, 'not_found', 'No key saved for this provider.');
    try {
      const result = await testKey(provider, key);
      keys.setStatus(req.user!.id, provider, result.status, result.message);
    } catch (err) {
      if (err instanceof AiServiceError && err.code === 'ai_invalid_key') {
        keys.setStatus(req.user!.id, provider, 'invalid', err.message);
      } else throw err;
    }
    return { key: keys.info(req.user!.id, provider) };
  });

  app.delete<{ Params: { provider: string } }>('/api/keys/:provider', async (req) => {
    const provider = aiProviderSchema.parse(req.params.provider);
    keys.remove(req.user!.id, provider);
    return { ok: true };
  });
}
