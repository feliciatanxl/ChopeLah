/**
 * Loan lifecycle service enforcing atomic approval, atomic handover/shortcut,
 * atomic return, cancellation, extension, reallocation, and campus/owner isolation.
 */
import crypto from 'node:crypto';
import {
  DEFAULT_SETTINGS,
  DomainError,
  MAX_RESERVATION_DAYS_PER_TX,
  OPEN_STATUSES,
  TRANSITIONS,
} from '../domain/constants.js';
import {
  effectiveStatus,
  freeUnits,
  handoverBlocker,
  isUnitFree,
  rangesOverlap,
  validateDates,
} from '../domain/availability.js';
import { addDays, diffDays, enumerateDates, formatDate, formatRange, now, todayISO } from '../domain/dates.js';
import {
  validateCondition,
  validateKitRequestInput,
  validateLoanRequestInput,
} from '../validation/schemas.js';

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeRef(prefix = 'CL') {
  const bytes = crypto.randomBytes(6);
  let s = '';
  for (let i = 0; i < 6; i += 1) s += REF_ALPHABET[bytes[i] % REF_ALPHABET.length];
  return `${prefix}-${s}`;
}

function makeAudit({ actor, campusId, action, equipmentId = null, unitId = null, loanId = null, from = null, to = null, note = '' }) {
  return {
    id: `aud_${crypto.randomUUID().slice(0, 12)}`,
    campusId,
    at: now().toISOString(),
    userId: actor?.id ?? 'system',
    userName: actor?.name ?? 'ChopeLah automation',
    role: actor?.role ?? 'system',
    action,
    equipmentId,
    unitId,
    loanId,
    from,
    to,
    note,
  };
}

function makeNotification({ campusId, audience, type, title, body, link = null, loanId = null, equipmentId = null, simulated = false }) {
  return {
    id: `ntf_${crypto.randomUUID().slice(0, 12)}`,
    campusId,
    audience,
    type,
    title,
    body,
    link,
    loanId,
    equipmentId,
    simulated,
    dedupeKey: null,
    read: false,
    at: now().toISOString(),
  };
}

function assertStaff(actor) {
  if (!actor || actor.role !== 'staff') {
    throw new DomainError('FORBIDDEN', 'Only staff can do that.', 403);
  }
}

export class LoanService {
  constructor(repo) {
    this.repo = repo;
  }

  async getMyLoans(actor) {
    if (!actor) throw new DomainError('UNAUTHENTICATED', 'Authentication is required.', 401);
    const [loans, equipment, units, locations] = await Promise.all([
      this.repo.listLoansByUser(actor.campusId, actor.id),
      this.repo.listEquipment(actor.campusId),
      this.repo.listUnitsByCampus(actor.campusId),
      this.repo.getReferenceData(actor.campusId).then((r) => r.locations),
    ]);
    const today = todayISO();
    const eqMap = Object.fromEntries(equipment.map((e) => [e.id, e]));
    const unitMap = Object.fromEntries(units.map((u) => [u.id, u]));
    const locMap = Object.fromEntries(locations.map((l) => [l.id, l]));
    return {
      items: loans.map((l) => ({
        ...l,
        eff: effectiveStatus(l, today),
        unitTag: l.unitId ? unitMap[l.unitId]?.assetTag ?? null : null,
        equipmentName: eqMap[l.equipmentId]?.name ?? '',
        locationName: locMap[l.locationId]?.name ?? '',
      })),
    };
  }

  async getLoanDetail(actor, loanId) {
    if (!actor) throw new DomainError('UNAUTHENTICATED', 'Authentication is required.', 401);
    const loan = await this.repo.getLoan(actor.campusId, loanId);
    if (!loan) throw new DomainError('NOT_FOUND', 'That request could not be found.', 404);
    if (actor.role === 'student' && loan.userId !== actor.id) {
      throw new DomainError('FORBIDDEN', 'You can only view your own loans.', 403);
    }

    const [eq, unit, audit, siblingLoans] = await Promise.all([
      this.repo.getEquipment(actor.campusId, loan.equipmentId),
      loan.unitId ? this.repo.getUnitById(actor.campusId, loan.unitId) : Promise.resolve(null),
      actor.role === 'staff' ? this.repo.listAuditForLoan(loan.id) : Promise.resolve([]),
      loan.groupId ? this.repo.listLoansByUser(actor.campusId, loan.userId) : Promise.resolve([]),
    ]);

    const today = todayISO();
    const siblings = loan.groupId
      ? siblingLoans.filter((s) => s.groupId === loan.groupId && s.id !== loan.id)
      : [];

    let borrower = null;
    if (actor.role === 'staff') {
      borrower = await this.repo.getUser(actor.campusId, loan.userId);
    }

    return {
      loan: { ...loan, eff: effectiveStatus(loan, today) },
      equipment: eq,
      unit: unit ? { id: unit.id, assetTag: unit.assetTag, condition: unit.condition, status: unit.status, serial: actor.role === 'staff' ? unit.serial : undefined } : null,
      borrower,
      audit,
      siblings,
    };
  }

