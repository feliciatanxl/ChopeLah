/**
 * Equipment & physical unit service.
 * Separates public catalogue projections (no serials/borrowers) from staff inventory views.
 */
import crypto from 'node:crypto';
import { DEFAULT_SETTINGS, DomainError, UNIT_STATUS } from '../domain/constants.js';
import { activeHolds, dailyAvailability, modelAvailability, nextAvailableRange, unitLiveStatus } from '../domain/availability.js';
import { filterCatalogue } from '../domain/catalogue.js';
import { loanDays, now, todayISO } from '../domain/dates.js';
import { validateEquipmentInput, validateUnitCreateInput, validateUnitPatchInput } from '../validation/schemas.js';

function assertStaff(actor) {
  if (!actor || actor.role !== 'staff') {
    throw new DomainError('FORBIDDEN', 'Only staff can manage inventory.', 403);
  }
}

function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48);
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

function nextAssetTag(units, prefix) {
  const nums = units
    .map((u) => u.assetTag)
    .filter((t) => t.startsWith(`${prefix}-`))
    .map((t) => Number(t.split('-')[1]))
    .filter((n) => !Number.isNaN(n));
  const n = (nums.length ? Math.max(...nums) : 0) + 1;
  return `${prefix}-${String(n).padStart(3, '0')}`;
}

export class EquipmentService {
  constructor(repo, storage, config) {
    this.repo = repo;
    this.storage = storage;
    this.config = config;
  }

  async resolveEquipmentPhotos(eq) {
    const keys = eq.photoKeys ?? [];
    const photos = keys.length && this.storage ? await this.storage.resolveViewUrls(keys) : [];
    return { ...eq, photos };
  }

  toPublicEquipment(eq, avail, conditionSummary = null) {
    return {
      id: eq.id,
      campusId: eq.campusId,
      name: eq.name,
      brand: eq.brand,
      category: eq.category,
      art: eq.art,
      photos: eq.photos ?? [],
      photoKeys: eq.photoKeys ?? [],
      location: eq.location,
      maxLoanDays: eq.maxLoanDays,
      tagPrefix: eq.tagPrefix,
      popularity: eq.popularity,
      summary: eq.summary,
      description: eq.description,
      specs: eq.specs ?? {},
      accessories: eq.accessories ?? [],
      requirements: eq.requirements ?? [],
      projects: eq.projects ?? [],
      condition: conditionSummary ?? eq.condition ?? 'excellent',
      createdAt: eq.createdAt,
      archived: Boolean(eq.archived),
      avail: avail
        ? {
            total: avail.total,
            serviceable: avail.serviceable,
            free: avail.free,
            maintenance: avail.maintenance,
            pendingForRange: avail.pendingForRange,
          }
        : undefined,
    };
  }

  async getCatalogue(campusId, query = {}) {
    const targetCampus = campusId || this.config.defaultCampusId;
    const [ref, equipment, units, loans] = await Promise.all([
      this.repo.getReferenceData(targetCampus),
      this.repo.listEquipment(targetCampus),
      this.repo.listUnitsByCampus(targetCampus),
      this.repo.listLoansByCampus(targetCampus),
    ]);

    const today = todayISO();
    const cats = query.cat ? String(query.cat).split(',').filter(Boolean) : [];
    const locs = query.loc ? String(query.loc).split(',').filter(Boolean) : [];
    const filter = {
      q: query.q ?? '',
      cats,
      locs,
      availableOnly: query.avail === '1' || query.avail === 'true',
      start: query.start ?? '',
      end: query.end ?? '',
      duration: query.dur ?? '',
      sort: query.sort ?? 'popular',
      today,
    };

    const snapshot = { equipment, units, loans, categories: ref.categories };
    const rows = filterCatalogue(snapshot, filter);
    const baseRows = filterCatalogue(snapshot, { ...filter, cats: [] });
    const categoryCounts = baseRows.reduce((acc, r) => {
      acc[r.e.category] = (acc[r.e.category] ?? 0) + 1;
      return acc;
    }, {});

    const pageSize = Math.min(48, Math.max(1, Number(query.pageSize) || 12));
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(Math.max(1, Number(query.page) || 1), pages);
    const sliced = rows.slice((page - 1) * pageSize, page * pageSize);

    const items = await Promise.all(
      sliced.map(async ({ e, avail }) => {
        const resolved = await this.resolveEquipmentPhotos(e);
        return this.toPublicEquipment(resolved, avail);
      }),
    );

    return {
      items,
      total,
      page,
      pageSize,
      pages,
      categoryCounts,
    };
  }

