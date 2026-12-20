/** Derived figures for the staff dashboard and analytics. Everything is computed from the shared db. */
import { addDays, diffDays, formatShortDate, toSGDate, todayISO } from '@/lib/dates';
import { effectiveStatus, freeUnits, unitLiveStatus } from './availability';

export function inventorySummary(db, today = todayISO()) {
  const units = db.units.filter((u) => u.status !== 'retired');
  const live = units.map((u) => unitLiveStatus(db, u, today).status);
  const count = (s) => live.filter((x) => x === s).length;
  return {
    total: units.length,
    available: count('available'),
    onLoan: count('on_loan'),
    reserved: count('reserved'),
    maintenance: count('maintenance'),
    models: db.equipment.filter((e) => !e.archived).length,
  };
}

export function loanSummary(db, today = todayISO()) {
  const eff = db.loans.map((l) => effectiveStatus(l, today));
  const pending = eff.filter((s) => s === 'pending').length;
  const extensions = db.loans.filter((l) => l.status === 'on_loan' && l.extension?.status === 'pending').length;
  return {
    pending,
    extensions,
    queue: pending + extensions,
    active: eff.filter((s) => s === 'on_loan' || s === 'overdue').length,
    overdue: eff.filter((s) => s === 'overdue').length,
    toCollect: db.loans.filter((l) => ['approved', 'ready'].includes(l.status) && l.start <= addDays(today, 1)).length,
    dueToday: db.loans.filter((l) => l.status === 'on_loan' && l.end === today).length,
  };
}

/** Requests created and loans collected per week, last `weeks` weeks. */
export function weeklyTrend(db, weeks = 10, today = todayISO()) {
  const buckets = [];
  for (let i = weeks - 1; i >= 0; i -= 1) {
    const end = addDays(today, -i * 7);
    const start = addDays(end, -6);
    buckets.push({ start, end, label: formatShortDate(start), requests: 0, loans: 0 });
  }
  db.loans.forEach((l) => {
    const created = toSGDate(l.createdAt);
    const b = buckets.find((x) => created >= x.start && created <= x.end);
    if (b) b.requests += 1;
    const collected = l.collection?.at ? toSGDate(l.collection.at) : null;
    const c = collected && buckets.find((x) => collected >= x.start && collected <= x.end);
    if (c) c.loans += 1;
  });
  return buckets;
}

/** Share of unit-days spent on loan over the last `days` days, by category. */
export function utilisationByCategory(db, days = 30, today = todayISO()) {
  const from = addDays(today, -days + 1);
  return db.categories.map((c) => {
    const units = db.units.filter((u) => u.status !== 'retired' && db.equipment.find((e) => e.id === u.equipmentId)?.category === c.id);
    const capacity = units.length * days;
    let used = 0;
    db.loans.forEach((l) => {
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

export function topCategories(db, days = 60, today = todayISO()) {
  const from = addDays(today, -days);
  const counts = Object.fromEntries(db.categories.map((c) => [c.id, 0]));
  db.loans.forEach((l) => {
    if (['rejected', 'cancelled', 'pending'].includes(l.status)) return;
    if (l.start < from) return;
    const cat = db.equipment.find((e) => e.id === l.equipmentId)?.category;
    if (cat) counts[cat] += 1;
  });
  return db.categories.map((c) => ({ id: c.id, name: c.short, loans: counts[c.id] })).sort((a, b) => b.loans - a.loans);
}

export function topEquipment(db, days = 60, limit = 6, today = todayISO()) {
  const from = addDays(today, -days);
  const counts = {};
  db.loans.forEach((l) => {
    if (['rejected', 'cancelled', 'pending'].includes(l.status) || l.start < from) return;
    counts[l.equipmentId] = (counts[l.equipmentId] ?? 0) + 1;
  });
  return Object.entries(counts)
    .map(([id, n]) => ({ equipment: db.equipment.find((e) => e.id === id), loans: n }))
    .filter((x) => x.equipment)
    .sort((a, b) => b.loans - a.loans)
    .slice(0, limit);
}

export function returnPunctuality(db) {
  const returned = db.loans.filter((l) => l.status === 'returned' && l.return);
  const late = returned.filter((l) => l.return.lateDays > 0).length;
  return { returned: returned.length, late, onTimeRate: returned.length ? Math.round(((returned.length - late) / returned.length) * 100) : 100 };
}

export function upcomingSchedule(db, days = 3, today = todayISO()) {
  const until = addDays(today, days);
  const collections = db.loans
    .filter((l) => ['approved', 'ready'].includes(l.status) && l.start <= until)
    .sort((a, b) => a.start.localeCompare(b.start));
  const returns = db.loans
    .filter((l) => l.status === 'on_loan' && l.end <= until)
    .sort((a, b) => a.end.localeCompare(b.end));
  return { collections, returns };
}

/** Prioritised to-do list for staff. */
export function attentionItems(db, today = todayISO()) {
  const items = [];
  db.loans.forEach((l) => {
    const st = effectiveStatus(l, today);
    if (st === 'overdue') items.push({ kind: 'overdue', severity: 3, loan: l, days: diffDays(l.end, today) });
    if (l.status === 'pending' && freeUnits(db, l.equipmentId, l.start, l.end, { today }).length === 0) items.push({ kind: 'conflict', severity: 2, loan: l });
    if (l.status === 'pending' && diffDays(today, l.start) <= 1) items.push({ kind: 'urgent', severity: 2, loan: l });
    if (l.extension?.status === 'pending' && l.status === 'on_loan') items.push({ kind: 'extension', severity: 1, loan: l });
  });
  db.units
    .filter((u) => u.status === 'maintenance')
    .forEach((u) => items.push({ kind: 'maintenance', severity: diffDays(u.maintenance?.since ?? today, today) > 7 ? 2 : 0, unit: u }));
  return items.sort((a, b) => b.severity - a.severity);
}
