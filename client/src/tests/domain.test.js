import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { setNow, addDays, isWeekend, todayISO } from '@/lib/dates';
import { buildSeed } from '@/mocks/seed';
import { runAutomations } from '@/domain/automations';
import {
  modelAvailability,
  isUnitFree,
  validateDates,
  nextAvailableRange,
  rangesOverlap,
  effectiveStatus,
  earliestStart,
} from '@/domain/availability';
import {
  createRequest,
  approveRequest,
  rejectRequest,
  markReady,
  confirmCollection,
  confirmReturn,
  cancelRequest,
  requestExtension,
  decideExtension,
  createKitRequest,
} from '@/domain/loans';
import { setMaintenance, archiveEquipment, addUnit } from '@/domain/inventory';
import { DomainError, HOLDING_STATUSES } from '@/domain/constants';
import { filterCatalogue, parseFilters } from '@/domain/catalogue';
import { inventorySummary, loanSummary } from '@/domain/stats';

// Pin "today" to a Wednesday (SGT) so weekday rules are deterministic.
const TODAY_TS = '2026-06-10T02:00:00.000Z'; // 10:00 am SGT, Wed 10 Jun 2026
setNow(TODAY_TS);

let db;
const user = (id) => db.users.find((u) => u.id === id);
const felicia = () => user('stu-felicia');
const daniel = () => user('stu-daniel');
const marcus = () => user('stu-marcus');
const ravi = () => user('staff-ravi');

function nextWeekdayFrom(iso, offset) {
  let d = addDays(iso, offset);
  while (isWeekend(d)) d = addDays(d, 1);
  return d;
}

function weekdayEnd(start, len) {
  let d = addDays(start, len - 1);
  while (isWeekend(d)) d = addDays(d, -1);
  return d;
}

beforeEach(() => {
  setNow(TODAY_TS);
  db = runAutomations(buildSeed());
});
afterAll(() => setNow(null));

describe('dates', () => {
  it('computes today in Asia/Singapore', () => {
    expect(todayISO()).toBe('2026-06-10');
    setNow('2026-06-10T17:30:00.000Z'); // 1:30 am SGT next day
    expect(todayISO()).toBe('2026-06-11');
  });
});

describe('seed integrity', () => {
  it('has at least 32 equipment models with multiple units', () => {
    expect(db.equipment.length).toBeGreaterThanOrEqual(32);
    expect(db.units.length).toBeGreaterThan(db.equipment.length);
  });
  it('never double-books a physical unit', () => {
    const holding = db.loans.filter((l) => HOLDING_STATUSES.includes(l.status));
    for (const a of holding) {
      for (const b of holding) {
        if (a.id !== b.id && a.unitId === b.unitId) expect(rangesOverlap(a.start, a.end, b.start, b.end)).toBe(false);
      }
    }
  });
  it('has unique loan references and asset tags', () => {
    expect(new Set(db.loans.map((l) => l.id)).size).toBe(db.loans.length);
    expect(new Set(db.units.map((u) => u.assetTag)).size).toBe(db.units.length);
  });
  it('derives overdue for Marcus without storing it', () => {
    const gopro = db.loans.find((l) => l.userId === 'stu-marcus' && l.equipmentId === 'gopro-hero12');
    expect(gopro.status).toBe('on_loan');
    expect(effectiveStatus(gopro)).toBe('overdue');
  });
});

describe('date validation', () => {
  it('rejects weekends, past dates and over-long loans', () => {
    expect(validateDates({ start: '2026-06-13', end: '2026-06-15', maxLoanDays: 5 })).toContain('Collection counters are closed on weekends. Pick a weekday to collect.');
    expect(validateDates({ start: '2026-06-09', end: '2026-06-11', maxLoanDays: 5 }).length).toBeGreaterThan(0);
    expect(validateDates({ start: '2026-06-11', end: '2026-06-19', maxLoanDays: 5 })).toContain('This item can be borrowed for up to 5 days.');
    expect(validateDates({ start: '2026-06-12', end: '2026-06-11', maxLoanDays: 5 })).toContain('Return date must be on or after the collection date.');
    expect(validateDates({ start: '2026-06-11', end: '2026-06-12', maxLoanDays: 5 })).toEqual([]);
  });
  it('earliest start is the next working day', () => {
    expect(earliestStart()).toBe('2026-06-11');
  });
});

