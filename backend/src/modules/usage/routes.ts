import type { FastifyInstance } from 'fastify';
import { randomBytes } from 'node:crypto';
import { AI_PROVIDERS, type AiUsage } from '../../contracts';
import { config } from '../../config';
import type { Db } from '../../db';
import { requireUser } from '../auth/sessions';

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/** AI usage per provider (to see free-tier limits coming) and the agenda's calendar feed link. */
export async function usageRoutes(app: FastifyInstance, { db }: { db: Db }) {
  app.addHook('preHandler', requireUser(db));

  app.get('/api/usage', async (req): Promise<AiUsage> => {
    const userId = req.user!.id;
    const since = `${day(-29)}T00:00:00`;
    const rows = db
      .prepare('SELECT provider, feature, ok, substr(created_at, 1, 10) AS d FROM ai_usage WHERE user_id = ? AND created_at >= ?')
      .all(userId, since) as unknown as { provider: 'groq' | 'gemini'; feature: string; ok: number; d: string }[];
    const today = day(0);
    const week = day(-6);
    const providers = AI_PROVIDERS.map((provider) => {
      const mine = rows.filter((r) => r.provider === provider);
      return {
        provider,
        today: mine.filter((r) => r.d === today).length,
        failedToday: mine.filter((r) => r.d === today && !r.ok).length,
        last7Days: mine.filter((r) => r.d >= week).length,
        last30Days: mine.length,
      };
    });
    const features = new Map<string, number>();
    for (const r of rows) features.set(r.feature, (features.get(r.feature) ?? 0) + 1);
    const days = Array.from({ length: 14 }, (_, i) => {
      const d = day(i - 13);
      return {
        date: d,
        groq: rows.filter((r) => r.d === d && r.provider === 'groq').length,
        gemini: rows.filter((r) => r.d === d && r.provider === 'gemini').length,
      };
    });
    return { providers, byFeature: [...features].map(([feature, count]) => ({ feature, count })).sort((a, b) => b.count - a.count), days };
  });

  /* ------------------------------------------------------------ calendar feed (.ics) */
  const feedUrl = (token: string) => `${config.appUrl}/api/public/calendar/${token}.ics`;

  /** The private link to subscribe to the agenda from Google Calendar, Outlook or Apple Calendar. */
  app.get('/api/calendar', async (req) => {
    const row = db.prepare('SELECT calendar_token FROM users WHERE id = ?').get(req.user!.id) as { calendar_token: string | null };
    let token = row.calendar_token;
    if (!token) {
      token = randomBytes(24).toString('base64url');
      db.prepare('UPDATE users SET calendar_token = ? WHERE id = ?').run(token, req.user!.id);
    }
    return { url: feedUrl(token) };
  });

  /** New link: the old one stops working (if it was shared by mistake). */
  app.post('/api/calendar/rotate', async (req) => {
    const token = randomBytes(24).toString('base64url');
    db.prepare('UPDATE users SET calendar_token = ? WHERE id = ?').run(token, req.user!.id);
    return { url: feedUrl(token) };
  });
}