  async listStaffLoans(actor, query = {}) {
    assertStaff(actor);
    const [loans, equipment, units, users] = await Promise.all([
      this.repo.listLoansByCampus(actor.campusId),
      this.repo.listEquipment(actor.campusId),
      this.repo.listUnitsByCampus(actor.campusId),
      this.repo.listUsers(actor.campusId),
    ]);
    const today = todayISO();
    const mode = query.mode || 'all';
    const enriched = loans.map((l) => ({ ...l, eff: effectiveStatus(l, today) }));

    let filtered = enriched;
    if (mode === 'queue') {
      filtered = enriched.filter((l) => l.status === 'pending' || (l.status === 'on_loan' && l.extension?.status === 'pending'));
    } else if (mode === 'loans' || mode === 'returns') {
      filtered = enriched.filter((l) => l.status === 'on_loan');
    } else if (mode === 'collections') {
      filtered = enriched.filter((l) => ['approved', 'ready'].includes(l.status));
    } else if (mode === 'overdue') {
      filtered = enriched.filter((l) => l.eff === 'overdue');
    }

    return {
      items: filtered,
      equipment,
      units,
      users,
    };
  }

  async assertCanRequest(actor, { equipmentId, start, end }, settings, loans, units, equipment) {
    if (actor?.role !== 'student') {
      throw new DomainError('FORBIDDEN', 'Sign in with a student account to chope equipment.', 403);
    }
    const today = todayISO();
    const eq = equipment.find((e) => e.id === equipmentId);
    if (!eq) throw new DomainError('NOT_FOUND', 'That equipment could not be found.', 404);
    if (eq.archived) throw new DomainError('ARCHIVED', `${eq.name} is no longer available for loan.`);

    const dateErrors = validateDates({ start, end, maxLoanDays: eq.maxLoanDays }, settings, today);
    if (dateErrors.length) throw new DomainError('INVALID_DATES', dateErrors[0]);

    const days = enumerateDates(start, end);
    if (days.length > MAX_RESERVATION_DAYS_PER_TX) {
      throw new DomainError('VALIDATION_ERROR', `Loans cannot exceed ${MAX_RESERVATION_DAYS_PER_TX} days.`);
    }

    const mine = loans.filter((l) => l.userId === actor.id);
    if (mine.some((l) => effectiveStatus(l, today) === 'overdue')) {
      throw new DomainError('HAS_OVERDUE', 'You have overdue equipment. Please return it before choping something new.');
    }
    const open = mine.filter((l) => OPEN_STATUSES.includes(l.status)).length;
    if (open + 1 > settings.maxOpenLoans) {
      throw new DomainError('LIMIT', `You can have up to ${settings.maxOpenLoans} open requests and loans at a time.`);
    }
    if (mine.some((l) => l.equipmentId === equipmentId && OPEN_STATUSES.includes(l.status) && rangesOverlap(start, end, l.start, l.end))) {
      throw new DomainError('DUPLICATE', `You already have a request for ${eq.name} on these dates.`);
    }
    if (freeUnits({ units, loans }, equipmentId, start, end, { today }).length === 0) {
      throw new DomainError('UNAVAILABLE', `${eq.name} is fully choped for ${formatRange(start, end)}.`);
    }
    return eq;
  }

  buildPendingLoan(actor, eq, { start, end, purpose, project, kitId = null, groupId = null }) {
    const at = now().toISOString();
    return {
      id: makeRef('CL'),
      campusId: actor.campusId,
      userId: actor.id,
      equipmentId: eq.id,
      unitId: null,
      start,
      end,
      status: 'pending',
      purpose,
      project,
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

  async createRequest(actor, rawBody) {
    if (!actor || actor.role !== 'student') {
      throw new DomainError('FORBIDDEN', 'Sign in with a student account to chope equipment.', 403);
    }
    const input = validateLoanRequestInput(rawBody);
    const [ref, equipment, units, loans] = await Promise.all([
      this.repo.getReferenceData(actor.campusId),
      this.repo.listEquipment(actor.campusId),
      this.repo.listUnitsByCampus(actor.campusId),
      this.repo.listLoansByCampus(actor.campusId),
    ]);
    const settings = { ...DEFAULT_SETTINGS, ...(ref.settings ?? {}) };
    const eq = await this.assertCanRequest(actor, input, settings, loans, units, equipment);
    const loan = this.buildPendingLoan(actor, eq, input);

    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Request submitted',
      equipmentId: eq.id,
      loanId: loan.id,
      from: null,
      to: 'pending',
    });
    const staffNote = makeNotification({
      campusId: actor.campusId,
      audience: 'staff',
      type: 'request',
      title: `New request · ${eq.name}`,
      body: `${actor.name} wants it for ${formatRange(loan.start, loan.end)}.`,
      link: `/staff/approvals?loan=${loan.id}`,
      loanId: loan.id,
      equipmentId: eq.id,
    });
    const studentNote = makeNotification({
      campusId: actor.campusId,
      audience: actor.id,
      type: 'submitted',
      title: 'Request received',
      body: `We\u2019ve sent your request for ${eq.name} to the equipment team. You\u2019ll hear back within one working day.`,
      link: `/app/requests/${loan.id}`,
      loanId: loan.id,
      equipmentId: eq.id,
    });
    await this.repo.createLoans([loan], [auditEntry], [staffNote, studentNote]);
    return { loan };
  }

