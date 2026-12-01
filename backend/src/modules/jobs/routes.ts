import type { FastifyInstance } from 'fastify';
import { jobFetchSchema } from '../../contracts';
import type { Db } from '../../db';
import { HttpError, parseBody } from '../../lib/errors';
import { FetchError, fetchPublicPage } from '../../lib/safe-fetch';
import { requireUser } from '../auth/sessions';
import { extractJob } from './extract';

export async function jobRoutes(app: FastifyInstance, { db }: { db: Db }) {
  app.addHook('preHandler', requireUser(db));

  /** A job offer's text from its link (the AI analysis runs after, on the text). */
  app.post('/api/jobs/fetch', async (req) => {
    const { url } = parseBody(jobFetchSchema, req.body);
    let page: { url: string; html: string };
    try {
      page = await fetchPublicPage(url);
    } catch (err) {
      throw new HttpError(422, 'validation', err instanceof FetchError ? err.message : 'Could not open this link.');
    }
    const job = extractJob(page.url, page.html);
    if (job.text.length < 200) {
      throw new HttpError(422, 'validation', 'Could not find the job description on this page (it may load it with JavaScript). Paste the text instead.');
    }
    return { job };
  });
}
