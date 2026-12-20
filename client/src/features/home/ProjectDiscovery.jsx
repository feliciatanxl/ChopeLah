import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Clapperboard, Cpu, PartyPopper, Mic, Palette, Glasses, ArrowRight, Package } from 'lucide-react';
import { useDb } from '@/hooks/useData';
import { modelAvailability } from '@/domain/availability';
import { categoryById } from '@/domain/constants';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';
import { UnitDots } from '@/components/equipment/EquipmentCard';
import { ButtonLink } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

const ICONS = { film: Clapperboard, iot: Cpu, event: PartyPopper, podcast: Mic, illustration: Palette, vr: Glasses };

/** "What are you working on?" — discovery by project instead of by product name. */
export function ProjectDiscovery() {
  const db = useDb();
  const [selectedId, setSelectedId] = useState(null);
  const active = selectedId ?? db.projects[0]?.id;
  const project = db.projects.find((p) => p.id === active);
  const kit = project ? db.kits.find((k) => k.id === project.kitId) : null;
  const picks = useMemo(
    () =>
      project
        ? project.picks
            .map((id) => db.equipment.find((e) => e.id === id))
            .filter(Boolean)
            .map((e) => ({ e, a: e.avail ?? modelAvailability(db, e.id) }))
        : [],
    [db, project],
  );
  if (!project) return null;

  return (
    <section aria-labelledby="projects-title" className="container-page mt-28">
      <div className="grid gap-10 lg:grid-cols-[380px_minmax(0,1fr)] lg:gap-14">
        <div className="min-w-0">
          <p className="eyebrow">Project-based discovery</p>
          <h2 id="projects-title" className="mt-3 text-[34px] font-extrabold leading-[1.08] sm:text-[42px]">
            What are you working on?
          </h2>
          <p className="mt-4 max-w-sm text-[16px] leading-relaxed text-ink-3">Not sure which mic or camera you need? Start with your project and we’ll show the gear students usually borrow for it.</p>
          <div role="tablist" aria-label="Project types" aria-orientation="vertical" className="mt-8 flex gap-2 overflow-x-auto pb-1 scrollbar-none lg:flex-col lg:overflow-visible">
            {db.projects.map((p) => {
              const Icon = ICONS[p.id];
              const on = p.id === active;
              return (
                <button
                  key={p.id}
                  role="tab"
                  type="button"
                  aria-selected={on}
                  aria-controls="project-panel"
                  onClick={() => setSelectedId(p.id)}
                  className={cn(
                    'group relative flex shrink-0 items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors lg:w-full',
                    on ? 'text-white' : 'bg-white text-ink ring-1 ring-line hover:ring-line-strong',
                  )}
                >
                  {on && <motion.span layoutId="project-pill" className="absolute inset-0 rounded-2xl bg-navy-900" transition={{ type: 'spring', stiffness: 420, damping: 38 }} />}
                  <span className={cn('relative grid size-9 place-items-center rounded-xl transition-colors', on ? 'bg-butter-300 text-navy-900' : 'bg-mist text-ink-2')}>
                    <Icon className="size-[18px]" aria-hidden />
                  </span>
                  <span className="relative font-display text-[15px] font-semibold">{p.title}</span>
                  <ArrowRight className={cn('relative ml-auto hidden size-4 transition-all lg:block', on ? 'translate-x-0 opacity-100' : '-translate-x-1 opacity-0')} aria-hidden />
                </button>
              );
            })}
          </div>
        </div>

        <div id="project-panel" role="tabpanel" aria-live="polite" className="relative min-h-[520px] overflow-hidden rounded-[32px] bg-cobalt-50 p-5 sm:p-8">
          <AnimatePresence mode="wait">
            <motion.div key={project.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-cobalt-700">{picks.length} recommended items</p>
                  <h3 className="mt-1 text-2xl font-extrabold">{project.title}</h3>
                  <p className="mt-1.5 max-w-md text-[15px] text-ink-2">{project.blurb}</p>
                </div>
                {kit ? (
                  <ButtonLink to={`/kits/${kit.id}`} variant="dark" leftIcon={Package} className="shrink-0">
                    View {kit.name}
                  </ButtonLink>
                ) : (
                  <ButtonLink to={`/browse?q=${encodeURIComponent(project.short)}`} variant="secondary" rightIcon={ArrowRight} className="shrink-0">
                    Browse all
                  </ButtonLink>
                )}
              </div>
              <ul className="mt-7 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
                {picks.map(({ e, a }, i) => (
                  <motion.li key={e.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * i + 0.08 }}>
                    <Link to={`/equipment/${e.id}`} className="group block rounded-[20px] bg-white p-2.5 ring-1 ring-cobalt-100 transition-shadow hover:shadow-md">
                      <EquipmentImage equipment={e} tint={categoryById[e.category]?.tint} rounded="rounded-[14px]" className="aspect-[4/3]" imgClassName="p-3 transition-transform duration-500 group-hover:scale-105" />
                      <div className="px-1.5 pb-1 pt-2.5">
                        <p className="line-clamp-1 text-[14px] font-bold">{e.name}</p>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <UnitDots free={a.free} total={a.total} max={8} />
                          <span className="num text-xs font-medium text-ink-3">{a.free} free</span>
                        </div>
                      </div>
                    </Link>
                  </motion.li>
                ))}
              </ul>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
