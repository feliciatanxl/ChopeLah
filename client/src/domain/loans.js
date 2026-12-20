/**
 * Loan lifecycle rules. Every function takes the current db snapshot and returns
 * a new snapshot (the input is never mutated). Invalid operations throw a
 * DomainError with a message that is safe to show to the user.
 *
 * Production note: the same rules must be enforced by the Lambda API, with
 * DynamoDB conditional writes guarding status transitions and unit allocation.
 */
import { addDays, diffDays, formatDate, formatRange, isWeekend, loanDays, now, todayISO } from '@/lib/dates';
import { makeRef } from '@/lib/utils';
import { DEFAULT_SETTINGS, DomainError, OPEN_STATUSES, TRANSITIONS } from './constants';
import { effectiveStatus, freeUnits, handoverBlocker, isUnitFree, rangesOverlap, validateDates } from './availability';
import { addAudit, notify } from './events';

const clone = (db) => structuredClone(db);
const settingsOf = (db) => ({ ...DEFAULT_SETTINGS, ...(db.settings ?? {}) });

function getLoan(db, loanId) {
  const loan = db.loans.find((l) => l.id === loanId);
  if (!loan) throw new DomainError('NOT_FOUND', 'That request could not be found.');
  return loan;
}
function getEquipment(db, equipmentId) {
  const eq = db.equipment.find((e) => e.id === equipmentId);
  if (!eq) throw new DomainError('NOT_FOUND', 'That equipment could not be found.');
  return eq;
}
function assertStaff(actor) {
  if (actor?.role !== 'staff') throw new DomainError('FORBIDDEN', 'Only staff can do that.');
}
function assertTransition(loan, to) {
  if (!TRANSITIONS[loan.status]?.includes(to)) {
    throw new DomainError('INVALID_TRANSITION', `A request that is ${loan.status.replace('_', ' ')} cannot be moved to ${to.replace('_', ' ')}.`);
  }
}
function pushHistory(loan, status, actor, note = '') {
  loan.history.push({ status, at: now().toISOString(), by: actor?.name ?? 'System', note });
  loan.status = status;
  loan.updatedAt = now().toISOString();
}
function uniqueRef(db) {
  let ref;
  do ref = makeRef('CL'); while (db.loans.some((l) => l.id === ref));
  return ref;
}

/** Checks shared by single and kit requests. Returns nothing; throws on failure. */
export function assertCanRequest(db, actor, { equipmentId, start, end }, { extraOpen = 0 } = {}) {
  if (actor?.role !== 'student') throw new DomainError('FORBIDDEN', 'Sign in with a student account to chope equipment.');
  const settings = settingsOf(db);
  const today = todayISO();
  const eq = getEquipment(db, equipmentId);
  if (eq.archived) throw new DomainError('ARCHIVED', `${eq.name} is no longer available for loan.`);

  const dateErrors = validateDates({ start, end, maxLoanDays: eq.maxLoanDays }, settings, today);
  if (dateErrors.length) throw new DomainError('INVALID_DATES', dateErrors[0]);

  const mine = db.loans.filter((l) => l.userId === actor.id);
  if (mine.some((l) => effectiveStatus(l, today) === 'overdue')) {
    throw new DomainError('HAS_OVERDUE', 'You have overdue equipment. Please return it before choping something new.');
  }
  const open = mine.filter((l) => OPEN_STATUSES.includes(l.status)).length;
  if (open + 1 + extraOpen > settings.maxOpenLoans) {
    throw new DomainError('LIMIT', `You can have up to ${settings.maxOpenLoans} open requests and loans at a time.`);
  }
  if (mine.some((l) => l.equipmentId === equipmentId && OPEN_STATUSES.includes(l.status) && rangesOverlap(start, end, l.start, l.end))) {
    throw new DomainError('DUPLICATE', `You already have a request for ${eq.name} on these dates.`);
  }
  if (freeUnits(db, equipmentId, start, end, { today }).length === 0) {
    throw new DomainError('UNAVAILABLE', `${eq.name} is fully choped for ${formatRange(start, end)}.`);
  }
  return eq;
}

export function createRequest(db, actor, input) {
  const next = clone(db);
  const eq = assertCanRequest(next, actor, input);
  const loan = buildLoan(next, actor, eq, input);
  next.loans.unshift(loan);
  announceRequest(next, actor, eq, loan);
  return { db: next, loan };
}

