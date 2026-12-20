import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, MapPin, Clock3, PackageOpen, ShieldCheck, Pencil, Ticket, CircleExclamationPoint, Bell, Info } from 'lucide-react';
import { useDb, useEquipment, useEquipmentDetailQuery, useMyLoans } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { api, config } from '@/services';
import { ApiErrorBanner, ApiLoadingBlock } from '@/components/ui/ApiState';
import { toast } from '@/store/toast';
import { modelAvailability, validateDates } from '@/domain/availability';
import { formatDayDate, formatRange, loanDays, todayISO } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { Button, ButtonLink } from '@/components/ui/Button';
import { FormField, Input, Textarea, Select, Checkbox } from '@/components/ui/Field';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';
import { EmptyState } from '@/components/ui/Misc';
import { Mascot } from '@/components/brand/Mascot';
import { BorrowPanel } from '@/features/borrowing/BorrowPanel';
import { BorrowTicket } from '@/features/borrowing/BorrowTicket';
import { Stepper } from '@/features/borrowing/Stepper';
import { SuccessBurst } from '@/features/borrowing/SuccessBurst';

const STEPS = ['Dates', 'Details', 'Review', 'Confirm'];

export const PROJECT_TYPES = [
  { id: 'coursework', label: 'Module coursework' },
  { id: 'fyp', label: 'Final-year / major project' },
  { id: 'cca', label: 'CCA or student event' },
  { id: 'competition', label: 'Competition or hackathon' },
  { id: 'personal', label: 'Personal learning' },
];

export const detailsSchema = (needsSupervisor) =>
  z.object({
    purpose: z.string().trim().min(15, 'Tell staff a little more (at least 15 characters)').max(400, 'Keep it under 400 characters'),
    type: z.string().min(1, 'Choose what this is for'),
    title: z.string().trim().max(80, 'Keep it under 80 characters').optional(),
    module: z.string().trim().max(80).optional(),
    supervisor: needsSupervisor ? z.string().trim().min(3, 'This item needs a supervising lecturer') : z.string().trim().max(80).optional(),
  });

function Summary({ eq, dates, cat, loc }) {
  const days = dates.start && dates.end ? loanDays(dates.start, dates.end) : null;
  return (
    <div className="rounded-[24px] bg-white p-5 ring-1 ring-line">
      <div className="flex items-center gap-4 lg:flex-col lg:items-stretch">
        <EquipmentImage equipment={eq} tint={cat.tint} className="aspect-[4/3] w-28 shrink-0 lg:w-full" imgClassName="p-3 lg:p-6" />
        <div className="min-w-0 lg:mt-1">
          <p className="text-[12.5px] font-semibold text-cobalt-600">{cat.short}</p>
          <p className="font-display text-[17px] font-bold leading-snug">{eq.name}</p>
        </div>
      </div>
      <dl className="mt-4 space-y-3 border-t border-line pt-4 text-sm max-lg:hidden">
        <div className="flex justify-between gap-3">
          <dt className="text-ink-3">Dates</dt>
          <dd className="text-right font-semibold">{dates.start ? formatRange(dates.start, dates.end) : '—'}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-3">Duration</dt>
          <dd className="num font-semibold">{days ? `${days} day${days > 1 ? 's' : ''}` : '—'}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-3">Collect at</dt>
          <dd className="text-right font-semibold">{loc.name}</dd>
        </div>
      </dl>
    </div>
  );
}

