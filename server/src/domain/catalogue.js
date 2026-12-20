/**
 * Catalogue search, filtering, sorting and pagination (mirrors client/src/domain/catalogue.js).
 * Note on scaling: for ~40-200 campus equipment models, scoring in-memory over the campus
 * partition is fast (<1ms) and supports multi-token synonyms without external search infra.
 * At larger multi-thousand-model scale, move text search to OpenSearch or DynamoDB + pre-indexed tokens.
 */
import { modelAvailability } from './availability.js';
import { isValidISODate } from './dates.js';

const SYNONYMS = {
  mic: ['microphone', 'mic', 'audio'],
  microphone: ['mic'],
  vr: ['vr', 'xr', 'quest', 'headset', 'virtual'],
  ar: ['xr', 'mixed reality'],
  laptop: ['laptop', 'macbook', 'thinkpad', 'xps', 'computing'],
  mac: ['macbook', 'apple'],
  camera: ['camera', 'mirrorless', 'gopro', 'pocket', 'cameras'],
  drone: ['drone', 'dji mini'],
  pi: ['raspberry'],
  speaker: ['pa', 'speaker', 'jbl'],
  projector: ['projector', 'epson'],
  tablet: ['tablet', 'ipad', 'wacom'],
  router: ['router', 'cisco'],
  switch: ['switch', 'catalyst'],
  light: ['led', 'light', 'lighting'],
  headphones: ['headphones', 'headphone', 'wh-1000xm5', 'm50x'],
};

export function haystack(eq, categories) {
  const cat = categories.find((c) => c.id === eq.category);
  return [eq.name, eq.brand, cat?.name, cat?.short, eq.summary, ...(eq.accessories ?? []), ...Object.values(eq.specs ?? {})]
    .join(' ')
    .toLowerCase();
}

export function scoreMatch(eq, q, categories) {
  const query = (q ?? '').trim().toLowerCase();
  if (!query) return 1;
  const name = eq.name.toLowerCase();
  const hay = haystack(eq, categories);
  const tokens = query.split(/\s+/).filter(Boolean);
  let score = 0;
  for (const t of tokens) {
    const variants = [t, ...(SYNONYMS[t] ?? [])];
    const hit = variants.some((v) => hay.includes(v));
    if (!hit) return 0;
    if (name.startsWith(t)) score += 6;
    else if (name.includes(t)) score += 4;
    else if (eq.brand.toLowerCase().includes(t)) score += 3;
    else score += 1;
  }
  return score;
}

export function filterCatalogue(snapshot, f = {}) {
  const categories = snapshot.categories ?? [];
  const start = isValidISODate(f.start) ? f.start : '';
  const end = isValidISODate(f.end) ? f.end : start;
  const cats = Array.isArray(f.cats) ? f.cats : [];
  const locs = Array.isArray(f.locs) ? f.locs : [];
  const duration = f.duration ? Number(f.duration) : 0;

  const rows = snapshot.equipment
    .filter((e) => !e.archived)
    .map((e) => {
      const avail = modelAvailability(snapshot, e.id, start || undefined, end || start || undefined, { today: f.today });
      return { e, avail, score: scoreMatch(e, f.q, categories) };
    })
    .filter(({ e, avail, score }) => {
      if (f.q && score === 0) return false;
      if (cats.length && !cats.includes(e.category)) return false;
      if (locs.length && !locs.includes(e.location)) return false;
      if (duration && e.maxLoanDays < duration) return false;
      if (f.availableOnly && avail.free === 0) return false;
      if (start && end && end >= start) {
        const days = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
        if (days > e.maxLoanDays) return false;
      }
      return true;
    });

  const sorters = {
    popular: (a, b) => (f.q ? b.score - a.score : 0) || b.e.popularity - a.e.popularity,
    available: (a, b) => b.avail.free - a.avail.free || b.e.popularity - a.e.popularity,
    az: (a, b) => a.e.name.localeCompare(b.e.name),
    duration: (a, b) => b.e.maxLoanDays - a.e.maxLoanDays || b.e.popularity - a.e.popularity,
    newest: (a, b) => (b.e.createdAt ?? '').localeCompare(a.e.createdAt ?? '') || b.e.popularity - a.e.popularity,
  };
  rows.sort(sorters[f.sort] ?? sorters.popular);
  return rows;
}
