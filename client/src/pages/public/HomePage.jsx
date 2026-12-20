import { useMemo } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { ArrowRight, MapPin, Clock3 } from 'lucide-react';
import { useDataStatus, useDb } from '@/hooks/useData';
import { useApiData } from '@/store/apiData';
import { modelAvailability } from '@/domain/availability';
import { ButtonLink } from '@/components/ui/Button';
import { ApiErrorBanner } from '@/components/ui/ApiState';
import { EquipmentCard, EquipmentCardSkeleton } from '@/components/equipment/EquipmentCard';
import { artUrl } from '@/components/equipment/EquipmentImage';
import { Mascot } from '@/components/brand/Mascot';
import { HeroScene } from '@/features/home/HeroScene';
import { HeroSearch } from '@/features/home/HeroSearch';
import { ProjectDiscovery } from '@/features/home/ProjectDiscovery';
import { HowItWorks } from '@/features/home/HowItWorks';
import { Faq } from '@/features/home/Faq';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { diffDays, toSGDate, todayISO } from '@/lib/dates';
import { cn } from '@/lib/utils';

const reveal = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
  transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
};

function Hero() {
  const db = useDb();
  const eqStatus = useDataStatus('publicEquipment');
  const models = db.equipment.filter((e) => !e.archived).length;
  const units = db.units.length
    ? db.units.filter((u) => u.status !== 'retired').length
    : db.equipment.reduce((n, e) => n + (e.avail?.total ?? 0), 0);
  const showLiveCounts = eqStatus.loaded && !eqStatus.error && models > 0;
  return (
    // overflow-x-clip (not hidden) so the search suggestions can extend below the section.
    <section className="relative overflow-x-clip pb-6 pt-3 sm:pt-8 lg:pb-10">
      <div className="container-page grid gap-5 sm:gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)] lg:grid-rows-[auto_auto] lg:gap-x-12 lg:gap-y-0">
        <div className="relative z-20 lg:col-start-1 lg:row-start-1 lg:self-end">
          <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="hidden items-center gap-2 rounded-full bg-white py-1 pl-1 pr-3 text-[13px] font-semibold text-ink-2 shadow-xs ring-1 ring-line sm:inline-flex">
            <span className="rounded-full bg-butter-300 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-navy-900">Campus loans</span>
            See it. Chope it. Borrow it.
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1], delay: 0.05 }}
            className="text-[46px] font-extrabold leading-[0.95] tracking-[-0.045em] sm:mt-6 sm:text-[76px] xl:text-[86px]"
          >
            Need gear?
            <br />
            <span className="relative inline-block text-cobalt-500">
              ChopeLah.
              <svg viewBox="0 0 300 18" className="absolute -bottom-2 left-1 h-[0.18em] w-[96%] text-butter-300" preserveAspectRatio="none" aria-hidden>
                <path d="M3 13C60 4 140 3 297 9" stroke="currentColor" strokeWidth="9" strokeLinecap="round" fill="none" />
              </svg>
            </span>
          </motion.h1>
          <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, delay: 0.12 }} className="mt-4 max-w-[460px] text-[16px] leading-relaxed text-ink-2 sm:mt-7 sm:text-[18px]">
            From cameras to laptops, borrow the equipment you need for your next campus project.
          </motion.p>
        </div>
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="relative mx-auto w-full max-w-[300px] sm:max-w-[460px] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-w-none lg:self-center"
        >
          <HeroScene />
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, delay: 0.18 }} className="relative z-20 lg:col-start-1 lg:row-start-2 lg:self-start">
          <HeroSearch className="lg:mt-8" />
          {showLiveCounts && (
            <p className="num mt-4 text-[13px] font-medium text-ink-3">
              {models} models · {units} units{db.locations.length ? ` · ${db.locations.length} counters` : ''}
            </p>
          )}
        </motion.div>
      </div>
    </section>
  );
}
// Artwork boxes sit below (narrow tiles) or beside (wide tiles) the text so they never cross it, even on hover.
const NARROW_IMG = 'right-[-6%] bottom-0 h-[46%] w-[86%] object-right-bottom';
const WIDE_IMG = 'right-[2%] inset-y-0 my-auto h-[84%] w-[46%] object-center';
const BENTO = [
  { id: 'cameras', span: 'md:col-span-2', img: WIDE_IMG },
  { id: 'audio', span: '', img: NARROW_IMG },
  { id: 'xr', span: '', img: NARROW_IMG },
  { id: 'iot', span: '', img: NARROW_IMG },
  { id: 'events', span: '', img: NARROW_IMG },
  { id: 'computing', span: 'md:col-span-2', img: WIDE_IMG },
  { id: 'creative', span: 'md:col-span-2', img: WIDE_IMG },
  { id: 'networking', span: 'md:col-span-2', img: WIDE_IMG },
];

