/**
 * Regression tests for issues found in external review (Part 1 refinement).
 * Each scenario uses a small controlled database built on the seed, with
 * Singapore time frozen at Wed 10 Jun 2026, 10:00 am.
 */
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { setNow } from '@/lib/dates';
import { buildSeed } from '@/mocks/seed';
import { confirmCollection, confirmReturn, handOver, markReady } from '@/domain/loans';
import { handoverBlocker, nextAvailableRange, isUnitFree } from '@/domain/availability';
import { reallocateUnit } from '@/domain/inventory';
import { loanSummary } from '@/domain/stats';
import { DomainError } from '@/domain/constants';

const NOW = '2026-06-10T02:00:00.000Z';
const EQ = 'fujifilm-xs20'; // 2 units: u-fujifilm-xs20-1, u-fujifilm-xs20-2
const U1 = `u-${EQ}-1`;
const U2 = `u-${EQ}-2`;

let db;
const staff = () => db.users.find((u) => u.id === 'staff-ravi');

function loan(overrides) {
  return {
    id: overrides.id,
    userId: 'stu-daniel',
    equipmentId: EQ,
    unitId: U1,
    start: '2026-06-10',
    end: '2026-06-11',
    status: 'ready',
    purpose: 'Test',
    project: {},
    kitId: null,
    groupId: null,
    locationId: 'media-counter',
    createdAt: '2026-06-05T02:00:00.000Z',
    updatedAt: '2026-06-05T02:00:00.000Z',
    history: [{ status: 'pending', at: '2026-06-05T02:00:00.000Z', by: 'Test', note: 'Request submitted' }],
    staffRemark: '',
    rejectionReason: '',
    collection: null,
    return: null,
    extension: null,
    ...overrides,
  };
}

/** Seed with every loan for the test camera removed and both units serviceable. */
function cleanDb() {
  const d = buildSeed();
  d.loans = d.loans.filter((l) => l.equipmentId !== EQ);
  d.units.filter((u) => u.equipmentId === EQ).forEach((u) => {
    u.status = 'available';
    u.maintenance = null;
  });
  return d;
}

/** Borrower A (Arjun) still has U1 from 8–9 Jun; borrower B (Daniel) is ready to collect U1 on 10–11 Jun. */
function overdueScenario() {
  const d = cleanDb();
  d.loans.push(loan({ id: 'CL-AAAAAA', userId: 'stu-arjun', status: 'on_loan', start: '2026-06-08', end: '2026-06-09', collection: { at: '2026-06-08T02:00:00.000Z', by: 'Ravi Kumar', condition: 'good', notes: '' } }));
  d.loans.push(loan({ id: 'CL-BBBBBB' }));
  return d;
}

beforeEach(() => setNow(NOW));
afterAll(() => setNow(null));

