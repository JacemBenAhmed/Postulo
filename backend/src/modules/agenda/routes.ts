import type { FastifyInstance } from 'fastify';
import {
  applicationCheckSchema,
  taskInputSchema,
  taskPatchSchema,
  type ApplicationCheck,
  type CheckResult,
  type Task,
  type TaskKind,
} from '../../contracts';
import { now, type Db } from '../../db';
import { newId } from '../../lib/crypto';
import { HttpError, parseBody, parsePatch } from '../../lib/errors';
import { getApplication } from '../applications/routes';
import { requireUser } from '../auth/sessions';

interface TaskRow {
  id: string;
  application_id: string | null;
  title: string;
  kind: TaskKind;
  due_at: string;
  remind_before: number;
  note: string | null;
  done_at: string | null;
  notified_at: string | null;
  created_at: string;
}

const toTask = (r: TaskRow): Task => ({
  id: r.id,
  applicationId: r.application_id,
  title: r.title,
  kind: r.kind,
  dueAt: r.due_at,
  remindBefore: r.remind_before,
  note: r.note,
  doneAt: r.done_at,
  notifiedAt: r.notified_at,
  createdAt: r.created_at,
});

const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return isoDate(d);
};

/** Normalises a date-time to a full ISO string; rejects garbage. */
function iso(value: string): string {
  const t = Date.parse(value);
  if (Number.isNaN(t)) throw new HttpError(400, 'validation', 'Invalid date.', { fields: { dueAt: 'Invalid date' } });
  return new Date(t).toISOString();
}

/**
 * The agenda: to-dos (with a reminder before they are due) and "did they answer?" checks.
 * Reminders are delivered by the web app, which polls /api/tasks/due while it is open.
 */
