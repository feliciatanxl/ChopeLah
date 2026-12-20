import { forwardRef } from 'react';
import { Link } from 'react-router';
import { LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

const base =
  'relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-display font-semibold transition-[background-color,color,box-shadow,transform,border-color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt-500 disabled:pointer-events-none disabled:opacity-50 active:translate-y-px';

const variants = {
  primary: 'bg-cobalt-500 text-white shadow-[0_1px_0_rgb(255_255_255/0.2)_inset,0_1px_2px_rgb(16_24_40/0.12)] hover:bg-cobalt-600',
  dark: 'bg-navy-900 text-white hover:bg-navy-800',
  yellow: 'bg-butter-300 text-navy-900 hover:bg-butter-400',
  secondary: 'bg-white text-ink ring-1 ring-inset ring-line-strong hover:bg-mist hover:ring-ink-4',
  soft: 'bg-cobalt-50 text-cobalt-700 hover:bg-cobalt-100',
  ghost: 'text-ink-2 hover:bg-mist hover:text-ink',
  danger: 'bg-danger text-white hover:bg-[#a51f1f]',
  'danger-soft': 'bg-danger-soft text-danger hover:bg-[#fbdcdc]',
  link: 'text-cobalt-600 underline-offset-4 hover:underline px-0 h-auto',
};

const sizes = {
  sm: 'h-8 rounded-[10px] px-3 text-[13px]',
  md: 'h-10 rounded-xl px-4 text-sm',
  lg: 'h-12 rounded-[14px] px-5 text-[15px]',
  xl: 'h-14 rounded-2xl px-6 text-base',
  icon: 'h-10 w-10 rounded-xl',
  'icon-sm': 'h-8 w-8 rounded-[10px]',
};

export function buttonClasses({ variant = 'primary', size = 'md', className } = {}) {
  return cn(base, variants[variant], sizes[size], variant === 'link' && 'h-auto px-0', className);
}

export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', loading = false, disabled, className, children, leftIcon: L, rightIcon: R, type = 'button', ...props },
  ref,
) {
  return (
    <button ref={ref} type={type} className={buttonClasses({ variant, size, className })} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : L ? <L className="size-[18px] shrink-0" aria-hidden /> : null}
      {children}
      {R && !loading ? <R className="size-[18px] shrink-0" aria-hidden /> : null}
    </button>
  );
});

export function ButtonLink({ to, variant = 'primary', size = 'md', className, children, leftIcon: L, rightIcon: R, ...props }) {
  return (
    <Link to={to} className={buttonClasses({ variant, size, className })} {...props}>
      {L ? <L className="size-[18px] shrink-0" aria-hidden /> : null}
      {children}
      {R ? <R className="size-[18px] shrink-0" aria-hidden /> : null}
    </Link>
  );
}

export const IconButton = forwardRef(function IconButton({ label, icon: Icon, size = 'icon', variant = 'ghost', className, badge, ...props }, ref) {
  return (
    <button ref={ref} type="button" aria-label={label} title={label} className={buttonClasses({ variant, size, className })} {...props}>
      <Icon className={size === 'icon-sm' ? 'size-4' : 'size-5'} aria-hidden />
      {badge ? (
        <span className="absolute -right-0.5 -top-0.5 grid min-w-[18px] place-items-center rounded-full bg-danger px-1 text-[10px] font-bold leading-[18px] text-white ring-2 ring-white">
          {badge > 9 ? '9+' : badge}
        </span>
      ) : null}
    </button>
  );
});
