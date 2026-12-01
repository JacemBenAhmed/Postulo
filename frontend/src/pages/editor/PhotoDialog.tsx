import { useRef } from 'react';
import { toast } from 'sonner';
import { ImagePlus, Trash2, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { useT } from '@/lib/i18n';
import { useCvPhoto, useSetCvPhoto } from '@/lib/queries';

/** Resize to at most 600 px high and re-encode as JPEG: small, and fine at 3.4 cm in the PDF. */
async function toJpegDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 600 / bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.88);
}

/** The CV's photo, used by templates as photo.jpg (only where the country expects one). */
export function PhotoDialog({ cvId, open, onOpenChange, onChanged }: { cvId: string; open: boolean; onOpenChange: (o: boolean) => void; onChanged: () => void }) {
  const t = useT();
  const { data: url } = useCvPhoto(cvId);
  const set = useSetCvPhoto(cvId);
  const input = useRef<HTMLInputElement>(null);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return toast.error(t('Use a JPEG or PNG image.'));
    set.mutate(await toJpegDataUrl(file), {
      onSuccess: () => {
        toast.success(t('Photo saved. Compile to see it.'));
        onChanged();
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t('CV photo')}
        description={t('Used by templates that show a photo (e.g. Germany, Switzerland, Gulf countries). Never shown on templates for countries where a photo is not allowed.')}
      >
        <div className="flex items-center gap-5">
          <div className="flex h-[136px] w-[108px] shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface-2">
            {url ? <img src={url} alt={t('CV photo')} className="h-full w-full object-cover" /> : <UserRound className="size-10 text-fg-3" />}
          </div>
          <div className="space-y-2 text-sm text-fg-2">
            <p>{t('A professional portrait: neutral background, shoulders up, recent.')}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" loading={set.isPending} onClick={() => input.current?.click()}>
                {!set.isPending && <ImagePlus />} {url ? t('Replace') : t('Upload a photo')}
              </Button>
              {url && (
                <Button size="sm" variant="danger" onClick={() => set.mutate(null, { onSuccess: onChanged })}>
                  <Trash2 /> {t('Remove')}
                </Button>
              )}
            </div>
            <p className="text-xs text-fg-3">{t('In your own LaTeX: \\includegraphics{photo.jpg}')}</p>
          </div>
        </div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void upload(e.target.files?.[0])} />
      </DialogContent>
    </Dialog>
  );
}
