/**
 * In-memory repository adapter for unit tests and local development without DynamoDB Local.
 * Mirrors DynamoRepo's conditional writes, unique asset-tag/serial locks, UnitPossession,
 * per-day Reservations, and all-or-nothing transaction semantics.
 */
import { DYNAMO_MAX_TX_ITEMS, DomainError } from '../../domain/constants.js';
import { unitKey } from '../dynamo/tables.js';

function clone(x) {
  return structuredClone(x);
}

export class MemoryRepo {
  constructor(initialSeed = null) {
    this.campuses = [];
    this.locations = new Map();
    this.categories = [];
    this.kits = [];
    this.projects = [];
    this.settings = new Map();
    this.users = new Map(); // `${campusId}#${userId}` -> user
    this.equipment = new Map(); // `${campusId}#${equipmentId}` -> eq
    this.units = new Map(); // unitId -> unit
    this.assetTagLocks = new Set(); // `${campusId}#${assetTag}`
    this.serialLocks = new Set(); // `${campusId}#${serial}`
    this.loans = new Map(); // loanId -> loan
    this.reservations = new Map(); // `${campusId}#${unitId}#${date}` -> reservation
    this.possessions = new Map(); // `${campusId}#${unitId}` -> possession
    this.notifications = [];
    this.audit = [];
    this.waitlist = new Map(); // campusId -> []
    this.favourites = new Map();
    this.recent = new Map();
    this.preferences = new Map();

    if (initialSeed) {
      this.seedSync(initialSeed);
    }
  }

  seedSync(seedData) {
    const d = clone(seedData);
    this.campuses = d.campuses ?? [];
    this.locations.set(d.campusId, d.locations ?? []);
    this.categories = d.categories ?? [];
    this.kits = d.kits ?? [];
    this.projects = d.projects ?? [];
    this.settings.set(d.campusId, d.settings ?? {});
    this.waitlist.set(d.campusId, d.waitlist ?? []);

    for (const u of d.users ?? []) {
      this.users.set(`${u.campusId ?? d.campusId}#${u.id}`, { ...u, campusId: u.campusId ?? d.campusId });
    }
    for (const eq of d.equipment ?? []) {
      this.equipment.set(`${eq.campusId ?? d.campusId}#${eq.id}`, eq);
    }
    for (const u of d.units ?? []) {
      const campusId = u.campusId ?? d.campusId;
      this.units.set(u.id, { ...u, campusId });
      this.assetTagLocks.add(`${campusId}#${u.assetTag}`);
      if (u.serial) this.serialLocks.add(`${campusId}#${u.serial}`);
    }
    for (const l of d.loans ?? []) {
      this.loans.set(l.id, { ...l, campusId: l.campusId ?? d.campusId });
    }
    for (const r of d.reservations ?? []) {
      this.reservations.set(`${r.unitKey}#${r.date}`, r);
    }
    for (const p of d.possessions ?? []) {
      this.possessions.set(p.unitKey, p);
    }
    this.notifications = [...(d.notifications ?? [])];
    this.audit = [...(d.audit ?? [])];
    for (const [uid, fav] of Object.entries(d.favourites ?? {})) this.favourites.set(uid, fav);
    for (const [uid, rec] of Object.entries(d.recent ?? {})) this.recent.set(uid, rec);
    for (const [uid, pref] of Object.entries(d.preferences ?? {})) this.preferences.set(uid, pref);
  }

  async seedAll(seedData) {
    this.seedSync(seedData);
  }

  async getReferenceData(campusId) {
    return {
      campuses: clone(this.campuses),
      locations: clone(this.locations.get(campusId) ?? []),
      categories: clone(this.categories),
      kits: clone(this.kits),
      projects: clone(this.projects),
      settings: clone(this.settings.get(campusId) ?? {}),
    };
  }

  async getSettings(campusId) {
    return clone(this.settings.get(campusId) ?? {});
  }

  async updateSettings(campusId, settings, auditEntry) {
    this.settings.set(campusId, clone(settings));
    this.audit.unshift(clone(auditEntry));
    return clone(settings);
  }

  async listUsers(campusId) {
    const prefix = `${campusId}#`;
    return [...this.users.entries()].filter(([k]) => k.startsWith(prefix)).map(([, v]) => clone(v));
  }

  async getUser(campusId, userId) {
    return clone(this.users.get(`${campusId}#${userId}`) ?? null);
  }

