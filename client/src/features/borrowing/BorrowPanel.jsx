import { useMemo } from 'react';
import { Link, useNavigate, useLocation } from 'react-router';
import { CalendarClock, ArrowRight, BellPlus, CircleExclamationPoint, Info, Check } from 'lucide-react';
import { useAvailabilityQuery, useDb, useEquipmentDetailQuery } from '@/hooks/useData';
import { useCurrentUser } from '@/store/session';
import { api, config } from '@/services';
import { toast } from '@/store/toast';
import { dailyAvailability, earliestStart, latestStart, modelAvailability, nextAvailableRange, similarAvailable, validateDates } from '@/domain/availability';
import { formatDayDate, formatRange, loanDays, todayISO, diffDays } from '@/lib/dates';
import { Button } from '@/components/ui/Button';
import { RangeCalendar, CalendarLegend } from '@/components/ui/DatePicker';
import { artUrl } from '@/components/equipment/EquipmentImage';
import { cn } from '@/lib/utils';

/** Calendar data for one model: fully booked + nearly booked days. */
export function useCalendarData(equipmentId) {
  const db = useDb();
  const isHttp = config.apiMode === 'http';
  const today = todayISO();
  const from = earliestStart(db.settings, today);
  const max = latestStart(db.settings, today);
  const days = diffDays(from, max) + 1;
  const availQuery = useAvailabilityQuery(equipmentId, { from, days });

  return useMemo(() => {
    const map = isHttp ? (availQuery.data?.availability ?? {}) : dailyAvailability(db, equipmentId, from, days);
    const total = isHttp ? (availQuery.data?.serviceable ?? 0) : modelAvailability(db, equipmentId).serviceable;
    const booked = new Set();
    const limited = new Set();
    Object.entries(map).forEach(([d, n]) => {
      if (n === 0) booked.add(d);
      else if (total > 2 && n === 1) limited.add(d);
    });
    return { booked, limited, min: from, max };
  }, [db, equipmentId, from, max, days, isHttp, availQuery.data]);
}

/**
 * Borrowing panel: pick dates, see live availability, chope. When the item
 * can't be borrowed for the chosen dates it offers deterministic alternatives:
 * next free dates, similar items, and the waitlist.
 */
