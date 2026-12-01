import * as M from '@radix-ui/react-dropdown-menu';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export const DropdownMenu = M.Root;
export const DropdownMenuTrigger = M.Trigger;

export function DropdownMenuContent({ className, align = 'end', ...props }: M.DropdownMenuContentProps) {
  return (
    <M.Portal>
      <M.Content
        align={align}
        sideOffset={6}
        className={cn('z-50 min-w-[220px] rounded-xl border border-border bg-surface p-1.5 shadow-pop', className)}
        {...props}
      />
    </M.Portal>
  );
}

export function DropdownMenuItem({
  icon,
  className,
  children,
  ...props
}: M.DropdownMenuItemProps & { icon?: ReactNode }) {
  return (
    <M.Item
      className={cn(
        'flex h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm text-fg-2 outline-none data-[highlighted]:bg-surface-2 data-[highlighted]:text-fg [&_svg]:size-4 [&_svg]:text-fg-3',
        className,
      )}
      {...props}
    >
      {icon}
      {children}
    </M.Item>
  );
}

export const DropdownMenuSeparator = () => <M.Separator className="-mx-1.5 my-1.5 h-px bg-border" />;

export function DropdownMenuLabel({ children }: { children: ReactNode }) {
  return <M.Label className="px-2.5 pt-1.5 pb-1 text-xs font-medium text-fg-3">{children}</M.Label>;
}
