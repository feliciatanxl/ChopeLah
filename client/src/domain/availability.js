/**
 * Deterministic availability rules. A physical unit can be held by at most one
 * approved / ready / on-loan request for any given day. Pending requests never
 * hold a unit — staff allocate one at approval time.
 *
 * NOTE: In production these checks must run server-side inside a DynamoDB
 * conditional write / transaction. Client-side checks only improve UX.
 */
import { addDays, diffDays, formatDate, formatRange, isWeekend, loanDays, maxISO, todayISO } from '@/lib/dates';
import { HOLDING_STATUSES, UNIT_STATUS, DEFAULT_SETTINGS } from './constants';

/** Overlap for inclusive date ranges. */
export function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart <= bEnd && bStart <= aEnd;
}

/** An on-loan item that is late is still out, so it blocks until it actually comes back. */
export function effectiveEnd(loan, today = todayISO()) {
  return loan.status === 'on_loan' ? maxISO(loan.end, today) : loan.end;
}

export function effectiveStatus(loan, today = todayISO()) {
  if (loan.status === 'on_loan' && loan.end < today) return 'overdue';
  return loan.status;
}

export function isOverdue(loan, today = todayISO()) {
  return effectiveStatus(loan, today) === 'overdue';
}

export function unitsForModel(db, equipmentId, { includeRetired = false } = {}) {
  return db.units.filter((u) => u.equipmentId === equipmentId && (includeRetired || u.status !== UNIT_STATUS.RETIRED));
}

export function holdingLoansForUnit(db, unitId) {
  return db.loans.filter((l) => l.unitId === unitId && HOLDING_STATUSES.includes(l.status));
}

/** Is this unit free for the whole inclusive range? */
export function isUnitFree(db, unitId, start, end, { excludeLoanId, today = todayISO() } = {}) {
  const unit = db.units.find((u) => u.id === unitId);
  if (!unit || unit.status !== UNIT_STATUS.AVAILABLE) return false;
  return !db.loans.some(
    (l) =>
      l.unitId === unitId &&
      l.id !== excludeLoanId &&
      HOLDING_STATUSES.includes(l.status) &&
      rangesOverlap(start, end, l.start, effectiveEnd(l, today)),
  );
}

export function freeUnits(db, equipmentId, start, end, opts = {}) {
  return unitsForModel(db, equipmentId).filter((u) => isUnitFree(db, u.id, start, end, opts));
}

/** Summary used by cards and the borrowing panel. */
export function modelAvailability(db, equipmentId, start, end, opts = {}) {
  const today = opts.today ?? todayISO();
  const units = unitsForModel(db, equipmentId);
  const serviceable = units.filter((u) => u.status === UNIT_STATUS.AVAILABLE);
  const s = start || today;
  const e = end || start || today;
  const free = serviceable.filter((u) => isUnitFree(db, u.id, s, e, { ...opts, today }));
  const pendingForRange = db.loans.filter(
    (l) => l.equipmentId === equipmentId && l.status === 'pending' && rangesOverlap(s, e, l.start, l.end),
  ).length;
  return {
    total: units.length,
    serviceable: serviceable.length,
    free: free.length,
    freeUnitIds: free.map((u) => u.id),
    maintenance: units.filter((u) => u.status === UNIT_STATUS.MAINTENANCE).length,
    pendingForRange,
  };
}

/** What a unit is doing right now (for inventory tables). */
export function unitLiveStatus(db, unit, today = todayISO()) {
  if (unit.status !== UNIT_STATUS.AVAILABLE) return { status: unit.status, loan: null };
  const loans = holdingLoansForUnit(db, unit.id);
  const current = loans.find((l) => l.status === 'on_loan');
  if (current) return { status: 'on_loan', loan: current };
  const reservedToday = loans.find((l) => rangesOverlap(today, today, l.start, l.end));
  if (reservedToday) return { status: 'reserved', loan: reservedToday };
  const upcoming = loans.filter((l) => l.start > today).sort((a, b) => a.start.localeCompare(b.start))[0];
  return { status: 'available', loan: null, next: upcoming ?? null };
}

/** Per-day free unit counts across a window (powers the calendar). */
export function dailyAvailability(db, equipmentId, from, days, opts = {}) {
  const out = {};
  for (let i = 0; i < days; i += 1) {
    const d = addDays(from, i);
    out[d] = freeUnits(db, equipmentId, d, d, opts).length;
  }
  return out;
}

export function earliestStart(settings = DEFAULT_SETTINGS, today = todayISO()) {
  let d = addDays(today, settings.minLeadDays);
  if (settings.weekdaysOnly) while (isWeekend(d)) d = addDays(d, 1);
  return d;
}
export function latestStart(settings = DEFAULT_SETTINGS, today = todayISO()) {
  return addDays(today, settings.bookingWindowDays);
}

/**
 * Validate a requested date range against booking rules (not stock).
 * Returns an array of human-readable problems; empty means OK.
 */
