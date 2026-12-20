import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Search, CalendarCheck, QrCode, Undo2, Check, MapPin, Bell } from 'lucide-react';
import { Mascot } from '@/components/brand/Mascot';
import { artUrl } from '@/components/equipment/EquipmentImage';
import { cn } from '@/lib/utils';

const STEPS = [
  { id: 1, icon: Search, title: 'Find your gear', body: 'Search by product or start from your project. Live unit counts show what\u2019s actually on the shelf.', mascot: { mood: 'wow', prop: 'magnifier' } },
  { id: 2, icon: CalendarCheck, title: 'Chope your dates', body: 'Pick collection and return days. Fully booked days are struck out, and we suggest the next free slot.', mascot: { mood: 'happy', pose: 'wave' } },
  { id: 3, icon: QrCode, title: 'Collect from campus', body: 'Once staff approve, show your digital collection pass at the counter. Your exact unit is waiting.', mascot: { mood: 'wink', prop: 'ticket' } },
  { id: 4, icon: Undo2, title: 'Return on time', body: 'We\u2019ll remind you the day before it\u2019s due. Return to the same counter and it\u2019s ready for the next person.', mascot: { mood: 'calm', prop: 'clock' } },
];

function StepVisual({ step }) {
  if (step === 1)
    return (
      <div className="w-full max-w-[330px] rounded-2xl bg-white p-3 shadow-lg ring-1 ring-line">
        <div className="flex h-11 items-center gap-2 rounded-xl bg-mist px-3 text-sm font-semibold text-ink">
          <Search className="size-4 text-ink-3" aria-hidden /> wireless mic<span className="h-4 w-px animate-pulse bg-cobalt-500" />
        </div>
        {[
          ['mic-rode-wireless-go', 'Rode Wireless GO II', '3 of 5 free'],
          ['mic-dji-mic-2', 'DJI Mic 2', '4 of 4 free'],
        ].map(([art, name, n]) => (
          <div key={name} className="mt-2 flex items-center gap-3 rounded-xl px-1.5 py-1.5">
            <img src={artUrl(art)} alt="" className="size-12 rounded-lg bg-butter-100 object-contain p-1" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{name}</p>
              <p className="text-xs font-medium text-success">{n}</p>
            </div>
          </div>
        ))}
      </div>
    );
  if (step === 2)
    return (
      <div className="w-full max-w-[330px] rounded-2xl bg-white p-4 shadow-lg ring-1 ring-line">
        <p className="font-display text-sm font-bold">June</p>
        <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs font-semibold">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
            <span key={i} className="text-ink-4">{d}</span>
          ))}
          {Array.from({ length: 21 }, (_, i) => {
            const d = i + 1;
            const inRange = d >= 9 && d <= 11;
            const booked = d === 4 || d === 5 || d === 17;
            const weekend = i % 7 >= 5;
            return (
              <span key={i} className={cn('grid h-8 place-items-center rounded-lg num', inRange && (d === 9 || d === 11) ? 'bg-cobalt-500 text-white' : inRange ? 'bg-cobalt-50 text-cobalt-800' : booked ? 'text-ink-4 line-through decoration-danger/60' : weekend ? 'text-ink-4' : 'text-ink')}>
                {d}
              </span>
            );
          })}
        </div>
        <p className="mt-3 rounded-lg bg-success-soft px-3 py-2 text-xs font-semibold text-success">2 units free for 9 – 11 Jun</p>
      </div>
    );
  if (step === 3)
    return (
      <div className="w-full max-w-[300px] rounded-[22px] bg-white p-4 shadow-lg ring-1 ring-line">
        <div className="flex items-center justify-between">
          <span className="font-mono text-xs font-semibold text-ink-3">CL-7KQ2MX</span>
          <span className="rounded-md bg-cobalt-50 px-2 py-0.5 text-[11px] font-bold text-cobalt-700">Ready</span>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <img src={artUrl('camera-canon-r50')} alt="" className="size-14 rounded-xl bg-cobalt-50 object-contain p-1" />
          <div>
            <p className="text-sm font-bold">Canon EOS R50</p>
            <p className="flex items-center gap-1 text-xs text-ink-3"><MapPin className="size-3" aria-hidden />Media Loan Counter</p>
          </div>
        </div>
        <div className="perforation my-3 h-3 text-porcelain" />
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-4">Show at counter</p>
            <p className="font-mono text-base font-bold">CAM-006</p>
          </div>
          <QrCode className="size-14 text-navy-900" strokeWidth={1.3} aria-hidden />
        </div>
      </div>
    );
  return (
    <div className="w-full max-w-[330px] space-y-2">
      <div className="flex items-start gap-3 rounded-2xl bg-white p-3.5 shadow-lg ring-1 ring-line">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-warning-soft text-warning"><Bell className="size-4" aria-hidden /></span>
        <div>
          <p className="text-sm font-bold">Return tomorrow · Canon EOS R50</p>
          <p className="text-xs text-ink-3">Bring it to the Media Loan Counter by 5:30 pm.</p>
        </div>
      </div>
      <div className="ml-8 flex items-start gap-3 rounded-2xl bg-white p-3.5 shadow-md ring-1 ring-line">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-success-soft text-success"><Check className="size-4" aria-hidden /></span>
        <div>
          <p className="text-sm font-bold">Returned on time</p>
          <p className="text-xs text-ink-3">Shiok! Thanks for looking after it.</p>
        </div>
      </div>
    </div>
  );
}

