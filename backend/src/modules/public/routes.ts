import type { FastifyInstance } from 'fastify';
import { now, type Db } from '../../db';
import { HttpError } from '../../lib/errors';
import { compileToPdf } from '../cvs/documents';

/**
 * Routes reached without logging in, through a secret link the user created:
 * a read-only CV (shared with a recruiter) and the agenda as a calendar feed.
 */
const ics = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const stamp = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d+/, '').replace(/Z?$/, 'Z');
const dateOnly = (d: string) => d.replace(/-/g, '');
const nextDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10).replace(/-/g, '');
/** Lines of an iCalendar file are folded at 75 octets. */
const fold = (line: string) => line.match(/.{1,73}/g)!.join('\r\n ');

export async function publicRoutes(app: FastifyInstance, { db }: { db: Db }) {
  const share = (token: string) => {
    const row = db
      .prepare('SELECT s.cv_id, s.revoked_at, c.title, c.source, u.name FROM cv_shares s JOIN cvs c ON c.id = s.cv_id JOIN users u ON u.id = s.user_id WHERE s.token = ?')
      .get(token) as { cv_id: string; revoked_at: string | null; title: string; source: string; name: string } | undefined;
    if (!row || row.revoked_at) throw new HttpError(404, 'not_found', 'This link does not exist or was turned off by its owner.');
    return row;
  };

  app.get<{ Params: { token: string } }>('/api/public/cv/:token', async (req) => {
    const row = share(req.params.token);
    return { title: row.title, owner: row.name };
  });

  /** The PDF, compiled from the CV's current text; each open counts as a view. */
  app.get<{ Params: { token: string } }>('/api/public/cv/:token/pdf', async (req, reply) => {
    const row = share(req.params.token);
    const pdf = await compileToPdf(db, row.source, row.cv_id);
    db.prepare('UPDATE cv_shares SET views = views + 1, last_viewed_at = ? WHERE token = ?').run(now(), req.params.token);
    const name = `${row.name.replace(/[^\w\- ]+/g, '').trim() || 'CV'} - CV.pdf`;
    return reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `inline; filename="${name}"`)
      .header('Cache-Control', 'no-store')
      .header('X-Robots-Tag', 'noindex')
      .send(pdf);
  });

  /** Open tasks, follow-ups and interviews as an iCalendar feed. */
  app.get<{ Params: { token: string } }>('/api/public/calendar/:token', async (req, reply) => {
    const token = req.params.token.replace(/\.ics$/, '');
    const user = db.prepare('SELECT id FROM users WHERE calendar_token = ?').get(token) as { id: string } | undefined;
    if (!user || token.length < 20) throw new HttpError(404, 'not_found', 'Unknown calendar.');
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const tasks = db
      .prepare(
        `SELECT t.id, t.title, t.kind, t.due_at, t.note, t.done_at, a.company, a.role FROM tasks t
         LEFT JOIN applications a ON a.id = t.application_id WHERE t.user_id = ? AND t.due_at >= ? ORDER BY t.due_at`,
      )
      .all(user.id, since) as unknown as { id: string; title: string; kind: string; due_at: string; note: string | null; done_at: string | null; company: string | null; role: string | null }[];
    const followUps = db
      .prepare("SELECT id, company, role, follow_up_at FROM applications WHERE user_id = ? AND status = 'applied' AND follow_up_at IS NOT NULL")
      .all(user.id) as unknown as { id: string; company: string; role: string; follow_up_at: string }[];
    const dtstamp = stamp(new Date().toISOString());
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Postulo//Agenda//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Postulo', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H'];
    for (const t of tasks) {
      const start = stamp(new Date(t.due_at).toISOString());
      const end = stamp(new Date(Date.parse(t.due_at) + (t.kind === 'interview' ? 60 : 30) * 60_000).toISOString());
      const about = t.company ? ` (${t.company}${t.role ? ` · ${t.role}` : ''})` : '';
      lines.push('BEGIN:VEVENT', `UID:task-${t.id}@postulo`, `DTSTAMP:${dtstamp}`, `DTSTART:${start}`, `DTEND:${end}`, fold(`SUMMARY:${ics((t.done_at ? '✓ ' : '') + t.title + about)}`));
      if (t.note) lines.push(fold(`DESCRIPTION:${ics(t.note)}`));
      if (!t.done_at) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT30M', fold(`DESCRIPTION:${ics(t.title)}`), 'END:VALARM');
      lines.push('END:VEVENT');
    }
    for (const a of followUps) {
      lines.push(
        'BEGIN:VEVENT',
        `UID:follow-up-${a.id}@postulo`,
        `DTSTAMP:${dtstamp}`,
        `DTSTART;VALUE=DATE:${dateOnly(a.follow_up_at)}`,
        `DTEND;VALUE=DATE:${nextDay(a.follow_up_at)}`,
        fold(`SUMMARY:${ics(`Follow up: ${a.company} · ${a.role}`)}`),
        'END:VEVENT',
      );
    }
    lines.push('END:VCALENDAR');
    return reply.header('Content-Type', 'text/calendar; charset=utf-8').header('Cache-Control', 'no-store').send(lines.join('\r\n') + '\r\n');
  });
}
