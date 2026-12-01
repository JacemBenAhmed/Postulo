import * as T from '@radix-ui/react-tabs';
import { cn } from '@/lib/cn';

export const Tabs = T.Root;
export const TabsContent = T.Content;

/** Segmented pill tabs for switching views. */
export function TabsList({ className, ...props }: T.TabsListProps) {
  return (
    <T.List
      className={cn('inline-flex h-10 shrink-0 items-center gap-1 rounded-lg bg-surface-2 p-1', className)}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }: T.TabsTriggerProps) {
  return (
    <T.Trigger
      className={cn(
        'flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-3 text-sm font-medium text-fg-2 transition-colors hover:text-fg',
        'data-[state=active]:bg-surface data-[state=active]:text-fg data-[state=active]:shadow-card [&_svg]:size-4',
        className,
      )}
      {...props}
    />
  );
}

/** Underline tabs for pane headers (editor, preview). */
export function PaneTabsList({ className, ...props }: T.TabsListProps) {
  return (
    <T.List
      className={cn('flex h-11 shrink-0 items-stretch gap-5 border-b border-border px-4', className)}
      {...props}
    />
  );
}

export function PaneTabsTrigger({ className, ...props }: T.TabsTriggerProps) {
  return (
    <T.Trigger
      className={cn(
        '-mb-px flex cursor-pointer items-center gap-1.5 border-b-2 border-transparent text-sm font-medium text-fg-3 transition-colors hover:text-fg-2',
        'data-[state=active]:border-brand data-[state=active]:text-fg [&_svg]:size-4',
        className,
      )}
      {...props}
    />
  );
}