  async getUserMe(userId) {
    return {
      favourites: clone(this.favourites.get(userId) ?? []),
      recent: clone(this.recent.get(userId) ?? []),
      preferences: clone(
        this.preferences.get(userId) ?? { subscriptions: [], collectionReminders: true, returnReminders: true, email: true, push: true },
      ),
    };
  }

  async setFavourites(userId, list) {
    this.favourites.set(userId, clone(list));
    return clone(list);
  }

  async setRecent(userId, list) {
    this.recent.set(userId, clone(list));
    return clone(list);
  }

  async setPreferences(userId, prefs) {
    this.preferences.set(userId, clone(prefs));
    return clone(prefs);
  }

  async listEquipment(campusId) {
    const prefix = `${campusId}#`;
    return [...this.equipment.entries()].filter(([k]) => k.startsWith(prefix)).map(([, v]) => clone(v));
  }

  async getEquipment(campusId, equipmentId) {
    return clone(this.equipment.get(`${campusId}#${equipmentId}`) ?? null);
  }

  async createEquipment(eq, auditEntry, notifications = []) {
    const key = `${eq.campusId}#${eq.id}`;
    if (this.equipment.has(key)) throw new DomainError('CONFLICT', 'Equipment ID already exists.');
    this.equipment.set(key, clone(eq));
    this.audit.unshift(clone(auditEntry));
    notifications.forEach((n) => this.notifications.unshift(clone(n)));
    return clone(eq);
  }

  async updateEquipment(eq, auditEntry) {
    const key = `${eq.campusId}#${eq.id}`;
    if (!this.equipment.has(key)) throw new DomainError('NOT_FOUND', 'Equipment not found.');
    this.equipment.set(key, clone(eq));
    this.audit.unshift(clone(auditEntry));
    return clone(eq);
  }

  async archiveEquipment(campusId, equipmentId, archived, unitsToUpdate, auditEntry) {
    const key = `${campusId}#${equipmentId}`;
    const eq = this.equipment.get(key);
    if (!eq) throw new DomainError('NOT_FOUND', 'Equipment not found.');
    eq.archived = archived;
    eq.updatedAt = auditEntry.at;
    for (const u of unitsToUpdate) {
      const target = this.units.get(u.id);
      if (target && target.campusId === campusId) target.status = u.status;
    }
    this.audit.unshift(clone(auditEntry));
  }

  async listUnitsByCampus(campusId) {
    return [...this.units.values()].filter((u) => u.campusId === campusId).map(clone);
  }

  async listUnitsForEquipment(campusId, equipmentId) {
    return [...this.units.values()].filter((u) => u.campusId === campusId && u.equipmentId === equipmentId).map(clone);
  }

  async getUnitById(campusId, unitId) {
    const u = this.units.get(unitId);
    if (!u || u.campusId !== campusId) return null;
    return clone(u);
  }

  async createUnit(unit, auditEntry) {
    const tagKey = `${unit.campusId}#${unit.assetTag}`;
    const serKey = unit.serial ? `${unit.campusId}#${unit.serial}` : null;
    if (this.units.has(unit.id)) throw new DomainError('DUPLICATE', 'Unit ID already exists.');
    if (this.assetTagLocks.has(tagKey)) throw new DomainError('DUPLICATE', `Asset tag ${unit.assetTag} is already in use.`);
    if (serKey && this.serialLocks.has(serKey)) throw new DomainError('DUPLICATE', `Serial number ${unit.serial} is already registered.`);
    this.units.set(unit.id, clone(unit));
    this.assetTagLocks.add(tagKey);
    if (serKey) this.serialLocks.add(serKey);
    this.audit.unshift(clone(auditEntry));
    return clone(unit);
  }

  async updateUnit(unit, prevSerial, auditEntry) {
    const existing = this.units.get(unit.id);
    if (!existing || existing.campusId !== unit.campusId) throw new DomainError('NOT_FOUND', 'Unit not found.');
    if (unit.serial !== prevSerial && unit.serial) {
      const serKey = `${unit.campusId}#${unit.serial}`;
      if (this.serialLocks.has(serKey)) throw new DomainError('DUPLICATE', 'That serial number is already registered.');
    }
    if (prevSerial) this.serialLocks.delete(`${unit.campusId}#${prevSerial}`);
    if (unit.serial) this.serialLocks.add(`${unit.campusId}#${unit.serial}`);
    this.units.set(unit.id, clone(unit));
    this.audit.unshift(clone(auditEntry));
    return clone(unit);
  }

