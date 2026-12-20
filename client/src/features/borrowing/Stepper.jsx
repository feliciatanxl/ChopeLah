import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Stepper({ steps, current, className }) {
  return (
    <ol className={cn('flex items-center gap-2', className)} aria-label="Progress">
      {steps.map((s, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={s} className="flex flex-1 items-center gap-2" aria-current={active ? 'step' : undefined}>
            <span className={cn('grid size-7 shrink-0 place-items-center rounded-full font-display text-[12px] font-bold transition-colors', done ? 'bg-cobalt-500 text-white' : active ? 'bg-navy-900 text-white' : 'bg-white text-ink-4 ring-1 ring-line')}>
              {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : i + 1}
            </span>
            <span className={cn('hidden font-display text-[13px] font-semibold sm:inline', active ? 'text-ink' : done ? 'text-ink-2' : 'text-ink-4')}>
              {s}
              <span className="sr-only">{done ? ' (done)' : active ? ' (current)' : ''}</span>
            </span>
            {i < steps.length - 1 && (
              <span className="relative ml-1 h-[3px] flex-1 overflow-hidden rounded-full bg-line" aria-hidden>
                <motion.span className="absolute inset-y-0 left-0 rounded-full bg-cobalt-500" initial={false} animate={{ width: done ? '100%' : '0%' }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }} />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
