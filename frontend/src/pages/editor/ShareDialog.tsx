import { Eye, Link2, Link2Off } from 'lucide-react';
import { CopyButton } from '@/components/EmailComposer';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { relativeDay } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useCreateShare, useCvShares, useRevokeShare } from '@/lib/queries';

export const shareUrl = (token: string) => `${window.location.origin}/s/${token}`;

/**
 * Read-only links to a CV, e.g. for a recruiter or in an email signature. The link always shows the
 * CV's current version, counts views, and can be turned off at any time.
 */
export function ShareDialog({ cvId, open, onOpenChange }: { cvId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const { data: shares } = useCvShares(open ? cvId : undefined);
  const create = useCreateShare(cvId);
  const revoke = useRevokeShare(cvId);
  const active = shares?.filter((s) => !s.revokedAt) ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t('Share a link to this CV')}
        description={t('Anyone with the link sees the PDF of your current version (no login, not listed anywhere). You see how many times it was opened.')}
        className="w-[min(600px,calc(100vw-32px))]"
      >
        <ul className="space-y-2">
          {active.map((s) => (
            <li key={s.token} className="rounded-lg border border-border p-3">
              <p className="truncate font-mono text-xs text-fg-2">{shareUrl(s.token)}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1 text-xs text-fg-3">
                  <Eye className="size-3.5" /> {t('{n} view(s)', { n: s.views })}
                  {s.lastViewedAt && ` · ${t('last {when}', { when: relativeDay(s.lastViewedAt.slice(0, 10)) })}`}
                </span>
                <div className="ml-auto flex gap-1">
                  <CopyButton text={shareUrl(s.token)} label={t('Copy link')} />
                  <Button size="sm" variant="ghost" onClick={() => confirm(t('Turn off this link? It will stop working for everyone.')) && revoke.mutate(s.token)}>
                    <Link2Off /> {t('Turn off')}
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <Button className="mt-3" variant={active.length ? 'secondary' : 'primary'} loading={create.isPending} onClick={() => create.mutate()}>
          <Link2 /> {active.length ? t('Create another link') : t('Create a link')}
        </Button>
        <p className="mt-3 text-xs text-fg-3">{t('Tip: one link per recruiter or job board shows you who opened it.')}</p>
      </DialogContent>
    </Dialog>
  );
}