function CategoryDiscovery() {
  const db = useDb();
  const eqStatus = useDataStatus('publicEquipment');
  const showCounts = eqStatus.loaded && !eqStatus.error && db.equipment.length > 0;
  const stats = useMemo(() => {
    const out = {};
    db.categories.forEach((c) => {
      const models = db.equipment.filter((e) => e.category === c.id && !e.archived);
      const free = models.reduce((n, e) => n + (e.avail ? e.avail.free : modelAvailability(db, e.id).free), 0);
      out[c.id] = { models: models.length, free };
    });
    return out;
  }, [db]);
  return (
    <section aria-labelledby="cat-title" className="container-page mt-20">
      <motion.div {...reveal} className="flex items-end justify-between gap-6">
        <div>
          <p className="eyebrow">Browse by category</p>
          <h2 id="cat-title" className="mt-3 text-[34px] font-extrabold leading-[1.08] sm:text-[42px]">
            Everything your project needs
          </h2>
        </div>
        <Link to="/browse" className="hidden shrink-0 items-center gap-1.5 font-display text-[15px] font-semibold text-cobalt-600 hover:text-cobalt-700 sm:flex">
          All equipment <ArrowRight className="size-4" aria-hidden />
        </Link>
      </motion.div>
      <ul className="mt-9 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        {BENTO.map((b, i) => {
          const c = db.categories.find((x) => x.id === b.id);
          if (!c) return null;
          const s = stats[c.id] ?? { models: 0, free: 0 };
          const wide = b.span.includes('col-span-2');
          return (
            <motion.li key={c.id} {...reveal} transition={{ ...reveal.transition, delay: (i % 4) * 0.05 }} className={cn(b.span, wide && 'col-span-2')}>
              <Link
                to={`/browse?cat=${c.id}`}
                className="group relative block h-[200px] overflow-hidden rounded-[26px] p-5 transition-shadow hover:shadow-md sm:h-[230px] sm:p-6"
                style={{ background: `radial-gradient(90% 80% at 80% 30%, #ffffff 0%, rgba(255,255,255,0) 60%), ${c.tint}` }}
              >
                <div className={cn('relative z-10', wide ? 'max-w-[50%]' : 'max-w-full')} data-tile-text>
                  <h3 className="text-[18px] font-bold leading-tight sm:text-[20px]">{c.name}</h3>
                  {wide && <p className="mt-1.5 hidden text-sm text-ink-2 sm:block">{c.blurb}</p>}
                  {showCounts && (
                    <p className="num mt-2 text-[13px] font-semibold text-ink-3">
                      {s.models} models · <span className="text-success">{s.free} free</span>
                    </p>
                  )}
                </div>
                <img src={artUrl(c.art)} alt="" loading="lazy" data-tile-art className={cn('absolute object-contain transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-hover:-translate-y-1 group-hover:scale-[1.03]', b.img)} />
                <span className="absolute bottom-5 left-5 grid size-9 place-items-center rounded-full bg-white text-ink opacity-0 shadow-sm transition-all duration-300 group-hover:opacity-100 sm:bottom-6 sm:left-6" aria-hidden>
                  <ArrowRight className="size-4" />
                </span>
              </Link>
            </motion.li>
          );
        })}
      </ul>
    </section>
  );
}