export function BorrowPanel({ equipment, value, onChange, variant = 'panel', showAction = true, months = 1 }) {
  const db = useDb();
  const user = useCurrentUser();
  const navigate = useNavigate();
  const location = useLocation();
  const cal = useCalendarData(equipment.id);
  const isHttp = config.apiMode === 'http';
  const { start, end } = value;
  const complete = Boolean(start && end);
  const errors = complete ? validateDates({ start, end, maxLoanDays: equipment.maxLoanDays }, db.settings) : [];
  const detailQuery = useEquipmentDetailQuery(equipment.id, { start, end });
  const avail = isHttp
    ? (detailQuery.data?.equipment?.avail ?? equipment.avail ?? { total: 0, serviceable: 0, free: 0, pendingForRange: 0 })
    : modelAvailability(db, equipment.id, start || undefined, end || start || undefined);
  const unavailable = complete && !errors.length && avail.free === 0;
  const length = complete ? loanDays(start, end) : null;
  const needNext = unavailable || (start && !end && cal.booked.has(start));
  const nextAvailQuery = useAvailabilityQuery(
    needNext && isHttp ? equipment.id : null,
    { from: start || cal.min, length: length ?? 2, days: 1 },
  );
  const next = isHttp
    ? (detailQuery.data?.nextAvailable ?? nextAvailQuery.data?.nextAvailable ?? null)
    : needNext
      ? nextAvailableRange(db, equipment.id, length ?? 2, start || cal.min, db.settings)
      : null;
  const similar = isHttp ? (detailQuery.data?.similar ?? []) : unavailable ? similarAvailable(db, equipment, start, end) : [];
  const onWaitlist = user && db.waitlist.some((w) => w.userId === user.id && w.equipmentId === equipment.id && w.active);
  const canChope = complete && !errors.length && avail.free > 0;

  const chope = () => {
    const target = `/borrow/${equipment.id}?start=${start}&end=${end}`;
    if (!user) {
      navigate('/sign-in', { state: { from: target } });
      toast.info('Sign in to chope', { description: 'Your dates are saved — you\u2019ll come straight back.' });
      return;
    }
    if (user.role !== 'student') {
      toast.info('Staff accounts can’t borrow', { description: 'Sign in with a student account to submit borrowing requests.' });
      return;
    }
    navigate(target);
  };

  const joinWaitlist = async () => {
    if (!user) {
      navigate('/sign-in', { state: { from: location.pathname + location.search } });
      return;
    }
    try {
      await api.joinWaitlist({ equipmentId: equipment.id, start, end });
      toast.success('You\u2019re on the waitlist', { description: `We\u2019ll notify you if a unit frees up for ${formatRange(start, end)}.` });
    } catch (e) {
      toast.error(e.message);
    }
  };

  return (
    <div className={cn(variant === 'panel' && 'rounded-[24px] bg-white p-5 shadow-[0_24px_48px_-28px_rgba(16,24,40,0.35)] ring-1 ring-line sm:p-6')}>
      {variant === 'panel' && (
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-display text-xl font-extrabold">
            {complete ? `${length} day${length > 1 ? 's' : ''}` : 'Choose dates'}
          </p>
          <p className="text-[13px] font-medium text-ink-3">Up to {equipment.maxLoanDays} days</p>
        </div>
      )}

      <div className={cn('grid grid-cols-2 overflow-hidden rounded-2xl ring-1 ring-line-strong', variant === 'panel' && 'mt-4')}>
        {[
          ['Collect', start],
          ['Return', end],
        ].map(([label, v], i) => (
          <div key={label} className={cn('px-4 py-2.5', i === 1 && 'border-l border-line')}>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">{label}</p>
            <p className={cn('mt-0.5 text-[15px] font-semibold', v ? 'text-ink' : 'text-ink-4')}>{v ? formatDayDate(v) : 'Add date'}</p>
          </div>
        ))}
      </div>

      <div className="mt-3 flex justify-center">
        <RangeCalendar value={value} onChange={onChange} min={cal.min} max={cal.max} booked={cal.booked} limited={cal.limited} months={months} />
      </div>
      <CalendarLegend className="mt-1 justify-center" />

      <div className="mt-4 space-y-3" aria-live="polite">
        {!start && <p className="flex items-center gap-2 rounded-xl bg-mist px-3 py-2.5 text-[13px] text-ink-2"><Info className="size-4 shrink-0 text-ink-3" aria-hidden />Tap your collection day, then your return day.</p>}
        {start && !end && <p className="flex items-center gap-2 rounded-xl bg-cobalt-50 px-3 py-2.5 text-[13px] font-medium text-cobalt-800"><CalendarClock className="size-4 shrink-0" aria-hidden />Now pick a return day (up to {equipment.maxLoanDays} days).</p>}
        {errors.map((e) => (
          <p key={e} className="flex items-start gap-2 rounded-xl bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger">
            <CircleExclamationPoint className="mt-px size-4 shrink-0" aria-hidden />
            {e}
          </p>
        ))}
        {canChope && (
          <p className="flex items-center gap-2 rounded-xl bg-success-soft px-3 py-2.5 text-[13px] font-semibold text-success">
            <Check className="size-4 shrink-0" aria-hidden />
            {avail.free} of {avail.total} units free for {formatRange(start, end)}
            {avail.pendingForRange > 0 && <span className="font-medium text-success/80"> · {avail.pendingForRange} other request{avail.pendingForRange > 1 ? 's' : ''}</span>}
          </p>
        )}
        {unavailable && (
          <div className="rounded-2xl bg-danger-soft/60 p-4 ring-1 ring-danger/15">
            <p className="text-sm font-bold text-danger">Fully choped for these dates</p>
            {!next && <p className="mt-1 text-[13px] text-ink-2">No single unit is free for {length} days in a row within the booking period. Try a shorter loan or a similar item.</p>}
            {next && (
              <button type="button" onClick={() => onChange(next)} className="mt-3 flex w-full items-center justify-between gap-3 rounded-xl bg-white px-3.5 py-3 text-left ring-1 ring-line transition-shadow hover:shadow-sm">
                <span>
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-ink-3">Next available</span>
                  <span className="block text-sm font-bold text-ink">{formatRange(next.start, next.end)}</span>
                </span>
                <ArrowRight className="size-4 text-cobalt-600" aria-hidden />
              </button>
            )}
            {similar.length > 0 && (
              <div className="mt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">Free on your dates</p>
                <ul className="mt-2 space-y-1.5">
                  {similar.map((s) => (
                    <li key={s.id}>
                      <Link to={`/equipment/${s.id}?start=${start}&end=${end}`} className="flex items-center gap-3 rounded-xl bg-white px-2.5 py-2 ring-1 ring-line hover:shadow-sm">
                        <img src={artUrl(s.art)} alt="" className="size-9 rounded-lg bg-mist object-contain p-0.5" />
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{s.name}</span>
                        <ArrowRight className="size-4 text-ink-4" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <Button variant="secondary" size="sm" leftIcon={BellPlus} className="mt-3 w-full" onClick={joinWaitlist} disabled={onWaitlist}>
              {onWaitlist ? 'You\u2019re on the waitlist' : 'Notify me if a unit frees up'}
            </Button>
          </div>
        )}
      </div>

      {showAction && (
        <>
          <Button size="xl" className="mt-5 w-full" disabled={!canChope} onClick={chope}>
            Chope This Item
          </Button>
          <p className="mt-3 text-center text-[12.5px] text-ink-3">Requests are reviewed by staff within one working day. Borrowing is free.</p>
        </>
      )}
    </div>
  );
}
