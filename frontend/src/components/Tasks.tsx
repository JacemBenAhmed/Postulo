import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bell, BellRing, CalendarClock, Check, Trash2 } from 'lucide-react';
import { TASK_KINDS, type Application, type Task, type TaskKind } from '@/lib/contracts';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dateLocale, t as tt, tk, useT } from '@/lib/i18n';
import { useApplications, useDeleteTask, useSaveTask } from '@/lib/queries';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Select } from './ui/Select';

export const TASK_KIND_LABEL: Record<TaskKind, string> = {
  follow_up: tk('Follow up'),
  check_answer: tk('Check for an answer'),
  interview: tk('Interview'),
  send: tk('Send an application'),
  custom: tk('Other'),
};

export const REMIND_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: tk('At the time') },
  { value: 15, label: tk('15 minutes before') },
  { value: 60, label: tk('1 hour before') },
  { value: 180, label: tk('3 hours before') },
  { value: 1440, label: tk('1 day before') },
];

const pad = (n: number) => String(n).padStart(2, '0');
/** Local YYYY-MM-DD of a Date. */
export const localDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' });

/** The current time, refreshed every minute (render code must not call Date.now() directly). */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/* ========================================================================== reminders */
async function notify(task: Task, onOpen: () => void) {
  const title = task.title;
  const body = tt('Due {when}', { when: new Date(task.dueAt).toLocaleString(dateLocale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' }) });
  toast(title, { icon: <BellRing className="size-4 text-brand" />, description: body, duration: 30_000, action: { label: tt('Open'), onClick: onOpen } });
  if ('Notification' in window && Notification.permission === 'granted') {
    const n = new Notification(`Postulo · ${title}`, { body, tag: task.id, icon: '/favicon.svg' });
    n.onclick = () => {
      window.focus();
      onOpen();
    };
  }
}

/**
 * Checks every minute for to-dos whose reminder time has come, and shows them (toast + browser
 * notification when allowed). Works while Postulo is open in a tab.
 */
export function useReminderWatcher() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      try {
        const { items } = await api<{ items: Task[] }>('/tasks/due');
        for (const task of items) {
          if (stopped) return;
          await notify(task, () => navigate(task.applicationId ? `/applications/${task.applicationId}` : `/agenda?day=${localDay(new Date(task.dueAt))}`));
          await api(`/tasks/${task.id}/notified`, { method: 'POST', json: {} });
        }
        if (items.length) qc.invalidateQueries({ queryKey: ['tasks'] });
      } catch {
        /* offline or logged out: try again next minute */
      }
    };
    void tick();
    const id = setInterval(tick, 60_000);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [navigate, qc]);
}