/** Request several items together (project kits). All-or-nothing. */
export function createKitRequest(db, actor, { equipmentIds, start, end, purpose, project, kitId }) {
  if (!equipmentIds?.length) throw new DomainError('EMPTY', 'Choose at least one item from the kit.');
  const next = clone(db);
  const groupId = makeRef('KIT');
  const loans = [];
  equipmentIds.forEach((equipmentId, i) => {
    const eq = assertCanRequest(next, actor, { equipmentId, start, end }, { extraOpen: 0 });
    const loan = buildLoan(next, actor, eq, { equipmentId, start, end, purpose, project, kitId, groupId });
    next.loans.unshift(loan);
    loans.push(loan);
    announceRequest(next, actor, eq, loan, { quiet: i > 0 });
  });
  return { db: next, loans, groupId };
}

function buildLoan(db, actor, eq, { equipmentId, start, end, purpose, project = {}, kitId = null, groupId = null }) {
  const at = now().toISOString();
  return {
    id: uniqueRef(db),
    userId: actor.id,
    equipmentId,
    unitId: null,
    start,
    end,
    status: 'pending',
    purpose: (purpose ?? '').trim(),
    project: {
      title: project.title?.trim() ?? '',
      module: project.module?.trim() ?? '',
      supervisor: project.supervisor?.trim() ?? '',
      type: project.type ?? '',
    },
    kitId,
    groupId,
    locationId: eq.location,
    createdAt: at,
    updatedAt: at,
    history: [{ status: 'pending', at, by: actor.name, note: 'Request submitted' }],
    staffRemark: '',
    rejectionReason: '',
    collection: null,
    return: null,
    extension: null,
  };
}

function announceRequest(db, actor, eq, loan, { quiet = false } = {}) {
  addAudit(db, { actor, action: 'Request submitted', equipmentId: eq.id, loanId: loan.id, from: null, to: 'pending' });
  notify(db, {
    audience: 'staff',
    type: 'request',
    title: `New request · ${eq.name}`,
    body: `${actor.name} wants it for ${formatRange(loan.start, loan.end)}.`,
    link: `/staff/approvals?loan=${loan.id}`,
    loanId: loan.id,
    equipmentId: eq.id,
  });
  if (!quiet) {
    notify(db, {
      audience: actor.id,
      type: 'submitted',
      title: 'Request received',
      body: `We\u2019ve sent your request for ${eq.name} to the equipment team. You\u2019ll hear back within one working day.`,
      link: `/app/requests/${loan.id}`,
      loanId: loan.id,
      equipmentId: eq.id,
    });
  }
}

export function cancelRequest(db, actor, loanId, reason = '') {
  const next = clone(db);
  const loan = getLoan(next, loanId);
  if (actor.role === 'student' && loan.userId !== actor.id) throw new DomainError('FORBIDDEN', 'You can only cancel your own requests.');
  assertTransition(loan, 'cancelled');
  const from = loan.status;
  pushHistory(loan, 'cancelled', actor, reason || 'Cancelled by borrower');
  const eq = getEquipment(next, loan.equipmentId);
  addAudit(next, { actor, action: 'Request cancelled', equipmentId: eq.id, unitId: loan.unitId, loanId, from, to: 'cancelled', note: reason });
  if (from !== 'pending') {
    notify(next, { audience: 'staff', type: 'cancelled', title: `Cancelled · ${eq.name}`, body: `${actor.name} cancelled ${loan.id}. Unit ${unitTag(next, loan.unitId)} is free again.`, loanId, equipmentId: eq.id, link: `/staff/loans/${loanId}` });
  }
  processWaitlist(next, eq.id);
  return { db: next, loan };
}

export function approveRequest(db, actor, loanId, { unitId, remark = '' } = {}) {
  assertStaff(actor);
  const next = clone(db);
  const loan = getLoan(next, loanId);
  assertTransition(loan, 'approved');
  const eq = getEquipment(next, loan.equipmentId);
  const today = todayISO();
  if (loan.end < today) throw new DomainError('EXPIRED', 'The requested dates have already passed. Reject the request instead.');
  const chosen = unitId ?? freeUnits(next, loan.equipmentId, loan.start, loan.end, { excludeLoanId: loanId })[0]?.id;
  if (!chosen) throw new DomainError('NO_UNIT', `No ${eq.name} unit is free for ${formatRange(loan.start, loan.end)}.`);
  const unit = next.units.find((u) => u.id === chosen);
  if (!unit || unit.equipmentId !== loan.equipmentId) throw new DomainError('BAD_UNIT', 'That unit does not belong to this equipment model.');
  if (!isUnitFree(next, chosen, loan.start, loan.end, { excludeLoanId: loanId })) {
    throw new DomainError('CONFLICT', `${unit.assetTag} is already allocated for overlapping dates. Choose another unit.`);
  }
  loan.unitId = chosen;
  loan.staffRemark = remark.trim();
  loan.approvedBy = actor.name;
  pushHistory(loan, 'approved', actor, `Allocated ${unit.assetTag}`);
  addAudit(next, { actor, action: 'Request approved', equipmentId: eq.id, unitId: chosen, loanId, from: 'pending', to: 'approved', note: `Allocated ${unit.assetTag}` });
  notify(next, {
    audience: loan.userId,
    type: 'approved',
    title: `Approved · ${eq.name}`,
    body: `Good news! Collect from ${next.locations.find((l) => l.id === loan.locationId)?.name ?? 'the counter'} on ${formatDate(loan.start)}.${remark ? ` Staff note: “${remark.trim()}”` : ''}`,
    link: `/app/loans/${loanId}`,
    loanId,
    equipmentId: eq.id,
  });
  return { db: next, loan };
}

