import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
type Size = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  /** Shows a spinner and disables the button. */
  loading?: boolean;
  /** Render the child element (e.g. a router <Link>) with button styles. */
  asChild?: boolean;
}

const variants: Record<Variant, string> = {
  primary: 'bg-brand text-brand-fg shadow-card hover:bg-brand-hover',
  secondary:
    'bg-surface text-fg border border-border shadow-card hover:bg-surface-2 hover:border-border-strong',
  soft: 'bg-brand-soft text-brand-ink hover:bg-brand-soft/70 dark:hover:bg-brand-soft/80',
  ghost: 'text-fg-2 hover:bg-surface-2 hover:text-fg',
  danger: 'bg-surface text-danger border border-border hover:bg-danger-soft hover:border-danger/30',
};

const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 gap-1.5 text-xs rounded-md [&_svg]:size-3.5',
  md: 'h-9 px-3.5 gap-2 text-sm rounded-lg [&_svg]:size-4',
  lg: 'h-11 px-5 gap-2 text-base rounded-lg [&_svg]:size-4',
  icon: 'size-9 justify-center rounded-lg [&_svg]:size-4',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'secondary', size = 'md', loading, asChild, className, children, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        disabled={disabled || loading}
        className={cn(
          'inline-flex shrink-0 cursor-pointer items-center font-medium whitespace-nowrap transition-colors select-none',
          'disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0',
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading && <Loader2 className="animate-spin" />}
            {children}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = 'Button';