  async listLoansByCampus(campusId) {
    return [...this.loans.values()]
      .filter((l) => l.campusId === campusId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(clone);
  }

  async listLoansByUser(campusId, userId) {
    return [...this.loans.values()]
      .filter((l) => l.campusId === campusId && l.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(clone);
  }

  async getLoan(campusId, loanId) {
    const l = this.loans.get(loanId);
    if (!l || l.campusId !== campusId) return null;
    return clone(l);
  }

  async getUnitPossession(campusId, unitId) {
    return clone(this.possessions.get(unitKey(campusId, unitId)) ?? null);
  }

  async createLoans(loans, auditEntries, notifications) {
    for (const l of loans) {
      if (this.loans.has(l.id)) throw new DomainError('CONFLICT', 'Loan ID collision.');
    }
    for (const l of loans) this.loans.set(l.id, clone(l));
    auditEntries.forEach((a) => this.audit.unshift(clone(a)));
    notifications.forEach((n) => this.notifications.unshift(clone(n)));
    return clone(loans);
  }

  async approveLoanAtomic({ loan, unit, dates, today, auditEntry, notification }) {
    const txCount = 4 + dates.length + (loan.start <= today ? 1 : 0);
    if (txCount > DYNAMO_MAX_TX_ITEMS) {
      throw new DomainError('VALIDATION_ERROR', `Transaction exceeds ${DYNAMO_MAX_TX_ITEMS} items.`, 400);
    }
    const current = this.loans.get(loan.id);
    if (!current || current.campusId !== loan.campusId || current.status !== 'pending') {
      throw new DomainError('INVALID_TRANSITION', 'This request is no longer pending approval.');
    }
    const liveUnit = this.units.get(unit.id);
    if (!liveUnit || liveUnit.campusId !== loan.campusId || liveUnit.status !== 'available') {
      throw new DomainError('UNIT_UNAVAILABLE', `${unit.assetTag} is not available for allocation.`);
    }
    const uk = unitKey(loan.campusId, unit.id);
    if (loan.start <= today && this.possessions.has(uk)) {
      throw new DomainError('CONFLICT', `${unit.assetTag} is currently checked out to another borrower.`);
    }
    for (const d of dates) {
      if (this.reservations.has(`${uk}#${d}`)) {
        throw new DomainError('CONFLICT', `${unit.assetTag} is already allocated for overlapping dates. Choose another unit.`);
      }
    }
    // Commit atomically
    this.loans.set(loan.id, clone(loan));
    for (const d of dates) {
      this.reservations.set(`${uk}#${d}`, {
        unitKey: uk,
        date: d,
        campusId: loan.campusId,
        unitId: unit.id,
        equipmentId: loan.equipmentId,
        loanId: loan.id,
        createdAt: loan.updatedAt,
      });
    }
    this.audit.unshift(clone(auditEntry));
    this.notifications.unshift(clone(notification));
    return clone(loan);
  }

  async rejectLoanAtomic({ loan, auditEntry, notification }) {
    const current = this.loans.get(loan.id);
    if (!current || current.campusId !== loan.campusId || current.status !== 'pending') {
      throw new DomainError('INVALID_TRANSITION', 'This request is no longer pending.');
    }
    this.loans.set(loan.id, clone(loan));
    this.audit.unshift(clone(auditEntry));
    this.notifications.unshift(clone(notification));
    return clone(loan);
  }

  async markReadyAtomic({ loan, auditEntry, notification }) {
    const current = this.loans.get(loan.id);
    if (!current || current.campusId !== loan.campusId || current.status !== 'approved') {
      throw new DomainError('INVALID_TRANSITION', 'Only approved loans can be marked ready.');
    }
    this.loans.set(loan.id, clone(loan));
    this.audit.unshift(clone(auditEntry));
    this.notifications.unshift(clone(notification));
    return clone(loan);
  }

  async collectLoanAtomic({ loan, unit, extraDates, existingDates, today, auditEntry, notification }) {
    const txCount = 5 + extraDates.length + existingDates.length;
    if (txCount > DYNAMO_MAX_TX_ITEMS) {
      throw new DomainError('VALIDATION_ERROR', `Transaction exceeds ${DYNAMO_MAX_TX_ITEMS} items.`, 400);
    }
    const current = this.loans.get(loan.id);
    if (
      !current ||
      current.campusId !== loan.campusId ||
      !['approved', 'ready'].includes(current.status) ||
      current.unitId !== unit.id ||
      current.end < today
    ) {
      throw new DomainError('INVALID_TRANSITION', 'Loan is no longer ready for collection.');
    }
    const liveUnit = this.units.get(unit.id);
    if (!liveUnit || liveUnit.campusId !== loan.campusId || liveUnit.status !== 'available') {
      throw new DomainError('UNIT_UNAVAILABLE', `${unit.assetTag} is no longer serviceable. Reallocate another unit.`);
    }
    const uk = unitKey(loan.campusId, unit.id);
    if (this.possessions.has(uk)) {
      throw new DomainError('UNIT_OUT', `${unit.assetTag} is still checked out to another borrower. Wait for return or reallocate.`);
    }
    for (const d of extraDates) {
      if (this.reservations.has(`${uk}#${d}`)) {
        throw new DomainError('CONFLICT', `${unit.assetTag} is reserved for another booking during these dates. Reallocate a free unit.`);
      }
    }
    for (const d of existingDates) {
      const r = this.reservations.get(`${uk}#${d}`);
      if (!r || r.loanId !== loan.id) {
        throw new DomainError('CONFLICT', `${unit.assetTag} is reserved for another booking during these dates. Reallocate a free unit.`);
      }
    }
    // Commit atomically
    this.loans.set(loan.id, clone(loan));
    liveUnit.condition = loan.collection.condition;
    this.possessions.set(uk, {
      unitKey: uk,
      campusId: loan.campusId,
      unitId: unit.id,
      loanId: loan.id,
      borrowerId: loan.userId,
      since: today,
      at: loan.collection.at,
    });
    for (const d of extraDates) {
      this.reservations.set(`${uk}#${d}`, {
        unitKey: uk,
        date: d,
        campusId: loan.campusId,
        unitId: unit.id,
        equipmentId: loan.equipmentId,
        loanId: loan.id,
        createdAt: loan.updatedAt,
      });
    }
    this.audit.unshift(clone(auditEntry));
    this.notifications.unshift(clone(notification));
    return clone(loan);
  }

  async returnLoanAtomic({ loan, unitUpdate, releaseDates, auditEntry, notification }) {
    const current = this.loans.get(loan.id);
    if (!current || current.campusId !== loan.campusId || current.status !== 'on_loan') {
      throw new DomainError('INVALID_TRANSITION', 'This loan is no longer active on loan.');
    }
    const uk = unitKey(loan.campusId, loan.unitId);
    const pos = this.possessions.get(uk);
    if (!pos || pos.loanId !== loan.id) {
      throw new DomainError('CONFLICT', 'Unit possession record does not match this loan.');
    }
    for (const d of releaseDates) {
      const r = this.reservations.get(`${uk}#${d}`);
      if (r && r.loanId !== loan.id) {
        throw new DomainError('CONFLICT', 'Reservation belongs to a different loan.');
      }
    }
    this.loans.set(loan.id, clone(loan));
    this.possessions.delete(uk);
    const liveUnit = this.units.get(unitUpdate.id);
    if (liveUnit) {
      liveUnit.status = unitUpdate.status;
      liveUnit.condition = unitUpdate.condition;
      liveUnit.maintenance = clone(unitUpdate.maintenance ?? null);
      liveUnit.inspections = clone(unitUpdate.inspections);
    }
    for (const d of releaseDates) {
      const r = this.reservations.get(`${uk}#${d}`);
      if (r && r.loanId === loan.id) this.reservations.delete(`${uk}#${d}`);
    }
    this.audit.unshift(clone(auditEntry));
    this.notifications.unshift(clone(notification));
    return clone(loan);
  }

  async cancelLoanAtomic({ loan, fromStatus, releaseDates, auditEntry, notification }) {
    const current = this.loans.get(loan.id);
    if (!current || current.campusId !== loan.campusId || current.status !== fromStatus) {
      throw new DomainError('INVALID_TRANSITION', 'Loan status changed concurrently.');
    }
    if (loan.unitId && releaseDates.length > 0) {
      const uk = unitKey(loan.campusId, loan.unitId);
      for (const d of releaseDates) {
        const r = this.reservations.get(`${uk}#${d}`);
        if (r && r.loanId !== loan.id) {
          throw new DomainError('CONFLICT', 'Reservation belongs to a different loan.');
        }
      }
      for (const d of releaseDates) {
        const r = this.reservations.get(`${uk}#${d}`);
        if (r && r.loanId === loan.id) this.reservations.delete(`${uk}#${d}`);
      }
    }
    this.loans.set(loan.id, clone(loan));
    this.audit.unshift(clone(auditEntry));
    if (notification) this.notifications.unshift(clone(notification));
    return clone(loan);
  }

  async reallocateUnitAtomic({ loan, oldUnitId, newUnit, dates, checkPossession, auditEntry }) {
    const current = this.loans.get(loan.id);
    if (!current || current.campusId !== loan.campusId || !['approved', 'ready'].includes(current.status) || current.unitId !== oldUnitId) {
      throw new DomainError('INVALID_TRANSITION', 'Only approved loans that have not been collected can be reallocated.');
    }
    const liveNew = this.units.get(newUnit.id);
    if (!liveNew || liveNew.campusId !== loan.campusId || liveNew.status !== 'available') {
      throw new DomainError('CONFLICT', `${newUnit.assetTag} is not free for these dates.`);
    }
    const oldUk = unitKey(loan.campusId, oldUnitId);
    const newUk = unitKey(loan.campusId, newUnit.id);
    if (checkPossession && this.possessions.has(newUk)) {
      throw new DomainError('CONFLICT', `${newUnit.assetTag} is not free for these dates.`);
    }
    for (const d of dates) {
      const oldR = this.reservations.get(`${oldUk}#${d}`);
      if (oldR && oldR.loanId !== loan.id) throw new DomainError('CONFLICT', 'Old reservation ownership mismatch.');
      if (this.reservations.has(`${newUk}#${d}`)) {
        throw new DomainError('CONFLICT', `${newUnit.assetTag} is not free for these dates.`);
      }
    }
    for (const d of dates) {
      this.reservations.delete(`${oldUk}#${d}`);
      this.reservations.set(`${newUk}#${d}`, {
        unitKey: newUk,
        date: d,
        campusId: loan.campusId,
        unitId: newUnit.id,
        equipmentId: loan.equipmentId,
        loanId: loan.id,
        createdAt: loan.updatedAt,
      });
    }
    this.loans.set(loan.id, clone(loan));
    this.audit.unshift(clone(auditEntry));
    return clone(loan);
  }

  async requestExtensionAtomic({ loan, auditEntry, notification }) {
    const current = this.loans.get(loan.id);
    if (!current || current.campusId !== loan.campusId || current.status !== 'on_loan' || current.extension?.status === 'pending') {
      throw new DomainError('PENDING', 'Extension state changed concurrently.');
    }
    this.loans.set(loan.id, clone(loan));
    this.audit.unshift(clone(auditEntry));
    this.notifications.unshift(clone(notification));
    return clone(loan);
  }

  async decideExtensionAtomic({ loan, approve, extraDates, auditEntry, notification }) {
    const current = this.loans.get(loan.id);
    if (!current || current.campusId !== loan.campusId || current.status !== 'on_loan' || current.extension?.status !== 'pending') {
      throw new DomainError('INVALID_TRANSITION', 'There is no pending extension on this loan.');
    }
    const uk = unitKey(loan.campusId, loan.unitId);
    if (approve) {
      for (const d of extraDates) {
        if (this.reservations.has(`${uk}#${d}`)) {
          throw new DomainError('CONFLICT', 'Unit is booked by someone else during the requested extension dates.');
        }
      }
      for (const d of extraDates) {
        this.reservations.set(`${uk}#${d}`, {
          unitKey: uk,
          date: d,
          campusId: loan.campusId,
          unitId: loan.unitId,
          equipmentId: loan.equipmentId,
          loanId: loan.id,
          createdAt: loan.updatedAt,
        });
      }
    }
    this.loans.set(loan.id, clone(loan));
    this.audit.unshift(clone(auditEntry));
    this.notifications.unshift(clone(notification));
    return clone(loan);
  }

  async listAudit(campusId, limit = 500) {
    return this.audit.filter((a) => !a.campusId || a.campusId === campusId).slice(0, limit).map(clone);
  }

  async listAuditForLoan(loanId) {
    return this.audit.filter((a) => a.loanId === loanId).map(clone);
  }

  async appendAudit(entry) {
    this.audit.unshift(clone(entry));
  }

  async listNotifications(audienceKey) {
    return this.notifications
      .filter((n) => {
        const key = n.audience === 'staff' ? `staff#${n.campusId ?? 'north'}` : n.audience;
        return key === audienceKey;
      })
      .map(clone);
  }

  async markNotificationsRead(audienceKey, ids) {
    const wanted = new Set(ids);
    for (const n of this.notifications) {
      const key = n.audience === 'staff' ? `staff#${n.campusId ?? 'north'}` : n.audience;
      if (key === audienceKey && wanted.has(n.id)) n.read = true;
    }
  }

  async addNotification(note) {
    this.notifications.unshift(clone(note));
  }

  async listWaitlist(campusId) {
    return clone(this.waitlist.get(campusId) ?? []);
  }

  async saveWaitlist(campusId, list) {
    this.waitlist.set(campusId, clone(list));
  }
}
