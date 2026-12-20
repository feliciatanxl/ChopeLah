import test from 'node:test';
import assert from 'node:assert/strict';
import { setNow } from '../src/domain/dates.js';
import { DomainError } from '../src/domain/constants.js';
import { nextAvailableRange } from '../src/domain/availability.js';
import { buildSeed } from '../src/seed/seed.js';
import { MemoryRepo } from '../src/repositories/memory/repo.js';
import { LoanService } from '../src/services/loanService.js';

const NOW = '2026-06-10T02:00:00.000Z'; // Wed 10 Jun 2026, 10:00 SGT
const EQ = 'fujifilm-xs20';
const U1 = 'u-fujifilm-xs20-1';
const U2 = 'u-fujifilm-xs20-2';

function makeOverdueScenario() {
  setNow(NOW);
  const seed = buildSeed('2026-06-10', 'north');
  seed.loans = seed.loans.filter((l) => l.equipmentId !== EQ);
  seed.reservations = seed.reservations.filter((r) => r.equipmentId !== EQ);
  seed.possessions = seed.possessions.filter((p) => p.unitId !== U1 && p.unitId !== U2);
  seed.units.filter((u) => u.equipmentId === EQ).forEach((u) => {
    u.status = 'available';
    u.maintenance = null;
  });

  // Loan A: Arjun has U1 overdue since 9 June
  seed.loans.push({
    id: 'CL-AAAAAA',
    campusId: 'north',
    userId: 'stu-arjun',
    equipmentId: EQ,
    unitId: U1,
    start: '2026-06-08',
    end: '2026-06-09',
    status: 'on_loan',
    purpose: 'Overdue loan A',
    project: {},
    kitId: null,
    groupId: null,
    locationId: 'media-counter',
    createdAt: '2026-06-05T02:00:00.000Z',
    updatedAt: '2026-06-08T02:00:00.000Z',
    history: [{ status: 'pending', at: '2026-06-05T02:00:00.000Z', by: 'Arjun', note: 'Request submitted' }],
    staffRemark: '',
    rejectionReason: '',
    collection: { at: '2026-06-08T02:00:00.000Z', by: 'Ravi Kumar', condition: 'good', notes: '' },
    return: null,
    extension: null,
  });
  seed.reservations.push(
    { unitKey: `north#${U1}`, date: '2026-06-08', campusId: 'north', unitId: U1, equipmentId: EQ, loanId: 'CL-AAAAAA' },
    { unitKey: `north#${U1}`, date: '2026-06-09', campusId: 'north', unitId: U1, equipmentId: EQ, loanId: 'CL-AAAAAA' },
  );
  seed.possessions.push({
    unitKey: `north#${U1}`,
    campusId: 'north',
    unitId: U1,
    loanId: 'CL-AAAAAA',
    borrowerId: 'stu-arjun',
    since: '2026-06-08',
    at: '2026-06-08T02:00:00.000Z',
  });

  // Loan B: Daniel has U1 reserved starting 10 June (approved, testing combined handover shortcut)
  seed.loans.push({
    id: 'CL-BBBBBB',
    campusId: 'north',
    userId: 'stu-daniel',
    equipmentId: EQ,
    unitId: U1,
    start: '2026-06-10',
    end: '2026-06-11',
    status: 'approved',
    purpose: 'Next loan B',
    project: {},
    kitId: null,
    groupId: null,
    locationId: 'media-counter',
    createdAt: '2026-06-05T03:00:00.000Z',
    updatedAt: '2026-06-06T03:00:00.000Z',
    history: [
      { status: 'pending', at: '2026-06-05T03:00:00.000Z', by: 'Daniel', note: 'Request submitted' },
      { status: 'approved', at: '2026-06-06T03:00:00.000Z', by: 'Ravi Kumar', note: 'Allocated CAM-011' },
    ],
    staffRemark: '',
    rejectionReason: '',
    collection: null,
    return: null,
    extension: null,
  });
  seed.reservations.push(
    { unitKey: `north#${U1}`, date: '2026-06-10', campusId: 'north', unitId: U1, equipmentId: EQ, loanId: 'CL-BBBBBB' },
    { unitKey: `north#${U1}`, date: '2026-06-11', campusId: 'north', unitId: U1, equipmentId: EQ, loanId: 'CL-BBBBBB' },
  );

  const repo = new MemoryRepo(seed);
  const svc = new LoanService(repo);
  const staff = seed.users.find((u) => u.id === 'staff-ravi');
  return { repo, svc, staff, seed };
}