  async getPublicEquipmentDetail(campusId, equipmentId, query = {}) {
    const targetCampus = campusId || this.config.defaultCampusId;
    const [ref, eq, allEquipment, units, loans] = await Promise.all([
      this.repo.getReferenceData(targetCampus),
      this.repo.getEquipment(targetCampus, equipmentId),
      this.repo.listEquipment(targetCampus),
      this.repo.listUnitsByCampus(targetCampus),
      this.repo.listLoansByCampus(targetCampus),
    ]);
    if (!eq || eq.archived) {
      throw new DomainError('NOT_FOUND', 'That equipment could not be found.', 404);
    }

    const today = todayISO();
    const snapshot = { equipment: allEquipment, units, loans, categories: ref.categories };
    const availToday = modelAvailability(snapshot, eq.id, today, today, { today });
    const start = query.start || undefined;
    const end = query.end || start || undefined;
    const avail = start ? modelAvailability(snapshot, eq.id, start, end, { today }) : availToday;

    const eqUnits = units.filter((u) => u.equipmentId === eq.id && u.status !== UNIT_STATUS.RETIRED);
    const conditions = eqUnits.reduce((acc, u) => ({ ...acc, [u.condition]: (acc[u.condition] ?? 0) + 1 }), {});
    const dominantCondition = Object.keys(conditions).length
      ? Object.entries(conditions).sort((a, b) => b[1] - a[1])[0][0]
      : eq.condition;

    const resolved = await this.resolveEquipmentPhotos(eq);
    const relatedRaw = allEquipment
      .filter((e) => e.category === eq.category && e.id !== eq.id && !e.archived)
      .sort((a, b) => b.popularity - a.popularity)
      .slice(0, 4);
    const related = await Promise.all(
      relatedRaw.map(async (r) => {
        const rRes = await this.resolveEquipmentPhotos(r);
        return this.toPublicEquipment(rRes, modelAvailability(snapshot, r.id, start, end, { today }));
      }),
    );

    const similarRaw =
      start && end && avail.free === 0
        ? allEquipment
            .filter((e) => e.id !== eq.id && e.category === eq.category && !e.archived)
            .map((e) => ({ e, a: modelAvailability(snapshot, e.id, start, end, { today }) }))
            .filter((x) => x.a.free > 0)
            .sort((a, b) => b.e.popularity - a.e.popularity)
            .slice(0, 3)
        : [];
    const similar = await Promise.all(
      similarRaw.map(async ({ e, a }) => this.toPublicEquipment(await this.resolveEquipmentPhotos(e), a)),
    );

    const settings = { ...DEFAULT_SETTINGS, ...(ref.settings ?? {}) };
    let nextAvailable = null;
    if (start && end && avail.free === 0) {
      nextAvailable = nextAvailableRange(snapshot, eq.id, loanDays(start, end), start, settings, today);
    }

    return {
      equipment: this.toPublicEquipment(resolved, avail, dominantCondition),
      availToday: {
        total: availToday.total,
        serviceable: availToday.serviceable,
        free: availToday.free,
        maintenance: availToday.maintenance,
      },
      related,
      similar,
      nextAvailable,
    };
  }

  async getDailyAvailability(campusId, equipmentId, query = {}) {
    const targetCampus = campusId || this.config.defaultCampusId;
    const [ref, eq, allEquipment, units, loans] = await Promise.all([
      this.repo.getReferenceData(targetCampus),
      this.repo.getEquipment(targetCampus, equipmentId),
      this.repo.listEquipment(targetCampus),
      this.repo.listUnitsByCampus(targetCampus),
      this.repo.listLoansByCampus(targetCampus),
    ]);
    if (!eq || eq.archived) {
      throw new DomainError('NOT_FOUND', 'That equipment could not be found.', 404);
    }

    const today = todayISO();
    const settings = { ...DEFAULT_SETTINGS, ...(ref.settings ?? {}) };
    const from = query.from || today;
    const days = Math.min(90, Math.max(1, Number(query.days) || settings.bookingWindowDays || 60));
    const snapshot = { equipment: allEquipment, units, loans };
    const availability = dailyAvailability(snapshot, eq.id, from, days, { today });
    const summary = modelAvailability(snapshot, eq.id, today, today, { today });

    let nextAvailable = null;
    if (query.length) {
      nextAvailable = nextAvailableRange(
        snapshot,
        eq.id,
        Number(query.length),
        query.from || today,
        settings,
        today,
      );
    }

    return {
      equipmentId: eq.id,
      from,
      days,
      serviceable: summary.serviceable,
      total: summary.total,
      availability,
      nextAvailable,
    };
  }

