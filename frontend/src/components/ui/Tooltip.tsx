import * as T from '@radix-ui/react-tooltip';
import type { ReactNode } from 'react';

export const TooltipProvider = T.Provider;

/** Dark tooltip with an optional keyboard shortcut. */
export function Tooltip({
  content,
  shortcut,
  side = 'bottom',
  children,
}: {
  content: ReactNode;
  shortcut?: string[];
  side?: T.TooltipContentProps['side'];
  children: ReactNode;
}) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={6}
          className="z-50 flex max-w-xs items-center gap-2 rounded-lg bg-[#101828] px-2.5 py-1.5 text-xs text-white shadow-pop dark:bg-[#f2f4f7] dark:text-[#101828]"
        >
          {content}
          {shortcut && (
            <span className="flex gap-0.5 opacity-70">
              {shortcut.map((k) => (
                <span key={k} className="rounded bg-white/15 px-1 text-[11px] dark:bg-black/10">
                  {k}
                </span>
              ))}
            </span>
          )}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
