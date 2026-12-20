import { cn } from '@/lib/utils';
import { STATUS_META, UNIT_STATUS_META } from '@/domain/constants';

const tones = {
  neutral: 'bg-mist text-ink-2',
  brand: 'bg-cobalt-50 text-cobalt-700',
  info: 'bg-info-soft text-info',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  yellow: 'bg-butter-200 text-navy-900',
  dark: 'bg-navy-900 text-white',
};
const dots = {
  neutral: 'bg-ink-4',
  brand: 'bg-cobalt-500',
  info: 'bg-info',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  yellow: 'bg-butter-600',
  dark: 'bg-butter-300',
};

export function Badge({ tone = 'neutral', dot = false, className, children, size = 'md' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md font-semibold',
        size === 'sm' ? 'h-5 px-1.5 text-[11px]' : 'h-6 px-2 text-xs',
        tones[tone],
        className,
      )}
    >
      {dot && <span className={cn('size-1.5 rounded-full', dots[tone])} aria-hidden />}
      {children}
    </span>
  );
}

export function StatusBadge({ status, short = false, className, size }) {
  const meta = STATUS_META[status] ?? { label: status, tone: 'neutral' };
  return (
    <Badge tone={meta.tone} dot size={size} className={className}>
      {short ? meta.short : meta.label}
    </Badge>
  );
}

export function UnitStatusBadge({ status, className }) {
  const meta = UNIT_STATUS_META[status] ?? { label: status, tone: 'neutral' };
  return (
    <Badge tone={meta.tone} dot className={className}>
      {meta.label}
    </Badge>
  );
}

/** Availability phrasing used across cards, panels and lists. */
export function AvailabilityBadge({ free, total, className, size }) {
  if (total === 0) return <Badge tone="neutral" className={className} size={size}>Not in stock</Badge>;
  if (free === 0) return <Badge tone="danger" dot className={className} size={size}>Fully choped</Badge>;
  if (free <= Math.max(1, Math.floor(total * 0.25))) return <Badge tone="warning" dot className={className} size={size}>{free} left</Badge>;
  return <Badge tone="success" dot className={className} size={size}>{free} available</Badge>;
}