export async function agendaRoutes(app: FastifyInstance, { db }: { db: Db }) {
  app.addHook('preHandler', requireUser(db));

  const ownApp = (id: string | null | undefined, userId: string) => {
    if (id) getApplication(db, id, userId);
  };
  const own = (id: string, userId: string) => {
    const row = db.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(id, userId) as TaskRow | undefined;
    if (!row) throw new HttpError(404, 'not_found', 'This task does not exist.');
    return row;
  };

  /* ------------------------------------------------------------------ tasks */
  /** Tasks due between from and to (ISO dates, inclusive); without a range: all open tasks + last 60 days. */
  app.get<{ Querystring: { from?: string; to?: string } }>('/api/tasks', async (req) => {
    const { from, to } = req.query;
    const rows = (
      from && to
        ? db.prepare('SELECT * FROM tasks WHERE user_id = ? AND due_at >= ? AND due_at < ? ORDER BY due_at').all(req.user!.id, `${from}T00:00:00`, `${addDays(to, 1)}T00:00:00`)
        : db
            .prepare('SELECT * FROM tasks WHERE user_id = ? AND (done_at IS NULL OR due_at >= ?) ORDER BY due_at')
            .all(req.user!.id, `${addDays(isoDate(new Date()), -60)}T00:00:00`)
    ) as unknown as TaskRow[];
    return { items: rows.map(toTask) };
  });

  app.post('/api/tasks', async (req, reply) => {
    const input = parseBody(taskInputSchema, req.body);
    const userId = req.user!.id;
    ownApp(input.applicationId, userId);
    const id = newId();
    db.prepare(
      'INSERT INTO tasks (id, user_id, application_id, title, kind, due_at, remind_before, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(id, userId, input.applicationId ?? null, input.title, input.kind, iso(input.dueAt), input.remindBefore, input.note ?? null, now());
    return reply.status(201).send({ task: toTask(own(id, userId)) });
  });

  app.patch<{ Params: { id: string } }>('/api/tasks/:id', async (req) => {
    const userId = req.user!.id;
    const row = own(req.params.id, userId);
    const input = parsePatch(taskPatchSchema, req.body);
    ownApp(input.applicationId, userId);
    const dueAt = input.dueAt ? iso(input.dueAt) : row.due_at;
    const remindBefore = input.remindBefore ?? row.remind_before;
    // Moving the date or the reminder re-arms the notification.
    const rearm = dueAt !== row.due_at || remindBefore !== row.remind_before;
    db.prepare(
      'UPDATE tasks SET title = ?, kind = ?, application_id = ?, due_at = ?, remind_before = ?, note = ?, done_at = ?, notified_at = ? WHERE id = ?',
    ).run(
      input.title ?? row.title,
      input.kind ?? row.kind,
      input.applicationId !== undefined ? input.applicationId : row.application_id,
      dueAt,
      remindBefore,
      input.note !== undefined ? input.note : row.note,
      input.done === undefined ? row.done_at : input.done ? now() : null,
      rearm ? null : row.notified_at,
      row.id,
    );
    return { task: toTask(own(row.id, userId)) };
  });

  app.delete<{ Params: { id: string } }>('/api/tasks/:id', async (req) => {
    own(req.params.id, req.user!.id);
    db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);
    return { ok: true };
  });

  /** Open tasks whose reminder time has come and that were not notified yet. The app shows them, then acks. */
  app.get('/api/tasks/due', async (req) => {
    const rows = db
      .prepare('SELECT * FROM tasks WHERE user_id = ? AND done_at IS NULL AND notified_at IS NULL ORDER BY due_at')
      .all(req.user!.id) as unknown as TaskRow[];
    const nowMs = Date.now();
    const due = rows.filter((r) => Date.parse(r.due_at) - r.remind_before * 60_000 <= nowMs);
    return { items: due.map(toTask) };
  });

  app.post<{ Params: { id: string } }>('/api/tasks/:id/notified', async (req) => {
    own(req.params.id, req.user!.id);
    db.prepare('UPDATE tasks SET notified_at = ? WHERE id = ?').run(now(), req.params.id);
    return { ok: true };
  });

  /* ------------------------------------------------------------------ checks */
  app.get<{ Querystring: { from?: string; to?: string } }>('/api/checks', async (req) => {
    const { from = '0000-01-01', to = '9999-12-31' } = req.query;
    const rows = db
      .prepare('SELECT id, application_id, date, result, note FROM application_checks WHERE user_id = ? AND date >= ? AND date <= ? ORDER BY date')
      .all(req.user!.id, from, to) as unknown as { id: string; application_id: string; date: string; result: CheckResult; note: string | null }[];
    const items: ApplicationCheck[] = rows.map((r) => ({ id: r.id, applicationId: r.application_id, date: r.date, result: r.result, note: r.note }));
    return { items };
  });

  /**
   * "I checked whether they answered." No answer → the follow-up moves N days later (default 3).
   * An answer → the application's status changes and the follow-up is cleared.
   */
  app.post<{ Params: { id: string } }>('/api/applications/:id/check', async (req) => {
    const userId = req.user!.id;
    const a = getApplication(db, req.params.id, userId);
    const input = parseBody(applicationCheckSchema, req.body);
    const date = input.date ?? isoDate(new Date());
    db.prepare('INSERT INTO application_checks (id, user_id, application_id, date, result, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      newId(),
      userId,
      a.id,
      date,
      input.result,
      input.note ?? null,
      now(),
    );
    if (input.result === 'no_answer') {
      db.prepare('UPDATE applications SET follow_up_at = ?, status = CASE WHEN status = ? THEN ? ELSE status END, updated_at = ? WHERE id = ?').run(
        addDays(date, input.nextInDays ?? 3),
        'saved',
        'applied',
        now(),
        a.id,
      );
    } else {
      db.prepare('UPDATE applications SET status = ?, follow_up_at = NULL, updated_at = ? WHERE id = ?').run(input.result, now(), a.id);
    }
    return { application: getApplication(db, a.id, userId) };
  });

  app.delete<{ Params: { id: string } }>('/api/checks/:id', async (req) => {
    db.prepare('DELETE FROM application_checks WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    return { ok: true };
  });
}
