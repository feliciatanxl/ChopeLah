/** Helpers that append audit entries and notifications to a (cloned) db. */
import { now } from '@/lib/dates';
import { uid } from '@/lib/utils';

export function addAudit(db, { actor, action, equipmentId = null, unitId = null, loanId = null, from = null, to = null, note = '' }) {
  db.audit.unshift({
    id: uid('aud'),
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
  });
}

/**
 * `audience` is a user id, or "staff" for the shared staff inbox.
 * `dedupeKey` prevents the same automated reminder from being sent twice.
 */
export function notify(db, { audience, type, title, body, link = null, loanId = null, equipmentId = null, simulated = false, dedupeKey = null, at = null }) {
  if (dedupeKey && db.notifications.some((n) => n.dedupeKey === dedupeKey)) return false;
  db.notifications.unshift({
    id: uid('ntf'),
    audience,
    type,
    title,
    body,
    link,
    loanId,
    equipmentId,
    simulated,
    dedupeKey,
    read: false,
    at: at ?? now().toISOString(),
  });
  return true;
}