function Success({ loan, eq }) {
  return (
    <div className="relative mx-auto max-w-2xl pt-2 text-center">
      <SuccessBurst />
      <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 15 }} className="relative z-10 inline-block">
        <Mascot size={128} mood="wink" pose="cheer" />
      </motion.div>
      <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="relative z-10 mt-3 text-[32px] font-extrabold sm:text-[40px]">
        Choped! Request sent.
      </motion.h1>
      <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="relative z-10 mx-auto mt-2 max-w-md text-[16px] text-ink-2">
        Your request for the {eq.name} is now <strong className="text-ink">pending approval</strong>. It isn’t reserved until staff approve it and allocate a unit.
      </motion.p>
      <motion.div initial={{ opacity: 0, y: 30, rotate: -2 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: 0.4, type: 'spring', stiffness: 160, damping: 18 }} className="relative z-10 mt-8">
        <BorrowTicket loan={loan} />
      </motion.div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="relative z-10 mx-auto mt-8 max-w-md rounded-[22px] bg-white p-5 text-left ring-1 ring-line">
        <p className="font-display text-base font-bold">What happens next</p>
        <ol className="mt-3 space-y-3 text-sm text-ink-2">
          {[
            [Bell, 'Staff review your request — usually within one working day.'],
            [Ticket, 'Once approved, your collection pass appears in My Loans.'],
            [MapPin, `Collect from the counter on ${formatDayDate(loan.start)} with your student card.`],
          ].map(([Icon, text], i) => (
            <li key={i} className="flex gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-cobalt-50 text-cobalt-600">
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="pt-1">{text}</span>
            </li>
          ))}
        </ol>
      </motion.div>
      <div className="relative z-10 mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        <ButtonLink to={`/app/requests/${loan.id}`} size="lg">
          Track this request
        </ButtonLink>
        <ButtonLink to="/browse" size="lg" variant="secondary">
          Keep browsing
        </ButtonLink>
      </div>
    </div>
  );
}

