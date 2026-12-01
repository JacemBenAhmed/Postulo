import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const t = useT();
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-40 bg-[#101828]/40 dark:bg-black/60" />
      <D.Content
        className={cn(
          'fixed top-[8%] left-1/2 z-50 max-h-[86vh] w-[min(520px,calc(100vw-32px))] -translate-x-1/2 overflow-y-auto rounded-xl border border-border bg-surface shadow-pop',
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-5">
          <div>
            <D.Title className="text-lg font-semibold">{title}</D.Title>
            {description && <D.Description className="mt-1 text-sm text-fg-2">{description}</D.Description>}
          </div>
          <D.Close
            className="-mr-2 cursor-pointer rounded-lg p-1.5 text-fg-3 hover:bg-surface-2 hover:text-fg"
            aria-label={t('Close')}
          >
            <X className="size-4" />
          </D.Close>
        </div>
        <div className="px-6 pt-4 pb-6">{children}</div>
      </D.Content>
    </D.Portal>
  );
}
