import test from 'node:test';
import assert from 'node:assert/strict';
import { setNow } from '../src/domain/dates.js';
import { DomainError } from '../src/domain/constants.js';
import { buildSeed } from '../src/seed/seed.js';
import { MemoryRepo } from '../src/repositories/memory/repo.js';
import { DynamoRepo } from '../src/repositories/dynamo/repo.js';
import { LoanService } from '../src/services/loanService.js';

const NOW = '2026-06-10T02:00:00.000Z'; // Wed 10 Jun 2026, 10:00 SGT
const EQ = 'fujifilm-xs20';
const U1 = 'u-fujifilm-xs20-1';

function setupCleanMemory() {
  setNow(NOW);
  const seed = buildSeed('2026-06-10', 'north');
  // Keep only 1 unit (U1) for EQ and remove existing loans for EQ
  seed.units = seed.units.filter((u) => u.equipmentId !== EQ || u.id === U1);
  seed.units.find((u) => u.id === U1).status = 'available';
  seed.loans = seed.loans.filter((l) => l.equipmentId !== EQ);
  seed.reservations = seed.reservations.filter((r) => r.equipmentId !== EQ);
  seed.possessions = seed.possessions.filter((p) => p.unitId !== U1);
  const repo = new MemoryRepo(seed);
  const svc = new LoanService(repo);
  const staff = seed.users.find((u) => u.id === 'staff-ravi');
  const felicia = seed.users.find((u) => u.id === 'stu-felicia');
  const daniel = seed.users.find((u) => u.id === 'stu-daniel');
  return { repo, svc, staff, felicia, daniel };
}

/**
 * Lightweight stateful mock for DynamoDBDocumentClient that actually enforces
 * DynamoDB TransactWriteItems ConditionExpressions atomically (including
 * attribute_not_exists, #s = :pending, CancellationReasons, and rollback).
 */