  /* ---------------------------------------------------------------- Staff Inventory */

  async getStaffInventory(actor) {
    assertStaff(actor);
    const [equipment, units, loans] = await Promise.all([
      this.repo.listEquipment(actor.campusId),
      this.repo.listUnitsByCampus(actor.campusId),
      this.repo.listLoansByCampus(actor.campusId),
    ]);
    const today = todayISO();
    const models = await Promise.all(
      equipment.map(async (e) => {
        const resolved = await this.resolveEquipmentPhotos(e);
        const eqUnits = units.filter((u) => u.equipmentId === e.id);
        const live = eqUnits.map((u) => ({ unit: u, live: unitLiveStatus(loans, u, today) }));
        const count = (s) => live.filter((x) => x.live.status === s).length;
        return {
          ...resolved,
          counts: {
            total: eqUnits.filter((u) => u.status !== UNIT_STATUS.RETIRED).length,
            available: count('available'),
            onLoan: count('on_loan'),
            reserved: count('reserved'),
            maintenance: count('maintenance'),
            pending: loans.filter((l) => l.equipmentId === e.id && l.status === 'pending').length,
          },
          units: live.map(({ unit, live: l }) => ({
            ...unit,
            liveStatus: l.status,
            currentLoanId: l.loan?.id ?? l.next?.id ?? null,
          })),
        };
      }),
    );
    return { items: models };
  }

  async getStaffEquipmentDetail(actor, equipmentId) {
    assertStaff(actor);
    const [eq, units, loans] = await Promise.all([
      this.repo.getEquipment(actor.campusId, equipmentId),
      this.repo.listUnitsForEquipment(actor.campusId, equipmentId),
      this.repo.listLoansByCampus(actor.campusId),
    ]);
    if (!eq) throw new DomainError('NOT_FOUND', 'Equipment not found.', 404);
    const today = todayISO();
    const resolved = await this.resolveEquipmentPhotos(eq);
    const enrichedUnits = units.map((u) => {
      const live = unitLiveStatus(loans, u, today);
      const holding = loans
        .filter((l) => l.unitId === u.id && ['approved', 'ready', 'on_loan'].includes(l.status))
        .sort((a, b) => a.start.localeCompare(b.start));
      return {
        ...u,
        liveStatus: live.status,
        booking: live.loan ?? live.next ?? holding[0] ?? null,
      };
    });
    return { equipment: resolved, units: enrichedUnits };
  }

