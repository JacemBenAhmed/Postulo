import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import { cn } from '@/lib/cn';

export { Panel, PanelGroup };

/** Thin divider with a wider invisible grab area; turns brand-coloured while dragging. */
export function ResizeHandle({ className }: { className?: string }) {
  return (
    <PanelResizeHandle
      className={cn(
        'relative w-px bg-border transition-colors',
        'data-[resize-handle-state=hover]:bg-border-strong data-[resize-handle-state=drag]:bg-brand',
        "before:absolute before:inset-y-0 before:-left-1.5 before:w-3 before:content-['']",
        className,
      )}
    />
  );
}
