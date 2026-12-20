import { forwardRef, useId } from 'react';
import { ChevronDown, CircleExclamationPoint, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

const control =
  'w-full rounded-xl bg-white text-[15px] text-ink ring-1 ring-inset ring-line-strong placeholder:text-ink-4 transition-shadow duration-150 hover:ring-ink-4 focus:outline-none focus:ring-2 focus:ring-cobalt-500 disabled:cursor-not-allowed disabled:bg-mist disabled:text-ink-3 aria-[invalid=true]:ring-danger aria-[invalid=true]:focus:ring-danger';

export function Label({ htmlFor, children, optional, className }) {
  return (
    <label htmlFor={htmlFor} className={cn('mb-1.5 flex items-baseline justify-between text-sm font-semibold text-ink', className)}>
      <span>{children}</span>
      {optional && <span className="text-xs font-normal text-ink-3">Optional</span>}
    </label>
  );
}

export function FieldError({ id, children }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 flex items-start gap-1.5 text-[13px] font-medium text-danger">
      <CircleExclamationPoint className="mt-px size-3.5 shrink-0" aria-hidden />
      {children}
    </p>
  );
}

/** Label + control + hint + error with correct aria wiring. */
export function FormField({ label, hint, error, optional, children, className }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  const describedBy = [hint && hintId, error && errId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={className}>
      {label && (
        <Label htmlFor={id} optional={optional}>
          {label}
        </Label>
      )}
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })}
      {hint && !error && (
        <p id={hintId} className="mt-1.5 text-[13px] text-ink-3">
          {hint}
        </p>
      )}
      <FieldError id={errId}>{error}</FieldError>
    </div>
  );
}

export const Input = forwardRef(function Input({ className, icon: Icon, size = 'md', ...props }, ref) {
  return (
    <div className="relative">
      {Icon && <Icon className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-ink-3" aria-hidden />}
      <input ref={ref} className={cn(control, size === 'lg' ? 'h-12' : size === 'sm' ? 'h-9 text-sm' : 'h-11', Icon ? 'pl-10 pr-3.5' : 'px-3.5', className)} {...props} />
    </div>
  );
});

export const Textarea = forwardRef(function Textarea({ className, rows = 4, ...props }, ref) {
  return <textarea ref={ref} rows={rows} className={cn(control, 'resize-y px-3.5 py-3 leading-relaxed', className)} {...props} />;
});

export const Select = forwardRef(function Select({ className, children, size = 'md', ...props }, ref) {
  return (
    <div className="relative">
      <select ref={ref} className={cn(control, 'appearance-none pl-3.5 pr-10', size === 'sm' ? 'h-9 text-sm' : 'h-11', className)} {...props}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
    </div>
  );
});

export function Checkbox({ checked, onChange, label, description, className, id: idProp, ...props }) {
  const autoId = useId();
  const id = idProp ?? autoId;
  return (
    <label htmlFor={id} className={cn('group flex cursor-pointer items-start gap-3', className)}>
      <span className="relative mt-0.5 grid size-5 shrink-0 place-items-center">
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange?.(e.target.checked, e)} className="peer size-5 cursor-pointer appearance-none rounded-md bg-white ring-1 ring-inset ring-line-strong transition checked:bg-cobalt-500 checked:ring-cobalt-500 hover:ring-ink-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt-500" {...props} />
        <Check className="pointer-events-none absolute size-3.5 text-white opacity-0 peer-checked:opacity-100" strokeWidth={3} aria-hidden />
      </span>
      {(label || description) && (
        <span className="min-w-0">
          {label && <span className="block text-sm font-medium text-ink">{label}</span>}
          {description && <span className="block text-[13px] text-ink-3">{description}</span>}
        </span>
      )}
    </label>
  );
}

export function Switch({ checked, onChange, label, description, disabled }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-[13px] text-ink-3">{description}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn('relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors duration-200 disabled:opacity-50', checked ? 'bg-cobalt-500' : 'bg-line-strong')}
      >
        <span className={cn('absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform duration-200', checked && 'translate-x-5')} />
      </button>
    </div>
  );
}
