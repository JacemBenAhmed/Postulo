import { Toaster as Sonner } from 'sonner';
import { useUi } from '@/lib/ui-store';

/** Toast host styled with the app tokens. Show one with `toast()` from 'sonner'. */
export function Toaster() {
  const theme = useUi((s) => s.theme);
  return (
    <Sonner
      theme={theme}
      position="bottom-right"
      richColors={false}
      toastOptions={{
        style: {
          background: 'var(--surface)',
          color: 'var(--text)',
          border: '1px solid var(--border)',
          borderRadius: 12,
          boxShadow: 'var(--shadow-pop)',
          fontSize: 14,
        },
        classNames: {
          description: '!text-[var(--text-2)]',
          actionButton: '!bg-[var(--brand)] !text-[var(--brand-fg)] !rounded-md !font-medium',
        },
      }}
    />
  );
}