export function rejectRequest(db, actor, loanId, reason) {
  assertStaff(actor);
  if (!reason || reason.trim().length < 5) throw new DomainError('REASON', 'Give the student a short reason (at least 5 characters).');
  const next = clone(db);
  const loan = getLoan(next, loanId);
  assertTransition(loan, 'rejected');
  const eq = getEquipment(next, loan.equipmentId);
  loan.rejectionReason = reason.trim();
  pushHistory(loan, 'rejected', actor, reason.trim());
  addAudit(next, { actor, action: 'Request rejected', equipmentId: eq.id, loanId, from: 'pending', to: 'rejected', note: reason.trim() });
  notify(next, { audience: loan.userId, type: 'rejected', title: `Not approved · ${eq.name}`, body: reason.trim(), link: `/app/requests/${loanId}`, loanId, equipmentId: eq.id });
  return { db: next, loan };
}

export function markReady(db, actor, loanId, { silent = false } = {}) {
  assertStaff(actor);
  const next = clone(db);
  const loan = getLoan(next, loanId);
  assertTransition(loan, 'ready');
  const eq = getEquipment(next, loan.equipmentId);
  pushHistory(loan, 'ready', actor, 'Packed and checked at the counter');
  addAudit(next, { actor, action: 'Marked ready for collection', equipmentId: eq.id, unitId: loan.unitId, loanId, from: 'approved', to: 'ready' });
  if (!silent) notify(next, { audience: loan.userId, type: 'ready', title: `Ready to collect · ${eq.name}`, body: `Show your collection pass at the counter from ${formatDate(loan.start)}.`, link: `/app/loans/${loanId}`, loanId, equipmentId: eq.id });
  return { db: next, loan };
}

/**
 * Counter shortcut: an approved loan is packed and handed over in one step.
 * Both changes are applied to one snapshot, so if the handover is refused
 * nothing is committed and no "ready" notification goes out.
 */
export function handOver(db, actor, loanId, data = {}) {
  const loan = getLoan(db, loanId);
  const staged = loan.status === 'approved' ? markReady(db, actor, loanId, { silent: true }).db : db;
  return confirmCollection(staged, actor, loanId, data);
}

/**
 * Staff hand the item over. The allocated unit is re-checked at this moment
 * (see handoverBlocker), which also covers early and late collection: the
 * possession period always runs from today to the return date. The loan's
 * start becomes the actual collection date; the booked date is kept.
 *
 * Production: this check must run server-side inside the same DynamoDB
 * transaction that flips the loan to on_loan.
 */
export function confirmCollection(db, actor, loanId, { condition = 'good', notes = '' } = {}) {
  assertStaff(actor);
  const next = clone(db);
  const loan = getLoan(next, loanId);
  assertTransition(loan, 'on_loan');
  const today = todayISO();
  const eq = getEquipment(next, loan.equipmentId);
  if (today > loan.end) throw new DomainError('EXPIRED', 'This loan period has already ended. Cancel it instead of collecting.');
  const blocker = handoverBlocker(next, loan, today);
  if (blocker) throw new DomainError(blocker.code, blocker.message, blocker.details ?? null);
  if (loan.start !== today) {
    loan.bookedStart = loan.start;
    loan.start = today;
  }
  const unit = next.units.find((u) => u.id === loan.unitId);
  loan.collection = { at: now().toISOString(), by: actor.name, condition, notes: notes.trim() };
  if (unit) unit.condition = condition;
  pushHistory(loan, 'on_loan', actor, `Collected · condition ${condition}`);
  addAudit(next, { actor, action: 'Collection confirmed', equipmentId: eq.id, unitId: loan.unitId, loanId, from: 'ready', to: 'on_loan', note: notes.trim() || `Pre-loan condition: ${condition}` });
  notify(next, { audience: loan.userId, type: 'collected', title: `Enjoy your ${eq.name}`, body: `Please return it by ${formatDate(loan.end)} to ${next.locations.find((l) => l.id === loan.locationId)?.name}.`, link: `/app/loans/${loanId}`, loanId, equipmentId: eq.id });
  return { db: next, loan };
}

