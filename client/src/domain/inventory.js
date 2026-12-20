/**
 * Inventory rules: equipment models vs physical units.
 * Destructive changes are refused while a unit is reserved or out on loan.
 */
import { now, todayISO } from '@/lib/dates';
import { uid } from '@/lib/utils';
import { DomainError, HOLDING_STATUSES } from './constants';
import { addAudit, notify } from './events';
import { processWaitlist } from './loans';
import { isUnitFree } from './availability';

const clone = (db) => structuredClone(db);
const assertStaff = (actor) => {
  if (actor?.role !== 'staff') throw new DomainError('FORBIDDEN', 'Only staff can change inventory.');
};

export function slugify(s) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48);
}

export function activeHolds(db, unitId, today = todayISO()) {
  return db.loans.filter((l) => l.unitId === unitId && HOLDING_STATUSES.includes(l.status) && (l.status === 'on_loan' || l.end >= today));
}

export function nextAssetTag(db, prefix) {
  const nums = db.units
    .map((u) => u.assetTag)
    .filter((t) => t.startsWith(`${prefix}-`))
    .map((t) => Number(t.split('-')[1]))
    .filter((n) => !Number.isNaN(n));
  const n = (nums.length ? Math.max(...nums) : 0) + 1;
  return `${prefix}-${String(n).padStart(3, '0')}`;
}

export function createEquipment(db, actor, data) {
  assertStaff(actor);
  const next = clone(db);
  let id = slugify(data.id || data.name);
  if (!id) throw new DomainError('INVALID', 'Give the equipment a name.');
  if (next.equipment.some((e) => e.id === id)) id = `${id}-${Math.random().toString(36).slice(2, 5)}`;
  const eq = {
    id,
    name: data.name.trim(),
    brand: data.brand?.trim() ?? '',
    category: data.category,
    art: data.art || next.categories.find((c) => c.id === data.category)?.art,
    photos: data.photos ?? [],
    location: data.location,
    maxLoanDays: Number(data.maxLoanDays) || 5,
    tagPrefix: (data.tagPrefix || 'EQP').toUpperCase(),
    popularity: 40,
    summary: data.summary?.trim() ?? '',
    description: data.description?.trim() ?? '',
    specs: data.specs ?? {},
    accessories: data.accessories ?? [],
    requirements: data.requirements ?? [],
    projects: [],
    condition: 'excellent',
    createdAt: now().toISOString(),
    archived: false,
  };
  next.equipment.unshift(eq);
  addAudit(next, { actor, action: 'Equipment created', equipmentId: id, to: 'active', note: eq.name });
  // Category subscribers get a (simulated) heads-up.
  Object.entries(next.preferences ?? {}).forEach(([userId, pref]) => {
    if (pref?.subscriptions?.includes(eq.category)) {
      notify(next, { audience: userId, type: 'new_equipment', title: `New in ${next.categories.find((c) => c.id === eq.category)?.short}`, body: `${eq.name} has been added to the catalogue.`, link: `/equipment/${id}`, equipmentId: id, simulated: true });
    }
  });
  return { db: next, equipment: eq };
}

export function updateEquipment(db, actor, id, patch) {
  assertStaff(actor);
  const next = clone(db);
  const eq = next.equipment.find((e) => e.id === id);
  if (!eq) throw new DomainError('NOT_FOUND', 'Equipment not found.');
  const allowed = ['name', 'brand', 'category', 'location', 'maxLoanDays', 'summary', 'description', 'specs', 'accessories', 'requirements', 'photos', 'tagPrefix'];
  allowed.forEach((k) => {
    if (patch[k] !== undefined) eq[k] = k === 'maxLoanDays' ? Number(patch[k]) : patch[k];
  });
  eq.updatedAt = now().toISOString();
  addAudit(next, { actor, action: 'Equipment updated', equipmentId: id, note: Object.keys(patch).join(', ') });
  return { db: next, equipment: eq };
}

