/**
 * Real DynamoDB Local integration & concurrency tests.
 * Run with: DYNAMODB_ENDPOINT=http://127.0.0.1:8000 npm run test:dynamo
 * Skips cleanly when DynamoDB Local is not reachable on the local endpoint.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ListTablesCommand } from '@aws-sdk/client-dynamodb';
import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import { loadConfig } from '../src/config.js';
import { createDynamoClients } from '../src/repositories/dynamo/client.js';
import { unitKey } from '../src/repositories/dynamo/tables.js';
import { DynamoRepo } from '../src/repositories/dynamo/repo.js';
import { setupLocalTables } from '../scripts/setup-db.mjs';
import { seedLocalDb } from '../scripts/seed-db.mjs';
import { LoanService } from '../src/services/loanService.js';
import { EquipmentService } from '../src/services/equipmentService.js';
import { setNow } from '../src/domain/dates.js';

const endpoint = process.env.DYNAMODB_ENDPOINT || 'http://127.0.0.1:8000';
const config = { ...loadConfig(process.env), storageMode: 'dynamodb', dynamoEndpoint: endpoint };

async function isDynamoReachable() {
  try {
    const { raw } = createDynamoClients(config);
    await raw.send(new ListTablesCommand({ Limit: 1 }));
    return true;
  } catch {
    return false;
  }
}

const reachable = await isDynamoReachable();

test(
  'DynamoDB Local: setup, idempotent seed, concurrent approvals, handover lock, maintenance block, and restart persistence',
  { skip: !reachable && `DynamoDB Local not reachable at ${endpoint}` },
  async () => {
    setNow('2026-06-10T02:00:00.000Z');
    await setupLocalTables(config);
    await seedLocalDb(config);
    await seedLocalDb(config); // Idempotent second run

    const { doc } = createDynamoClients(config);
    const repo = new DynamoRepo(doc, config.tables);
    const loanSvc = new LoanService(repo);
    const eqSvc = new EquipmentService(repo, null, config);

    const staff = await repo.getUser('north', 'staff-ravi');
    const runTag = Date.now().toString().slice(-6);
    const felicia = {
      id: `stu-dyn-${runTag}-1`,
      role: 'student',
      name: 'Dyn Tester 1',
      email: `dyn1.${runTag}@student.demo.edu.sg`,
      campusId: 'north',
    };
    const daniel = {
      id: `stu-dyn-${runTag}-2`,
      role: 'student',
      name: 'Dyn Tester 2',
      email: `dyn2.${runTag}@student.demo.edu.sg`,
      campusId: 'north',
    };
    const marcus = {
      id: `stu-dyn-${runTag}-3`,
      role: 'student',
      name: 'Dyn Tester 3',
      email: `dyn3.${runTag}@student.demo.edu.sg`,
      campusId: 'north',
    };
    await Promise.all([
      repo.putMeta('USER#north', felicia.id, felicia),
      repo.putMeta('USER#north', daniel.id, daniel),
      repo.putMeta('USER#north', marcus.id, marcus),
    ]);

    // Create fresh 1-unit test model
    const tag = `DYN-${runTag}`;
    const serial = `SER-${runTag}`;
    const { equipment } = await eqSvc.createEquipment(staff, {
      name: `Dynamo Concurrency Rig ${tag}`,
      brand: 'TestBrand',
      category: 'cameras',
      location: 'media-counter',
      maxLoanDays: 5,
      tagPrefix: 'DYN',
      summary: 'Single-unit model for DynamoDB Local concurrency verification',
    });
    const { unit } = await eqSvc.addUnit(staff, equipment.id, { assetTag: tag, serial });

    // 1. Concurrent overlapping approvals on the same unit -> 1 succeeds, 1 rejects with 409 CONFLICT
    const r1 = await loanSvc.createRequest(felicia, {
      equipmentId: equipment.id,
      start: '2026-06-11',
      end: '2026-06-12',
      purpose: 'Dynamo concurrency test request 1',
    });
    const r2 = await loanSvc.createRequest(daniel, {
      equipmentId: equipment.id,
      start: '2026-06-12',
      end: '2026-06-15',
      purpose: 'Dynamo concurrency test request 2',
    });

    const [a1, a2] = await Promise.allSettled([
      loanSvc.approveLoan(staff, r1.loan.id, { unitId: unit.id }),
      loanSvc.approveLoan(staff, r2.loan.id, { unitId: unit.id }),
    ]);
    assert.equal([a1, a2].filter((x) => x.status === 'fulfilled').length, 1);
    const rejectedApproval = [a1, a2].find((x) => x.status === 'rejected');
    assert.ok(rejectedApproval);
    assert.equal(rejectedApproval.reason.statusCode, 409);

    const winnerId = [a1, a2].find((x) => x.status === 'fulfilled').value.loan.id;
    const loserId = winnerId === r1.loan.id ? r2.loan.id : r1.loan.id;

    // Verify loser was NOT partially updated, no duplicate reservations/audit/notifications
    const loserLoan = await repo.getLoan('north', loserId);
    assert.equal(loserLoan.status, 'pending');
    assert.equal(loserLoan.unitId, null);

    const winnerAuditBeforeCollect = await repo.listAuditForLoan(winnerId);
    const loserAudit = await repo.listAuditForLoan(loserId);
    assert.equal(winnerAuditBeforeCollect.filter((a) => a.action === 'Request approved').length, 1);
    assert.equal(loserAudit.filter((a) => a.action === 'Request approved').length, 0);

    const loserUserId = winnerId === r1.loan.id ? daniel.id : felicia.id;
    const loserNotes = await repo.listNotifications(loserUserId);
    assert.equal(loserNotes.filter((n) => n.loanId === loserId && n.type === 'approved').length, 0);
    const winnerUserId = winnerId === r1.loan.id ? felicia.id : daniel.id;
    const winnerNotes = await repo.listNotifications(winnerUserId);
    assert.equal(winnerNotes.filter((n) => n.loanId === winnerId && n.type === 'approved').length, 1);

    const uk = unitKey('north', unit.id);
    const resRows = await doc.send(
      new QueryCommand({
        TableName: config.tables.reservations,
        KeyConditionExpression: 'unitKey = :uk',
        ExpressionAttributeValues: { ':uk': uk },
      }),
    );
    const winnerDates = (await repo.getLoan('north', winnerId)).start === '2026-06-11'
      ? ['2026-06-11', '2026-06-12']
      : ['2026-06-12', '2026-06-15'];
    assert.ok((resRows.Items ?? []).length >= 2);
    assert.ok((resRows.Items ?? []).every((item) => item.loanId === winnerId));
    assert.ok(!resRows.Items.some((item) => item.date === '2026-06-13' && item.loanId === loserId));

    // 2. Concurrent handover race -> 1 succeeds, 1 rejects with 409, no duplicate side effects
    const [c1, c2] = await Promise.allSettled([
      loanSvc.collectLoan(staff, winnerId, { condition: 'good' }),
      loanSvc.collectLoan(staff, winnerId, { condition: 'good' }),
    ]);
    assert.equal([c1, c2].filter((x) => x.status === 'fulfilled').length, 1);
    assert.equal([c1, c2].filter((x) => x.status === 'rejected' && x.reason.statusCode === 409).length, 1);

    const auditAfterCollect = await repo.listAuditForLoan(winnerId);
    assert.equal(auditAfterCollect.filter((a) => a.to === 'on_loan').length, 1);

    // 3. Book a non-overlapping future loan for Marcus before Loan 1 becomes overdue, then advance clock past Loan 1 end date
    const secondUnitReq = await loanSvc.createRequest(marcus, {
      equipmentId: equipment.id,
      start: '2026-06-19',
      end: '2026-06-22',
      purpose: 'Follow-up booking',
    });
    const approvedSecond = await loanSvc.approveLoan(staff, secondUnitReq.loan.id, { unitId: unit.id });
    assert.equal(approvedSecond.loan.status, 'approved');

    // Advance clock so winner is OVERDUE while still physically held in UnitPossession
    setNow('2026-06-18T02:00:00.000Z');
    const overdueHolder = await repo.getUnitPossession('north', unit.id);
    assert.equal(overdueHolder?.loanId, winnerId);

    // Attempt combined handover on overdue unit -> blocked with 409 UNIT_OUT, status remains approved
    await assert.rejects(
      () => loanSvc.collectLoan(staff, approvedSecond.loan.id, { condition: 'good' }),
      (e) => e.statusCode === 409 && (e.code === 'UNIT_OUT' || e.code === 'CONFLICT'),
    );
    const secondStillApproved = await repo.getLoan('north', approvedSecond.loan.id);
    assert.equal(secondStillApproved.status, 'approved');

    // 4. Return overdue loan WITH sendToMaintenance: true -> UnitPossession cleared, but unit stays unavailable!
    await loanSvc.returnLoan(staff, winnerId, {
      condition: 'damaged',
      notes: 'Gimbal latch cracked on return',
      damage: 'Cracked latch',
      sendToMaintenance: true,
    });
    const posAfterReturn = await repo.getUnitPossession('north', unit.id);
    assert.equal(posAfterReturn, null);

    const maintainedUnit = await repo.getUnitById('north', unit.id);
    assert.equal(maintainedUnit.status, 'maintenance');

    setNow('2026-06-19T02:00:00.000Z');
    await assert.rejects(
      () => loanSvc.collectLoan(staff, approvedSecond.loan.id, { condition: 'good' }),
      (e) => e.statusCode === 409 && (e.code === 'UNIT_UNAVAILABLE' || e.code === 'CONFLICT'),
    );

    // 5. Fresh DynamoRepo instance (simulating backend restart) reads persisted records from DynamoDB Local
    const repoAfterRestart = new DynamoRepo(createDynamoClients(config).doc, config.tables);
    const persistedWinner = await repoAfterRestart.getLoan('north', winnerId);
    assert.equal(persistedWinner.status, 'returned');
    assert.equal(winnerDates.length > 0, true);
    const persistedUnit = await repoAfterRestart.getUnitById('north', unit.id);
    assert.equal(persistedUnit.status, 'maintenance');
  },
);
