import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import { Clock3, MapPin, ShieldCheck, Boxes, PackageOpen, ClipboardCheck, Maximize2, ChevronRight, Sparkles } from 'lucide-react';
import { useDb, useEquipment, useEquipmentDetailQuery } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useCurrentUser } from '@/store/session';
import { api, config } from '@/services';
import { ApiErrorBanner, ApiLoadingBlock } from '@/components/ui/ApiState';
import { modelAvailability } from '@/domain/availability';
import { conditionLabel } from '@/mocks/catalog';
import { formatDayDate, formatRange, loanDays } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { EquipmentImage, imageFor } from '@/components/equipment/EquipmentImage';
import { EquipmentCard, UnitDots } from '@/components/equipment/EquipmentCard';
import { FavouriteButton } from '@/components/equipment/FavouriteButton';
import { AvailabilityBadge } from '@/components/ui/Badge';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Modal, Drawer } from '@/components/ui/Overlay';
import { EmptyState } from '@/components/ui/Misc';
import { BorrowPanel } from '@/features/borrowing/BorrowPanel';

function Gallery({ eq, tint }) {
  const views = useMemo(() => {
    const v = [{ id: 'main', label: 'Studio view', src: imageFor(eq) }];
    (eq.photos ?? []).slice(1).forEach((p, i) => v.push({ id: `photo-${i}`, label: `Photo ${i + 2}`, src: p }));
    v.push({ id: 'box', label: 'In the box', box: true });
    return v;
  }, [eq]);
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState(null);
  const [lightbox, setLightbox] = useState(false);
  const ref = useRef(null);
  const view = views[active];

  const onMove = (e) => {
    if (view.box || !window.matchMedia('(pointer: fine)').matches) return;
    const r = ref.current.getBoundingClientRect();
    setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  };

  const stage = (big) =>
    view.box ? (
      <div className="flex h-full w-full flex-col justify-center p-6 sm:p-10">
        <p className="font-display text-sm font-semibold uppercase tracking-[0.08em] text-ink-3">In the box</p>
        <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {eq.accessories.map((a, i) => (
            <li key={a} className="flex items-center gap-3 rounded-2xl bg-white/80 px-4 py-3 text-[15px] font-semibold text-ink ring-1 ring-black/5">
              <span className="num grid size-7 shrink-0 place-items-center rounded-lg bg-cobalt-50 text-xs font-bold text-cobalt-700">{i + 1}</span>
              {a}
            </li>
          ))}
        </ul>
      </div>
    ) : (
      <img
        src={view.src}
        alt={`${eq.name} — ${view.label}`}
        className={cn('h-full w-full select-none object-contain transition-transform duration-300 ease-out', big ? 'p-6' : 'p-8 sm:p-12')}
        style={
          view.zoom
            ? { transform: 'scale(2.1)', transformOrigin: zoom ? `${zoom.x}% ${zoom.y}%` : '55% 45%' }
            : zoom && !big
              ? { transform: 'scale(1.7)', transformOrigin: `${zoom.x}% ${zoom.y}%` }
              : undefined
        }
        draggable={false}
      />
    );

  return (
    <div>
      <div
        ref={ref}
        onMouseMove={onMove}
        onMouseLeave={() => setZoom(null)}
        className={cn('group relative mt-6 aspect-[4/3] overflow-hidden rounded-[28px] lg:aspect-[16/10]', !view.box && 'cursor-zoom-in')}
        style={{ background: `radial-gradient(100% 80% at 50% 10%, #ffffff 0%, rgb(255 255 255 / 0) 62%), ${tint}` }}
      >
        <AnimatePresence mode="wait">
          <motion.div key={view.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="absolute inset-0">
            {stage(false)}
          </motion.div>
        </AnimatePresence>
        {!view.box && (
          <button type="button" onClick={() => setLightbox(true)} className="absolute bottom-4 right-4 flex items-center gap-1.5 rounded-xl bg-white/90 px-3 py-2 text-[13px] font-semibold text-ink shadow-sm ring-1 ring-black/5 backdrop-blur hover:bg-white">
            <Maximize2 className="size-4" aria-hidden /> Enlarge
          </button>
        )}
      </div>
      <div className="mt-3 flex gap-3" role="tablist" aria-label="Product images">
        {views.map((v, i) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-label={v.label}
            onClick={() => setActive(i)}
            className={cn('relative aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-2xl ring-2 ring-offset-2 ring-offset-porcelain transition sm:w-28', i === active ? 'ring-cobalt-500' : 'ring-transparent hover:ring-line-strong')}
            style={{ background: tint }}
          >
            {v.box ? (
              <span className="flex h-full flex-col items-center justify-center gap-1 text-ink-2">
                <PackageOpen className="size-5" aria-hidden />
                <span className="text-[11px] font-semibold">In the box</span>
              </span>
            ) : (
              <img src={v.src} alt="" className="h-full w-full object-contain p-2" style={v.zoom ? { transform: 'scale(2)', transformOrigin: '55% 45%' } : undefined} />
            )}
          </button>
        ))}
      </div>
      <Modal open={lightbox} onClose={() => setLightbox(false)} size="xl" title={eq.name}>
        <div className="aspect-[4/3] overflow-hidden rounded-2xl" style={{ background: tint }}>
          {stage(true)}
        </div>
      </Modal>
    </div>
  );
}

