import { Check, X, Clock3, TriangleExclamationPoint } from 'lucide-react';
import { motion } from 'motion/react';
import { effectiveStatus } from '@/domain/availability';
import { formatDateTime, formatDayDate, todayISO } from '@/lib/dates';
import { cn } from '@/lib/utils';

const FLOW = [
  { id: 'pending', label: 'Requested' },
  { id: 'approved', label: 'Approved' },
  { id: 'ready', label: 'Ready for collection' },
  { id: 'on_loan', label: 'On loan' },
  { id: 'returned', label: 'Returned' },
];

/** Order-tracking style timeline built from the loan's history. */
export function LoanTimeline({ loan }) {
  const today = todayISO();
  const st = effectiveStatus(loan, today);
  const terminal = ['rejected', 'cancelled'].includes(loan.status);
  const reached = (id) => loan.history.some((h) => h.status === id);
  const at = (id) => [...loan.history].reverse().find((h) => h.status === id);

  const steps = FLOW.map((f) => ({ ...f, done: reached(f.id), entry: at(f.id) }));
  if (terminal) {
    const lastDone = steps.filter((s) => s.done).length;
    steps.splice(lastDone, steps.length - lastDone, { id: loan.status, label: loan.status === 'rejected' ? 'Not approved' : 'Cancelled', done: true, entry: at(loan.status), end: true });
  }
  if (st === 'overdue') {
    const i = steps.findIndex((s) => s.id === 'returned');
    steps.splice(i, 0, { id: 'overdue', label: 'Overdue', done: true, warn: true, entry: { at: null, note: `Was due ${formatDayDate(loan.end)}` } });
  }
  const currentIdx = steps.findIndex((s) => !s.done);

  return (
    <ol className="relative" aria-label="Loan progress">
      {steps.map((s, i) => {
        const isCurrent = i === currentIdx;
        const bad = s.end || s.warn;
        const Icon = s.end ? X : s.warn ? TriangleExclamationPoint : s.done ? Check : Clock3;
        return (
          <li key={s.id} className="relative flex gap-4 pb-7 last:pb-0">
            {i < steps.length - 1 && (
              <span className="absolute left-[15px] top-8 h-[calc(100%-32px)] w-[2px] overflow-hidden rounded-full bg-line" aria-hidden>
                <motion.span className={cn('block w-full', steps[i + 1].done ? (steps[i + 1].end || steps[i + 1].warn ? 'bg-danger' : 'bg-cobalt-500') : 'bg-transparent')} initial={{ height: 0 }} animate={{ height: '100%' }} transition={{ duration: 0.4, delay: i * 0.1 }} />
              </span>
            )}
            <motion.span
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: i * 0.08, type: 'spring', stiffness: 400, damping: 20 }}
              className={cn(
                'relative grid size-8 shrink-0 place-items-center rounded-full',
                s.done ? (bad ? 'bg-danger text-white' : 'bg-cobalt-500 text-white') : isCurrent ? 'bg-white text-cobalt-600 ring-2 ring-cobalt-500' : 'bg-white text-ink-4 ring-1 ring-line',
              )}
            >
              <Icon className="size-4" strokeWidth={s.done ? 3 : 2} aria-hidden />
              {isCurrent && <span className="absolute inset-0 animate-ping rounded-full ring-2 ring-cobalt-300" aria-hidden />}
            </motion.span>
            <div className="min-w-0 pt-1">
              <p className={cn('font-display text-[15px] font-bold', s.done ? (bad ? 'text-danger' : 'text-ink') : isCurrent ? 'text-ink' : 'text-ink-4')}>
                {s.label}
                {isCurrent && <span className="ml-2 rounded-md bg-cobalt-50 px-1.5 py-0.5 text-[11px] font-semibold text-cobalt-700">Next</span>}
              </p>
              {s.entry?.at && <p className="num mt-0.5 text-[13px] text-ink-3">{formatDateTime(s.entry.at)}{s.entry.by ? ` · ${s.entry.by}` : ''}</p>}
              {s.entry?.note && s.entry.note !== 'Request submitted' && <p className="mt-1 text-[13px] text-ink-2">{s.entry.note}</p>}
              {!s.done && s.id === 'ready' && <p className="mt-0.5 text-[13px] text-ink-3">Staff pack and check your unit</p>}
              {!s.done && s.id === 'on_loan' && <p className="mt-0.5 text-[13px] text-ink-3">From {formatDayDate(loan.start)}</p>}
              {!s.done && s.id === 'returned' && <p className="mt-0.5 text-[13px] text-ink-3">Due {formatDayDate(loan.end)}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
