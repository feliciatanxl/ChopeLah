/**
 * Settings, staff dashboard stats, audit log, and staff user directory service.
 */
import crypto from 'node:crypto';
import { DEFAULT_SETTINGS, DomainError } from '../domain/constants.js';
import { now, todayISO } from '../domain/dates.js';
import {
  attentionItems,
  inventorySummary,
  loanSummary,
  returnPunctuality,
  topCategories,
  topEquipment,
  upcomingSchedule,
  utilisationByCategory,
  weeklyTrend,
} from '../domain/stats.js';

function assertStaff(actor) {
  if (!actor || actor.role !== 'staff') {
    throw new DomainError('FORBIDDEN', 'Only staff can access this resource.', 403);
  }
}

export class SettingsService {
  constructor(repo) {
    this.repo = repo;
  }

  async getStaffAudit(actor) {
    assertStaff(actor);
    const items = await this.repo.listAudit(actor.campusId, 500);
    return { items };
  }

  async getStaffUsers(actor) {
    assertStaff(actor);
    const users = await this.repo.listUsers(actor.campusId);
    return { items: users };
  }

  async getStaffDashboard(actor) {
    assertStaff(actor);
    const [ref, equipment, units, loans, users, audit] = await Promise.all([
      this.repo.getReferenceData(actor.campusId),
      this.repo.listEquipment(actor.campusId),
      this.repo.listUnitsByCampus(actor.campusId),
      this.repo.listLoansByCampus(actor.campusId),
      this.repo.listUsers(actor.campusId),
      this.repo.listAudit(actor.campusId, 50),
    ]);
    const today = todayISO();
    const snapshot = { equipment, units, loans, categories: ref.categories };
    return {
      today,
      inventory: inventorySummary(snapshot, today),
      loans: loanSummary(snapshot, today),
      trend: weeklyTrend(snapshot, 10, today),
      utilisation: utilisationByCategory(snapshot, 30, today).sort((a, b) => b.utilisation - a.utilisation),
      topCategories: topCategories(snapshot, 60, today),
      topEquipment: topEquipment(snapshot, 60, 8, today),
      punctuality: returnPunctuality(snapshot),
      schedule: upcomingSchedule(snapshot, 2, today),
      attention: attentionItems(snapshot, today),
      activity: audit.slice(0, 8),
      users,
    };
  }

  async updateSettings(actor, patch) {
    assertStaff(actor);
    const current = { ...DEFAULT_SETTINGS, ...(await this.repo.getSettings(actor.campusId)) };
    const next = { ...current };
    const intBounds = {
      minLeadDays: [0, 7],
      bookingWindowDays: [7, 120],
      maxOpenLoans: [1, 20],
      maxExtensionDays: [0, 30],
      reminderDaysBeforeDue: [0, 5],
    };
    for (const [k, [min, max]] of Object.entries(intBounds)) {
      if (patch?.[k] !== undefined) {
        const v = Number(patch[k]);
        if (!Number.isInteger(v) || v < min || v > max) {
          throw new DomainError('VALIDATION_ERROR', `${k} must be a whole number between ${min} and ${max}.`);
        }
        next[k] = v;
      }
    }
    if (patch?.weekdaysOnly !== undefined) {
      next.weekdaysOnly = Boolean(patch.weekdaysOnly);
    }
    const auditEntry = {
      id: `aud_${crypto.randomUUID().slice(0, 12)}`,
      campusId: actor.campusId,
      at: now().toISOString(),
      userId: actor.id,
      userName: actor.name,
      role: 'staff',
      action: 'Settings updated',
      equipmentId: null,
      unitId: null,
      loanId: null,
      from: null,
      to: null,
      note: Object.entries(patch ?? {})
        .map(([k, v]) => `${k}: ${v}`)
        .join(', '),
    };
    await this.repo.updateSettings(actor.campusId, next, auditEntry);
    return { settings: next };
  }
}