/** Asks for browser notifications (only shown while not decided). */
export function NotificationPrompt() {
  const t = useT();
  const [perm, setPerm] = useState(() => ('Notification' in window ? Notification.permission : 'denied'));
  if (perm !== 'default') {
    return perm === 'granted' ? (
      <p className="flex items-center gap-1.5 text-xs text-fg-3">
        <Bell className="size-3.5 text-success" /> {t('Desktop notifications are on (while Postulo is open in a tab).')}
      </p>
    ) : (
      <p className="flex items-center gap-1.5 text-xs text-fg-3">
        <Bell className="size-3.5" /> {t('Reminders show inside Postulo. Allow notifications in your browser settings to get them on your desktop too.')}
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-brand-line bg-brand-soft px-3 py-2 text-sm text-brand-ink">
      <BellRing className="size-4" />
      <span className="flex-1">{t('Get a desktop notification before each reminder.')}</span>
      <Button size="sm" variant="primary" onClick={() => void Notification.requestPermission().then(setPerm)}>
        {t('Turn on')}
      </Button>
    </div>
  );
}

/* ========================================================================== form */
/** New to-do (optionally tied to an application), with a reminder before it is due. */
export function TaskForm({
  application,
  day,
  defaultKind = 'follow_up',
  onDone,
  compact,
}: {
  application?: Application;
  day?: string;
  defaultKind?: TaskKind;
  onDone?: () => void;
  compact?: boolean;
}) {
  const t = useT();
  const { data: applications } = useApplications();
  const save = useSaveTask();
  const now = useNow();
  const tomorrow = localDay(new Date(now + 86_400_000));
  const [kind, setKind] = useState<TaskKind>(defaultKind);
  const [applicationId, setApplicationId] = useState(application?.id ?? '');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(day ?? tomorrow);
  const [time, setTime] = useState('09:00');
  const [remind, setRemind] = useState(60);
  const app = application ?? applications?.find((a) => a.id === applicationId);
  const suggested = app ? `${tt(TASK_KIND_LABEL[kind])} · ${app.company}` : '';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const finalTitle = title.trim() || suggested;
    if (!finalTitle) return toast.error(t('Give it a title'));
    save.mutate(
      { title: finalTitle, kind, applicationId: app?.id ?? null, dueAt: new Date(`${date}T${time}`).toISOString(), remindBefore: remind },
      {
        onSuccess: () => {
          toast.success(t('Reminder saved'));
          setTitle('');
          onDone?.();
        },
      },
    );
  };

  return (
    <form onSubmit={submit} className="space-y-2.5">
      <div className={cn('grid gap-2', compact ? 'grid-cols-1' : 'sm:grid-cols-2')}>
        <Select value={kind} onChange={(e) => setKind(e.target.value as TaskKind)} aria-label={t('Type')}>
          {TASK_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(TASK_KIND_LABEL[k])}
            </option>
          ))}
        </Select>
        {!application && (
          <Select value={applicationId} onChange={(e) => setApplicationId(e.target.value)} aria-label={t('Application')}>
            <option value="">{t('No application')}</option>
            {applications?.map((a) => (
              <option key={a.id} value={a.id}>
                {a.company} · {a.role}
              </option>
            ))}
          </Select>
        )}
      </div>
      <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={suggested || t('What to do?')} aria-label={t('Title')} />
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label={t('Date')} />
        <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label={t('Time')} className="w-28" />
      </div>
      <div className="flex gap-2">
        <Select value={remind} onChange={(e) => setRemind(Number(e.target.value))} aria-label={t('Remind me')} className="flex-1">
          {REMIND_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {t('Remind me')}: {t(o.label)}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="primary" loading={save.isPending}>
          {!save.isPending && <CalendarClock />} {t('Add')}
        </Button>
      </div>
    </form>
  );
}

/* ========================================================================== row */
export function TaskRow({ task, showDay, applications }: { task: Task; showDay?: boolean; applications?: Application[] }) {
  const t = useT();
  const save = useSaveTask();
  const del = useDeleteTask();
  const done = Boolean(task.doneAt);
  const now = useNow();
  const overdue = !done && Date.parse(task.dueAt) < now;
  const app = applications?.find((a) => a.id === task.applicationId);
  return (
    <li className="group flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-surface-2/60">
      <button
        onClick={() => save.mutate({ id: task.id, done: !done })}
        className={cn('mt-0.5 flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-md border-2', done ? 'border-brand bg-brand text-brand-fg' : 'border-border-strong hover:border-brand')}
        aria-label={done ? t('Mark as not done') : t('Mark as done')}
      >
        {done && <Check className="size-3.5" strokeWidth={3} />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={cn('text-sm font-medium', done && 'text-fg-3 line-through')}>{task.title}</p>
        <p className={cn('text-xs', overdue ? 'font-medium text-danger' : 'text-fg-3')}>
          {showDay && `${new Date(task.dueAt).toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short' })} · `}
          {fmtTime(task.dueAt)} · {t(TASK_KIND_LABEL[task.kind])}
          {overdue && ` · ${t('overdue')}`}
          {app && (
            <>
              {' · '}
              <Link to={`/applications/${app.id}`} className="text-brand hover:underline">
                {app.company}
              </Link>
            </>
          )}
        </p>
      </div>
      <button
        onClick={() => del.mutate(task.id)}
        className="hidden cursor-pointer rounded-md p-1 text-fg-3 group-hover:block hover:text-danger"
        aria-label={t('Delete')}
      >
        <Trash2 className="size-4" />
      </button>
    </li>
  );
}
