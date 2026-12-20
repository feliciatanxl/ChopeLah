/**
 * Date helpers. ChopeLah works with two kinds of time values:
 *  - Calendar dates as ISO strings "YYYY-MM-DD" (collection / return days). These are
 *    timezone-free by design and always interpreted in Asia/Singapore.
 *  - Timestamps as ISO date-time strings (when something happened).
 *
 * Display format follows the brief: DD MMM YYYY (e.g. "05 Jun 2026").
 */
export const TZ = 'Asia/Singapore';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const isoFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const timeFormatter = new Intl.DateTimeFormat('en-SG', {
  timeZone: TZ,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

const hourFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false });

/** Optional override so tests (and demos) can pin "today". */
let fixedNow = null;
export function setNow(date) {
  fixedNow = date ? new Date(date) : null;
}
export function now() {
  return fixedNow ? new Date(fixedNow) : new Date();
}

/** Calendar date in Singapore for a timestamp (defaults to now). */
export function toSGDate(ts = now()) {
  return isoFormatter.format(new Date(ts));
}
export function todayISO() {
  return toSGDate(now());
}

/** "YYYY-MM-DD" -> local Date at midnight (for calendar widgets). */
export function isoToDate(iso) {
  if (!iso) return undefined;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}
/** local Date -> "YYYY-MM-DD" */
export function dateToISO(date) {
  if (!date) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isoToUTC(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}
export function addDays(iso, n) {
  const t = new Date(isoToUTC(iso) + n * 86400000);
  return t.toISOString().slice(0, 10);
}
/** Whole days from a to b (b - a). */
export function diffDays(a, b) {
  return Math.round((isoToUTC(b) - isoToUTC(a)) / 86400000);
}
/** Inclusive number of days a loan covers (collect Mon, return Wed = 3 days). */
export function loanDays(start, end) {
  return diffDays(start, end) + 1;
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
/** Next weekday on or after iso. */
export function nextWeekday(iso) {
  let d = iso;
  while (isWeekend(d)) d = addDays(d, 1);
  return d;
}
export function maxISO(a, b) {
  return a > b ? a : b;
}
export function minISO(a, b) {
  return a < b ? a : b;
}

/** 05 Jun 2026 */
export function formatDate(iso) {
  if (!iso) return '—';
  const s = iso.length > 10 ? toSGDate(iso) : iso;
  const [y, m, d] = s.split('-');
  return `${d} ${MONTHS[Number(m) - 1]} ${y}`;
}
/** 05 Jun */
export function formatShortDate(iso) {
  if (!iso) return '—';
  const s = iso.length > 10 ? toSGDate(iso) : iso;
  const [, m, d] = s.split('-');
  return `${d} ${MONTHS[Number(m) - 1]}`;
}
/** Fri, 05 Jun */
export function formatDayDate(iso) {
  if (!iso) return '—';
  return `${DAYS[weekday(iso)]}, ${formatShortDate(iso)}`;
}
export function formatRange(start, end) {
  if (!start) return '—';
  if (!end || start === end) return formatDate(start);
  const [ys] = start.split('-');
  const [ye] = end.split('-');
  if (ys !== ye) return `${formatDate(start)} – ${formatDate(end)}`;
  // Same month: "22–24 Dec 2026"; same year: "28 Dec – 02 Jan" style keeps both months.
  if (start.slice(5, 7) === end.slice(5, 7)) return `${start.slice(8)}–${formatDate(end)}`;
  return `${formatShortDate(start)} – ${formatDate(end)}`;
}
export function formatTime(ts) {
  return timeFormatter.format(new Date(ts)).replace(/\s?(am|pm)/i, (m) => ` ${m.trim().toLowerCase()}`);
}
/** 05 Jun 2026, 2:30 pm */
export function formatDateTime(ts) {
  if (!ts) return '—';
  return `${formatDate(toSGDate(ts))}, ${formatTime(ts)}`;
}
export function monthLabel(iso) {
  const [y, m] = iso.split('-');
  return `${MONTHS[Number(m) - 1]} ${y}`;
}

export function relativeTime(ts, ref = now()) {
  const diff = (new Date(ref) - new Date(ts)) / 1000;
  if (diff < 45) return 'just now';
  if (diff < 3600) return `${Math.round(diff / 60)} min ago`;
  if (diff < 86400) {
    const h = Math.round(diff / 3600);
    return `${h} hr${h > 1 ? 's' : ''} ago`;
  }
  const days = diffDays(toSGDate(ts), toSGDate(ref));
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return formatDate(toSGDate(ts));
}

/** Human description of a due date relative to today: "Due today", "Due in 3 days", "2 days overdue". */
export function dueLabel(endISO, today = todayISO()) {
  const d = diffDays(today, endISO);
  if (d < 0) return `${Math.abs(d)} day${d === -1 ? '' : 's'} overdue`;
  if (d === 0) return 'Due today';
  if (d === 1) return 'Due tomorrow';
  return `Due in ${d} days`;
}
export function startsLabel(startISO, today = todayISO()) {
  const d = diffDays(today, startISO);
  if (d < 0) return `Was due ${formatShortDate(startISO)}`;
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  return `In ${d} days`;
}

export function greeting(ts = now()) {
  const h = Number(hourFormatter.format(new Date(ts)));
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/** ISO timestamp for N days (+ optional hours) before now — used by seed data. */
export function tsDaysAgo(days, hours = 0, ref = now()) {
  return new Date(new Date(ref).getTime() - days * 86400000 - hours * 3600000).toISOString();
}
