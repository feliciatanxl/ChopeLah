import { useEffect, useId, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CircleCheck, CircleExclamationPoint, Info, X, RotateCcw } from 'lucide-react';
import { cn, initials } from '@/lib/utils';
import { useToasts } from '@/store/toast';
import { Mascot } from '@/components/brand/Mascot';
import { Button } from './Button';

/* ------------------------------------------------------------------ Tooltip */
export function Tooltip({ content, children, side = 'top' }) {
  const [show, setShow] = useState(false);
  const id = useId();
  return (
    <span className="relative inline-flex" onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)} onFocus={() => setShow(true)} onBlur={() => setShow(false)} aria-describedby={show ? id : undefined}>
      {children}
      <AnimatePresence>
        {show && (
          <motion.span
            id={id}
            role="tooltip"
            initial={{ opacity: 0, y: side === 'top' ? 4 : -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className={cn('pointer-events-none absolute left-1/2 z-50 w-max max-w-[240px] -translate-x-1/2 rounded-lg bg-navy-900 px-2.5 py-1.5 text-xs font-medium leading-snug text-white shadow-md', side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2')}
          >
            {content}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

/* ------------------------------------------------------------------ Toasts */
export function Toaster() {
  const { toasts, dismiss } = useToasts();
  return (
    <div aria-live="polite" aria-atomic="false" className="pointer-events-none fixed inset-x-0 bottom-0 z-[90] flex flex-col items-center gap-2 p-4 sm:bottom-auto sm:left-auto sm:right-0 sm:top-0 sm:items-end sm:p-6">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <ToastItem key={t.id} t={t} onDismiss={() => dismiss(t.id)} />
        ))}
      </AnimatePresence>
    </div>
  );
}
function ToastItem({ t, onDismiss }) {
  const Icon = t.tone === 'error' ? CircleExclamationPoint : t.tone === 'info' ? Info : CircleCheck;
  const color = t.tone === 'error' ? 'text-danger' : t.tone === 'info' ? 'text-cobalt-500' : 'text-success';
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  useEffect(() => {
    const h = setTimeout(() => dismissRef.current(), t.duration);
    return () => clearTimeout(h);
  }, [t.duration]);
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }}
      role={t.tone === 'error' ? 'alert' : 'status'}
      className="pointer-events-auto flex w-full max-w-[380px] items-start gap-3 rounded-2xl bg-white p-4 shadow-lg ring-1 ring-line"
    >
      <Icon className={cn('mt-0.5 size-5 shrink-0', color)} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">{t.title}</p>
        {t.description && <p className="mt-0.5 text-[13px] text-ink-3">{t.description}</p>}
        {t.action && (
          <button type="button" className="mt-2 text-[13px] font-semibold text-cobalt-600 hover:underline" onClick={() => { t.action.onClick(); onDismiss(); }}>
            {t.action.label}
          </button>
        )}
      </div>
      <button type="button" onClick={onDismiss} className="-m-1 rounded-md p-1 text-ink-4 hover:bg-mist hover:text-ink" aria-label="Dismiss notification">
        <X className="size-4" aria-hidden />
      </button>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ Tabs / segmented */
export function Tabs({ tabs, value, onChange, className, size = 'md' }) {
  const id = useId();
  const onKey = (e, i) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    onChange(tabs[next].id);
    document.getElementById(`${id}-${tabs[next].id}`)?.focus();
  };
  return (
    <div role="tablist" className={cn('scrollbar-none -mb-px flex gap-1 overflow-x-auto border-b border-line', className)}>
      {tabs.map((t, i) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            id={`${id}-${t.id}`}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onKeyDown={(e) => onKey(e, i)}
            onClick={() => onChange(t.id)}
            className={cn('relative flex shrink-0 items-center gap-2 px-3 font-display font-semibold transition-colors', size === 'sm' ? 'h-10 text-[13px]' : 'h-12 text-sm', active ? 'text-ink' : 'text-ink-3 hover:text-ink')}
          >
            {t.label}
            {t.count != null && <span className={cn('num rounded-md px-1.5 text-[11px] leading-5', active ? 'bg-cobalt-500 text-white' : 'bg-mist text-ink-3')}>{t.count}</span>}
            {active && <motion.span layoutId={`${id}-ink`} className="absolute inset-x-2 -bottom-px h-[2.5px] rounded-full bg-cobalt-500" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
          </button>
        );
      })}
    </div>
  );
}

export function Segmented({ options, value, onChange, label, className, size = 'md' }) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cn('inline-flex rounded-xl bg-mist p-1', className)}>
      {options.map((o) => {
        const active = o.id === value;
        const Icon = o.icon;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={o.label}
            title={o.label}
            onClick={() => onChange(o.id)}
            className={cn('relative flex items-center justify-center gap-1.5 rounded-[9px] font-display text-[13px] font-semibold transition-colors', size === 'sm' ? 'h-7 px-2' : 'h-8 px-3', active ? 'text-ink' : 'text-ink-3 hover:text-ink')}
          >
            {active && <motion.span layoutId={`${id}-seg`} className="absolute inset-0 rounded-[9px] bg-white shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
            <span className="relative flex items-center gap-1.5">
              {Icon && <Icon className="size-4" aria-hidden />}
              {!o.iconOnly && o.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ Feedback */
export function Skeleton({ className }) {
  return <div className={cn('skeleton rounded-xl', className)} aria-hidden />;
}

export function EmptyState({ title, description, action, mood = 'calm', prop = 'none', compact, className }) {
  return (
    <div className={cn('flex flex-col items-center text-center', compact ? 'py-8' : 'py-14', className)}>
      <Mascot size={compact ? 84 : 120} mood={mood} prop={prop} pose={prop !== 'none' ? 'hold' : 'idle'} />
      <h3 className={cn('mt-4 font-bold', compact ? 'text-base' : 'text-lg')}>{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm text-ink-3">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = 'Something went wrong', description, onRetry }) {
  return (
    <div role="alert" className="flex flex-col items-center py-14 text-center">
      <Mascot size={112} mood="worried" />
      <h3 className="mt-4 text-lg font-bold">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm text-ink-3">{description}</p>}
      {onRetry && (
        <Button className="mt-5" variant="secondary" leftIcon={RotateCcw} onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Avatar */
export function Avatar({ user, size = 36, className }) {
  const hue = user?.avatarHue ?? 228;
  return (
    <span
      className={cn('grid shrink-0 place-items-center rounded-full font-display font-bold text-white', className)}
      style={{ width: size, height: size, fontSize: size * 0.38, background: `linear-gradient(135deg, hsl(${hue} 80% 62%), hsl(${(hue + 30) % 360} 70% 45%))` }}
      aria-hidden
    >
      {initials(user?.name ?? '?')}
    </span>
  );
}

/* ------------------------------------------------------------------ Section heading */
export function PageHeader({ title, description, actions, eyebrow, className }) {
  return (
    <div className={cn('flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
        <h1 className="text-[26px] font-extrabold leading-tight sm:text-[30px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[15px] text-ink-3">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className, children, as: As = 'div', ...props }) {
  return (
    <As className={cn('rounded-[20px] bg-white ring-1 ring-line', className)} {...props}>
      {children}
    </As>
  );
}

export function KeyValue({ label, children, className }) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-[12px] font-medium uppercase tracking-wide text-ink-4">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-semibold text-ink">{children}</dd>
    </div>
  );
}
