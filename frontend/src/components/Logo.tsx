import { cn } from '@/lib/cn';

/** Postulo mark: a "P" whose bowl ends in a dot — an application sent. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden>
      <rect width="32" height="32" rx="9" className="fill-brand" />
      <path
        d="M11 24V8.5h6.2a5 5 0 0 1 0 10H11"
        fill="none"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-brand-fg"
      />
      <circle cx="22.5" cy="23.5" r="2.2" className="fill-brand-line dark:fill-brand-fg" />
    </svg>
  );
}

export function Logo({ collapsed, className }: { collapsed?: boolean; className?: string }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <LogoMark />
      {!collapsed && <span className="text-[17px] font-semibold tracking-[-0.02em] text-fg">Postulo</span>}
    </span>
  );
}