test('overdue Loan A blocks Loan B combined handover and leaves approved status untouched', async () => {
  const { repo, svc, staff } = makeOverdueScenario();
  const auditBefore = repo.audit.length;
  const notifBefore = repo.notifications.length;

  await assert.rejects(
    () => svc.collectLoan(staff, 'CL-BBBBBB', { condition: 'good' }),
    (e) => e instanceof DomainError && e.code === 'UNIT_OUT' && e.statusCode === 409,
  );

  const b = await repo.getLoan('north', 'CL-BBBBBB');
  assert.equal(b.status, 'approved'); // NOT left marked ready
  assert.equal(repo.audit.length, auditBefore);
  assert.equal(repo.notifications.length, notifBefore);

  // Returning Loan A in usable condition unblocks Loan B
  await svc.returnLoan(staff, 'CL-AAAAAA', { condition: 'good' });
  const collected = await svc.collectLoan(staff, 'CL-BBBBBB', { condition: 'good' });
  assert.equal(collected.loan.status, 'on_loan');
  assert.equal(collected.loan.history.map((h) => h.status).join(','), 'pending,approved,ready,on_loan');
  // Shortcut must NOT emit a separate 'ready' notification
  assert.equal(repo.notifications.some((n) => n.loanId === 'CL-BBBBBB' && n.type === 'ready'), false);
  assert.equal(repo.notifications.some((n) => n.loanId === 'CL-BBBBBB' && n.type === 'collected'), true);
});

test('returning Loan A to maintenance keeps Loan B blocked, while reallocating to U2 succeeds', async () => {
  const { repo, svc, staff } = makeOverdueScenario();

  await svc.returnLoan(staff, 'CL-AAAAAA', { condition: 'fair', sendToMaintenance: true, notes: 'Lens mount loose' });
  await assert.rejects(
    () => svc.collectLoan(staff, 'CL-BBBBBB', { condition: 'good' }),
    (e) => e instanceof DomainError && e.code === 'UNIT_UNAVAILABLE' && e.statusCode === 409,
  );

  // Reallocate Loan B to U2 (genuinely free) -> collection succeeds
  const realloc = await svc.reallocateUnit(staff, 'CL-BBBBBB', U2);
  assert.equal(realloc.loan.unitId, U2);
  const collected = await svc.collectLoan(staff, 'CL-BBBBBB', { condition: 'good' });
  assert.equal(collected.loan.status, 'on_loan');
  assert.equal((await repo.getUnitPossession('north', U2))?.loanId, 'CL-BBBBBB');
});

test('early and late handovers preserve bookedStart and acquire extra dates atomically', async () => {
  const { repo, svc, staff } = makeOverdueScenario();
  await svc.returnLoan(staff, 'CL-AAAAAA', { condition: 'good' });

  // Early collection: booked for 12-15 Jun, collected on 10 Jun
  const { felicia } = { felicia: (await repo.listUsers('north')).find((u) => u.id === 'stu-felicia') };
  const earlyReq = await svc.createRequest(felicia, {
    equipmentId: EQ,
    start: '2026-06-12',
    end: '2026-06-15',
    purpose: 'Early handover test booking',
  });
  await svc.approveLoan(staff, earlyReq.loan.id, { unitId: U2 });
  const earlyOut = await svc.collectLoan(staff, earlyReq.loan.id, { condition: 'excellent' });
  assert.equal(earlyOut.loan.start, '2026-06-10');
  assert.equal(earlyOut.loan.bookedStart, '2026-06-12');
  // Extra dates 10 and 11 Jun acquired in Reservations
  assert.equal(repo.reservations.get(`north#${U2}#2026-06-10`)?.loanId, earlyReq.loan.id);
  assert.equal(repo.reservations.get(`north#${U2}#2026-06-11`)?.loanId, earlyReq.loan.id);

  // Return verifies matching active loan ID and releases only this loan's reservations
  await svc.returnLoan(staff, earlyReq.loan.id, { condition: 'good' });
  assert.equal(repo.reservations.get(`north#${U2}#2026-06-10`), undefined);
  assert.equal(repo.reservations.get(`north#${U2}#2026-06-12`), undefined);

  // Late handover: booked 9-11 Jun, collected 10 Jun
  const lateLoan = await repo.getLoan('north', 'CL-BBBBBB');
  lateLoan.start = '2026-06-09';
  repo.loans.set('CL-BBBBBB', lateLoan);
  const lateOut = await svc.collectLoan(staff, 'CL-BBBBBB', { condition: 'good' });
  assert.equal(lateOut.loan.start, '2026-06-10');
  assert.equal(lateOut.loan.bookedStart, '2026-06-09');
});

test('weekday-only 3-day recommendation from Fri 12 Jun 2026 yields Mon 15 – Wed 17 Jun 2026 under fixed SGT clock', () => {
  setNow(NOW);
  const seed = buildSeed('2026-06-10', 'north');
  seed.loans = seed.loans.filter((l) => l.equipmentId !== EQ);
  seed.units.filter((u) => u.equipmentId === EQ).forEach((u) => {
    u.status = 'available';
  });
  const range = nextAvailableRange(
    { equipment: seed.equipment, units: seed.units, loans: seed.loans },
    EQ,
    3,
    '2026-06-12',
    { ...seed.settings, weekdaysOnly: true },
    '2026-06-10',
  );
  assert.deepEqual(range, { start: '2026-06-15', end: '2026-06-17' });
});