function PopularEquipment() {
  const db = useDb();
  const eqStatus = useDataStatus('publicEquipment');
  const today = todayISO();
  const items = useMemo(
    () =>
      db.equipment
        .filter((e) => !e.archived)
        .map((e) => ({ e, a: e.avail ?? modelAvailability(db, e.id) }))
        .filter((x) => x.a.free > 0)
        .sort((a, b) => b.e.popularity - a.e.popularity)
        .slice(0, 8),
    [db],
  );
  return (
    <section aria-labelledby="pop-title" className="container-page mt-28">
      <motion.div {...reveal} className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <p className="eyebrow">Available to borrow</p>
          <h2 id="pop-title" className="mt-3 text-[34px] font-extrabold leading-[1.08] sm:text-[42px]">
            Popular equipment
          </h2>
          <p className="mt-2 text-[14px] text-ink-3">Most requested campus equipment currently available for booking.</p>
        </div>
        <ButtonLink to="/browse?sort=popular" variant="secondary" rightIcon={ArrowRight} className="shrink-0" aria-label="View all equipment">
          View all
        </ButtonLink>
      </motion.div>
      {eqStatus.loading && items.length === 0 ? (
        <ul className="mt-9 grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-5 lg:grid-cols-4" aria-busy="true" aria-label="Loading popular equipment">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i}><EquipmentCardSkeleton /></li>
          ))}
        </ul>
      ) : eqStatus.error && items.length === 0 ? (
        <ApiErrorBanner
          message="We couldn’t load the equipment catalogue. Please try again."
          onRetry={() => useApiData.getState().ensurePublicEquipment(true)}
          className="mt-8"
        />
      ) : items.length === 0 ? (
        <div className="mt-8 rounded-[24px] bg-white p-8 text-center text-sm text-ink-3 ring-1 ring-line">
          No equipment is currently available.
        </div>
      ) : (
        <ul className="mt-9 grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-5 lg:grid-cols-4">
          {items.map(({ e, a }, i) => (
            <motion.li key={e.id} {...reveal} transition={{ ...reveal.transition, delay: (i % 4) * 0.05 }}>
              <EquipmentCard equipment={e} avail={a} isNew={e.createdAt && diffDays(toSGDate(e.createdAt), today) <= 14} />
            </motion.li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FaqSection() {
  const db = useDb();
  return (
    <section aria-labelledby="faq-title" className="container-page mt-28">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-16">
        <div>
          <p className="eyebrow">Good to know</p>
          <h2 id="faq-title" className="mt-3 text-[34px] font-extrabold leading-[1.08] sm:text-[42px]">
            Questions, answered
          </h2>
          <div className="mt-8 rounded-[24px] bg-navy-900 p-6 text-white">
            <p className="font-display text-sm font-semibold uppercase tracking-[0.08em] text-butter-300">Collection points</p>
            {db.locations.length === 0 ? (
              <p className="mt-4 text-sm leading-relaxed text-white/70">Collection counter locations and opening hours appear here once campus services are connected.</p>
            ) : (
              <ul className="mt-4 space-y-4">
                {db.locations.map((l) => (
                  <li key={l.id} className="flex gap-3">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-cobalt-300" aria-hidden />
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold">{l.name}</p>
                      <p className="text-[13px] text-white/60">{l.room}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-white/60">
                        <Clock3 className="size-3.5" aria-hidden /> {l.hours}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div>
          <Faq />
        </div>
      </div>
    </section>
  );
}

function ClosingCta() {
  return (
    <section className="container-page mt-28">
      <motion.div {...reveal} className="relative overflow-hidden rounded-[32px] bg-butter-300 px-6 py-12 sm:px-12 lg:py-14">
        <div className="relative z-10 max-w-xl">
          <h2 className="text-[32px] font-extrabold leading-[1.05] sm:text-[44px]">Got a project this week?</h2>
          <p className="mt-3 text-[17px] text-navy-800">Chope your gear before someone else does. It takes about a minute.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <ButtonLink to="/browse" variant="dark" size="lg" rightIcon={ArrowRight}>
              Start browsing
            </ButtonLink>
            <ButtonLink to="/kits" size="lg" variant="secondary" className="bg-white/70 ring-navy-900/10">
              See project kits
            </ButtonLink>
          </div>
        </div>
        <Mascot size={210} mood="wink" pose="cheer" className="absolute -bottom-6 right-6 hidden sm:block lg:right-20" />
        <div className="absolute -right-24 -top-24 size-80 rounded-full bg-butter-200" aria-hidden />
      </motion.div>
    </section>
  );
}

export default function HomePage() {
  useDocumentTitle('ChopeLah — Campus equipment loans', { raw: true });
  return (
    <>
      <Hero />
      <CategoryDiscovery />
      <PopularEquipment />
      <ProjectDiscovery />
      <HowItWorks />
      <FaqSection />
      <ClosingCta />
    </>
  );
}