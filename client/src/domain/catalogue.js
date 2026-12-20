/** Catalogue search, filtering and sorting (pure, URL-driven). */
import { modelAvailability } from './availability';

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
  const query = q.trim().toLowerCase();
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

export function suggest(db, q, limit = 6) {
  if (!q?.trim()) return [];
  return db.equipment
    .filter((e) => !e.archived)
    .map((e) => ({ e, s: scoreMatch(e, q, db.categories) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.e.popularity - a.e.popularity)
    .slice(0, limit)
    .map((x) => x.e);
}

export const SORTS = [
  { id: 'popular', label: 'Most borrowed' },
  { id: 'available', label: 'Most available' },
  { id: 'az', label: 'Name A–Z' },
  { id: 'duration', label: 'Longest loan period' },
  { id: 'newest', label: 'Recently added' },
];

export const DURATIONS = [
  { id: '', label: 'Any length' },
  { id: '3', label: '3+ days' },
  { id: '5', label: '5+ days' },
  { id: '7', label: '1 week+' },
  { id: '14', label: '2 weeks' },
];

export function parseFilters(sp) {
  const list = (k) => (sp.get(k) ? sp.get(k).split(',').filter(Boolean) : []);
  return {
    q: sp.get('q') ?? '',
    cats: list('cat'),
    locs: list('loc'),
    availableOnly: sp.get('avail') === '1',
    start: sp.get('start') ?? '',
    end: sp.get('end') ?? '',
    duration: sp.get('dur') ?? '',
    sort: sp.get('sort') ?? 'popular',
    view: sp.get('view') === 'list' ? 'list' : 'grid',
    page: Math.max(1, Number(sp.get('page')) || 1),
  };
}

export function filterCatalogue(db, f) {
  const rows = db.equipment
    .filter((e) => !e.archived)
    .map((e) => {
      const avail = modelAvailability(db, e.id, f.start || undefined, f.end || f.start || undefined);
      return { e, avail, score: scoreMatch(e, f.q, db.categories) };
    })
    .filter(({ e, avail, score }) => {
      if (f.q && score === 0) return false;
      if (f.cats.length && !f.cats.includes(e.category)) return false;
      if (f.locs.length && !f.locs.includes(e.location)) return false;
      if (f.duration && e.maxLoanDays < Number(f.duration)) return false;
      if (f.availableOnly && avail.free === 0) return false;
      if (f.start && f.end && f.end >= f.start) {
        const days = Math.round((Date.parse(f.end) - Date.parse(f.start)) / 86400000) + 1;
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

export function activeFilterCount(f) {
  return f.cats.length + f.locs.length + (f.availableOnly ? 1 : 0) + (f.duration ? 1 : 0) + (f.start ? 1 : 0);
}
