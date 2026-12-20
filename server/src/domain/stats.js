/**
 * Derived statistics for staff dashboard and analytics (mirrors client/src/domain/stats.js).
 */
import { addDays, diffDays, formatShortDate, toSGDate, todayISO } from './dates.js';
import { effectiveStatus, freeUnits, unitLiveStatus } from './availability.js';

export function inventorySummary(snapshot, today = todayISO()) {
  const units = snapshot.units.filter((u) => u.status !== 'retired');
  const live = units.map((u) => unitLiveStatus(snapshot.loans, u, today).status);
  const count = (s) => live.filter((x) => x === s).length;
  return {
    total: units.length,
    available: count('available'),
    onLoan: count('on_loan'),
    reserved: count('reserved'),
    maintenance: count('maintenance'),
    models: snapshot.equipment.filter((e) => !e.archived).length,
  };
}

export function loanSummary(snapshot, today = todayISO()) {
  const eff = snapshot.loans.map((l) => effectiveStatus(l, today));
  const pending = eff.filter((s) => s === 'pending').length;
  const extensions = snapshot.loans.filter((l) => l.status === 'on_loan' && l.extension?.status === 'pending').length;
  return {
    pending,
    extensions,
    queue: pending + extensions,
    active: eff.filter((s) => s === 'on_loan' || s === 'overdue').length,
    overdue: eff.filter((s) => s === 'overdue').length,
    toCollect: snapshot.loans.filter((l) => ['approved', 'ready'].includes(l.status) && l.start <= addDays(today, 1)).length,
    dueToday: snapshot.loans.filter((l) => l.status === 'on_loan' && l.end === today).length,
  };
}

export function weeklyTrend(snapshot, weeks = 10, today = todayISO()) {
  const buckets = [];
  for (let i = weeks - 1; i >= 0; i -= 1) {
    const end = addDays(today, -i * 7);
    const start = addDays(end, -6);
    buckets.push({ start, end, label: formatShortDate(start), requests: 0, loans: 0 });
  }
  snapshot.loans.forEach((l) => {
    const created = toSGDate(l.createdAt);
    const b = buckets.find((x) => created >= x.start && created <= x.end);
    if (b) b.requests += 1;
    const collected = l.collection?.at ? toSGDate(l.collection.at) : null;
    const c = collected && buckets.find((x) => collected >= x.start && collected <= x.end);
    if (c) c.loans += 1;
  });
  return buckets;
}

export function utilisationByCategory(snapshot, days = 30, today = todayISO()) {
  const from = addDays(today, -days + 1);
  return snapshot.categories.map((c) => {
    const units = snapshot.units.filter((u) => u.status !== 'retired' && snapshot.equipment.find((e) => e.id === u.equipmentId)?.category === c.id);
    const capacity = units.length * days;
    let used = 0;
    snapshot.loans.forEach((l) => {
      if (!l.collection || !units.some((u) => u.id === l.unitId)) return;
      const s = toSGDate(l.collection.at);
      const e = l.return ? toSGDate(l.return.at) : today;
      const a = s > from ? s : from;
      const b = e < today ? e : today;
      if (b >= a) used += diffDays(a, b) + 1;
    });
    return { id: c.id, name: c.short, units: units.length, utilisation: capacity ? Math.round((used / capacity) * 100) : 0 };
  });
}

export function topCategories(snapshot, days = 60, today = todayISO()) {
  const from = addDays(today, -days);
  const counts = Object.fromEntries(snapshot.categories.map((c) => [c.id, 0]));
  snapshot.loans.forEach((l) => {
    if (['rejected', 'cancelled', 'pending'].includes(l.status)) return;
    if (l.start < from) return;
    const cat = snapshot.equipment.find((e) => e.id === l.equipmentId)?.category;
    if (cat) counts[cat] += 1;
  });
  return snapshot.categories.map((c) => ({ id: c.id, name: c.short, loans: counts[c.id] })).sort((a, b) => b.loans - a.loans);
}

export function topEquipment(snapshot, days = 60, limit = 6, today = todayISO()) {
  const from = addDays(today, -days);
  const counts = {};
  snapshot.loans.forEach((l) => {
    if (['rejected', 'cancelled', 'pending'].includes(l.status) || l.start < from) return;
    counts[l.equipmentId] = (counts[l.equipmentId] ?? 0) + 1;
  });
  return Object.entries(counts)
    .map(([id, n]) => ({ equipment: snapshot.equipment.find((e) => e.id === id), loans: n }))
    .filter((x) => x.equipment)
    .sort((a, b) => b.loans - a.loans)
    .slice(0, limit);
}

export function returnPunctuality(snapshot) {
  const returned = snapshot.loans.filter((l) => l.status === 'returned' && l.return);
  const late = returned.filter((l) => l.return.lateDays > 0).length;
  return { returned: returned.length, late, onTimeRate: returned.length ? Math.round(((returned.length - late) / returned.length) * 100) : 100 };
}

export function upcomingSchedule(snapshot, days = 3, today = todayISO()) {
  const until = addDays(today, days);
  const collections = snapshot.loans
    .filter((l) => ['approved', 'ready'].includes(l.status) && l.start <= until)
    .sort((a, b) => a.start.localeCompare(b.start));
  const returns = snapshot.loans
    .filter((l) => l.status === 'on_loan' && l.end <= until)
    .sort((a, b) => a.end.localeCompare(b.end));
  return { collections, returns };
}

export function attentionItems(snapshot, today = todayISO()) {
  const items = [];
  snapshot.loans.forEach((l) => {
    const st = effectiveStatus(l, today);
    if (st === 'overdue') items.push({ kind: 'overdue', severity: 3, loan: l, days: diffDays(l.end, today) });
    if (l.status === 'pending' && freeUnits(snapshot, l.equipmentId, l.start, l.end, { today }).length === 0) {
      items.push({ kind: 'conflict', severity: 2, loan: l });
    }
    if (l.status === 'pending' && diffDays(today, l.start) <= 1) items.push({ kind: 'urgent', severity: 2, loan: l });
    if (l.extension?.status === 'pending' && l.status === 'on_loan') items.push({ kind: 'extension', severity: 1, loan: l });
  });
  snapshot.units
    .filter((u) => u.status === 'maintenance')
    .forEach((u) => items.push({ kind: 'maintenance', severity: diffDays(u.maintenance?.since ?? today, today) > 7 ? 2 : 0, unit: u }));
  return items.sort((a, b) => b.severity - a.severity);
}
