/**
 * Deterministic availability rules. A physical unit can be held by at most one
 * approved / ready / on-loan request for any given day. Pending requests never
 * hold a unit — staff allocate one at approval time.
 *
 * NOTE: In production these checks must run server-side inside a DynamoDB
 * conditional write / transaction. Client-side checks only improve UX.
 */
import { addDays, diffDays, isWeekend, loanDays, maxISO, todayISO } from '@/lib/dates';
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
 * Smart availability: the earliest start date (on or after `from`) where at
 * least one unit is free for `length` days, respecting weekday rules.
 */
export function nextAvailableRange(db, equipmentId, length, from, settings = DEFAULT_SETTINGS, today = todayISO()) {
  const limit = latestStart(settings, today);
  let start = maxISO(from, earliestStart(settings, today));
  for (let guard = 0; guard < 120 && start <= limit; guard += 1) {
    if (!(settings.weekdaysOnly && isWeekend(start))) {
      let end = addDays(start, Math.max(0, length - 1));
      if (settings.weekdaysOnly) while (isWeekend(end)) end = addDays(end, -1);
      if (end < start) end = start;
      if (freeUnits(db, equipmentId, start, end, { today }).length > 0) return { start, end };
    }
    start = addDays(start, 1);
  }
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
