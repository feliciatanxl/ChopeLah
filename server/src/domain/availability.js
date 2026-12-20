/**
 * Pure availability, date validation, and handover guard rules.
 * Mirrors client/src/domain/availability.js without browser dependencies.
 */
import { addDays, diffDays, formatDate, formatRange, isValidISODate, isWeekend, loanDays, maxISO, todayISO } from './dates.js';
import { DEFAULT_SETTINGS, HOLDING_STATUSES, UNIT_STATUS } from './constants.js';

export function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart <= bEnd && bStart <= aEnd;
}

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

export function unitsForModel(units, equipmentId, { includeRetired = false } = {}) {
  return units.filter((u) => u.equipmentId === equipmentId && (includeRetired || u.status !== UNIT_STATUS.RETIRED));
}

export function holdingLoansForUnit(loans, unitId) {
  return loans.filter((l) => l.unitId === unitId && HOLDING_STATUSES.includes(l.status));
}

export function isUnitFree({ units, loans }, unitId, start, end, { excludeLoanId, today = todayISO() } = {}) {
  const unit = units.find((u) => u.id === unitId);
  if (!unit || unit.status !== UNIT_STATUS.AVAILABLE) return false;
  return !loans.some(
    (l) =>
      l.unitId === unitId &&
      l.id !== excludeLoanId &&
      HOLDING_STATUSES.includes(l.status) &&
      rangesOverlap(start, end, l.start, effectiveEnd(l, today)),
  );
}

export function freeUnits(snapshot, equipmentId, start, end, opts = {}) {
  return unitsForModel(snapshot.units, equipmentId).filter((u) => isUnitFree(snapshot, u.id, start, end, opts));
}