describe('handover recheck prevents double lending', () => {
  beforeEach(() => {
    db = overdueScenario();
  });

  it('blocks B while A still has the unit, even though A’s due date has passed', () => {
    const before = structuredClone(db);
    expect(() => confirmCollection(db, staff(), 'CL-BBBBBB', { condition: 'good' })).toThrow(/still on loan/);
    try {
      confirmCollection(db, staff(), 'CL-BBBBBB', {});
    } catch (e) {
      expect(e).toBeInstanceOf(DomainError);
      expect(e.code).toBe('UNIT_OUT');
      expect(e.details).toMatchObject({ unitId: U1, blockingLoanId: 'CL-AAAAAA' });
    }
    expect(db).toEqual(before); // input untouched: no status change, notification or audit event
    expect(db.loans.filter((l) => l.unitId === U1 && l.status === 'on_loan')).toHaveLength(1);
  });

  it('allows B once A returns the unit in serviceable condition', () => {
    db = confirmReturn(db, staff(), 'CL-AAAAAA', { condition: 'good' }).db;
    const r = confirmCollection(db, staff(), 'CL-BBBBBB', { condition: 'good' });
    expect(r.loan.status).toBe('on_loan');
    expect(r.db.loans.filter((l) => l.unitId === U1 && l.status === 'on_loan')).toHaveLength(1);
  });

  it('keeps B blocked when A’s return sends the unit to maintenance', () => {
    db = confirmReturn(db, staff(), 'CL-AAAAAA', { condition: 'fair', sendToMaintenance: true }).db;
    expect(() => confirmCollection(db, staff(), 'CL-BBBBBB', {})).toThrow(/maintenance/);
  });

  it('offers reallocation to a unit that is genuinely free', () => {
    expect(handoverBlocker(db, db.loans.find((l) => l.id === 'CL-BBBBBB'))?.code).toBe('UNIT_OUT');
    expect(() => reallocateUnit(db, staff(), 'CL-BBBBBB', U1)).toThrow(/not free/);
    db = reallocateUnit(db, staff(), 'CL-BBBBBB', U2).db;
    expect(confirmCollection(db, staff(), 'CL-BBBBBB', {}).loan.status).toBe('on_loan');
  });

  it('combined ready + collect shortcut is all-or-nothing', () => {
    db.loans.find((l) => l.id === 'CL-BBBBBB').status = 'approved';
    const before = structuredClone(db);
    expect(() => handOver(db, staff(), 'CL-BBBBBB', {})).toThrow(/still on loan/);
    expect(db).toEqual(before);
    db = confirmReturn(db, staff(), 'CL-AAAAAA', { condition: 'good' }).db;
    const r = handOver(db, staff(), 'CL-BBBBBB', {});
    expect(r.loan.status).toBe('on_loan');
    expect(r.loan.history.map((h) => h.status)).toEqual(['pending', 'ready', 'on_loan']);
    expect(r.db.notifications.some((n) => n.loanId === 'CL-BBBBBB' && n.type === 'ready')).toBe(false);
    expect(r.db.notifications.some((n) => n.loanId === 'CL-BBBBBB' && n.type === 'collected')).toBe(true);
  });
});

describe('handover edge cases', () => {
  beforeEach(() => {
    db = cleanDb();
  });

  it('valid early collection moves the start to today and keeps the booked date', () => {
    db.loans.push(loan({ id: 'CL-EARLY1', unitId: U2, start: '2026-06-12', end: '2026-06-15' }));
    const r = confirmCollection(db, staff(), 'CL-EARLY1', {});
    expect(r.loan.start).toBe('2026-06-10');
    expect(r.loan.bookedStart).toBe('2026-06-12');
  });

  it('late collection records the actual collection date', () => {
    db.loans.push(loan({ id: 'CL-LATE01', start: '2026-06-09', end: '2026-06-11' }));
    const r = confirmCollection(db, staff(), 'CL-LATE01', {});
    expect(r.loan.start).toBe('2026-06-10');
    expect(r.loan.bookedStart).toBe('2026-06-09');
  });

  it('scheduled collection on the start date succeeds', () => {
    db.loans.push(loan({ id: 'CL-SCHED1' }));
    const r = confirmCollection(db, staff(), 'CL-SCHED1', {});
    expect(r.loan.start).toBe('2026-06-10');
    expect(r.loan.bookedStart).toBeUndefined();
  });

  it('rejects a repeated submission without creating a second active loan', () => {
    db.loans.push(loan({ id: 'CL-TWICE1' }));
    db = confirmCollection(db, staff(), 'CL-TWICE1', {}).db;
    expect(() => confirmCollection(db, staff(), 'CL-TWICE1', {})).toThrow(DomainError);
    expect(db.loans.filter((l) => l.unitId === U1 && l.status === 'on_loan')).toHaveLength(1);
  });

  it('blocks when another reservation overlaps the possession period', () => {
    db.loans.push(loan({ id: 'CL-EARLY2', start: '2026-06-12', end: '2026-06-15' }));
    db.loans.push(loan({ id: 'CL-OTHER1', userId: 'stu-chloe', status: 'approved', start: '2026-06-10', end: '2026-06-11' }));
    expect(() => confirmCollection(db, staff(), 'CL-EARLY2', {})).toThrow(/booked/);
  });

  it('rejects unassigned, mismatched, retired and maintenance units', () => {
    db.loans.push(loan({ id: 'CL-NOUNIT', unitId: null }));
    expect(() => confirmCollection(db, staff(), 'CL-NOUNIT', {})).toThrow(/No unit/);
    db.loans.push(loan({ id: 'CL-WRONG1', unitId: 'u-sony-a6400-1' }));
    expect(() => confirmCollection(db, staff(), 'CL-WRONG1', {})).toThrow(/doesn’t match/);
    db.loans.push(loan({ id: 'CL-GONE01', unitId: 'u-missing' }));
    expect(() => confirmCollection(db, staff(), 'CL-GONE01', {})).toThrow(/No unit|doesn’t match/);
    db.units.find((u) => u.id === U2).status = 'retired';
    db.loans.push(loan({ id: 'CL-RETIRE', unitId: U2 }));
    expect(() => confirmCollection(db, staff(), 'CL-RETIRE', {})).toThrow(/archived/);
    db.units.find((u) => u.id === U2).status = 'maintenance';
    expect(() => confirmCollection(db, staff(), 'CL-RETIRE', {})).toThrow(/maintenance/);
  });

  it('still blocks collection after the loan period has ended', () => {
    db.loans.push(loan({ id: 'CL-EXPIRE', start: '2026-06-08', end: '2026-06-09' }));
    expect(() => confirmCollection(db, staff(), 'CL-EXPIRE', {})).toThrow(/already ended/);
  });

  it('markReady still works on its own', () => {
    db.loans.push(loan({ id: 'CL-READY1', status: 'approved' }));
    expect(markReady(db, staff(), 'CL-READY1').loan.status).toBe('ready');
  });
});