  async createKitRequest(actor, rawBody) {
    if (!actor || actor.role !== 'student') {
      throw new DomainError('FORBIDDEN', 'Sign in with a student account to chope equipment.', 403);
    }
    const input = validateKitRequestInput(rawBody);
    const [ref, equipment, units, loans] = await Promise.all([
      this.repo.getReferenceData(actor.campusId),
      this.repo.listEquipment(actor.campusId),
      this.repo.listUnitsByCampus(actor.campusId),
      this.repo.listLoansByCampus(actor.campusId),
    ]);
    const settings = { ...DEFAULT_SETTINGS, ...(ref.settings ?? {}) };
    const groupId = makeRef('KIT');
    const createdLoans = [];
    const auditEntries = [];
    const notifications = [];
    const workingLoans = [...loans];

    for (let i = 0; i < input.equipmentIds.length; i += 1) {
      const equipmentId = input.equipmentIds[i];
      const eq = await this.assertCanRequest(actor, { equipmentId, start: input.start, end: input.end }, settings, workingLoans, units, equipment);
      const loan = this.buildPendingLoan(actor, eq, { ...input, groupId });
      workingLoans.unshift(loan);
      createdLoans.push(loan);
      auditEntries.push(
        makeAudit({
          actor,
          campusId: actor.campusId,
          action: 'Request submitted',
          equipmentId: eq.id,
          loanId: loan.id,
          from: null,
          to: 'pending',
        }),
      );
      notifications.push(
        makeNotification({
          campusId: actor.campusId,
          audience: 'staff',
          type: 'request',
          title: `New request · ${eq.name}`,
          body: `${actor.name} wants it for ${formatRange(loan.start, loan.end)}.`,
          link: `/staff/approvals?loan=${loan.id}`,
          loanId: loan.id,
          equipmentId: eq.id,
        }),
      );
      if (i === 0) {
        notifications.push(
          makeNotification({
            campusId: actor.campusId,
            audience: actor.id,
            type: 'submitted',
            title: 'Request received',
            body: `We\u2019ve sent your request for ${eq.name} to the equipment team. You\u2019ll hear back within one working day.`,
            link: `/app/requests/${loan.id}`,
            loanId: loan.id,
            equipmentId: eq.id,
          }),
        );
      }
    }

    await this.repo.createLoans(createdLoans, auditEntries, notifications);
    return { loans: createdLoans, groupId };
  }