export function modelAvailability(snapshot, equipmentId, start, end, opts = {}) {
  const today = opts.today ?? todayISO();
  const units = unitsForModel(snapshot.units, equipmentId);
  const serviceable = units.filter((u) => u.status === UNIT_STATUS.AVAILABLE);
  const s = start || today;
  const e = end || start || today;
  const free = serviceable.filter((u) => isUnitFree(snapshot, u.id, s, e, { ...opts, today }));
  const pendingForRange = (snapshot.loans ?? []).filter(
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

export function unitLiveStatus(loans, unit, today = todayISO()) {
  if (unit.status !== UNIT_STATUS.AVAILABLE) return { status: unit.status, loan: null };
  const holds = holdingLoansForUnit(loans, unit.id);
  const current = holds.find((l) => l.status === 'on_loan');
  if (current) return { status: 'on_loan', loan: current };
  const reservedToday = holds.find((l) => rangesOverlap(today, today, l.start, l.end));
  if (reservedToday) return { status: 'reserved', loan: reservedToday };
  const upcoming = holds.filter((l) => l.start > today).sort((a, b) => a.start.localeCompare(b.start))[0];
  return { status: 'available', loan: null, next: upcoming ?? null };
}

export function dailyAvailability(snapshot, equipmentId, from, days, opts = {}) {
  const out = {};
  for (let i = 0; i < days; i += 1) {
    const d = addDays(from, i);
    out[d] = freeUnits(snapshot, equipmentId, d, d, opts).length;
  }
  return out;
}

export function earliestStart(settings = DEFAULT_SETTINGS, today = todayISO()) {
  let d = addDays(today, settings.minLeadDays ?? 1);
  if (settings.weekdaysOnly) while (isWeekend(d)) d = addDays(d, 1);
  return d;
}

export function latestStart(settings = DEFAULT_SETTINGS, today = todayISO()) {
  return addDays(today, settings.bookingWindowDays ?? 60);
}

export function validateDates({ start, end, maxLoanDays }, settings = DEFAULT_SETTINGS, today = todayISO()) {
  const errors = [];
  if (!start || !end) {
    errors.push('Choose both a collection date and a return date.');
    return errors;
  }
  if (!isValidISODate(start) || !isValidISODate(end)) {
    errors.push('Dates must be valid YYYY-MM-DD calendar dates.');
    return errors;
  }
  if (end < start) errors.push('Return date must be on or after the collection date.');
  const earliest = earliestStart(settings, today);
  if (start < earliest) {
    errors.push(`The earliest collection date is ${earliest === addDays(today, 1) ? 'tomorrow' : 'the next working day'}.`);
  }
  if (diffDays(today, start) > (settings.bookingWindowDays ?? 60)) {
    errors.push(`You can chope up to ${settings.bookingWindowDays ?? 60} days ahead.`);
  }
  if (settings.weekdaysOnly) {
    if (isWeekend(start)) errors.push('Collection counters are closed on weekends. Pick a weekday to collect.');
    if (isWeekend(end)) errors.push('Collection counters are closed on weekends. Pick a weekday to return.');
  }
  if (maxLoanDays && end >= start && loanDays(start, end) > maxLoanDays) {
    errors.push(`This item can be borrowed for up to ${maxLoanDays} days.`);
  }
  return errors;
}

export function nextAvailableRange(snapshot, equipmentId, length, from, settings = DEFAULT_SETTINGS, today = todayISO(), { excludeLoanId } = {}) {
  const eq = snapshot.equipment.find((e) => e.id === equipmentId);
  const days = Math.floor(Number(length));
  if (!eq || !(days >= 1) || days > eq.maxLoanDays) return null;
  const limit = latestStart(settings, today);
  for (let start = maxISO(from || today, earliestStart(settings, today)); start <= limit; start = addDays(start, 1)) {
    const end = addDays(start, days - 1);
    if (validateDates({ start, end, maxLoanDays: eq.maxLoanDays }, settings, today).length) continue;
    if (freeUnits(snapshot, equipmentId, start, end, { today, excludeLoanId }).length > 0) return { start, end };
  }
  return null;
}

export function handoverBlocker({ units, loans, users = [] }, loan, today = todayISO()) {
  if (!loan.unitId) return { code: 'NO_UNIT', message: 'No unit is allocated to this loan yet. Allocate a unit before handing it over.' };
  const unit = units.find((u) => u.id === loan.unitId);
  if (!unit || unit.equipmentId !== loan.equipmentId) {
    return { code: 'BAD_UNIT', message: 'The allocated unit doesn’t match this equipment. Reallocate a correct unit.', details: { unitId: loan.unitId } };
  }
  const tag = unit.assetTag;
  if (unit.status === 'retired') {
    return { code: 'UNIT_UNAVAILABLE', message: `${tag} has been archived. Reallocate another unit.`, details: { unitId: unit.id } };
  }
  if (unit.status === 'maintenance') {
    return {
      code: 'UNIT_UNAVAILABLE',
      message: `${tag} is in maintenance${unit.maintenance?.reason ? ` (${unit.maintenance.reason})` : ''}. Reallocate another unit.`,
      details: { unitId: unit.id },
    };
  }
  const out = loans.find((l) => l.id !== loan.id && l.unitId === unit.id && l.status === 'on_loan');
  if (out) {
    const who = users.find((u) => u.id === out.userId)?.name ?? 'another borrower';
    return {
      code: 'UNIT_OUT',
      message: `${tag} is still on loan to ${who} (${out.id}, due ${formatDate(out.end)}${out.end < today ? ', overdue' : ''}). Reallocate a free unit or wait for the return.`,
      details: { unitId: unit.id, blockingLoanId: out.id },
    };
  }
  const clash = loans.find(
    (l) => l.id !== loan.id && l.unitId === unit.id && HOLDING_STATUSES.includes(l.status) && rangesOverlap(today, loan.end, l.start, effectiveEnd(l, today)),
  );
  if (clash) {
    return {
      code: 'CONFLICT',
      message: `${tag} is booked for ${clash.id} (${formatRange(clash.start, clash.end)}) during this loan. Reallocate a free unit.`,
      details: { unitId: unit.id, blockingLoanId: clash.id },
    };
  }
  return null;
}

export function activeHolds(loans, unitId, today = todayISO()) {
  return loans.filter((l) => l.unitId === unitId && HOLDING_STATUSES.includes(l.status) && (l.status === 'on_loan' || l.end >= today));
}