export function archiveEquipment(db, actor, id) {
  assertStaff(actor);
  const next = clone(db);
  const eq = next.equipment.find((e) => e.id === id);
  if (!eq) throw new DomainError('NOT_FOUND', 'Equipment not found.');
  const units = next.units.filter((u) => u.equipmentId === id);
  const held = units.flatMap((u) => activeHolds(next, u.id));
  if (held.length) throw new DomainError('IN_USE', `${eq.name} has ${held.length} active or upcoming loan${held.length > 1 ? 's' : ''}. Close them before archiving.`);
  const pending = next.loans.filter((l) => l.equipmentId === id && l.status === 'pending');
  if (pending.length) throw new DomainError('IN_USE', `${eq.name} has ${pending.length} pending request${pending.length > 1 ? 's' : ''}. Approve or reject them first.`);
  eq.archived = true;
  units.forEach((u) => {
    u.status = 'retired';
  });
  addAudit(next, { actor, action: 'Equipment archived', equipmentId: id, from: 'active', to: 'archived' });
  return { db: next };
}

export function restoreEquipment(db, actor, id) {
  assertStaff(actor);
  const next = clone(db);
  const eq = next.equipment.find((e) => e.id === id);
  if (!eq) throw new DomainError('NOT_FOUND', 'Equipment not found.');
  eq.archived = false;
  next.units.filter((u) => u.equipmentId === id && u.status === 'retired').forEach((u) => {
    u.status = 'available';
  });
  addAudit(next, { actor, action: 'Equipment restored', equipmentId: id, from: 'archived', to: 'active' });
  return { db: next };
}

export function addUnit(db, actor, equipmentId, { assetTag, serial, condition = 'excellent', location }) {
  assertStaff(actor);
  const next = clone(db);
  const eq = next.equipment.find((e) => e.id === equipmentId);
  if (!eq) throw new DomainError('NOT_FOUND', 'Equipment not found.');
  const tag = (assetTag?.trim() || nextAssetTag(next, eq.tagPrefix)).toUpperCase();
  if (next.units.some((u) => u.assetTag === tag)) throw new DomainError('DUPLICATE', `Asset tag ${tag} is already in use.`);
  if (serial && next.units.some((u) => u.serial === serial.trim())) throw new DomainError('DUPLICATE', `Serial number ${serial.trim()} is already registered.`);
  const unit = {
    id: uid('unit'),
    equipmentId,
    assetTag: tag,
    serial: serial?.trim() || '',
    status: 'available',
    condition,
    location: location || eq.location,
    acquired: todayISO(),
    inspections: [{ at: now().toISOString(), by: actor.name, stage: 'intake', condition, notes: 'Added to inventory' }],
  };
  next.units.push(unit);
  addAudit(next, { actor, action: 'Unit added', equipmentId, unitId: unit.id, to: 'available', note: tag });
  processWaitlist(next, equipmentId);
  return { db: next, unit };
}

export function updateUnit(db, actor, unitId, patch) {
  assertStaff(actor);
  const next = clone(db);
  const unit = next.units.find((u) => u.id === unitId);
  if (!unit) throw new DomainError('NOT_FOUND', 'Unit not found.');
  if (patch.serial !== undefined && patch.serial && next.units.some((u) => u.id !== unitId && u.serial === patch.serial.trim())) {
    throw new DomainError('DUPLICATE', 'That serial number is already registered.');
  }
  const prevCondition = unit.condition;
  ['serial', 'condition', 'location'].forEach((k) => {
    if (patch[k] !== undefined) unit[k] = typeof patch[k] === 'string' ? patch[k].trim() : patch[k];
  });
  if (patch.condition && patch.condition !== prevCondition) {
    unit.inspections = [{ at: now().toISOString(), by: actor.name, stage: 'inspection', condition: patch.condition, notes: patch.notes?.trim() || 'Condition updated' }, ...(unit.inspections ?? [])];
  }
  addAudit(next, { actor, action: 'Unit updated', equipmentId: unit.equipmentId, unitId, from: prevCondition, to: unit.condition, note: unit.assetTag });
  return { db: next, unit };
}