function Section({ title, icon: Icon, children, id }) {
  return (
    <section aria-labelledby={id} className="border-t border-line py-8">
      <h2 id={id} className="flex items-center gap-2.5 text-lg font-bold">
        {Icon && <Icon className="size-5 text-cobalt-500" aria-hidden />}
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function EquipmentPage() {
  const { id } = useParams();
  const db = useDb();
  const user = useCurrentUser();
  const mockEq = useEquipment(id);
  const [sp, setSp] = useSearchParams();
  const [sheet, setSheet] = useState(false);
  const dates = { start: sp.get('start') ?? '', end: sp.get('end') ?? '' };
  const isHttp = config.apiMode === 'http';
  const detailQuery = useEquipmentDetailQuery(id, dates);
  const eq = isHttp ? (detailQuery.data?.equipment ?? mockEq) : mockEq;
  const setDates = (v) => {
    const next = new URLSearchParams(sp);
    if (v.start) next.set('start', v.start);
    else next.delete('start');
    if (v.end) next.set('end', v.end);
    else next.delete('end');
    setSp(next, { replace: true, preventScrollReset: true });
  };
  useDocumentTitle(eq?.name ?? 'Equipment not found');

  useEffect(() => {
    if (eq && (user || !isHttp)) api.recordView(eq.id);
  }, [eq?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const today = isHttp ? (detailQuery.data?.availToday ?? eq?.avail ?? { total: 0, serviceable: 0, free: 0, maintenance: 0 }) : modelAvailability(db, id);
  const selected = Boolean(dates.start && dates.end);
  const shown = isHttp ? (detailQuery.data?.equipment?.avail ?? today) : selected ? modelAvailability(db, id, dates.start, dates.end) : today;
  const cat = db.categories.find((c) => c.id === eq?.category);
  const loc = db.locations.find((l) => l.id === eq?.location);
  const related = useMemo(() => {
    if (isHttp) {
      return (detailQuery.data?.related ?? []).map((e) => ({ e, a: e.avail ?? { total: 0, free: 0 } }));
    }
    return eq
      ? db.equipment
          .filter((e) => e.category === eq.category && e.id !== eq.id && !e.archived)
          .sort((a, b) => b.popularity - a.popularity)
          .slice(0, 4)
          .map((e) => ({ e, a: modelAvailability(db, e.id, dates.start || undefined, dates.end || undefined) }))
      : [];
  }, [db, eq, dates.start, dates.end, isHttp, detailQuery.data]);
  const kits = eq ? db.kits.filter((k) => k.items.includes(eq.id)) : [];
  const shell = user?.role === 'student' ? '' : 'container-page pt-6 sm:pt-8';

  if (isHttp && detailQuery.loading && !eq) {
    return (
      <div className={shell}>
        <ApiLoadingBlock label="Loading equipment details" />
      </div>
    );
  }
  if (isHttp && detailQuery.error && !eq) {
    return (
      <div className={shell}>
        <ApiErrorBanner message={detailQuery.error} onRetry={detailQuery.retry} />
      </div>
    );
  }
  if (!eq || eq.archived) {
    return (
      <div className={shell}>
        <EmptyState mood="worried" prop="magnifier" title="We couldn’t find that equipment" description="It may have been archived or the link is incorrect." action={<ButtonLink to="/browse">Browse equipment</ButtonLink>} />
      </div>
    );
  }

  const units = db.units.filter((u) => u.equipmentId === eq.id && u.status !== 'retired');
  const conditions = units.reduce((acc, u) => ({ ...acc, [u.condition]: (acc[u.condition] ?? 0) + 1 }), {});
  const conditionText = isHttp
    ? conditionLabel(eq.condition || 'excellent')
    : Object.keys(conditions).length
      ? conditionLabel(Object.entries(conditions).sort((x, y) => y[1] - x[1])[0][0])
      : '—';

  return (
    <div className={cn(shell, 'pb-28 lg:pb-0')}>
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-ink-3">
        <Link to="/browse" className="hover:text-ink">
          Browse
        </Link>
        <ChevronRight className="size-3.5 text-ink-4" aria-hidden />
        <Link to={`/browse?cat=${cat?.id ?? eq.category}`} className="shrink-0 hover:text-ink">
          {cat?.short ?? eq.category}
        </Link>
        <ChevronRight className="size-3.5 text-ink-4" aria-hidden />
        <span className="truncate text-ink-2" aria-current="page">
          {eq.name}
        </span>
      </nav>

      <div className="mt-5 grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px] xl:gap-14">
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-cobalt-600">
                {cat?.name ?? eq.category} · {eq.brand}
              </p>
              <h1 className="mt-1 text-[28px] font-extrabold leading-[1.1] sm:text-[36px]">{eq.name}</h1>
              <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-ink-2">{eq.summary}</p>
            </div>
            <FavouriteButton equipment={eq} variant="plain" className="shrink-0" />
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              {
                icon: Boxes,
                label: selected ? `Free ${formatRange(dates.start, dates.end)}` : 'Available today',
                value: (
                  <span className="flex items-center gap-2">
                    <span className={cn('num', shown.free === 0 && 'text-danger')}>
                      {shown.free} of {shown.total}
                    </span>
                    <UnitDots free={shown.free} total={shown.total} max={6} />
                  </span>
                ),
              },
              { icon: Clock3, label: 'Max loan', value: `${eq.maxLoanDays} days` },
              { icon: MapPin, label: 'Collect at', value: loc?.short ?? eq.location },
              { icon: ShieldCheck, label: 'Condition', value: conditionText },
            ].map((k) => (
              <div key={k.icon.displayName ?? k.label} className="min-w-0 rounded-2xl bg-white px-4 py-3 ring-1 ring-line">
                <dt className="flex items-center gap-1.5 truncate text-[12px] font-semibold text-ink-3">
                  <k.icon className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{k.label}</span>
                </dt>
                <dd className="mt-1 truncate text-[15px] font-bold text-ink">{k.value}</dd>
              </div>
            ))}
          </dl>

          <Gallery eq={eq} tint={cat?.tint ?? '#EEF1F7'} />
          <div className="mt-8">
            <Section title="About this item" id="about">
              <p className="max-w-2xl text-[16px] leading-relaxed text-ink-2">{eq.description}</p>
            </Section>
            <Section title="Technical specifications" id="specs">
              <dl className="grid overflow-hidden rounded-2xl bg-white ring-1 ring-line sm:grid-cols-2">
                {Object.entries(eq.specs).map(([k, v], i, arr) => (
                  <div key={k} className={cn('flex gap-4 px-4 py-3.5', i < arr.length - (arr.length % 2 === 0 ? 2 : 1) && 'border-b border-line', i % 2 === 0 && 'sm:border-r sm:border-line', 'max-sm:border-b max-sm:last:border-0')}>
                    <dt className="w-[110px] shrink-0 text-sm text-ink-3">{k}</dt>
                    <dd className="min-w-0 text-sm font-semibold text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            </Section>
            <Section title="Accessories included" id="accessories" icon={PackageOpen}>
              <ul className="flex flex-wrap gap-2">
                {eq.accessories.map((a) => (
                  <li key={a} className="rounded-xl bg-white px-3.5 py-2 text-sm font-medium text-ink-2 ring-1 ring-line">
                    {a}
                  </li>
                ))}
              </ul>
            </Section>
            <Section title="Borrowing requirements" id="requirements" icon={ClipboardCheck}>
              <ul className="space-y-2.5">
                {['Active student account', ...eq.requirements, 'Return all accessories listed above'].map((r) => (
                  <li key={r} className="flex items-start gap-3 text-[15px] text-ink-2">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-cobalt-500" aria-hidden />
                    {r}
                  </li>
                ))}
              </ul>
            </Section>
            <Section title="Collection point" id="collection" icon={MapPin}>
              <div className="rounded-2xl bg-white p-5 ring-1 ring-line">
                <p className="font-display text-base font-bold">{loc?.name ?? eq.location}</p>
                <p className="mt-0.5 text-sm text-ink-3">{loc?.room}</p>
                <p className="mt-3 text-sm text-ink-2">{loc?.directions}</p>
                <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-ink">
                  <Clock3 className="size-4 text-ink-3" aria-hidden /> {loc?.hours}
                </p>
              </div>
            </Section>
            {kits.length > 0 && (
              <Section title="Part of a project kit" id="kits" icon={Sparkles}>
                <div className="flex flex-wrap gap-3">
                  {kits.map((k) => (
                    <Link key={k.id} to={`/kits/${k.id}`} className="flex items-center gap-3 rounded-2xl bg-white py-2 pl-2 pr-4 ring-1 ring-line hover:shadow-sm">
                      <img src={`/images/equipment/${k.art}.svg`} alt="" className="size-12 rounded-xl object-contain p-1" style={{ background: k.accent }} />
                      <span>
                        <span className="block text-sm font-bold">{k.name}</span>
                        <span className="block text-xs text-ink-3">{k.items.length} items</span>
                      </span>
                    </Link>
                  ))}
                </div>
              </Section>
            )}
          </div>
        </div>

        <aside aria-label="Borrow this item" className="hidden lg:block">
          <div className="sticky top-24">
            <BorrowPanel equipment={eq} value={dates} onChange={setDates} />
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related" className="mt-16">
          <div className="flex items-end justify-between">
            <h2 id="related" className="text-2xl font-extrabold">
              More {(cat?.short ?? eq.category).toLowerCase()}
            </h2>
            <Link to={`/browse?cat=${cat?.id ?? eq.category}`} className="text-sm font-semibold text-cobalt-600 hover:underline">
              See all
            </Link>
          </div>
          <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
            {related.map(({ e, a }) => (
              <li key={e.id}>
                <EquipmentCard equipment={e} avail={a} dates={dates.start ? dates : null} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Mobile sticky action */}
      <div className={cn('fixed inset-x-0 z-30 border-t border-line bg-white/95 px-4 py-3 backdrop-blur-xl lg:hidden', user?.role === 'student' ? 'bottom-16' : 'bottom-0 pb-[max(12px,env(safe-area-inset-bottom))]')}>
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <button type="button" onClick={() => setSheet(true)} className="min-w-0 flex-1 text-left">
            <span className="block truncate text-[15px] font-bold underline decoration-line-strong underline-offset-4">
              {dates.start && dates.end ? `${formatDayDate(dates.start)} – ${formatDayDate(dates.end)}` : 'Add dates'}
            </span>
            <span className="mt-0.5 flex items-center gap-2">
              <AvailabilityBadge free={shown.free} total={today.total} size="sm" />
              {dates.start && dates.end && <span className="text-xs text-ink-3">{loanDays(dates.start, dates.end)} days</span>}
            </span>
          </button>
          <Button size="lg" onClick={() => setSheet(true)}>
            Chope This Item
          </Button>
        </div>
      </div>
      <Drawer open={sheet} onClose={() => setSheet(false)} side="bottom" title="Choose your dates">
        <div className="p-4">
          <BorrowPanel equipment={eq} value={dates} onChange={setDates} variant="sheet" />
        </div>
      </Drawer>
    </div>
  );
}