export function HowItWorks() {
  const [step, setStep] = useState(1);
  const current = STEPS[step - 1];
  return (
    <section id="how-it-works" aria-labelledby="hiw-title" className="container-page mt-28 scroll-mt-24">
      <div className="max-w-2xl">
        <p className="eyebrow">How it works</p>
        <h2 id="hiw-title" className="mt-3 text-[34px] font-extrabold leading-[1.08] sm:text-[42px]">
          Four steps. No spreadsheets.
        </h2>
      </div>
      <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-10">
        <ol className="flex flex-col gap-2" aria-label="Borrowing steps">
          {STEPS.map((s) => {
            const on = s.id === step;
            const Icon = s.icon;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  aria-current={on ? 'step' : undefined}
                  onClick={() => setStep(s.id)}
                  onMouseEnter={() => setStep(s.id)}
                  className={cn('flex w-full gap-4 rounded-[22px] p-4 text-left transition-colors sm:p-5', on ? 'bg-white shadow-md ring-1 ring-line' : 'hover:bg-white/60')}
                >
                  <span className={cn('grid size-11 shrink-0 place-items-center rounded-2xl font-display text-base font-extrabold transition-colors', on ? 'bg-cobalt-500 text-white' : 'bg-mist text-ink-3')}>
                    {on ? <Icon className="size-5" aria-hidden /> : s.id}
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-baseline gap-2">
                      <span className="num text-xs font-bold text-ink-4">0{s.id}</span>
                      <span className="font-display text-lg font-bold text-ink">{s.title}</span>
                    </span>
                    <span className={cn('grid transition-[grid-template-rows] duration-300', on ? 'grid-rows-[1fr]' : 'grid-rows-[0fr] lg:grid-rows-[1fr]')}>
                      <span className="overflow-hidden">
                        <span className={cn('mt-1 block text-[15px] leading-relaxed', on ? 'text-ink-2' : 'text-ink-3')}>{s.body}</span>
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="relative flex min-h-[420px] items-center justify-center overflow-hidden rounded-[32px] bg-butter-200 p-8">
          <div className="absolute -right-16 -top-16 size-64 rounded-full bg-butter-300" aria-hidden />
          <div className="absolute -bottom-24 -left-10 size-72 rounded-full bg-white/40" aria-hidden />
          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="relative flex w-full flex-col items-center gap-6 sm:flex-row sm:justify-center">
              <StepVisual step={step} />
              <Mascot size={130} mood={current.mascot.mood} pose={current.mascot.pose ?? 'idle'} prop={current.mascot.prop ?? 'none'} className="shrink-0 sm:-ml-6 sm:self-end" />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
