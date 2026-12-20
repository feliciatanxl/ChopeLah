/**
 * Timezone-safe Asia/Singapore calendar date helpers for the server.
 * Zero browser dependencies. Supports a deterministic clock override for tests.
 */
export const TZ = 'Asia/Singapore';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const isoFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

let fixedNow = null;
export function setNow(date) {
  fixedNow = date ? new Date(date) : null;
}
export function now() {
  return fixedNow ? new Date(fixedNow) : new Date();
}

export function toSGDate(ts = now()) {
  return isoFormatter.format(new Date(ts));
}
export function todayISO() {
  return toSGDate(now());
}

function isoToUTC(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(iso, n) {
  const t = new Date(isoToUTC(iso) + n * 86400000);
  return t.toISOString().slice(0, 10);
}

export function diffDays(a, b) {
  return Math.round((isoToUTC(b) - isoToUTC(a)) / 86400000);
}

export function loanDays(start, end) {
  return diffDays(start, end) + 1;
}

export function enumerateDates(start, end) {
  const out = [];
  if (!start || !end || end < start) return out;
  const total = loanDays(start, end);
  for (let i = 0; i < total; i += 1) {
    out.push(addDays(start, i));
  }
  return out;
}

export function weekday(iso) {
  return new Date(isoToUTC(iso)).getUTCDay();
}

export function isWeekend(iso) {
  const d = weekday(iso);
  return d === 0 || d === 6;
}

export function isValidISODate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = isoToUTC(v);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}

export function maxISO(a, b) {
  return a > b ? a : b;
}

export function minISO(a, b) {
  return a < b ? a : b;
}

export function formatDate(iso) {
  if (!iso) return '—';
  const s = iso.length > 10 ? toSGDate(iso) : iso;
  const [y, m, d] = s.split('-');
  return `${d} ${MONTHS[Number(m) - 1]} ${y}`;
}

export function formatShortDate(iso) {
  if (!iso) return '—';
  const s = iso.length > 10 ? toSGDate(iso) : iso;
  const [, m, d] = s.split('-');
  return `${d} ${MONTHS[Number(m) - 1]}`;
}

export function formatRange(start, end) {
  if (!start) return '—';
  if (!end || start === end) return formatDate(start);
  const [ys] = start.split('-');
  const [ye] = end.split('-');
  if (ys !== ye) return `${formatDate(start)} – ${formatDate(end)}`;
  if (start.slice(5, 7) === end.slice(5, 7)) return `${start.slice(8)}–${formatDate(end)}`;
  return `${formatShortDate(start)} – ${formatDate(end)}`;
}
