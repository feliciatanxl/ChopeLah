/**
 * Simulated scheduled reminders. In production an EventBridge Scheduler rule
 * would invoke a Lambda daily (08:00 SGT) that performs the same scan and
 * publishes to SNS / SES. Here we run it whenever the app loads or data changes.
 *
 * Every reminder carries a dedupe key, so running it repeatedly is safe.
 */
import { addDays, formatDate, diffDays, todayISO } from '@/lib/dates';
import { DEFAULT_SETTINGS } from './constants';
import { notify, addAudit } from './events';

export function runAutomations(db, today = todayISO()) {
  const settings = { ...DEFAULT_SETTINGS, ...(db.settings ?? {}) };
  let changed = false;
  const next = structuredClone(db);
  const eqName = (id) => next.equipment.find((e) => e.id === id)?.name ?? 'your item';
  const loc = (id) => next.locations.find((l) => l.id === id)?.name ?? 'the counter';
  const pref = (userId) => next.preferences?.[userId] ?? {};

  next.loans.forEach((loan) => {
    const p = pref(loan.userId);
    // Collection reminder: approved/ready, collection today or tomorrow.
    if (['approved', 'ready'].includes(loan.status) && p.collectionReminders !== false) {
      const d = diffDays(today, loan.start);
      if (d === 0 || d === 1) {
        changed =
          notify(next, {
            audience: loan.userId,
            type: 'collection_reminder',
            title: d === 0 ? `Collect today · ${eqName(loan.equipmentId)}` : `Collect tomorrow · ${eqName(loan.equipmentId)}`,
            body: `Head to ${loc(loan.locationId)} with your collection pass.`,
            link: `/app/loans/${loan.id}`,
            loanId: loan.id,
            equipmentId: loan.equipmentId,
            simulated: true,
            dedupeKey: `collect:${loan.id}:${loan.start}`,
          }) || changed;
      }
    }
    if (loan.status === 'on_loan') {
      const d = diffDays(today, loan.end);
      if (d >= 0 && d <= settings.reminderDaysBeforeDue && p.returnReminders !== false) {
        changed =
          notify(next, {
            audience: loan.userId,
            type: 'return_reminder',
            title: d === 0 ? `Return today · ${eqName(loan.equipmentId)}` : `Return by ${formatDate(loan.end)}`,
            body: `Please bring ${eqName(loan.equipmentId)} back to ${loc(loan.locationId)}${d === 0 ? ' before the counter closes' : ''}.`,
            link: `/app/loans/${loan.id}`,
            loanId: loan.id,
            equipmentId: loan.equipmentId,
            simulated: true,
            dedupeKey: `due:${loan.id}:${loan.end}`,
          }) || changed;
      }
      if (d < 0) {
        const daysLate = Math.abs(d);
        const sent = notify(next, {
          audience: loan.userId,
          type: 'overdue',
          title: `Overdue · ${eqName(loan.equipmentId)}`,
          body: `This was due on ${formatDate(loan.end)} (${daysLate} day${daysLate > 1 ? 's' : ''} ago). Return it as soon as possible so others can borrow it.`,
          link: `/app/loans/${loan.id}`,
          loanId: loan.id,
          equipmentId: loan.equipmentId,
          simulated: true,
          dedupeKey: `overdue:${loan.id}:${today}`,
        });
        if (sent) {
          changed = true;
          notify(next, {
            audience: 'staff',
            type: 'overdue',
            title: `Overdue · ${loan.id}`,
            body: `${next.users.find((u) => u.id === loan.userId)?.name} · ${eqName(loan.equipmentId)} · ${daysLate} day${daysLate > 1 ? 's' : ''} late.`,
            link: `/staff/overdue`,
            loanId: loan.id,
            equipmentId: loan.equipmentId,
            simulated: true,
            dedupeKey: `staff-overdue:${loan.id}:${today}`,
          });
          addAudit(next, { actor: null, action: 'Overdue reminder sent (simulated)', equipmentId: loan.equipmentId, unitId: loan.unitId, loanId: loan.id, from: 'on_loan', to: 'overdue' });
        }
      }
    }
    // Requests that were never approved before their start date expire automatically.
    if (loan.status === 'pending' && loan.start < today) {
      loan.status = 'cancelled';
      loan.history.push({ status: 'cancelled', at: new Date().toISOString(), by: 'ChopeLah automation', note: 'Expired — not approved before the collection date' });
      addAudit(next, { actor: null, action: 'Request expired', equipmentId: loan.equipmentId, loanId: loan.id, from: 'pending', to: 'cancelled' });
      notify(next, { audience: loan.userId, type: 'cancelled', title: `Request expired · ${eqName(loan.equipmentId)}`, body: 'It wasn\u2019t approved before your collection date. Try choping new dates.', link: `/app/requests/${loan.id}`, loanId: loan.id, simulated: true });
      changed = true;
    }
    // Approved but never collected by the end date: release the unit.
    if (['approved', 'ready'].includes(loan.status) && loan.end < today) {
      loan.status = 'cancelled';
      loan.history.push({ status: 'cancelled', at: new Date().toISOString(), by: 'ChopeLah automation', note: 'Not collected — unit released' });
      addAudit(next, { actor: null, action: 'No-show released', equipmentId: loan.equipmentId, unitId: loan.unitId, loanId: loan.id, from: 'ready', to: 'cancelled' });
      changed = true;
    }
  });

  return changed ? next : db;
}

/** Preview of what the scheduler would send in the next `days` days. */
export function upcomingReminders(db, today = todayISO(), days = 7) {
  const out = [];
  const until = addDays(today, days);
  db.loans.forEach((loan) => {
    if (['approved', 'ready'].includes(loan.status) && loan.start >= today && loan.start <= until) {
      out.push({ when: addDays(loan.start, -1) < today ? today : addDays(loan.start, -1), kind: 'Collection reminder', loan });
    }
    if (loan.status === 'on_loan') {
      if (loan.end >= today && loan.end <= until) out.push({ when: addDays(loan.end, -1) < today ? today : addDays(loan.end, -1), kind: 'Return reminder', loan });
      if (loan.end < today) out.push({ when: today, kind: 'Overdue alert (daily)', loan });
    }
  });
  return out.sort((a, b) => a.when.localeCompare(b.when));
}