  async createEquipment(actor, rawBody) {
    assertStaff(actor);
    const input = validateEquipmentInput(rawBody, { isCreate: true });
    const [ref, existing] = await Promise.all([
      this.repo.getReferenceData(actor.campusId),
      this.repo.listEquipment(actor.campusId),
    ]);

    let id = slugify(input.id || input.name);
    if (!id) throw new DomainError('INVALID', 'Give the equipment a name.');
    if (existing.some((e) => e.id === id)) {
      id = `${id}-${crypto.randomBytes(2).toString('hex')}`;
    }

    const photoKeys = input.photoKeys ?? [];
    for (const key of photoKeys) {
      await this.storage.verifyUploadedKey(key, actor.campusId);
    }

    const cat = ref.categories.find((c) => c.id === input.category);
    if (!cat) throw new DomainError('VALIDATION_ERROR', 'Choose a valid category.');
    if (!ref.locations.some((l) => l.id === input.location)) {
      throw new DomainError('VALIDATION_ERROR', 'Choose a valid collection point in your campus.');
    }

    const createdAt = now().toISOString();
    const eq = {
      id,
      campusId: actor.campusId,
      name: input.name,
      brand: input.brand,
      category: input.category,
      art: cat.art,
      photoKeys,
      photos: [],
      location: input.location,
      maxLoanDays: input.maxLoanDays,
      tagPrefix: input.tagPrefix,
      popularity: 40,
      summary: input.summary,
      description: input.description ?? '',
      specs: input.specs ?? {},
      accessories: input.accessories ?? [],
      requirements: input.requirements ?? [],
      projects: [],
      condition: 'excellent',
      createdAt,
      archived: false,
    };

    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Equipment created',
      equipmentId: id,
      to: 'active',
      note: eq.name,
    });
    await this.repo.createEquipment(eq, auditEntry, []);
    return { equipment: await this.resolveEquipmentPhotos(eq) };
  }

  async updateEquipment(actor, equipmentId, rawBody) {
    assertStaff(actor);
    const existing = await this.repo.getEquipment(actor.campusId, equipmentId);
    if (!existing) throw new DomainError('NOT_FOUND', 'Equipment not found.', 404);
    const patch = validateEquipmentInput(rawBody, { isCreate: false });

    if (patch.photoKeys) {
      for (const key of patch.photoKeys) {
        await this.storage.verifyUploadedKey(key, actor.campusId);
      }
    }

    const updated = {
      ...existing,
      ...patch,
      updatedAt: now().toISOString(),
    };
    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Equipment updated',
      equipmentId,
      note: Object.keys(patch).join(', '),
    });
    await this.repo.updateEquipment(updated, auditEntry);
    return { equipment: await this.resolveEquipmentPhotos(updated) };
  }

  async archiveEquipment(actor, equipmentId) {
    assertStaff(actor);
    const [eq, units, loans] = await Promise.all([
      this.repo.getEquipment(actor.campusId, equipmentId),
      this.repo.listUnitsForEquipment(actor.campusId, equipmentId),
      this.repo.listLoansByCampus(actor.campusId),
    ]);
    if (!eq) throw new DomainError('NOT_FOUND', 'Equipment not found.', 404);
    const today = todayISO();
    const held = units.flatMap((u) => activeHolds(loans, u.id, today));
    if (held.length) {
      throw new DomainError('IN_USE', `${eq.name} has ${held.length} active or upcoming loan${held.length > 1 ? 's' : ''}. Close them before archiving.`);
    }
    const pending = loans.filter((l) => l.equipmentId === equipmentId && l.status === 'pending');
    if (pending.length) {
      throw new DomainError('IN_USE', `${eq.name} has ${pending.length} pending request${pending.length > 1 ? 's' : ''}. Approve or reject them first.`);
    }
    const unitsToRetire = units.map((u) => ({ ...u, status: UNIT_STATUS.RETIRED }));
    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Equipment archived',
      equipmentId,
      from: 'active',
      to: 'archived',
    });
    await this.repo.archiveEquipment(actor.campusId, equipmentId, true, unitsToRetire, auditEntry);
    return { archived: true };
  }

  async restoreEquipment(actor, equipmentId) {
    assertStaff(actor);
    const [eq, units] = await Promise.all([
      this.repo.getEquipment(actor.campusId, equipmentId),
      this.repo.listUnitsForEquipment(actor.campusId, equipmentId),
    ]);
    if (!eq) throw new DomainError('NOT_FOUND', 'Equipment not found.', 404);
    const unitsToRestore = units
      .filter((u) => u.status === UNIT_STATUS.RETIRED)
      .map((u) => ({ ...u, status: UNIT_STATUS.AVAILABLE }));
    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Equipment restored',
      equipmentId,
      from: 'archived',
      to: 'active',
    });
    await this.repo.archiveEquipment(actor.campusId, equipmentId, false, unitsToRestore, auditEntry);
    return { archived: false };
  }

  async addUnit(actor, equipmentId, rawBody) {
    assertStaff(actor);
    const [eq, allCampusUnits] = await Promise.all([
      this.repo.getEquipment(actor.campusId, equipmentId),
      this.repo.listUnitsByCampus(actor.campusId),
    ]);
    if (!eq) throw new DomainError('NOT_FOUND', 'Equipment not found.', 404);
    const input = validateUnitCreateInput(rawBody);
    const assetTag = input.assetTag || nextAssetTag(allCampusUnits, eq.tagPrefix);
    const unit = {
      id: `unit_${crypto.randomUUID().slice(0, 8)}`,
      campusId: actor.campusId,
      equipmentId,
      assetTag,
      serial: input.serial || '',
      status: UNIT_STATUS.AVAILABLE,
      condition: input.condition,
      location: input.location || eq.location,
      acquired: todayISO(),
      inspections: [
        {
          at: now().toISOString(),
          by: actor.name,
          stage: 'intake',
          condition: input.condition,
          notes: 'Added to inventory',
        },
      ],
    };
    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Unit added',
      equipmentId,
      unitId: unit.id,
      to: 'available',
      note: assetTag,
    });
    await this.repo.createUnit(unit, auditEntry);
    return { unit };
  }

  async updateUnit(actor, unitId, rawBody) {
    assertStaff(actor);
    const unit = await this.repo.getUnitById(actor.campusId, unitId);
    if (!unit) throw new DomainError('NOT_FOUND', 'Unit not found.', 404);
    const patch = validateUnitPatchInput(rawBody);
    const prevSerial = unit.serial;
    const prevCondition = unit.condition;
    const updated = { ...unit };
    if (patch.serial !== undefined) updated.serial = patch.serial;
    if (patch.condition !== undefined) updated.condition = patch.condition;
    if (patch.location !== undefined) updated.location = patch.location;
    if (patch.condition && patch.condition !== prevCondition) {
      updated.inspections = [
        {
          at: now().toISOString(),
          by: actor.name,
          stage: 'inspection',
          condition: patch.condition,
          notes: patch.notes || 'Condition updated',
        },
        ...(unit.inspections ?? []),
      ];
    }
    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Unit updated',
      equipmentId: unit.equipmentId,
      unitId,
      from: prevCondition,
      to: updated.condition,
      note: unit.assetTag,
    });
    await this.repo.updateUnit(updated, prevSerial, auditEntry);
    return { unit: updated };
  }

  async setMaintenance(actor, unitId, rawBody) {
    assertStaff(actor);
    const [unit, loans] = await Promise.all([
      this.repo.getUnitById(actor.campusId, unitId),
      this.repo.listLoansByCampus(actor.campusId),
    ]);
    if (!unit) throw new DomainError('NOT_FOUND', 'Unit not found.', 404);
    const on = Boolean(rawBody?.on);
    const reason = typeof rawBody?.reason === 'string' ? rawBody.reason.trim() : '';
    const today = todayISO();

    if (on) {
      if (unit.status === UNIT_STATUS.MAINTENANCE) return { unit };
      const holds = activeHolds(loans, unitId, today);
      if (holds.some((l) => l.status === 'on_loan')) {
        throw new DomainError('IN_USE', `${unit.assetTag} is out on loan. Record the issue when it is returned.`);
      }
      if (holds.length) {
        throw new DomainError('IN_USE', `${unit.assetTag} is allocated to ${holds.map((h) => h.id).join(', ')}. Reallocate or cancel first.`);
      }
      if (!reason) throw new DomainError('REASON', 'Add a short maintenance reason.');
      const updated = {
        ...unit,
        status: UNIT_STATUS.MAINTENANCE,
        maintenance: { since: today, reason },
      };
      const auditEntry = makeAudit({
        actor,
        campusId: actor.campusId,
        action: 'Sent to maintenance',
        equipmentId: unit.equipmentId,
        unitId,
        from: 'available',
        to: 'maintenance',
        note: reason,
      });
      await this.repo.updateUnit(updated, unit.serial, auditEntry);
      return { unit: updated };
    }

    if (unit.status !== UNIT_STATUS.MAINTENANCE) return { unit };
    const nextCondition = unit.condition === 'damaged' ? 'good' : unit.condition;
    const updated = {
      ...unit,
      status: UNIT_STATUS.AVAILABLE,
      condition: nextCondition,
      maintenance: null,
      inspections: [
        {
          at: now().toISOString(),
          by: actor.name,
          stage: 'maintenance',
          condition: nextCondition,
          notes: reason || 'Serviced and cleared',
        },
        ...(unit.inspections ?? []),
      ],
    };
    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Returned to service',
      equipmentId: unit.equipmentId,
      unitId,
      from: 'maintenance',
      to: 'available',
      note: reason,
    });
    await this.repo.updateUnit(updated, unit.serial, auditEntry);
    return { unit: updated };
  }

  async archiveUnit(actor, unitId) {
    assertStaff(actor);
    const [unit, loans] = await Promise.all([
      this.repo.getUnitById(actor.campusId, unitId),
      this.repo.listLoansByCampus(actor.campusId),
    ]);
    if (!unit) throw new DomainError('NOT_FOUND', 'Unit not found.', 404);
    const holds = activeHolds(loans, unitId, todayISO());
    if (holds.length) {
      throw new DomainError('IN_USE', `${unit.assetTag} has an active or upcoming loan (${holds[0].id}).`);
    }
    const from = unit.status;
    const updated = { ...unit, status: UNIT_STATUS.RETIRED };
    const auditEntry = makeAudit({
      actor,
      campusId: actor.campusId,
      action: 'Unit archived',
      equipmentId: unit.equipmentId,
      unitId,
      from,
      to: 'retired',
      note: unit.assetTag,
    });
    await this.repo.updateUnit(updated, unit.serial, auditEntry);
    return { archived: true };
  }
}
