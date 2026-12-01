import { forwardRef, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

/** Native select (keyboard and mobile friendly), styled like the inputs. */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <div className={cn('relative', className)}>
      <select
        ref={ref}
        className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-border bg-surface pr-9 pl-3 text-sm text-fg shadow-card transition-[border-color,box-shadow] hover:border-border-strong focus:border-brand focus:shadow-[var(--ring)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-3 right-3 size-4 text-fg-3" />
    </div>
  ),
);
Select.displayName = 'Select';

/** Two or three options side by side (e.g. FR / EN). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'h-8 cursor-pointer rounded-md px-3 text-sm font-medium transition-colors',
            value === o.value ? 'bg-surface text-fg shadow-card' : 'text-fg-2 hover:text-fg',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
