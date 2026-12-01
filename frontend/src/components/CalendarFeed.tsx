import { useState } from 'react';
import { CalendarPlus, RefreshCw } from 'lucide-react';
import { CopyButton } from '@/components/EmailComposer';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { useT } from '@/lib/i18n';
import { useCalendarFeed, useRotateCalendarFeed } from '@/lib/queries';

/** Subscribe to the agenda from Google Calendar, Outlook or Apple Calendar (private .ics link). */
export function CalendarFeedButton() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { data } = useCalendarFeed(open);
  const rotate = useRotateCalendarFeed();
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <CalendarPlus /> {t('Add to my calendar')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={t('Add your agenda to your calendar')} description={t('Tasks, interviews and follow-ups appear in your usual calendar and update by themselves (every few hours, depending on the app).')}>
          {data && (
            <div className="space-y-4 text-sm">
              <div className="rounded-lg bg-surface-2 p-3 font-mono text-xs break-all">{data.url}</div>
              <div className="flex gap-2">
                <CopyButton text={data.url} label={t('Copy link')} />
                <Button size="sm" variant="ghost" asChild>
                  <a href={data.url.replace(/^https?:/, 'webcal:')}>{t('Open in my calendar app')}</a>
                </Button>
              </div>
              <ul className="list-disc space-y-1 pl-5 text-fg-2">
                <li>{t('Google Calendar: Other calendars → + → From URL → paste the link.')}</li>
                <li>{t('Outlook: Add calendar → Subscribe from web → paste the link.')}</li>
                <li>{t('Apple Calendar: File → New Calendar Subscription → paste the link.')}</li>
              </ul>
              <p className="text-xs text-fg-3">{t('Keep this link private: anyone who has it can see your agenda.')}</p>
              <Button size="sm" variant="ghost" loading={rotate.isPending} onClick={() => confirm(t('Make a new link? The current one stops working.')) && rotate.mutate()}>
                <RefreshCw /> {t('Make a new link')}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