  async approveLoan(actor, loanId, body = {}) {
    assertStaff(actor);
    const loan = await this.repo.getLoan(actor.campusId, loanId);
    if (!loan) throw new DomainError('NOT_FOUND', 'That request could not be found.', 404);
    if (loan.status !== 'pending') {
      throw new DomainError('INVALID_TRANSITION', `A request that is ${loan.status.replace('_', ' ')} cannot be approved.`);
    }

    const today = todayISO();
    if (loan.end < today) {
      throw new DomainError('EXPIRED', 'The requested dates have already passed. Reject the request instead.');
    }

    const dates = enumerateDates(loan.start, loan.end);
    if (dates.length === 0 || dates.length > MAX_RESERVATION_DAYS_PER_TX) {
      throw new DomainError('VALIDATION_ERROR', `Approval spans ${dates.length} days, exceeding the ${MAX_RESERVATION_DAYS_PER_TX}-day transaction limit.`);
    }

    const [eq, units, loans, ref] = await Promise.all([
      this.repo.getEquipment(actor.campusId, loan.equipmentId),
      this.repo.listUnitsForEquipment(actor.campusId, loan.equipmentId),
      this.repo.listLoansByCampus(actor.campusId),
      this.repo.getReferenceData(actor.campusId),
    ]);
    if (!eq) throw new DomainError('NOT_FOUND', 'That equipment could not be found.', 404);

    const chosenId = body?.unitId || freeUnits({ units, loans }, loan.equipmentId, loan.start, loan.end, { excludeLoanId: loanId, today })[0]?.id;
    if (!chosenId) {
      throw new DomainError('NO_UNIT', `No ${eq.name} unit is free for ${formatRange(loan.start, loan.end)}.`);
    }

    const unit = units.find((u) => u.id === chosenId);
    if (!unit || unit.equipmentId !== loan.equipmentId) {
      throw new DomainError('BAD_UNIT', 'That unit does not belong to this equipment model.');
    }

    const remark = typeof body?.remark === 'string' ? body.remark.trim() : '';
    const ts = now().toISOString();
    const updatedLoan = {
      ...loan,
      status: 'approved',
      unitId: unit.id,
      staffRemark: remark,
      approvedBy: actor.name,
      updatedAt: ts,
      history: [...loan.history, { status: 'approved', at: ts, by: actor.name, note: `Allocated ${unit.assetTag}` }],
    };
    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Request approved',
      equipmentId: eq.id,
      unitId: unit.id,
      loanId: loan.id,
      from: 'pending',
      to: 'approved',
      note: `Allocated ${unit.assetTag}`,
    });
    const locName = ref.locations.find((l) => l.id === loan.locationId)?.name ?? 'the counter';
    const notification = makeNotification({
      campusId: actor.campusId,
      audience: loan.userId,
      type: 'approved',
      title: `Approved · ${eq.name}`,
      body: `Good news! Collect from ${locName} on ${formatDate(loan.start)}.${remark ? ` Staff note: “${remark}”` : ''}`,
      link: `/app/loans/${loan.id}`,
      loanId: loan.id,
      equipmentId: eq.id,
    });

    await this.repo.approveLoanAtomic({ loan: updatedLoan, unit, dates, today, auditEntry, notification });
    return { loan: updatedLoan };
  }

  async rejectLoan(actor, loanId, reason) {
    assertStaff(actor);
    const trimmed = typeof reason === 'string' ? reason.trim() : '';
    if (trimmed.length < 5) {
      throw new DomainError('REASON', 'Give the student a short reason (at least 5 characters).');
    }
    const loan = await this.repo.getLoan(actor.campusId, loanId);
    if (!loan) throw new DomainError('NOT_FOUND', 'That request could not be found.', 404);
    if (!TRANSITIONS[loan.status]?.includes('rejected')) {
      throw new DomainError('INVALID_TRANSITION', `A request that is ${loan.status.replace('_', ' ')} cannot be rejected.`);
    }
    const eq = await this.repo.getEquipment(actor.campusId, loan.equipmentId);
    const ts = now().toISOString();
    const updatedLoan = {
      ...loan,
      status: 'rejected',
      rejectionReason: trimmed,
      updatedAt: ts,
      history: [...loan.history, { status: 'rejected', at: ts, by: actor.name, note: trimmed }],
    };
    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Request rejected',
      equipmentId: loan.equipmentId,
      loanId: loan.id,
      from: 'pending',
      to: 'rejected',
      note: trimmed,
    });
    const notification = makeNotification({
      campusId: actor.campusId,
      audience: loan.userId,
      type: 'rejected',
      title: `Not approved · ${eq?.name ?? loan.equipmentId}`,
      body: trimmed,
      link: `/app/requests/${loan.id}`,
      loanId: loan.id,
      equipmentId: loan.equipmentId,
    });
    await this.repo.rejectLoanAtomic({ loan: updatedLoan, auditEntry, notification });
    return { loan: updatedLoan };
  }

  async markReady(actor, loanId) {
    assertStaff(actor);
    const loan = await this.repo.getLoan(actor.campusId, loanId);
    if (!loan) throw new DomainError('NOT_FOUND', 'That request could not be found.', 404);
    if (!TRANSITIONS[loan.status]?.includes('ready')) {
      throw new DomainError('INVALID_TRANSITION', `A request that is ${loan.status.replace('_', ' ')} cannot be marked ready.`);
    }
    const eq = await this.repo.getEquipment(actor.campusId, loan.equipmentId);
    const ts = now().toISOString();
    const updatedLoan = {
      ...loan,
      status: 'ready',
      updatedAt: ts,
      history: [...loan.history, { status: 'ready', at: ts, by: actor.name, note: 'Packed and checked at the counter' }],
    };
    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Marked ready for collection',
      equipmentId: loan.equipmentId,
      unitId: loan.unitId,
      loanId: loan.id,
      from: 'approved',
      to: 'ready',
    });
    const notification = makeNotification({
      campusId: actor.campusId,
      audience: loan.userId,
      type: 'ready',
      title: `Ready to collect · ${eq?.name ?? loan.equipmentId}`,
      body: `Show your collection pass at the counter from ${formatDate(loan.start)}.`,
      link: `/app/loans/${loan.id}`,
      loanId: loan.id,
      equipmentId: loan.equipmentId,
    });
    await this.repo.markReadyAtomic({ loan: updatedLoan, auditEntry, notification });
    return { loan: updatedLoan };
  }

  /**
   * Handover (ready -> on_loan) AND atomic shortcut (approved -> ready -> on_loan).
   * Validates unit serviceability, UnitPossession lock, and date reservations in one transaction.
   * On any conflict, leaves status unchanged (including approved) with zero audit/notifications.
   */
  async collectLoan(actor, loanId, body = {}) {
    assertStaff(actor);
    const condition = validateCondition(body?.condition, 'good');
    const notes = typeof body?.notes === 'string' ? body.notes.trim() : '';

    const loan = await this.repo.getLoan(actor.campusId, loanId);
    if (!loan) throw new DomainError('NOT_FOUND', 'That request could not be found.', 404);
    if (!['approved', 'ready'].includes(loan.status)) {
      throw new DomainError('INVALID_TRANSITION', `A request that is ${loan.status.replace('_', ' ')} cannot be moved to on loan.`);
    }

    const today = todayISO();
    if (today > loan.end) {
      throw new DomainError('EXPIRED', 'This loan period has already ended. Cancel it instead of collecting.');
    }

    const [eq, units, loans, users, ref] = await Promise.all([
      this.repo.getEquipment(actor.campusId, loan.equipmentId),
      this.repo.listUnitsByCampus(actor.campusId),
      this.repo.listLoansByCampus(actor.campusId),
      this.repo.listUsers(actor.campusId),
      this.repo.getReferenceData(actor.campusId),
    ]);

    const blocker = handoverBlocker({ units, loans, users }, loan, today);
    if (blocker) {
      throw new DomainError(blocker.code, blocker.message, 409, blocker.details ?? null);
    }

    const unit = units.find((u) => u.id === loan.unitId);
    const extraDates = today < loan.start ? enumerateDates(today, addDays(loan.start, -1)) : [];
    const existingStart = today > loan.start ? today : loan.start;
    const existingDates = existingStart <= loan.end ? enumerateDates(existingStart, loan.end) : [];

    if (5 + extraDates.length + existingDates.length > 100) {
      throw new DomainError('VALIDATION_ERROR', 'Collection spans too many dates for a single atomic transaction.');
    }

    const ts = now().toISOString();
    const newHistory = [...loan.history];
    if (loan.status === 'approved') {
      newHistory.push({ status: 'ready', at: ts, by: actor.name, note: 'Packed and checked at the counter' });
    }
    newHistory.push({ status: 'on_loan', at: ts, by: actor.name, note: `Collected · condition ${condition}` });

    const updatedLoan = {
      ...loan,
      status: 'on_loan',
      ...(loan.start !== today ? { bookedStart: loan.start, start: today } : {}),
      collection: { at: ts, by: actor.name, condition, notes },
      updatedAt: ts,
      history: newHistory,
    };

    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Collection confirmed',
      equipmentId: loan.equipmentId,
      unitId: loan.unitId,
      loanId: loan.id,
      from: 'ready',
      to: 'on_loan',
      note: notes || `Pre-loan condition: ${condition}`,
    });
    const locName = ref.locations.find((l) => l.id === loan.locationId)?.name ?? 'the counter';
    const notification = makeNotification({
      campusId: actor.campusId,
      audience: loan.userId,
      type: 'collected',
      title: `Enjoy your ${eq?.name ?? loan.equipmentId}`,
      body: `Please return it by ${formatDate(loan.end)} to ${locName}.`,
      link: `/app/loans/${loan.id}`,
      loanId: loan.id,
      equipmentId: loan.equipmentId,
    });

    await this.repo.collectLoanAtomic({
      loan: updatedLoan,
      unit,
      extraDates,
      existingDates,
      today,
      auditEntry,
      notification,
    });

    return { loan: updatedLoan };
  }

  async returnLoan(actor, loanId, body = {}) {
    assertStaff(actor);
    const condition = validateCondition(body?.condition, 'good');
    const notes = typeof body?.notes === 'string' ? body.notes.trim() : '';
    const damage = typeof body?.damage === 'string' ? body.damage.trim() : '';
    const sendToMaintenance = Boolean(body?.sendToMaintenance) || condition === 'damaged';

    const loan = await this.repo.getLoan(actor.campusId, loanId);
    if (!loan) throw new DomainError('NOT_FOUND', 'That request could not be found.', 404);
    if (loan.status !== 'on_loan') {
      throw new DomainError('INVALID_TRANSITION', `A request that is ${loan.status.replace('_', ' ')} cannot be returned.`);
    }

    const [eq, unit] = await Promise.all([
      this.repo.getEquipment(actor.campusId, loan.equipmentId),
      this.repo.getUnitById(actor.campusId, loan.unitId),
    ]);
    if (!unit) throw new DomainError('NOT_FOUND', 'Allocated unit could not be found.', 404);

    const today = todayISO();
    const lateDays = Math.max(0, diffDays(loan.end, today));
    const ts = now().toISOString();

    const updatedLoan = {
      ...loan,
      status: 'returned',
      return: { at: ts, by: actor.name, condition, notes, damage, lateDays },
      updatedAt: ts,
      history: [
        ...loan.history,
        { status: 'returned', at: ts, by: actor.name, note: lateDays ? `Returned ${lateDays} day${lateDays > 1 ? 's' : ''} late` : 'Returned on time' },
      ],
    };

    const unitUpdate = {
      ...unit,
      condition,
      status: sendToMaintenance ? 'maintenance' : unit.status,
      maintenance: sendToMaintenance
        ? { since: today, reason: damage || notes || 'Post-return inspection', loanId }
        : unit.maintenance ?? null,
      inspections: [
        {
          at: ts,
          by: actor.name,
          stage: 'post-return',
          loanId,
          condition,
          notes: [notes, damage].filter(Boolean).join(' · '),
        },
        ...(unit.inspections ?? []),
      ],
    };

    const releaseStart = loan.bookedStart && loan.bookedStart < loan.start ? loan.bookedStart : loan.start;
    const releaseDates = enumerateDates(releaseStart, loan.end);

    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: damage ? 'Return confirmed · damage recorded' : 'Return confirmed',
      equipmentId: loan.equipmentId,
      unitId: loan.unitId,
      loanId: loan.id,
      from: effectiveStatus(loan, today),
      to: 'returned',
      note: [notes, damage].filter(Boolean).join(' · ') || `Post-return condition: ${condition}`,
    });
    const notification = makeNotification({
      campusId: actor.campusId,
      audience: loan.userId,
      type: 'returned',
      title: `Returned · ${eq?.name ?? loan.equipmentId}`,
      body: lateDays
        ? `Thanks for returning it. It was ${lateDays} day${lateDays > 1 ? 's' : ''} late, which has been noted on your record.`
        : 'Thanks for returning it on time. Shiok!',
      link: '/app/history',
      loanId: loan.id,
      equipmentId: loan.equipmentId,
    });

    await this.repo.returnLoanAtomic({
      loan: updatedLoan,
      unitUpdate,
      releaseDates,
      auditEntry,
      notification,
    });

    return { loan: updatedLoan };
  }

  async cancelLoan(actor, loanId, reason = '') {
    if (!actor) throw new DomainError('UNAUTHENTICATED', 'Authentication is required.', 401);
    const loan = await this.repo.getLoan(actor.campusId, loanId);
    if (!loan) throw new DomainError('NOT_FOUND', 'That request could not be found.', 404);
    if (actor.role === 'student' && loan.userId !== actor.id) {
      throw new DomainError('FORBIDDEN', 'You can only cancel your own requests.', 403);
    }
    if (!TRANSITIONS[loan.status]?.includes('cancelled')) {
      throw new DomainError('INVALID_TRANSITION', `A request that is ${loan.status.replace('_', ' ')} cannot be cancelled.`);
    }

    const fromStatus = loan.status;
    const trimmed = typeof reason === 'string' ? reason.trim() : '';
    const ts = now().toISOString();
    const updatedLoan = {
      ...loan,
      status: 'cancelled',
      updatedAt: ts,
      history: [...loan.history, { status: 'cancelled', at: ts, by: actor.name, note: trimmed || 'Cancelled by borrower' }],
    };

    const [eq, unit] = await Promise.all([
      this.repo.getEquipment(actor.campusId, loan.equipmentId),
      loan.unitId ? this.repo.getUnitById(actor.campusId, loan.unitId) : Promise.resolve(null),
    ]);

    const releaseDates = loan.unitId && ['approved', 'ready'].includes(fromStatus) ? enumerateDates(loan.start, loan.end) : [];
    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Request cancelled',
      equipmentId: loan.equipmentId,
      unitId: loan.unitId,
      loanId: loan.id,
      from: fromStatus,
      to: 'cancelled',
      note: trimmed,
    });

    let notification = null;
    if (fromStatus !== 'pending' && actor.role === 'student') {
      notification = makeNotification({
        campusId: actor.campusId,
        audience: 'staff',
        type: 'cancelled',
        title: `Cancelled · ${eq?.name ?? loan.equipmentId}`,
        body: `${actor.name} cancelled ${loan.id}. Unit ${unit?.assetTag ?? '—'} is free again.`,
        link: `/staff/loans/${loan.id}`,
        loanId: loan.id,
        equipmentId: loan.equipmentId,
      });
    } else if (fromStatus !== 'pending' && actor.role === 'staff') {
      notification = makeNotification({
        campusId: actor.campusId,
        audience: loan.userId,
        type: 'cancelled',
        title: `Cancelled · ${eq?.name ?? loan.equipmentId}`,
        body: trimmed || 'This booking was cancelled by staff.',
        link: `/app/requests/${loan.id}`,
        loanId: loan.id,
        equipmentId: loan.equipmentId,
      });
    }

    await this.repo.cancelLoanAtomic({
      loan: updatedLoan,
      fromStatus,
      releaseDates,
      auditEntry,
      notification,
    });
    return { loan: updatedLoan };
  }

  async reallocateUnit(actor, loanId, newUnitId) {
    assertStaff(actor);
    const loan = await this.repo.getLoan(actor.campusId, loanId);
    if (!loan) throw new DomainError('NOT_FOUND', 'That request could not be found.', 404);
    if (!['approved', 'ready'].includes(loan.status)) {
      throw new DomainError('INVALID_TRANSITION', 'Only approved loans that have not been collected can be reallocated.');
    }
    const [units, loans] = await Promise.all([
      this.repo.listUnitsForEquipment(actor.campusId, loan.equipmentId),
      this.repo.listLoansByCampus(actor.campusId),
    ]);
    const oldUnit = units.find((u) => u.id === loan.unitId);
    const newUnit = units.find((u) => u.id === newUnitId && u.equipmentId === loan.equipmentId);
    if (!newUnit) throw new DomainError('BAD_UNIT', 'That unit does not belong to this equipment.');
    const today = todayISO();
    const from = loan.start < today ? today : loan.start;
    if (!isUnitFree({ units, loans }, newUnitId, from, loan.end, { excludeLoanId: loanId, today })) {
      throw new DomainError('CONFLICT', `${newUnit.assetTag} is not free for these dates.`);
    }

    const dates = enumerateDates(loan.start, loan.end);
    const checkPossession = from <= today;
    const ts = now().toISOString();
    const updatedLoan = { ...loan, unitId: newUnit.id, updatedAt: ts };
    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Unit reallocated',
      equipmentId: loan.equipmentId,
      unitId: newUnit.id,
      loanId: loan.id,
      from: oldUnit?.assetTag ?? loan.unitId,
      to: newUnit.assetTag,
    });

    await this.repo.reallocateUnitAtomic({
      loan: updatedLoan,
      oldUnitId: loan.unitId,
      newUnit,
      dates,
      checkPossession,
      auditEntry,
    });
    return { loan: updatedLoan };
  }

  async requestExtension(actor, loanId, body = {}) {
    if (!actor) throw new DomainError('UNAUTHENTICATED', 'Authentication is required.', 401);
    const loan = await this.repo.getLoan(actor.campusId, loanId);
    if (!loan) throw new DomainError('NOT_FOUND', 'That request could not be found.', 404);
    if (loan.userId !== actor.id) {
      throw new DomainError('FORBIDDEN', 'You can only extend your own loans.', 403);
    }
    if (loan.status !== 'on_loan') {
      throw new DomainError('INVALID_TRANSITION', 'Only items you currently have on loan can be extended.');
    }
    const today = todayISO();
    if (effectiveStatus(loan, today) === 'overdue') {
      throw new DomainError('OVERDUE', 'Overdue items cannot be extended. Please return it to the counter.');
    }
    if (loan.extension?.status === 'pending') {
      throw new DomainError('PENDING', 'You already have an extension request waiting for staff.');
    }
    const newEnd = body?.newEnd;
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    const ref = await this.repo.getReferenceData(actor.campusId);
    const settings = { ...DEFAULT_SETTINGS, ...(ref.settings ?? {}) };

    if (!newEnd || newEnd <= loan.end) {
      throw new DomainError('INVALID_DATES', 'Pick a new return date after your current one.');
    }
    if (diffDays(loan.end, newEnd) > settings.maxExtensionDays) {
      throw new DomainError('INVALID_DATES', `Extensions can add up to ${settings.maxExtensionDays} days.`);
    }
    if (reason.length < 5) {
      throw new DomainError('REASON', 'Tell staff briefly why you need more time.');
    }
    const eq = await this.repo.getEquipment(actor.campusId, loan.equipmentId);
    const ts = now().toISOString();
    const updatedLoan = {
      ...loan,
      extension: {
        requestedEnd: newEnd,
        reason,
        status: 'pending',
        requestedAt: ts,
        previousEnd: loan.end,
      },
      updatedAt: ts,
    };
    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Extension requested',
      equipmentId: loan.equipmentId,
      unitId: loan.unitId,
      loanId: loan.id,
      from: loan.end,
      to: newEnd,
      note: reason,
    });
    const notification = makeNotification({
      campusId: actor.campusId,
      audience: 'staff',
      type: 'extension',
      title: `Extension request · ${eq?.name ?? loan.equipmentId}`,
      body: `${actor.name} asks to keep it until ${formatDate(newEnd)}.`,
      link: `/staff/loans/${loan.id}`,
      loanId: loan.id,
      equipmentId: loan.equipmentId,
    });
    await this.repo.requestExtensionAtomic({ loan: updatedLoan, auditEntry, notification });
    return { loan: updatedLoan };
  }

  async decideExtension(actor, loanId, body = {}) {
    assertStaff(actor);
    const approve = Boolean(body?.approve);
    const remark = typeof body?.remark === 'string' ? body.remark.trim() : '';
    const loan = await this.repo.getLoan(actor.campusId, loanId);
    if (!loan) throw new DomainError('NOT_FOUND', 'That request could not be found.', 404);
    if (loan.extension?.status !== 'pending') {
      throw new DomainError('INVALID_TRANSITION', 'There is no pending extension on this loan.');
    }
    const [eq, units, loans] = await Promise.all([
      this.repo.getEquipment(actor.campusId, loan.equipmentId),
      this.repo.listUnitsForEquipment(actor.campusId, loan.equipmentId),
      this.repo.listLoansByCampus(actor.campusId),
    ]);
    const unit = units.find((u) => u.id === loan.unitId);
    const newEnd = loan.extension.requestedEnd;
    const ts = now().toISOString();

    if (approve) {
      if (!isUnitFree({ units, loans }, loan.unitId, addDays(loan.end, 1), newEnd, { excludeLoanId: loanId })) {
        throw new DomainError('CONFLICT', `${unit?.assetTag ?? 'Unit'} is booked by someone else before ${formatDate(newEnd)}. Reject, or suggest an earlier date.`);
      }
      const prev = loan.end;
      const updatedLoan = {
        ...loan,
        end: newEnd,
        extension: { ...loan.extension, status: 'approved', decidedAt: ts, decidedBy: actor.name, remark },
        history: [...loan.history, { status: 'on_loan', at: ts, by: actor.name, note: `Extended to ${formatDate(newEnd)}` }],
        updatedAt: ts,
      };
      const extraDates = enumerateDates(addDays(prev, 1), newEnd);
      const auditEntry = makeAudit({
        actor,
        campusId: actor.campusId,
        action: 'Extension approved',
        equipmentId: loan.equipmentId,
        unitId: loan.unitId,
        loanId: loan.id,
        from: prev,
        to: newEnd,
        note: remark,
      });
      const notification = makeNotification({
        campusId: actor.campusId,
        audience: loan.userId,
        type: 'extension',
        title: `Extension approved · ${eq?.name ?? loan.equipmentId}`,
        body: `Your new return date is ${formatDate(newEnd)}.`,
        link: `/app/loans/${loan.id}`,
        loanId: loan.id,
        equipmentId: loan.equipmentId,
      });
      await this.repo.decideExtensionAtomic({ loan: updatedLoan, approve: true, extraDates, auditEntry, notification });
      return { loan: updatedLoan };
    }

    if (remark.length < 5) {
      throw new DomainError('REASON', 'Give the student a short reason.');
    }
    const updatedLoan = {
      ...loan,
      extension: { ...loan.extension, status: 'rejected', decidedAt: ts, decidedBy: actor.name, remark },
      updatedAt: ts,
    };
    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Extension rejected',
      equipmentId: loan.equipmentId,
      unitId: loan.unitId,
      loanId: loan.id,
      from: loan.end,
      to: loan.end,
      note: remark,
    });
    const notification = makeNotification({
      campusId: actor.campusId,
      audience: loan.userId,
      type: 'extension',
      title: `Extension not approved · ${eq?.name ?? loan.equipmentId}`,
      body: `${remark} Please return it by ${formatDate(loan.end)}.`,
      link: `/app/loans/${loan.id}`,
      loanId: loan.id,
      equipmentId: loan.equipmentId,
    });
    await this.repo.decideExtensionAtomic({ loan: updatedLoan, approve: false, extraDates: [], auditEntry, notification });
    return { loan: updatedLoan };
  }

  async sendReminder(actor, loanId) {
    assertStaff(actor);
    const loan = await this.repo.getLoan(actor.campusId, loanId);
    if (!loan) throw new DomainError('NOT_FOUND', 'Loan not found.', 404);
    const [eq, ref] = await Promise.all([
      this.repo.getEquipment(actor.campusId, loan.equipmentId),
      this.repo.getReferenceData(actor.campusId),
    ]);
    const locName = ref.locations.find((l) => l.id === loan.locationId)?.name ?? 'the counter';
    const note = makeNotification({
      campusId: actor.campusId,
      audience: loan.userId,
      type: 'overdue',
      title: `Reminder from the equipment team · ${eq?.name ?? loan.equipmentId}`,
      body: `Please return it to ${locName} as soon as possible. Reply to ${actor.email} if there\u2019s a problem.`,
      link: `/app/loans/${loan.id}`,
      loanId: loan.id,
      equipmentId: loan.equipmentId,
      simulated: true,
    });
    const audit = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Manual reminder sent (simulated)',
      equipmentId: loan.equipmentId,
      unitId: loan.unitId,
      loanId: loan.id,
    });
    await Promise.all([this.repo.addNotification(note), this.repo.appendAudit(audit)]);
    return { sent: true };
  }
}