export function validateDates({ start, end, maxLoanDays }, settings = DEFAULT_SETTINGS, today = todayISO()) {
  const errors = [];
  if (!start || !end) {
    errors.push('Choose both a collection date and a return date.');
    return errors;
  }
  if (end < start) errors.push('Return date must be on or after the collection date.');
  const earliest = earliestStart(settings, today);
  if (start < earliest) errors.push(`The earliest collection date is ${earliest === addDays(today, 1) ? 'tomorrow' : 'the next working day'}.`);
  if (diffDays(today, start) > settings.bookingWindowDays) errors.push(`You can chope up to ${settings.bookingWindowDays} days ahead.`);
  if (settings.weekdaysOnly) {
    if (isWeekend(start)) errors.push('Collection counters are closed on weekends. Pick a weekday to collect.');
    if (isWeekend(end)) errors.push('Collection counters are closed on weekends. Pick a weekday to return.');
  }
  if (maxLoanDays && end >= start && loanDays(start, end) > maxLoanDays) {
    errors.push(`This item can be borrowed for up to ${maxLoanDays} days.`);
  }
  return errors;
}

/**
 * Smart availability: the earliest window (starting on or after `from`) of
 * exactly `length` inclusive days that passes every booking rule and has one
 * specific unit free throughout. Never shortens the request: if no such
 * window exists inside the booking period it returns null.
 * Weekends inside the range are fine; only the collect/return days are checked.
 */
export function nextAvailableRange(db, equipmentId, length, from, settings = DEFAULT_SETTINGS, today = todayISO(), { excludeLoanId } = {}) {
  const eq = db.equipment.find((e) => e.id === equipmentId);
  const days = Math.floor(Number(length));
  if (!eq || !(days >= 1) || days > eq.maxLoanDays) return null;
  const limit = latestStart(settings, today);
  for (let start = maxISO(from || today, earliestStart(settings, today)); start <= limit; start = addDays(start, 1)) {
    const end = addDays(start, days - 1);
    if (validateDates({ start, end, maxLoanDays: eq.maxLoanDays }, settings, today).length) continue;
    if (freeUnits(db, equipmentId, start, end, { today, excludeLoanId }).length > 0) return { start, end };
  }
  return null;
}

/**
 * Why a specific loan can't be handed over right now (null if it can).
 * Re-checks the allocated physical unit at the moment of handover: it must
 * exist, match the model, be serviceable, not still be out with another
 * borrower (even if their due date has passed), and not be held by another
 * reservation for the possession period (today → return date).
 */
export function handoverBlocker(db, loan, today = todayISO()) {
  if (!loan.unitId) return { code: 'NO_UNIT', message: 'No unit is allocated to this loan yet. Allocate a unit before handing it over.' };
  const unit = db.units.find((u) => u.id === loan.unitId);
  if (!unit || unit.equipmentId !== loan.equipmentId) return { code: 'BAD_UNIT', message: 'The allocated unit doesn’t match this equipment. Reallocate a correct unit.', details: { unitId: loan.unitId } };
  const tag = unit.assetTag;
  if (unit.status === 'retired') return { code: 'UNIT_UNAVAILABLE', message: `${tag} has been archived. Reallocate another unit.`, details: { unitId: unit.id } };
  if (unit.status === 'maintenance') return { code: 'UNIT_UNAVAILABLE', message: `${tag} is in maintenance${unit.maintenance?.reason ? ` (${unit.maintenance.reason})` : ''}. Reallocate another unit.`, details: { unitId: unit.id } };
  const out = db.loans.find((l) => l.id !== loan.id && l.unitId === unit.id && l.status === 'on_loan');
  if (out) {
    const who = db.users.find((u) => u.id === out.userId)?.name ?? 'another borrower';
    return {
      code: 'UNIT_OUT',
      message: `${tag} is still on loan to ${who} (${out.id}, due ${formatDate(out.end)}${out.end < today ? ', overdue' : ''}). Reallocate a free unit or wait for the return.`,
      details: { unitId: unit.id, blockingLoanId: out.id },
    };
  }
  const clash = db.loans.find((l) => l.id !== loan.id && l.unitId === unit.id && HOLDING_STATUSES.includes(l.status) && rangesOverlap(today, loan.end, l.start, effectiveEnd(l, today)));
  if (clash) return { code: 'CONFLICT', message: `${tag} is booked for ${clash.id} (${formatRange(clash.start, clash.end)}) during this loan. Reallocate a free unit.`, details: { unitId: unit.id, blockingLoanId: clash.id } };
  return null;
}

/** Similar items in the same category that are free for the range. */
export function similarAvailable(db, equipment, start, end, limit = 3) {
  return db.equipment
    .filter((e) => e.id !== equipment.id && e.category === equipment.category && !e.archived)
    .map((e) => ({ e, free: modelAvailability(db, e.id, start, end).free }))
    .filter((x) => x.free > 0)
    .sort((a, b) => b.e.popularity - a.e.popularity)
    .slice(0, limit)
    .map((x) => x.e);
}