export default function BorrowPage() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const db = useDb();
  const myLoans = useMyLoans();
  const navigate = useNavigate();
  const mockEq = useEquipment(id);
  const isHttp = config.apiMode === 'http';
  const [dates, setDates] = useState({ start: sp.get('start') ?? '', end: sp.get('end') ?? '' });
  const detailQuery = useEquipmentDetailQuery(id, dates);
  const eq = isHttp ? (detailQuery.data?.equipment ?? mockEq) : mockEq;
  const isWide = useMediaQuery('(min-width: 768px)');
  const [step, setStep] = useState(sp.get('start') && sp.get('end') ? 1 : 0);
  const [agree, setAgree] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [created, setCreated] = useState(null);
  useDocumentTitle(eq ? `Chope ${eq.name}` : 'Borrow');

  const needsSupervisor = Boolean(eq?.requirements?.some((r) => /supervisor/i.test(r)));
  const form = useForm({ resolver: zodResolver(detailsSchema(needsSupervisor)), defaultValues: { purpose: '', type: '', title: '', module: '', supervisor: '' }, mode: 'onTouched' });
  const { register, formState, handleSubmit, getValues } = form;

  if (isHttp && detailQuery.loading && !eq) return <ApiLoadingBlock label="Loading equipment" />;
  if (isHttp && detailQuery.error && !eq) return <ApiErrorBanner message={detailQuery.error} onRetry={detailQuery.retry} />;
  if (!eq || eq.archived) return <EmptyState title="That item isn’t available to borrow" action={<ButtonLink to="/browse">Browse equipment</ButtonLink>} />;
  if (created) return <Success loan={created} eq={eq} />;

  const cat = db.categories.find((c) => c.id === eq.category) ?? { id: eq.category, short: eq.category, tint: '#EEF1F7' };
  const loc = db.locations.find((l) => l.id === eq.location) ?? { id: eq.location, name: eq.location, short: eq.location, room: '', hours: '', directions: '' };
  const dateErrors = dates.start && dates.end ? validateDates({ ...dates, maxLoanDays: eq.maxLoanDays }, db.settings) : ['Choose both dates'];
  const avail = isHttp
    ? (detailQuery.data?.equipment?.avail ?? eq.avail ?? { free: 0, total: 0 })
    : modelAvailability(db, eq.id, dates.start || undefined, dates.end || undefined);
  const datesOk = dateErrors.length === 0 && avail.free > 0;
  const myOverdue = myLoans.some((l) => l.eff === 'overdue' || (l.status === 'on_loan' && l.end < todayISO()));

  const submit = async () => {
    setSubmitError('');
    setSubmitting(true);
    const v = getValues();
    try {
      const { loan } = await api.requestLoan({
        equipmentId: eq.id,
        start: dates.start,
        end: dates.end,
        purpose: v.purpose,
        project: { title: v.title, module: v.module, supervisor: v.supervisor, type: v.type },
      });
      setCreated(loan);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setSubmitError(e.message);
      toast.error('Couldn’t send your request', { description: e.message });
    } finally {
      setSubmitting(false);
    }
  };

  const next = () => {
    if (step === 0 && datesOk) setStep(1);
    else if (step === 1) handleSubmit(() => setStep(2))();
    else if (step === 2) setStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const back = () => (step === 0 ? navigate(`/equipment/${eq.id}`) : setStep(step - 1));
  const v = getValues();

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="eyebrow">Borrowing request</p>
          <h1 className="mt-1.5 text-[28px] font-extrabold leading-tight sm:text-[34px]">{['When do you need it?', 'Tell us about your project', 'Check the details', 'Ready to chope?'][step]}</h1>
        </div>
      </div>
      <Stepper steps={STEPS} current={step} className="mt-6 max-w-2xl" />

      {myOverdue && (
        <p role="alert" className="mt-6 flex items-start gap-2.5 rounded-2xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">
          <CircleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden /> You have overdue equipment. You’ll need to return it before a new request can be sent.
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="order-2 min-w-0 lg:order-1">
          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
              {step === 0 && (
                <div className="max-w-2xl rounded-[24px] bg-white p-5 ring-1 ring-line sm:p-7">
                  <BorrowPanel equipment={eq} value={dates} onChange={setDates} variant="sheet" showAction={false} months={isWide ? 2 : 1} />
                </div>
              )}

              {step === 1 && (
                <form onSubmit={(e) => { e.preventDefault(); next(); }} className="max-w-2xl space-y-5 rounded-[24px] bg-white p-5 ring-1 ring-line sm:p-7" noValidate>
                  <FormField label="What will you use it for?" hint="Staff read this when approving. Be specific — e.g. “Recording two interviews for my documentary.”" error={formState.errors.purpose?.message}>
                    {(p) => <Textarea {...p} {...register('purpose')} rows={4} placeholder="Briefly describe what you’ll do with it" />}
                  </FormField>
                  <FormField label="This is for…" error={formState.errors.type?.message}>
                    {(p) => (
                      <Select {...p} {...register('type')}>
                        <option value="">Choose one</option>
                        {PROJECT_TYPES.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </Select>
                    )}
                  </FormField>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <FormField label="Project title" optional error={formState.errors.title?.message}>
                      {(p) => <Input {...p} {...register('title')} placeholder="e.g. Kopi O Kosong" />}
                    </FormField>
                    <FormField label="Module code / CCA" optional error={formState.errors.module?.message}>
                      {(p) => <Input {...p} {...register('module')} placeholder="e.g. IT2165" />}
                    </FormField>
                  </div>
                  <FormField label="Supervising lecturer" optional={!needsSupervisor} hint={needsSupervisor ? 'Required for this item.' : undefined} error={formState.errors.supervisor?.message}>
                    {(p) => <Input {...p} {...register('supervisor')} placeholder="e.g. Ms Lee Hui Min" />}
                  </FormField>
                  <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
                </form>
              )}

              {step === 2 && (
                <div className="max-w-2xl space-y-4">
                  <ReviewBlock title="Dates & collection" icon={Clock3} onEdit={() => setStep(0)}>
                    <p className="font-semibold">{formatDayDate(dates.start)} → {formatDayDate(dates.end)} · {loanDays(dates.start, dates.end)} days</p>
                    <p className="mt-1 text-ink-3">{loc.name}, {loc.room}</p>
                    <p className="mt-1 text-ink-3">{loc.hours}. {loc.directions}</p>
                  </ReviewBlock>
                  <ReviewBlock title="Your project" icon={Pencil} onEdit={() => setStep(1)}>
                    <p className="text-ink-2">{v.purpose}</p>
                    <p className="mt-2 text-ink-3">
                      {[PROJECT_TYPES.find((t) => t.id === v.type)?.label, v.title, v.module, v.supervisor && `Supervisor: ${v.supervisor}`].filter(Boolean).join(' · ')}
                    </p>
                  </ReviewBlock>
                  <ReviewBlock title="Accessories you’ll receive" icon={PackageOpen}>
                    <ul className="flex flex-wrap gap-2">
                      {eq.accessories.map((a) => (
                        <li key={a} className="rounded-lg bg-mist px-2.5 py-1 text-[13px] font-medium text-ink-2">
                          {a}
                        </li>
                      ))}
                    </ul>
                  </ReviewBlock>
                  <ReviewBlock title="Borrowing conditions" icon={ShieldCheck}>
                    <ul className="space-y-2 text-ink-2">
                      {[
                        `Return everything to ${loc.short} by ${formatDayDate(dates.end)} before the counter closes.`,
                        'Report any damage or missing parts when you return it — don’t try to repair it yourself.',
                        'Don’t lend the item to anyone else. You’re responsible for it until it’s checked back in.',
                        ...eq.requirements,
                      ].map((c) => (
                        <li key={c} className="flex gap-2.5">
                          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-cobalt-500" aria-hidden />
                          {c}
                        </li>
                      ))}
                    </ul>
                  </ReviewBlock>
                </div>
              )}

              {step === 3 && (
                <div className="max-w-2xl rounded-[24px] bg-white p-5 ring-1 ring-line sm:p-7">
                  <div className="flex items-start gap-4">
                    <Mascot size={72} mood="happy" prop="ticket" />
                    <div>
                      <p className="font-display text-lg font-bold">One last thing</p>
                      <p className="mt-1 text-[15px] text-ink-2">
                        You’re requesting the <strong>{eq.name}</strong> for <strong>{formatRange(dates.start, dates.end)}</strong>. Staff will allocate a specific unit when they approve.
                      </p>
                    </div>
                  </div>
                  <div className="mt-6 rounded-2xl bg-mist p-4">
                    <Checkbox checked={agree} onChange={setAgree} label="I agree to the borrowing conditions" description="I’ll return the item on time and in the condition I received it." />
                  </div>
                  <p className="mt-4 flex items-start gap-2 text-[13px] text-ink-3">
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> Submitting sends your request to the approval queue. It is not a confirmed loan yet.
                  </p>
                  {submitError && (
                    <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-danger-soft px-3.5 py-3 text-sm font-medium text-danger">
                      <CircleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden /> {submitError}
                    </p>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur-xl sm:static sm:mt-8 sm:max-w-2xl sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
            <div className="flex items-center justify-between gap-3">
              <Button variant="ghost" size="lg" leftIcon={ArrowLeft} onClick={back}>
                Back
              </Button>
              {step < 3 ? (
                <Button size="lg" rightIcon={ArrowRight} onClick={next} disabled={step === 0 && !datesOk}>
                  Continue
                </Button>
              ) : (
                <Button size="lg" onClick={submit} loading={submitting} disabled={!agree || myOverdue}>
                  Confirm request
                </Button>
              )}
            </div>
          </div>
        </div>

        <aside className="order-1 lg:order-2" aria-label="Request summary">
          <div className="lg:sticky lg:top-24">
            <Summary eq={eq} dates={dates} cat={cat} loc={loc} />
            <p className="mt-3 hidden text-center text-[12.5px] text-ink-3 lg:block">
              Changed your mind? <Link to={`/equipment/${eq.id}`} className="font-semibold text-cobalt-600 hover:underline">Back to item</Link>
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function ReviewBlock({ title, icon: Icon, children, onEdit }) {
  return (
    <section className="rounded-[22px] bg-white p-5 ring-1 ring-line">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display text-[15px] font-bold">
          <Icon className="size-4 text-cobalt-500" aria-hidden /> {title}
        </h2>
        {onEdit && (
          <button type="button" onClick={onEdit} className={cn('text-[13px] font-semibold text-cobalt-600 hover:underline')}>
            Edit
          </button>
        )}
      </div>
      <div className="text-sm">{children}</div>
    </section>
  );
}
