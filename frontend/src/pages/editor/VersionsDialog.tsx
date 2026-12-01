import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { ExternalLink, History, RotateCcw, Save, Send, Trash2 } from 'lucide-react';
import type { CvSnapshot } from '@/lib/contracts';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { ApiError } from '@/lib/api';
import { dateLocale, useT } from '@/lib/i18n';
import { fetchSnapshot, useApplications, useCreateSnapshot, useCvSnapshots, useDeleteSnapshot } from '@/lib/queries';

const when = (iso: string) => new Date(iso).toLocaleString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Open a snapshot's PDF in a new tab (compiled on the server the first time). */
export function openSnapshotPdf(id: string) {
  window.open(`/api/snapshots/${id}/pdf`, '_blank', 'noopener');
}

/**
 * Saved versions of a CV: the ones frozen when an application was sent, and the ones saved by hand.
 * "Restore" shows the old version as a diff to accept, like an AI edit.
 */
export function VersionsDialog({
  cvId,
  open,
  onOpenChange,
  onRestore,
}: {
  cvId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onRestore: (source: string, label: string) => void;
}) {
  const t = useT();
  const { data: items } = useCvSnapshots(open ? cvId : undefined);
  const { data: applications } = useApplications();
  const create = useCreateSnapshot(cvId);
  const del = useDeleteSnapshot();
  const [note, setNote] = useState('');
  const [restoring, setRestoring] = useState<string | null>(null);

  const appOf = (s: CvSnapshot) => applications?.find((a) => a.id === s.applicationId);

  const restore = async (s: CvSnapshot) => {
    setRestoring(s.id);
    try {
      const { snapshot } = await fetchSnapshot(s.id);
      onRestore(snapshot.source, s.note || when(s.createdAt));
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t('Could not open this version.'));
    } finally {
      setRestoring(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t('Versions')}
        description={t('Postulo keeps the exact CV sent with each application. Save your own versions before big changes.')}
        className="w-[min(620px,calc(100vw-32px))]"
      >
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate({ note: note.trim() || undefined }, { onSuccess: () => (setNote(''), toast.success(t('Version saved'))) });
          }}
        >
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Name this version (optional)')} aria-label={t('Version name')} />
          <Button type="submit" variant="primary" loading={create.isPending}>
            <Save /> {t('Save version')}
          </Button>
        </form>

        <ul className="mt-4 space-y-2">
          {items?.length === 0 && (
            <li className="flex items-center gap-2 rounded-lg border border-dashed border-border p-4 text-sm text-fg-3">
              <History className="size-4" /> {t('No versions yet. One is saved automatically each time you send an application with this CV.')}
            </li>
          )}
          {items?.map((s) => {
            const a = appOf(s);
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    {s.applicationId ? <Send className="size-3.5 text-brand" /> : <Save className="size-3.5 text-fg-3" />}
                    <span className="truncate">{s.note || t('Saved version')}</span>
                    {a && (
                      <Link to={`/applications/${a.id}`} className="shrink-0" onClick={() => onOpenChange(false)}>
                        <Badge tone="brand">{a.company}</Badge>
                      </Link>
                    )}
                  </p>
                  <p className="text-xs text-fg-3">{when(s.createdAt)}</p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => openSnapshotPdf(s.id)}>
                  <ExternalLink /> PDF
                </Button>
                <Button size="sm" variant="ghost" loading={restoring === s.id} onClick={() => void restore(s)}>
                  {restoring !== s.id && <RotateCcw />} {t('Restore')}
                </Button>
                {!s.applicationId && (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t('Delete')}
                    onClick={() => confirm(t('Delete this version?')) && del.mutate(s.id)}
                  >
                    <Trash2 />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