describe('nextAvailableRange keeps the requested duration', () => {
  beforeEach(() => {
    db = cleanDb();
  });

  it('3 days from Friday 12 Jun → Mon 15 – Wed 17 Jun', () => {
    expect(nextAvailableRange(db, EQ, 3, '2026-06-12', db.settings)).toEqual({ start: '2026-06-15', end: '2026-06-17' });
  });

  it('4-day Friday–Monday loan keeps the weekend inside the range', () => {
    expect(nextAvailableRange(db, EQ, 4, '2026-06-12', db.settings)).toEqual({ start: '2026-06-12', end: '2026-06-15' });
  });

  it('1-day loan', () => {
    expect(nextAvailableRange(db, EQ, 1, '2026-06-12', db.settings)).toEqual({ start: '2026-06-12', end: '2026-06-12' });
  });

  it('returns null when everything is booked instead of shortening', () => {
    db.units.filter((u) => u.equipmentId === EQ).forEach((u) => {
      u.status = 'maintenance';
    });
    expect(nextAvailableRange(db, EQ, 3, '2026-06-12', db.settings)).toBeNull();
  });

  it('returns null when longer than the equipment limit (5 days)', () => {
    expect(nextAvailableRange(db, EQ, 6, '2026-06-12', db.settings)).toBeNull();
  });

  it('needs one unit free throughout, not different units on different days', () => {
    const settings = { ...db.settings, bookingWindowDays: 7 }; // latest start 17 Jun
    db.loans.push(loan({ id: 'CL-U1D16', status: 'approved', unitId: U1, start: '2026-06-16', end: '2026-06-16' }));
    db.loans.push(loan({ id: 'CL-U1D18', status: 'approved', unitId: U1, start: '2026-06-18', end: '2026-06-18' }));
    db.loans.push(loan({ id: 'CL-U2D15', status: 'approved', unitId: U2, start: '2026-06-15', end: '2026-06-15' }));
    db.loans.push(loan({ id: 'CL-U2D17', status: 'approved', unitId: U2, start: '2026-06-17', end: '2026-06-17' }));
    // Every single day still has one free unit…
    ['2026-06-15', '2026-06-16', '2026-06-17', '2026-06-18'].forEach((d) => expect(isUnitFree(db, U1, d, d) || isUnitFree(db, U2, d, d)).toBe(true));
    // …but no unit is free for two consecutive days from Monday onwards.
    expect(nextAvailableRange(db, EQ, 2, '2026-06-15', settings)).toBeNull();
  });
});

describe('approval queue counts', () => {
  it('reports requests and extensions separately, adding up to the queue total', () => {
    db = buildSeed();
    const s = loanSummary(db);
    expect(s.pending).toBeGreaterThan(0);
    expect(s.extensions).toBe(1);
    expect(s.queue).toBe(s.pending + s.extensions);
  });
});
