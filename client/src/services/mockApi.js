/**
 * Mock implementation of the ChopeLah API. Each method mirrors a planned REST
 * endpoint (see docs/api-contract.md) and is async so the UI already handles
 * latency and errors the same way it will with API Gateway + Lambda.
 */
import { useDB, getDB } from '@/store/db';
import { getActor } from '@/store/session';
import { sleep } from '@/lib/utils';
import { DomainError } from '@/domain/constants';
import * as loans from '@/domain/loans';
import * as inventory from '@/domain/inventory';
import { addAudit, notify } from '@/domain/events';
import { config } from './config';

const commit = (db) => useDB.getState().commit(db);

async function run(fn) {
  await sleep(config.mockLatencyMs);
  const actor = getActor();
  const result = fn(getDB(), actor);
  if (result?.db) commit(result.db);
  return result;
}

function requireUser() {
  const actor = getActor();
  if (!actor) throw new DomainError('UNAUTHENTICATED', 'Please sign in first.');
  return actor;
}

export const mockApi = {
  /* Loans — POST /loans, POST /loans/{id}/cancel, ... */
  requestLoan: (input) => run((db, actor) => loans.createRequest(db, actor, input)),
  requestKit: (input) => run((db, actor) => loans.createKitRequest(db, actor, input)),
  cancelLoan: (loanId, reason) => run((db, actor) => loans.cancelRequest(db, actor, loanId, reason)),
  approveLoan: (loanId, opts) => run((db, actor) => loans.approveRequest(db, actor, loanId, opts)),
  rejectLoan: (loanId, reason) => run((db, actor) => loans.rejectRequest(db, actor, loanId, reason)),
  markReady: (loanId) => run((db, actor) => loans.markReady(db, actor, loanId)),
  confirmCollection: (loanId, data) => run((db, actor) => loans.confirmCollection(db, actor, loanId, data)),
  /** Approved or ready → on loan in one atomic store update. */
  handOver: (loanId, data) => run((db, actor) => loans.handOver(db, actor, loanId, data)),
  confirmReturn: (loanId, data) => run((db, actor) => loans.confirmReturn(db, actor, loanId, data)),
  requestExtension: (loanId, data) => run((db, actor) => loans.requestExtension(db, actor, loanId, data)),
  decideExtension: (loanId, data) => run((db, actor) => loans.decideExtension(db, actor, loanId, data)),
  reallocateUnit: (loanId, unitId) => run((db, actor) => inventory.reallocateUnit(db, actor, loanId, unitId)),
  joinWaitlist: (input) => run((db, actor) => loans.joinWaitlist(db, actor, input)),
  leaveWaitlist: (id) => run((db, actor) => loans.leaveWaitlist(db, actor, id)),

  /* Inventory — /equipment, /units */
  createEquipment: (data) => run((db, actor) => inventory.createEquipment(db, actor, data)),
  updateEquipment: (id, patch) => run((db, actor) => inventory.updateEquipment(db, actor, id, patch)),
  archiveEquipment: (id) => run((db, actor) => inventory.archiveEquipment(db, actor, id)),
  restoreEquipment: (id) => run((db, actor) => inventory.restoreEquipment(db, actor, id)),
  addUnit: (equipmentId, data) => run((db, actor) => inventory.addUnit(db, actor, equipmentId, data)),
  updateUnit: (unitId, patch) => run((db, actor) => inventory.updateUnit(db, actor, unitId, patch)),
  setMaintenance: (unitId, data) => run((db, actor) => inventory.setMaintenance(db, actor, unitId, data)),
  archiveUnit: (unitId) => run((db, actor) => inventory.archiveUnit(db, actor, unitId)),

  /** POST /loans/{id}/remind — staff nudge for an overdue item (simulated delivery). */
  async sendReminder(loanId) {
    await sleep(config.mockLatencyMs);
    const actor = requireUser();
    if (actor.role !== 'staff') throw new DomainError('FORBIDDEN', 'Only staff can send reminders.');
    const db = structuredClone(getDB());
    const loan = db.loans.find((l) => l.id === loanId);
    if (!loan) throw new DomainError('NOT_FOUND', 'Loan not found.');
    const eq = db.equipment.find((e) => e.id === loan.equipmentId);
    notify(db, { audience: loan.userId, type: 'overdue', title: `Reminder from the equipment team · ${eq.name}`, body: `Please return it to ${db.locations.find((l) => l.id === loan.locationId)?.name} as soon as possible. Reply to ${actor.email} if there’s a problem.`, link: `/app/loans/${loan.id}`, loanId, equipmentId: eq.id, simulated: true });
    addAudit(db, { actor, action: 'Manual reminder sent (simulated)', equipmentId: eq.id, unitId: loan.unitId, loanId });
    commit(db);
  },

  /* Personal data — /me/... (instant, no latency needed) */
  toggleFavourite(equipmentId) {
    const actor = requireUser();
    const db = structuredClone(getDB());
    const list = db.favourites[actor.id] ?? [];
    const on = !list.includes(equipmentId);
    db.favourites[actor.id] = on ? [equipmentId, ...list] : list.filter((x) => x !== equipmentId);
    commit(db);
    return on;
  },
  recordView(equipmentId) {
    const key = getActor()?.id ?? 'guest';
    const db = getDB();
    const list = db.recent[key] ?? [];
    if (list[0] === equipmentId) return;
    const next = structuredClone(db);
    next.recent[key] = [equipmentId, ...list.filter((x) => x !== equipmentId)].slice(0, 8);
    commit(next);
  },
  markNotificationsRead(ids) {
    const db = structuredClone(getDB());
    db.notifications.forEach((n) => {
      if (ids.includes(n.id)) n.read = true;
    });
    commit(db);
  },
  async updatePreferences(patch) {
    await sleep(config.mockLatencyMs / 2);
    const actor = requireUser();
    const db = structuredClone(getDB());
    db.preferences[actor.id] = { ...(db.preferences[actor.id] ?? {}), ...patch };
    commit(db);
  },
  async updateSettings(patch) {
    await sleep(config.mockLatencyMs);
    const actor = requireUser();
    if (actor.role !== 'staff') throw new DomainError('FORBIDDEN', 'Only staff can change settings.');
    const db = structuredClone(getDB());
    db.settings = { ...db.settings, ...patch };
    db.audit.unshift({ id: `aud_set_${Date.now()}`, at: new Date().toISOString(), userId: actor.id, userName: actor.name, role: 'staff', action: 'Settings updated', equipmentId: null, unitId: null, loanId: null, from: null, to: null, note: Object.entries(patch).map(([k, v]) => `${k}: ${v}`).join(', ') });
    commit(db);
  },
  async resetDemo() {
    await sleep(config.mockLatencyMs);
    useDB.getState().reset();
  },
};