describe('end-to-end borrowing workflow', () => {
  it('request → approve → ready → collect → return updates availability, notifications and audit', () => {
    const start = nextWeekdayFrom(todayISO(), 8);
    const end = weekdayEnd(start, 3);
    const before = modelAvailability(db, 'canon-r50', start, end).free;

    // 1. Student requests (Daniel has no overdue and few open loans)
    let r = createRequest(db, daniel(), { equipmentId: 'canon-r50', start, end, purpose: 'Product shots for IoT pitch deck' });
    db = r.db;
    const id = r.loan.id;
    expect(r.loan.status).toBe('pending');
    expect(r.loan.unitId).toBeNull();
    // Pending requests do not hold stock
    expect(modelAvailability(db, 'canon-r50', start, end).free).toBe(before);
    expect(db.notifications.some((n) => n.audience === 'staff' && n.loanId === id)).toBe(true);

    // 2. Staff approves and allocates a unit
    r = approveRequest(db, ravi(), id, {});
    db = r.db;
    expect(r.loan.status).toBe('approved');
    expect(r.loan.unitId).toBeTruthy();
    expect(modelAvailability(db, 'canon-r50', start, end).free).toBe(before - 1);
    expect(db.notifications.some((n) => n.audience === daniel().id && n.type === 'approved' && n.loanId === id)).toBe(true);

    // 3. Ready → collected (early collection allowed when the unit is free)
    db = markReady(db, ravi(), id).db;
    r = confirmCollection(db, ravi(), id, { condition: 'excellent' });
    db = r.db;
    expect(r.loan.status).toBe('on_loan');
    expect(r.loan.start).toBe(todayISO());

    // 4. Return
    r = confirmReturn(db, ravi(), id, { condition: 'good', notes: 'All accessories present' });
    db = r.db;
    expect(r.loan.status).toBe('returned');
    expect(modelAvailability(db, 'canon-r50', start, end).free).toBe(before);
    const actions = db.audit.filter((a) => a.loanId === id).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(['Request submitted', 'Request approved', 'Marked ready for collection', 'Collection confirmed', 'Return confirmed']));
  });

  it('rejects invalid status transitions', () => {
    const pending = db.loans.find((l) => l.status === 'pending');
    expect(() => confirmReturn(db, ravi(), pending.id)).toThrow(DomainError);
    expect(() => markReady(db, ravi(), pending.id)).toThrow(/cannot be moved/);
    const returned = db.loans.find((l) => l.status === 'returned');
    expect(() => approveRequest(db, ravi(), returned.id, {})).toThrow(DomainError);
  });

  it('requires a rejection reason and notifies the student', () => {
    const pending = db.loans.find((l) => l.status === 'pending' && l.userId === 'stu-felicia');
    expect(() => rejectRequest(db, ravi(), pending.id, '')).toThrow(/reason/);
    const r = rejectRequest(db, ravi(), pending.id, 'All headsets are booked for a class.');
    expect(r.loan.status).toBe('rejected');
    expect(r.db.notifications[0].audience).toBe('stu-felicia');
  });

  it('only staff can approve', () => {
    const pending = db.loans.find((l) => l.status === 'pending');
    expect(() => approveRequest(db, felicia(), pending.id, {})).toThrow(/Only staff/);
  });
});

describe('conflicting allocations', () => {
  it('refuses to allocate a unit that is already held for overlapping dates', () => {
    const aisyahDrone = db.loans.find((l) => l.userId === 'stu-aisyah' && l.equipmentId === 'dji-mini-4-pro' && l.status === 'pending');
    expect(aisyahDrone).toBeTruthy();
    // Both drone units are allocated for overlapping dates in the seed
    expect(modelAvailability(db, 'dji-mini-4-pro', aisyahDrone.start, aisyahDrone.end).free).toBe(0);
    expect(() => approveRequest(db, ravi(), aisyahDrone.id, {})).toThrow(/No DJI Mini 4 Pro unit is free/);
    const held = db.units.find((u) => u.equipmentId === 'dji-mini-4-pro');
    expect(() => approveRequest(db, ravi(), aisyahDrone.id, { unitId: held.id })).toThrow(/already allocated/);
  });

  it('two approvals cannot share the last free unit', () => {
    const eq = db.equipment.find((e) => e.id === 'htc-vive-focus-vision');
    const start = nextWeekdayFrom(todayISO(), 10);
    const end = weekdayEnd(start, 2);
    let r1 = createRequest(db, daniel(), { equipmentId: eq.id, start, end, purpose: 'Eye-tracking study' });
    db = r1.db;
    let r2 = createRequest(db, felicia(), { equipmentId: eq.id, start, end, purpose: 'Eye-tracking pilot' });
    db = r2.db;
    let r3 = createRequest(db, user('stu-chloe'), { equipmentId: eq.id, start, end, purpose: 'Eye-tracking pilot' });
    db = r3.db;
    db = approveRequest(db, ravi(), r1.loan.id, {}).db;
    db = approveRequest(db, ravi(), r2.loan.id, {}).db; // 2 units total
    expect(() => approveRequest(db, ravi(), r3.loan.id, {})).toThrow(/No .* unit is free/);
    const a = db.loans.find((l) => l.id === r1.loan.id);
    const b = db.loans.find((l) => l.id === r2.loan.id);
    expect(a.unitId).not.toBe(b.unitId);
  });

  it('blocks new requests when the student has an overdue item', () => {
    const start = nextWeekdayFrom(todayISO(), 3);
    expect(() => createRequest(db, marcus(), { equipmentId: 'arduino-uno-r4', start, end: start, purpose: 'Lab' })).toThrow(/overdue/);
  });

  it('suggests the next available range when fully booked', () => {
    const aisyahDrone = db.loans.find((l) => l.userId === 'stu-aisyah' && l.equipmentId === 'dji-mini-4-pro' && l.status === 'pending');
    const next = nextAvailableRange(db, 'dji-mini-4-pro', 2, aisyahDrone.start);
    expect(next).toBeTruthy();
    expect(modelAvailability(db, 'dji-mini-4-pro', next.start, next.end).free).toBeGreaterThan(0);
  });
});