export function confirmReturn(db, actor, loanId, { condition = 'good', notes = '', damage = '', sendToMaintenance = false } = {}) {
  assertStaff(actor);
  const next = clone(db);
  const loan = getLoan(next, loanId);
  assertTransition(loan, 'returned');
  const today = todayISO();
  const eq = getEquipment(next, loan.equipmentId);
  const lateDays = Math.max(0, diffDays(loan.end, today));
  const unit = next.units.find((u) => u.id === loan.unitId);
  loan.return = { at: now().toISOString(), by: actor.name, condition, notes: notes.trim(), damage: damage.trim(), lateDays };
  pushHistory(loan, 'returned', actor, lateDays ? `Returned ${lateDays} day${lateDays > 1 ? 's' : ''} late` : 'Returned on time');
  if (unit) {
    unit.condition = condition;
    if (sendToMaintenance || condition === 'damaged') {
      unit.status = 'maintenance';
      unit.maintenance = { since: today, reason: damage.trim() || notes.trim() || 'Post-return inspection', loanId };
    }
    unit.inspections = [
      { at: now().toISOString(), by: actor.name, stage: 'post-return', loanId, condition, notes: [notes.trim(), damage.trim()].filter(Boolean).join(' · ') },
      ...(unit.inspections ?? []),
    ];
  }
  addAudit(next, {
    actor,
    action: damage ? 'Return confirmed · damage recorded' : 'Return confirmed',
    equipmentId: eq.id,
    unitId: loan.unitId,
    loanId,
    from: effectiveStatus({ ...loan, status: 'on_loan' }, today),
    to: 'returned',
    note: [notes.trim(), damage.trim()].filter(Boolean).join(' · ') || `Post-return condition: ${condition}`,
  });
  notify(next, { audience: loan.userId, type: 'returned', title: `Returned · ${eq.name}`, body: lateDays ? `Thanks for returning it. It was ${lateDays} day${lateDays > 1 ? 's' : ''} late, which has been noted on your record.` : 'Thanks for returning it on time. Shiok!', link: `/app/history`, loanId, equipmentId: eq.id });
  processWaitlist(next, eq.id);
  return { db: next, loan };
}

export function requestExtension(db, actor, loanId, { newEnd, reason }) {
  const next = clone(db);
  const loan = getLoan(next, loanId);
  const settings = settingsOf(next);
  const today = todayISO();
  if (loan.userId !== actor.id) throw new DomainError('FORBIDDEN', 'You can only extend your own loans.');
  if (loan.status !== 'on_loan') throw new DomainError('INVALID_TRANSITION', 'Only items you currently have on loan can be extended.');
  if (effectiveStatus(loan, today) === 'overdue') throw new DomainError('OVERDUE', 'Overdue items cannot be extended. Please return it to the counter.');
  if (loan.extension?.status === 'pending') throw new DomainError('PENDING', 'You already have an extension request waiting for staff.');
  if (!newEnd || newEnd <= loan.end) throw new DomainError('INVALID_DATES', 'Pick a new return date after your current one.');
  if (diffDays(loan.end, newEnd) > settings.maxExtensionDays) throw new DomainError('INVALID_DATES', `Extensions can add up to ${settings.maxExtensionDays} days.`);
  if (settings.weekdaysOnly && isWeekend(newEnd)) throw new DomainError('INVALID_DATES', 'Returns happen on weekdays. Pick a weekday.');
  if (!reason || reason.trim().length < 5) throw new DomainError('REASON', 'Tell staff briefly why you need more time.');
  const eq = getEquipment(next, loan.equipmentId);
  loan.extension = { requestedEnd: newEnd, reason: reason.trim(), status: 'pending', requestedAt: now().toISOString(), previousEnd: loan.end };
  loan.updatedAt = now().toISOString();
  addAudit(next, { actor, action: 'Extension requested', equipmentId: eq.id, unitId: loan.unitId, loanId, from: loan.end, to: newEnd, note: reason.trim() });
  notify(next, { audience: 'staff', type: 'extension', title: `Extension request · ${eq.name}`, body: `${actor.name} asks to keep it until ${formatDate(newEnd)}.`, link: `/staff/loans/${loanId}`, loanId, equipmentId: eq.id });
  return { db: next, loan };
}

