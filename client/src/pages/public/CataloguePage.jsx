import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { SlidersHorizontal, LayoutGrid, List, X, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { useCatalogueQuery, useDb, useRecent } from '@/hooks/useData';
import { config } from '@/services';
import { ApiErrorBanner } from '@/components/ui/ApiState';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { filterCatalogue, parseFilters, SORTS, DURATIONS, activeFilterCount } from '@/domain/catalogue';
import { earliestStart, latestStart } from '@/domain/availability';
import { formatRange, diffDays, toSGDate, todayISO } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { EquipmentCard, EquipmentRow, EquipmentCardSkeleton } from '@/components/equipment/EquipmentCard';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';
import { SearchBox } from '@/components/equipment/SearchBox';
import { Button } from '@/components/ui/Button';
import { Select, Checkbox } from '@/components/ui/Field';
import { Segmented, EmptyState } from '@/components/ui/Misc';
import { Drawer } from '@/components/ui/Overlay';
import { DateRangeField } from '@/components/ui/DatePicker';
import { useCurrentUser } from '@/store/session';

const PAGE_SIZE = 12;

function useFilters() {
  const [sp, setSp] = useSearchParams();
  const f = useMemo(() => parseFilters(sp), [sp]);
  const update = (patch, { resetPage = true } = {}) => {
    const next = new URLSearchParams(sp);
    Object.entries(patch).forEach(([k, v]) => {
      const key = { cats: 'cat', locs: 'loc', availableOnly: 'avail', duration: 'dur' }[k] ?? k;
      const val = Array.isArray(v) ? v.join(',') : typeof v === 'boolean' ? (v ? '1' : '') : v;
      if (val === '' || val == null || (key === 'sort' && val === 'popular') || (key === 'view' && val === 'grid') || (key === 'page' && Number(val) === 1)) next.delete(key);
      else next.set(key, String(val));
    });
    if (resetPage && !('page' in patch)) next.delete('page');
    setSp(next, { replace: true, preventScrollReset: true });
  };
  return [f, update, () => setSp(new URLSearchParams(f.q ? { q: f.q } : {}), { replace: true })];
}

function FilterPanel({ f, update, db, counts }) {
  const toggle = (key, id) => update({ [key]: f[key].includes(id) ? f[key].filter((x) => x !== id) : [...f[key], id] });
  return (
    <div className="space-y-8">
      <fieldset>
        <legend className="mb-3 font-display text-[13px] font-bold uppercase tracking-[0.06em] text-ink-3">Loan dates</legend>
        <DateRangeField value={{ start: f.start, end: f.end }} onChange={(v) => update({ start: v.start, end: v.end, ...(v.start && v.end ? { availableOnly: true } : {}) })} min={earliestStart(db.settings)} max={latestStart(db.settings)} compact />
        <p className="mt-2 text-[12.5px] text-ink-3">{f.start && f.end ? 'Availability shown for these dates.' : 'Add dates to see what\u2019s free when you need it.'}</p>
      </fieldset>
      <fieldset>
        <legend className="mb-3 font-display text-[13px] font-bold uppercase tracking-[0.06em] text-ink-3">Availability</legend>
        <Checkbox checked={f.availableOnly} onChange={(v) => update({ availableOnly: v })} label="Available only" description={f.start ? 'At least one unit free for your dates' : 'At least one unit free today'} />
      </fieldset>
      <fieldset>
        <legend className="mb-3 font-display text-[13px] font-bold uppercase tracking-[0.06em] text-ink-3">Category</legend>
        <div className="space-y-2.5">
          {db.categories.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-2">
              <Checkbox checked={f.cats.includes(c.id)} onChange={() => toggle('cats', c.id)} label={c.name} />
              <span className="num text-xs font-medium text-ink-4">{counts[c.id] ?? 0}</span>
            </div>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-3 font-display text-[13px] font-bold uppercase tracking-[0.06em] text-ink-3">Loan duration</legend>
        <div className="flex flex-wrap gap-2">
          {DURATIONS.map((d) => (
            <button key={d.id} type="button" aria-pressed={f.duration === d.id} onClick={() => update({ duration: d.id })} className={cn('h-9 rounded-xl px-3 text-[13px] font-semibold ring-1 transition-colors', f.duration === d.id ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-ink-2 ring-line-strong hover:ring-ink-4')}>
              {d.label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-3 font-display text-[13px] font-bold uppercase tracking-[0.06em] text-ink-3">Collection point</legend>
        <div className="space-y-2.5">
          {db.locations.map((l) => (
            <Checkbox key={l.id} checked={f.locs.includes(l.id)} onChange={() => toggle('locs', l.id)} label={l.name} description={l.room} />
          ))}
        </div>
      </fieldset>
    </div>
  );
}

function ActiveChips({ f, update, db, clear }) {
  const chips = [
    ...f.cats.map((id) => ({ key: `c-${id}`, label: db.categories.find((c) => c.id === id)?.short, remove: () => update({ cats: f.cats.filter((x) => x !== id) }) })),
    ...f.locs.map((id) => ({ key: `l-${id}`, label: db.locations.find((l) => l.id === id)?.short, remove: () => update({ locs: f.locs.filter((x) => x !== id) }) })),
    ...(f.start ? [{ key: 'dates', label: formatRange(f.start, f.end), remove: () => update({ start: '', end: '' }) }] : []),
    ...(f.availableOnly ? [{ key: 'avail', label: 'Available only', remove: () => update({ availableOnly: false }) }] : []),
    ...(f.duration ? [{ key: 'dur', label: DURATIONS.find((d) => d.id === f.duration)?.label, remove: () => update({ duration: '' }) }] : []),
    ...(f.q ? [{ key: 'q', label: `“${f.q}”`, remove: () => update({ q: '' }) }] : []),
  ];
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <AnimatePresence initial={false}>
        {chips.map((c) => (
          <motion.button
            layout
            key={c.key}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            type="button"
            onClick={c.remove}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-cobalt-50 pl-3 pr-2 text-[13px] font-semibold text-cobalt-700 hover:bg-cobalt-100"
            aria-label={`Remove filter ${c.label}`}
          >
            {c.label}
            <X className="size-3.5" aria-hidden />
          </motion.button>
        ))}
      </AnimatePresence>
      <button type="button" onClick={clear} className="ml-1 text-[13px] font-semibold text-ink-3 underline-offset-4 hover:text-ink hover:underline">
        Clear all
      </button>
    </div>
  );
}

function Pagination({ page, pages, onPage }) {
  if (pages <= 1) return null;
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  return (
    <nav aria-label="Pagination" className="mt-12 flex items-center justify-center gap-1.5">
      <Button variant="secondary" size="icon" aria-label="Previous page" disabled={page === 1} onClick={() => onPage(page - 1)}>
        <ChevronLeft className="size-4" aria-hidden />
      </Button>
      {nums.map((n, i) => (
        <span key={n} className="flex items-center gap-1.5">
          {i > 0 && n - nums[i - 1] > 1 && <span className="px-1 text-ink-4">…</span>}
          <button type="button" aria-current={n === page ? 'page' : undefined} onClick={() => onPage(n)} className={cn('num h-10 min-w-10 rounded-xl px-3 font-display text-sm font-semibold', n === page ? 'bg-navy-900 text-white' : 'text-ink-2 hover:bg-mist')}>
            {n}
          </button>
        </span>
      ))}
      <Button variant="secondary" size="icon" aria-label="Next page" disabled={page === pages} onClick={() => onPage(page + 1)}>
        <ChevronRight className="size-4" aria-hidden />
      </Button>
    </nav>
  );
}

function RecentlyViewed() {
  const db = useDb();
  const recent = useRecent();
  const items = recent.map((id) => db.equipment.find((e) => e.id === id)).filter(Boolean).slice(0, 6);
  if (!items.length) return null;
  return (
    <section aria-labelledby="recent-title" className="mt-16 border-t border-line pt-10">
      <h2 id="recent-title" className="text-xl font-bold">
        Recently viewed
      </h2>
      <ul className="scrollbar-none mt-5 flex gap-4 overflow-x-auto pb-2">
        {items.map((e) => (
          <li key={e.id} className="w-[180px] shrink-0">
            <Link to={`/equipment/${e.id}`} className="group block">
              <EquipmentImage equipment={e} tint={db.categories.find((c) => c.id === e.category)?.tint} className="aspect-[4/3]" imgClassName="p-3 transition-transform duration-500 group-hover:scale-105" />
              <p className="mt-2 line-clamp-1 text-sm font-semibold group-hover:text-cobalt-700">{e.name}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function CataloguePage() {
  const db = useDb();
  const user = useCurrentUser();
  const [f, update, clear] = useFilters();
  const [drawer, setDrawer] = useState(false);
  const isHttp = config.apiMode === 'http';
  const [mockLoading, setMockLoading] = useState(!isHttp);
  const catQuery = useCatalogueQuery(f);
  useDocumentTitle(f.q ? `“${f.q}” · Browse` : 'Browse equipment');

  // Brief skeleton on first paint / filter change in mock mode so the transition reads as intentional.
  const key = JSON.stringify({ ...f, view: undefined });
  useEffect(() => {
    if (isHttp) return undefined;
    setMockLoading(true);
    const t = setTimeout(() => setMockLoading(false), 220);
    return () => clearTimeout(t);
  }, [key, isHttp]);

  const loading = isHttp ? catQuery.loading : mockLoading;
  const rows = useMemo(() => (isHttp ? [] : filterCatalogue(db, f)), [db, f, isHttp]);
  const counts = useMemo(() => {
    if (isHttp) return catQuery.data?.categoryCounts ?? {};
    const base = filterCatalogue(db, { ...f, cats: [] });
    return base.reduce((acc, r) => ({ ...acc, [r.e.category]: (acc[r.e.category] ?? 0) + 1 }), {});
  }, [db, f, isHttp, catQuery.data]);
  const totalCount = isHttp ? (catQuery.data?.total ?? 0) : rows.length;
  const pages = isHttp ? (catQuery.data?.pages ?? 1) : Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(f.page, pages);
  const visible = isHttp
    ? (catQuery.data?.items ?? []).map((e) => ({ e, avail: e.avail ?? { total: 0, serviceable: 0, free: 0, maintenance: 0 } }))
    : rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const nActive = activeFilterCount(f);
  const today = todayISO();
  const title = f.cats.length === 1 ? db.categories.find((c) => c.id === f.cats[0])?.name : f.q ? `Results for “${f.q}”` : 'All equipment';
  const dates = f.start ? { start: f.start, end: f.end } : null;

  return (
    <div className={cn(!user || user.role !== 'student' ? 'container-page pb-10 pt-6 sm:pt-10' : '')}>
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="text-[13px] font-medium text-ink-3">
            <Link to={user?.role === 'student' ? '/app' : '/'} className="hover:text-ink">
              Home
            </Link>
            <span className="mx-2 text-ink-4">/</span>
            <span className="text-ink-2">Browse</span>
          </nav>
          <h1 className="mt-2 text-[30px] font-extrabold leading-tight sm:text-[38px]">{title}</h1>
          <p className="num mt-1.5 text-[15px] text-ink-3" aria-live="polite">
            {totalCount} {totalCount === 1 ? 'model' : 'models'}
            {dates?.end ? ` · availability for ${formatRange(dates.start, dates.end)}` : ''}
          </p>
        </div>
        <SearchBox key={f.q} defaultValue={f.q} onSubmit={(q) => update({ q })} className="w-full lg:max-w-[420px]" placeholder="Search by name, brand or spec" />
      </div>
      {catQuery.error && <ApiErrorBanner message={catQuery.error} onRetry={catQuery.retry} className="mt-4" />}

      <div className="scrollbar-none -mx-5 mt-6 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:px-0" role="group" aria-label="Quick categories">
        <button type="button" onClick={() => update({ cats: [] })} aria-pressed={!f.cats.length} className={cn('h-10 shrink-0 rounded-xl px-4 font-display text-[13.5px] font-semibold ring-1 transition-colors', !f.cats.length ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-ink-2 ring-line hover:ring-line-strong')}>
          All
        </button>
        {db.categories.map((c) => {
          const on = f.cats.length === 1 && f.cats[0] === c.id;
          return (
            <button key={c.id} type="button" aria-pressed={on} onClick={() => update({ cats: on ? [] : [c.id] })} className={cn('flex h-10 shrink-0 items-center gap-2 rounded-xl pl-1.5 pr-4 font-display text-[13.5px] font-semibold ring-1 transition-colors', on ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-ink-2 ring-line hover:ring-line-strong')}>
              <img src={`/images/equipment/${c.art}.svg`} alt="" className="size-7 rounded-lg object-contain" style={{ background: c.tint }} />
              {c.short}
            </button>
          );
        })}
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[264px_minmax(0,1fr)]">
        <aside aria-label="Filters" className="hidden lg:block">
          <div className="sticky top-24 max-h-[calc(100dvh-120px)] overflow-y-auto pb-6 pr-2">
            <FilterPanel f={f} update={update} db={db} counts={counts} />
          </div>
        </aside>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button variant="secondary" leftIcon={SlidersHorizontal} className="lg:hidden" onClick={() => setDrawer(true)}>
                Filters{nActive ? ` · ${nActive}` : ''}
              </Button>
              <div className="hidden lg:block">
                <ActiveChips f={f} update={update} db={db} clear={clear} />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="sort" className="sr-only">
                Sort by
              </label>
              <Select id="sort" size="sm" value={f.sort} onChange={(e) => update({ sort: e.target.value })} className="w-[180px]">
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </Select>
              <Segmented
                label="View"
                value={f.view}
                onChange={(v) => update({ view: v }, { resetPage: false })}
                options={[
                  { id: 'grid', label: 'Grid view', icon: LayoutGrid, iconOnly: true },
                  { id: 'list', label: 'List view', icon: List, iconOnly: true },
                ]}
              />
            </div>
          </div>
          <div className="mt-3 lg:hidden">
            <ActiveChips f={f} update={update} db={db} clear={clear} />
          </div>

          {loading ? (
            <ul className={cn('mt-6', f.view === 'list' ? 'space-y-3' : 'grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-5 xl:grid-cols-3')} aria-busy="true" aria-label="Loading equipment">
              {Array.from({ length: f.view === 'list' ? 4 : 6 }, (_, i) => (
                <li key={i}>{f.view === 'list' ? <div className="skeleton h-[124px] rounded-[20px]" /> : <EquipmentCardSkeleton />}</li>
              ))}
            </ul>
          ) : visible.length === 0 ? (
            <EmptyState
              mood="worried"
              prop="magnifier"
              title="Nothing matches those filters"
              description={f.start ? 'Everything that fits is choped for those dates. Try different dates or remove a filter.' : 'Try a broader search or clear some filters.'}
              action={
                <Button variant="secondary" onClick={clear}>
                  Clear all filters
                </Button>
              }
            />
          ) : (
            <motion.ul key={`${page}-${f.view}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }} className={cn('mt-6', f.view === 'list' ? 'space-y-3' : 'grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-5 xl:grid-cols-3')}>
              {visible.map(({ e, avail }, i) => (
                <li key={e.id}>
                  {f.view === 'list' ? (
                    <EquipmentRow equipment={e} avail={avail} dates={dates} />
                  ) : (
                    <EquipmentCard equipment={e} avail={avail} dates={dates} priority={i < 3} isNew={e.createdAt && diffDays(toSGDate(e.createdAt), today) <= 14} />
                  )}
                </li>
              ))}
            </motion.ul>
          )}
          <Pagination page={page} pages={pages} onPage={(p) => { update({ page: p }, { resetPage: false }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />

          {!loading && visible.length > 0 && db.kits.length > 0 && page === 1 && !f.q && (
            <Link to="/kits" className="group mt-12 flex items-center gap-4 rounded-[22px] bg-navy-900 p-5 text-white sm:p-6">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-butter-300 text-navy-900">
                <Sparkles className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-lg font-bold">Borrowing for a project? Try a kit.</span>
                <span className="block text-sm text-white/70">Filmmaking, podcast, IoT, event and VR bundles — check availability for everything at once.</span>
              </span>
              <ChevronRight className="size-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden />
            </Link>
          )}
          <RecentlyViewed />
        </div>
      </div>

      <Drawer
        open={drawer}
        onClose={() => setDrawer(false)}
        title="Filters"
        side="right"
        width="max-w-[400px]"
        footer={
          <>
            <Button variant="ghost" onClick={clear} className="flex-1">
              Clear all
            </Button>
            <Button onClick={() => setDrawer(false)} className="flex-[2]">
              Show {totalCount} {totalCount === 1 ? 'result' : 'results'}
            </Button>
          </>
        }
      >
        <div className="p-5">
          <FilterPanel f={f} update={update} db={db} counts={counts} />
        </div>
      </Drawer>
    </div>
  );
}