describe('cancellations, extensions and kits', () => {
  it('cancelling an approved loan frees the unit', () => {
    const ready = db.loans.find((l) => l.userId === 'stu-felicia' && l.status === 'ready');
    const before = isUnitFree(db, ready.unitId, ready.start, ready.end);
    expect(before).toBe(false);
    db = cancelRequest(db, felicia(), ready.id, 'Shoot postponed').db;
    expect(isUnitFree(db, ready.unitId, ready.start, ready.end)).toBe(true);
  });

  it('extension is refused when the unit is booked afterwards', () => {
    const loan = db.loans.find((l) => l.userId === 'stu-felicia' && l.status === 'on_loan');
    // Book the same unit right after Felicia's loan
    const s = addDays(loan.end, 1);
    const blocker = { ...structuredClone(loan), id: 'CL-BLOCK1', userId: 'stu-arjun', status: 'approved', start: nextWeekdayFrom(s, 0), end: nextWeekdayFrom(s, 0) };
    db.loans.push(blocker);
    let newEnd = addDays(blocker.start, 1);
    while (isWeekend(newEnd)) newEnd = addDays(newEnd, 1);
    db = requestExtension(db, felicia(), loan.id, { newEnd, reason: 'Reshoot needed' }).db;
    expect(() => decideExtension(db, ravi(), loan.id, { approve: true })).toThrow(/booked by someone else/);
  });

  it('kit requests create one pending loan per item, sharing a group id', () => {
    const start = nextWeekdayFrom(todayISO(), 9);
    const r = createKitRequest(db, daniel(), { equipmentIds: ['shure-mv7-plus', 'focusrite-scarlett-2i2'], start, end: weekdayEnd(start, 2), purpose: 'Podcast pilot', kitId: 'podcast-starter' });
    expect(r.loans).toHaveLength(2);
    expect(new Set(r.loans.map((l) => l.groupId)).size).toBe(1);
  });
});

describe('inventory safeguards', () => {
  it('cannot send an on-loan unit to maintenance or archive equipment with active loans', () => {
    const loan = db.loans.find((l) => l.status === 'on_loan');
    expect(() => setMaintenance(db, ravi(), loan.unitId, { on: true, reason: 'Check' })).toThrow(/out on loan/);
    expect(() => archiveEquipment(db, ravi(), loan.equipmentId)).toThrow(/active or upcoming/);
  });
  it('adds a unit with the next asset tag and rejects duplicates', () => {
    const r = addUnit(db, ravi(), 'sony-a6400', { serial: 'SNTEST123' });
    expect(r.unit.assetTag).toMatch(/^CAM-\d{3}$/);
    expect(() => addUnit(r.db, ravi(), 'sony-a6400', { assetTag: r.unit.assetTag })).toThrow(/already in use/);
  });
});

describe('catalogue and stats', () => {
  it('filters by category, search and availability from URL params', () => {
    const f = parseFilters(new URLSearchParams('q=camera&cat=cameras&avail=1'));
    const rows = filterCatalogue(db, f);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.e.category === 'cameras' && r.avail.free > 0)).toBe(true);
  });
  it('dashboard numbers add up', () => {
    const inv = inventorySummary(db);
    expect(inv.available + inv.onLoan + inv.reserved + inv.maintenance).toBe(inv.total);
    const ls = loanSummary(db);
    expect(ls.overdue).toBeGreaterThanOrEqual(2);
    expect(ls.pending).toBeGreaterThanOrEqual(5);
  });
});