function createTransactionalDynamoMock(seed) {
  const store = {
    equipment: new Map(seed.equipment.map((e) => [`${e.campusId}#${e.id}`, { ...e, equipmentId: e.id }])),
    units: new Map(seed.units.map((u) => [`${u.equipmentId}#${u.id}`, { pk: u.equipmentId, sk: u.id, ...u }])),
    loans: new Map(seed.loans.map((l) => [l.id, { ...l, loanId: l.id }])),
    reservations: new Map(seed.reservations.map((r) => [`${r.unitKey}#${r.date}`, { ...r }])),
    possession: new Map(seed.possessions.map((p) => [p.unitKey, { ...p }])),
    audit: [...seed.audit],
    notifications: [...seed.notifications],
  };

  function evalCond(item, expr, vals = {}, names = {}) {
    if (!expr) return true;
    const resolveName = (n) => names[n] || n;
    if (expr === 'attribute_not_exists(unitKey)') return !item;
    if (expr === 'attribute_not_exists(loanId)') return !item || !item.loanId;
    if (expr === '#s = :pending AND campusId = :campus') {
      return Boolean(item && item[resolveName('#s')] === vals[':pending'] && item.campusId === vals[':campus']);
    }
    if (expr === '#s = :avail AND campusId = :campus') {
      return Boolean(item && item[resolveName('#s')] === vals[':avail'] && item.campusId === vals[':campus']);
    }
    if (expr.includes('(#s = :approved OR #s = :ready)')) {
      return Boolean(
        item &&
          [vals[':approved'], vals[':ready']].includes(item[resolveName('#s')]) &&
          item.campusId === vals[':campus'] &&
          item.unitId === vals[':uid'] &&
          item[resolveName('#en')] >= vals[':today'],
      );
    }
    if (expr === 'loanId = :lid') {
      return Boolean(item && item.loanId === vals[':lid']);
    }
    if (expr === 'attribute_not_exists(loanId) OR loanId = :lid') {
      return !item || item.loanId === vals[':lid'];
    }
    return true;
  }

  const doc = {
    store,
    async send(cmd) {
      const name = cmd.constructor.name;
      const inp = cmd.input;
      if (name === 'GetCommand') {
        if (inp.TableName.includes('Loans')) return { Item: structuredClone(store.loans.get(inp.Key.loanId)) };
        if (inp.TableName.includes('Equipment')) return { Item: structuredClone(store.equipment.get(`${inp.Key.campusId}#${inp.Key.equipmentId}`)) };
        if (inp.TableName.includes('Possession')) return { Item: structuredClone(store.possession.get(inp.Key.unitKey)) };
        if (inp.TableName.includes('Meta')) {
          if (inp.Key.pk === 'REF' && inp.Key.sk === 'campuses') return { Item: { data: seed.campuses } };
          if (inp.Key.pk === 'REF' && inp.Key.sk.startsWith('locations')) return { Item: { data: seed.locations } };
          if (inp.Key.pk === 'REF' && inp.Key.sk === 'categories') return { Item: { data: seed.categories } };
          if (inp.Key.pk === 'SETTINGS') return { Item: { data: seed.settings } };
          if (inp.Key.pk.startsWith('USER#')) {
            const uid = inp.Key.sk;
            return { Item: { data: seed.users.find((u) => u.id === uid) } };
          }
          return { Item: null };
        }
      }
      if (name === 'QueryCommand') {
        if (inp.TableName.includes('Equipment')) {
          const cid = inp.ExpressionAttributeValues[':c'];
          return { Items: structuredClone([...store.equipment.values()].filter((e) => e.campusId === cid)) };
        }
        if (inp.TableName.includes('Units') && inp.IndexName) {
          const cid = inp.ExpressionAttributeValues[':c'];
          const sk = inp.ExpressionAttributeValues[':sk'];
          const items = [...store.units.values()].filter((u) => u.campusId === cid && (!sk || u.sk === sk));
          return { Items: structuredClone(items) };
        }
        if (inp.TableName.includes('Units')) {
          const pk = inp.ExpressionAttributeValues[':pk'];
          const cid = inp.ExpressionAttributeValues[':c'];
          return { Items: structuredClone([...store.units.values()].filter((u) => u.pk === pk && u.campusId === cid)) };
        }
        if (inp.TableName.includes('Loans')) {
          const u = inp.ExpressionAttributeValues[':u'];
          return { Items: structuredClone([...store.loans.values()].filter((l) => l.userId === u)) };
        }
      }
      if (name === 'ScanCommand') {
        const cid = inp.ExpressionAttributeValues[':c'];
        return { Items: structuredClone([...store.loans.values()].filter((l) => l.campusId === cid)) };
      }
      if (name === 'TransactWriteCommand') {
        const reasons = [];
        let failed = false;
        // Phase 1: check all conditions atomically
        for (const tx of inp.TransactItems) {
          const op = tx.Put || tx.Update || tx.Delete || tx.ConditionCheck;
          let existing;
          if (op.TableName.includes('Loans')) existing = store.loans.get(op.Key?.loanId ?? op.Item?.loanId);
          else if (op.TableName.includes('Units')) existing = store.units.get(`${op.Key?.pk ?? op.Item?.pk}#${op.Key?.sk ?? op.Item?.sk}`);
          else if (op.TableName.includes('Reservations')) existing = store.reservations.get(`${op.Key?.unitKey ?? op.Item?.unitKey}#${op.Key?.date ?? op.Item?.date}`);
          else if (op.TableName.includes('Possession')) existing = store.possession.get(op.Key?.unitKey ?? op.Item?.unitKey);

          const ok = evalCond(existing, op.ConditionExpression, op.ExpressionAttributeValues, op.ExpressionAttributeNames);
          reasons.push({ Code: ok ? 'None' : 'ConditionalCheckFailed' });
          if (!ok) failed = true;
        }
        if (failed) {
          const err = new Error('Transaction cancelled');
          err.name = 'TransactionCanceledException';
          err.CancellationReasons = reasons;
          throw err;
        }
        // Phase 2: apply all mutations
        for (const tx of inp.TransactItems) {
          if (tx.Put) {
            const p = tx.Put;
            if (p.TableName.includes('Reservations')) store.reservations.set(`${p.Item.unitKey}#${p.Item.date}`, structuredClone(p.Item));
            else if (p.TableName.includes('Possession')) store.possession.set(p.Item.unitKey, structuredClone(p.Item));
            else if (p.TableName.includes('Loans')) store.loans.set(p.Item.loanId, structuredClone(p.Item));
            else if (p.TableName.includes('Audit')) store.audit.unshift(structuredClone(p.Item));
            else if (p.TableName.includes('Notifications')) store.notifications.unshift(structuredClone(p.Item));
          } else if (tx.Update) {
            const u = tx.Update;
            if (u.TableName.includes('Loans')) {
              const cur = store.loans.get(u.Key.loanId);
              const v = u.ExpressionAttributeValues;
              if (v[':approved']) {
                cur.status = 'approved';
                cur.unitId = v[':uid'];
                cur.staffRemark = v[':rem'];
                cur.approvedBy = v[':aby'];
                cur.updatedAt = v[':uat'];
                cur.history = structuredClone(v[':hist']);
              } else if (v[':onLoan']) {
                cur.status = 'on_loan';
                cur.start = v[':startVal'];
                if (v[':bs']) cur.bookedStart = v[':bs'];
                cur.collection = structuredClone(v[':colVal']);
                cur.updatedAt = v[':uat'];
                cur.history = structuredClone(v[':hist']);
              }
            } else if (u.TableName.includes('Units')) {
              const cur = store.units.get(`${u.Key.pk}#${u.Key.sk}`);
              cur.condition = u.ExpressionAttributeValues[':condVal'];
            }
          } else if (tx.Delete) {
            const d = tx.Delete;
            if (d.TableName.includes('Possession')) store.possession.delete(d.Key.unitKey);
            else if (d.TableName.includes('Reservations')) store.reservations.delete(`${d.Key.unitKey}#${d.Key.date}`);
          }
        }
        return {};
      }
      throw new Error(`Unexpected command: ${name}`);
    },
  };
  return { doc, store };
}