export function decideExtension(db, actor, loanId, { approve, remark = '' }) {
  assertStaff(actor);
  const next = clone(db);
  const loan = getLoan(next, loanId);
  if (loan.extension?.status !== 'pending') throw new DomainError('INVALID_TRANSITION', 'There is no pending extension on this loan.');
  const eq = getEquipment(next, loan.equipmentId);
  const newEnd = loan.extension.requestedEnd;
  if (approve) {
    const free = isUnitFree(next, loan.unitId, addDays(loan.end, 1), newEnd, { excludeLoanId: loanId });
    if (!free) throw new DomainError('CONFLICT', `${unitTag(next, loan.unitId)} is booked by someone else before ${formatDate(newEnd)}. Reject, or suggest an earlier date.`);
    const prev = loan.end;
    loan.end = newEnd;
    loan.extension = { ...loan.extension, status: 'approved', decidedAt: now().toISOString(), decidedBy: actor.name, remark };
    loan.history.push({ status: 'on_loan', at: now().toISOString(), by: actor.name, note: `Extended to ${formatDate(newEnd)}` });
    addAudit(next, { actor, action: 'Extension approved', equipmentId: eq.id, unitId: loan.unitId, loanId, from: prev, to: newEnd, note: remark });
    notify(next, { audience: loan.userId, type: 'extension', title: `Extension approved · ${eq.name}`, body: `Your new return date is ${formatDate(newEnd)}.`, link: `/app/loans/${loanId}`, loanId, equipmentId: eq.id });
  } else {
    if (!remark || remark.trim().length < 5) throw new DomainError('REASON', 'Give the student a short reason.');
    loan.extension = { ...loan.extension, status: 'rejected', decidedAt: now().toISOString(), decidedBy: actor.name, remark };
    addAudit(next, { actor, action: 'Extension rejected', equipmentId: eq.id, unitId: loan.unitId, loanId, from: loan.end, to: loan.end, note: remark });
    notify(next, { audience: loan.userId, type: 'extension', title: `Extension not approved · ${eq.name}`, body: `${remark.trim()} Please return it by ${formatDate(loan.end)}.`, link: `/app/loans/${loanId}`, loanId, equipmentId: eq.id });
  }
  return { db: next, loan };
}

/* ---------------------------------------------------------------- Waitlist */

export function joinWaitlist(db, actor, { equipmentId, start, end }) {
  if (actor?.role !== 'student') throw new DomainError('FORBIDDEN', 'Sign in as a student to join the waitlist.');
  const next = clone(db);
  const eq = getEquipment(next, equipmentId);
  if (next.waitlist.some((w) => w.userId === actor.id && w.equipmentId === equipmentId && w.active)) {
    throw new DomainError('DUPLICATE', `You\u2019re already on the waitlist for ${eq.name}.`);
  }
  next.waitlist.unshift({ id: makeRef('WL'), userId: actor.id, equipmentId, start, end, active: true, createdAt: now().toISOString() });
  addAudit(next, { actor, action: 'Joined waitlist', equipmentId, note: formatRange(start, end) });
  return { db: next };
}

export function leaveWaitlist(db, actor, waitId) {
  const next = clone(db);
  const w = next.waitlist.find((x) => x.id === waitId && x.userId === actor.id);
  if (w) w.active = false;
  return { db: next };
}

/** When stock frees up, tell waitlisted students whose dates now work. */
export function processWaitlist(db, equipmentId) {
  const eq = db.equipment.find((e) => e.id === equipmentId);
  db.waitlist
    .filter((w) => w.active && w.equipmentId === equipmentId)
    .forEach((w) => {
      if (w.end < todayISO()) {
        w.active = false;
        return;
      }
      if (freeUnits(db, equipmentId, w.start, w.end).length > 0) {
        w.active = false;
        w.notifiedAt = now().toISOString();
        notify(db, {
          audience: w.userId,
          type: 'waitlist',
          title: `${eq?.name} is available`,
          body: `A unit just freed up for ${formatRange(w.start, w.end)}. Chope it before someone else does.`,
          link: `/equipment/${equipmentId}?start=${w.start}&end=${w.end}`,
          equipmentId,
        });
      }
    });
}

export function unitTag(db, unitId) {
  return db.units.find((u) => u.id === unitId)?.assetTag ?? '—';
}

export function loanLength(loan) {
  return loanDays(loan.start, loan.end);
}