export function setMaintenance(db, actor, unitId, { on, reason = '' }) {
  assertStaff(actor);
  const next = clone(db);
  const unit = next.units.find((u) => u.id === unitId);
  if (!unit) throw new DomainError('NOT_FOUND', 'Unit not found.');
  if (on) {
    if (unit.status === 'maintenance') return { db: next, unit };
    const holds = activeHolds(next, unitId);
    if (holds.some((l) => l.status === 'on_loan')) throw new DomainError('IN_USE', `${unit.assetTag} is out on loan. Record the issue when it is returned.`);
    if (holds.length) throw new DomainError('IN_USE', `${unit.assetTag} is allocated to ${holds.map((h) => h.id).join(', ')}. Reallocate or cancel first.`);
    if (!reason.trim()) throw new DomainError('REASON', 'Add a short maintenance reason.');
    unit.status = 'maintenance';
    unit.maintenance = { since: todayISO(), reason: reason.trim() };
    addAudit(next, { actor, action: 'Sent to maintenance', equipmentId: unit.equipmentId, unitId, from: 'available', to: 'maintenance', note: reason.trim() });
  } else {
    if (unit.status !== 'maintenance') return { db: next, unit };
    unit.status = 'available';
    unit.inspections = [{ at: now().toISOString(), by: actor.name, stage: 'maintenance', condition: unit.condition === 'damaged' ? 'good' : unit.condition, notes: reason.trim() || 'Serviced and cleared' }, ...(unit.inspections ?? [])];
    if (unit.condition === 'damaged') unit.condition = 'good';
    unit.maintenance = null;
    addAudit(next, { actor, action: 'Returned to service', equipmentId: unit.equipmentId, unitId, from: 'maintenance', to: 'available', note: reason.trim() });
    processWaitlist(next, unit.equipmentId);
  }
  return { db: next, unit };
}

export function archiveUnit(db, actor, unitId) {
  assertStaff(actor);
  const next = clone(db);
  const unit = next.units.find((u) => u.id === unitId);
  if (!unit) throw new DomainError('NOT_FOUND', 'Unit not found.');
  const holds = activeHolds(next, unitId);
  if (holds.length) throw new DomainError('IN_USE', `${unit.assetTag} has an active or upcoming loan (${holds[0].id}).`);
  const from = unit.status;
  unit.status = 'retired';
  addAudit(next, { actor, action: 'Unit archived', equipmentId: unit.equipmentId, unitId, from, to: 'retired', note: unit.assetTag });
  return { db: next };
}

/** Swap the allocated unit on an approved/ready loan (e.g. a unit failed inspection). */
export function reallocateUnit(db, actor, loanId, unitId) {
  assertStaff(actor);
  const next = clone(db);
  const loan = next.loans.find((l) => l.id === loanId);
  if (!loan || !['approved', 'ready'].includes(loan.status)) throw new DomainError('INVALID_TRANSITION', 'Only approved loans that have not been collected can be reallocated.');
  const unit = next.units.find((u) => u.id === unitId && u.equipmentId === loan.equipmentId);
  if (!unit) throw new DomainError('BAD_UNIT', 'That unit does not belong to this equipment.');
  // isUnitFree treats an overdue loan as still holding its unit until it is returned.
  const from = loan.start < todayISO() ? todayISO() : loan.start;
  if (!isUnitFree(next, unitId, from, loan.end, { excludeLoanId: loanId })) {
    throw new DomainError('CONFLICT', `${unit.assetTag} is not free for these dates.`);
  }
  const prev = next.units.find((u) => u.id === loan.unitId)?.assetTag;
  loan.unitId = unitId;
  addAudit(next, { actor, action: 'Unit reallocated', equipmentId: loan.equipmentId, unitId, loanId, from: prev, to: unit.assetTag });
  return { db: next, loan };
}
