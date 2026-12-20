import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export const FAQS = [
  { q: 'Who can borrow equipment?', a: 'Any full-time student with an active student account. Some items, like drones and the MacBook Pro, also need supervisor approval or a safety briefing — it\u2019s listed under “Borrowing requirements” on each item.' },
  { q: 'How long can I keep something?', a: 'Each item has its own maximum loan period, shown on the card (for example 5 days for cameras, 14 days for IoT boards). You can request one extension of up to 7 days while an item is on loan, as long as nobody else has choped it.' },
  { q: 'Does a request mean the item is mine?', a: 'Not yet. A request is pending until the equipment team approves it and allocates a specific unit. You\u2019ll get a notification and a digital collection pass once it\u2019s approved.' },
  { q: 'When can I collect and return?', a: 'Counters are open on weekdays only, so collection and return dates must fall on a weekday. The earliest you can collect is the next working day. Check the counter hours on the item page.' },
  { q: 'What happens if I return late?', a: 'You\u2019ll receive daily overdue reminders and won\u2019t be able to make new requests until the item is back. Repeated late returns are reviewed by the equipment team.' },
  { q: 'What if something breaks?', a: 'Tell the counter staff when you return it. Staff record the condition of every item before and after each loan, so honest reporting keeps everyone protected.' },
];

export function Faq({ items = FAQS, className }) {
  const [open, setOpen] = useState(0);
  const base = useId();
  return (
    <div className={cn('divide-y divide-line rounded-[24px] bg-white ring-1 ring-line', className)}>
      {items.map((f, i) => {
        const on = open === i;
        return (
          <div key={f.q}>
            <h3>
              <button
                type="button"
                aria-expanded={on}
                aria-controls={`${base}-${i}`}
                id={`${base}-h-${i}`}
                onClick={() => setOpen(on ? -1 : i)}
                className="flex w-full items-center justify-between gap-4 px-5 py-5 text-left font-display text-[16px] font-bold text-ink sm:px-6"
              >
                {f.q}
                <ChevronDown className={cn('size-5 shrink-0 text-ink-3 transition-transform duration-200', on && 'rotate-180')} aria-hidden />
              </button>
            </h3>
            <div id={`${base}-${i}`} role="region" aria-labelledby={`${base}-h-${i}`} className={cn('grid transition-[grid-template-rows] duration-300', on ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
              <div className="overflow-hidden">
                <p className="px-5 pb-5 text-[15px] leading-relaxed text-ink-2 sm:px-6">{f.a}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
