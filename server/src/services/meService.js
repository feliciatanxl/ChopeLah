/**
 * Personal user state service (/me, favourites, recent, notifications, preferences).
 */
import { DomainError } from '../domain/constants.js';

export class MeService {
  constructor(repo) {
    this.repo = repo;
  }

  async getMe(actor) {
    if (!actor) throw new DomainError('UNAUTHENTICATED', 'Authentication is required.', 401);
    const audienceKey = actor.role === 'staff' ? `staff#${actor.campusId}` : actor.id;
    const [me, notifications] = await Promise.all([
      this.repo.getUserMe(actor.id),
      this.repo.listNotifications(audienceKey),
    ]);
    return {
      user: actor,
      favourites: me.favourites,
      recent: me.recent,
      preferences: me.preferences,
      notifications,
    };
  }

  async toggleFavourite(actor, equipmentId) {
    if (!actor) throw new DomainError('UNAUTHENTICATED', 'Authentication is required.', 401);
    if (actor.role !== 'student') {
      throw new DomainError('FORBIDDEN', 'Favourites are for student accounts.', 403);
    }
    const eq = await this.repo.getEquipment(actor.campusId, equipmentId);
    if (!eq || eq.archived) throw new DomainError('NOT_FOUND', 'Equipment not found.', 404);
    const me = await this.repo.getUserMe(actor.id);
    const on = !me.favourites.includes(equipmentId);
    const next = on ? [equipmentId, ...me.favourites] : me.favourites.filter((x) => x !== equipmentId);
    await this.repo.setFavourites(actor.id, next);
    return { added: on, favourites: next };
  }

  async recordView(actor, equipmentId) {
    if (!actor) throw new DomainError('UNAUTHENTICATED', 'Authentication is required.', 401);
    if (!equipmentId) throw new DomainError('VALIDATION_ERROR', 'Missing equipmentId.');
    const me = await this.repo.getUserMe(actor.id);
    const next = [equipmentId, ...me.recent.filter((x) => x !== equipmentId)].slice(0, 8);
    await this.repo.setRecent(actor.id, next);
    return { recent: next };
  }

  async markNotificationsRead(actor, ids) {
    if (!actor) throw new DomainError('UNAUTHENTICATED', 'Authentication is required.', 401);
    if (!Array.isArray(ids)) throw new DomainError('VALIDATION_ERROR', 'ids must be an array.');
    const audienceKey = actor.role === 'staff' ? `staff#${actor.campusId}` : actor.id;
    await this.repo.markNotificationsRead(audienceKey, ids);
    return { ok: true };
  }

  async updatePreferences(actor, patch) {
    if (!actor) throw new DomainError('UNAUTHENTICATED', 'Authentication is required.', 401);
    const me = await this.repo.getUserMe(actor.id);
    const allowed = ['subscriptions', 'collectionReminders', 'returnReminders', 'email', 'push'];
    const next = { ...me.preferences };
    for (const k of allowed) {
      if (patch?.[k] !== undefined) next[k] = patch[k];
    }
    await this.repo.setPreferences(actor.id, next);
    return { preferences: next };
  }
}
