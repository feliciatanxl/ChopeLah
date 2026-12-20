import { useEffect, useMemo, useRef, useState } from 'react';
import { DayPicker } from 'react-day-picker';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarDays, X } from 'lucide-react';
import { addDays, dateToISO, formatDayDate, isoToDate, isWeekend, loanDays, todayISO } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { Drawer } from './Overlay';
import { Button } from './Button';

/**
 * Range calendar built on react-day-picker (keyboard and screen-reader
 * accessible). `booked` and `limited` are sets of ISO dates.
 */
export function RangeCalendar({ value, onChange, min, max, booked = new Set(), limited = new Set(), weekdaysOnly = true, months = 1, className }) {
  const selected = value?.start ? { from: isoToDate(value.start), to: value.end ? isoToDate(value.end) : undefined } : undefined;
  const disabled = [
    (d) => {
      const iso = dateToISO(d);
      if (min && iso < min) return true;
      if (max && iso > max) return true;
      if (weekdaysOnly && isWeekend(iso)) return true;
      return booked.has(iso);
    },
  ];
  const modifiers = {
    booked: (d) => booked.has(dateToISO(d)),
    limited: (d) => limited.has(dateToISO(d)),
  };
  return (
    <DayPicker
      mode="range"
      selected={selected}
      onSelect={(_range, triggerDate) => {
        // Predictable two-tap selection: first tap = collect, second tap = return.
        const d = dateToISO(triggerDate);
        if (!value?.start || value?.end) onChange({ start: d, end: '' });
        else if (d < value.start) onChange({ start: d, end: '' });
        else onChange({ start: value.start, end: d });
      }}
      disabled={disabled}
      modifiers={modifiers}
      modifiersClassNames={{ booked: 'rdp-booked', limited: 'rdp-limited' }}
      numberOfMonths={months}
      startMonth={min ? isoToDate(min) : undefined}
      endMonth={max ? isoToDate(max) : undefined}
      defaultMonth={selected?.from ?? (min ? isoToDate(min) : undefined)}
      weekStartsOn={1}
      showOutsideDays={false}
      className={className}
    />
  );
}

export function CalendarLegend({ className, align = 'center' }) {
  return (
    <div className={cn('@container w-full', className)}>
      <div
        className={cn(
          'grid w-fit grid-cols-2 gap-x-5 gap-y-1.5 text-[11.5px] text-ink-3 @[340px]:flex @[340px]:w-full @[340px]:flex-nowrap @[340px]:items-center @[340px]:gap-x-3',
          align === 'center' ? 'mx-auto @[340px]:justify-center' : '@[340px]:justify-start',
        )}
      >
        <span className="flex items-center gap-1.5 whitespace-nowrap"><span className="size-3 shrink-0 rounded bg-cobalt-500" />Selected</span>
        <span className="flex items-center gap-1.5 whitespace-nowrap"><span className="relative size-3 shrink-0 rounded bg-white ring-1 ring-line"><span className="absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-warning" /></span>Few left</span>
        <span className="flex items-center gap-1.5 whitespace-nowrap"><span className="size-3 shrink-0 rounded bg-[repeating-linear-gradient(135deg,#fff_0_2px,#e4e7ec_2px_3px)] ring-1 ring-line" />Fully choped</span>
        <span className="flex items-center gap-1.5 whitespace-nowrap"><span className="size-3 shrink-0 rounded bg-mist" />Counter closed</span>
      </div>
    </div>
  );
}

/**
 * Two-part "Collect / Return" field that opens the range calendar in a
 * popover (desktop) or bottom sheet (mobile).
 */
export function DateRangeField({ value, onChange, min, max, booked, limited, className, compact, labels = ['Collect', 'Return'], tone = 'default', onOpenChange }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const wrapRef = useRef(null);
  const minDate = min ?? addDays(todayISO(), 1);

  useEffect(() => onOpenChange?.(open), [open, onOpenChange]);

  useEffect(() => {
    if (!open || !isDesktop) return undefined;
    const onDoc = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, isDesktop]);

  const openPicker = () => {
    setDraft(value);
    setOpen(true);
  };
  const apply = (v) => {
    onChange(v);
    if (v.start && v.end) setOpen(false);
  };
  const days = value?.start && value?.end ? loanDays(value.start, value.end) : null;
  const summary = useMemo(() => (days ? `${days} day${days > 1 ? 's' : ''}` : null), [days]);

  const trigger = (
    <div className={cn('grid grid-cols-2 overflow-hidden rounded-2xl', tone === 'bare' ? '' : 'bg-white ring-1 ring-line-strong', className)}>
      {[0, 1].map((i) => {
        const v = i === 0 ? value?.start : value?.end;
        return (
          <button
            key={i}
            type="button"
            onClick={openPicker}
            aria-haspopup="dialog"
            aria-expanded={open}
            className={cn('group flex min-w-0 flex-col items-start justify-center px-4 text-left transition-colors hover:bg-mist focus-visible:bg-mist', compact ? 'py-2' : tone === 'bare' ? 'py-2.5' : 'py-3', i === 1 && 'border-l border-line')}
          >
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">{labels[i]}</span>
            <span className={cn('mt-0.5 truncate text-[15px] font-semibold', v ? 'text-ink' : 'text-ink-4')}>{v ? formatDayDate(v) : 'Add date'}</span>
          </button>
        );
      })}
    </div>
  );

  const body = (
    <div className="p-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-ink">
          {!draft?.start ? 'Pick your collection day' : !value?.end ? 'Now pick your return day' : `${formatDayDate(value.start)} → ${formatDayDate(value.end)}`}
        </p>
        {summary && <span className="num rounded-md bg-cobalt-50 px-2 py-0.5 text-xs font-semibold text-cobalt-700">{summary}</span>}
      </div>
      <RangeCalendar
        value={value}
        onChange={(v) => {
          setDraft(v);
          apply(v);
        }}
        min={minDate}
        max={max}
        booked={booked}
        limited={limited}
        months={isDesktop ? 2 : 1}
      />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <CalendarLegend align="start" className="min-w-0 flex-1" />
        <div className="flex gap-2">
          {(value?.start || value?.end) && (
            <Button size="sm" variant="ghost" onClick={() => onChange({ start: '', end: '' })}>
              Clear
            </Button>
          )}
          <Button size="sm" onClick={() => setOpen(false)}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div ref={wrapRef} className="relative">
      {trigger}
      {isDesktop ? (
        <AnimatePresence>
          {open && (
            <motion.div
              role="dialog"
              aria-label="Choose loan dates"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="absolute left-0 z-50 mt-2 w-max max-w-[calc(100vw-48px)] rounded-[22px] bg-white shadow-lg ring-1 ring-line"
            >
              {body}
            </motion.div>
          )}
        </AnimatePresence>
      ) : (
        <Drawer open={open} onClose={() => setOpen(false)} side="bottom" title="Choose loan dates">
          {body}
        </Drawer>
      )}
    </div>
  );
}

export function ClearDatesButton({ onClick }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1 text-xs font-semibold text-ink-3 hover:text-ink">
      <X className="size-3.5" aria-hidden /> Clear dates
    </button>
  );
}

export { CalendarDays };