test('concurrent overlapping approvals against DynamoRepo allow exactly one winner and zero partial writes', async () => {
  setNow(NOW);
  const seed = buildSeed('2026-06-10', 'north');
  seed.units = seed.units.filter((u) => u.equipmentId !== EQ || u.id === U1);
  seed.units.find((u) => u.id === U1).status = 'available';
  seed.loans = seed.loans.filter((l) => l.equipmentId !== EQ);
  seed.reservations = seed.reservations.filter((r) => r.equipmentId !== EQ);
  seed.possessions = seed.possessions.filter((p) => p.unitId !== U1);

  const tables = {
    equipment: 'ChopeLah-Equipment',
    units: 'ChopeLah-Units',
    loans: 'ChopeLah-Loans',
    reservations: 'ChopeLah-Reservations',
    possession: 'ChopeLah-UnitPossession',
    notifications: 'ChopeLah-Notifications',
    audit: 'ChopeLah-Audit',
    meta: 'ChopeLah-Meta',
  };
  const { doc, store } = createTransactionalDynamoMock(seed);
  const repo = new DynamoRepo(doc, tables);
  const svc = new LoanService(repo);
  const staff = seed.users.find((u) => u.id === 'staff-ravi');
  const felicia = seed.users.find((u) => u.id === 'stu-felicia');
  const daniel = seed.users.find((u) => u.id === 'stu-daniel');

  const req1 = await svc.createRequest(felicia, {
    equipmentId: EQ,
    start: '2026-06-11',
    end: '2026-06-12',
    purpose: 'Documentary camera shoot for media module',
  });
  const req2 = await svc.createRequest(daniel, {
    equipmentId: EQ,
    start: '2026-06-12',
    end: '2026-06-15',
    purpose: 'IoT showcase video recording in lab',
  });

  const auditBefore = store.audit.length;
  const notifBefore = store.notifications.length;

  const [r1, r2] = await Promise.allSettled([
    svc.approveLoan(staff, req1.loan.id, { unitId: U1 }),
    svc.approveLoan(staff, req2.loan.id, { unitId: U1 }),
  ]);

  const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled');
  const rejected = [r1, r2].filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].reason.statusCode, 409);
  assert.equal(rejected[0].reason.code, 'CONFLICT');

  // Exactly 1 approved, 1 still pending, reservations only for winning loan, 1 audit + 1 notification added
  const l1 = store.loans.get(req1.loan.id);
  const l2 = store.loans.get(req2.loan.id);
  assert.equal([l1.status, l2.status].filter((s) => s === 'approved').length, 1);
  assert.equal([l1.status, l2.status].filter((s) => s === 'pending').length, 1);
  assert.equal(store.audit.length - auditBefore, 1);
  assert.equal(store.notifications.length - notifBefore, 1);

  // Retry winning request fails cleanly with 409 INVALID_TRANSITION and zero extra side effects
  const winnerId = fulfilled[0].value.loan.id;
  await assert.rejects(() => svc.approveLoan(staff, winnerId, { unitId: U1 }), (e) => e instanceof DomainError && e.statusCode === 409 && e.code === 'INVALID_TRANSITION');
  assert.equal(store.audit.length - auditBefore, 1);
  assert.equal(store.notifications.length - notifBefore, 1);

  // Non-overlapping future dates on the same unit succeed
  const req3 = await svc.createRequest(daniel, {
    equipmentId: EQ,
    start: '2026-06-16',
    end: '2026-06-17',
    purpose: 'Non-overlapping follow-up shoot next week',
  });
  const ok3 = await svc.approveLoan(staff, req3.loan.id, { unitId: U1 });
  assert.equal(ok3.loan.status, 'approved');
});

test('concurrent collection attempts produce only one active holder, one handover, and no duplicate side effects', async () => {
  const { repo, svc, staff, felicia } = setupCleanMemory();
  const { loan } = await svc.createRequest(felicia, {
    equipmentId: EQ,
    start: '2026-06-11',
    end: '2026-06-12',
    purpose: 'Early collection race test for camera',
  });
  await svc.approveLoan(staff, loan.id, { unitId: U1 });
  const auditBefore = repo.audit.length;
  const notifBefore = repo.notifications.length;

  const [c1, c2] = await Promise.allSettled([
    svc.collectLoan(staff, loan.id, { condition: 'good', notes: 'Handover 1' }),
    svc.collectLoan(staff, loan.id, { condition: 'good', notes: 'Handover 2' }),
  ]);

  const wins = [c1, c2].filter((r) => r.status === 'fulfilled');
  const losses = [c1, c2].filter((r) => r.status === 'rejected');
  assert.equal(wins.length, 1);
  assert.equal(losses.length, 1);
  assert.equal(losses[0].reason.statusCode, 409);

  // Only one active holder, one audit, one notification
  const pos = await repo.getUnitPossession('north', U1);
  assert.equal(pos?.loanId, loan.id);
  assert.equal(repo.audit.length - auditBefore, 1);
  assert.equal(repo.notifications.length - notifBefore, 1);
});
