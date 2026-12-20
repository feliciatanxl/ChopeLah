import { Link } from 'react-router';
import { Clock3, MapPin, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { categoryById } from '@/domain/constants';
import { useLookup } from '@/hooks/useData';
import { AvailabilityBadge, Badge } from '@/components/ui/Badge';
import { EquipmentImage } from './EquipmentImage';
import { FavouriteButton } from './FavouriteButton';

/** Unit "seats": one dot per physical unit, filled when free for the chosen dates. */
export function UnitDots({ free, total, max = 10, className }) {
  const shown = Math.min(total, max);
  const freeShown = Math.round((free / Math.max(1, total)) * shown);
  return (
    <span className={cn('flex items-center gap-[3px]', className)} aria-hidden>
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className={cn('h-1.5 w-1.5 rounded-full', i < freeShown ? 'bg-success' : 'bg-line-strong')} />
      ))}
      {total > max && <span className="ml-0.5 text-[10px] font-semibold text-ink-4">+{total - max}</span>}
    </span>
  );
}

function detailHref(eq, dates) {
  const q = dates?.start ? `?start=${dates.start}${dates.end ? `&end=${dates.end}` : ''}` : '';
  return `/equipment/${eq.id}${q}`;
}

export function EquipmentCard({ equipment: eq, avail, dates, isNew, className, priority }) {
  const { loc } = useLookup();
  const cat = categoryById[eq.category];
  return (
    <article className={cn('group relative', className)}>
      <Link to={detailHref(eq, dates)} className="block rounded-[20px] focus-visible:outline-offset-4" aria-label={`${eq.name}, ${avail.free} of ${avail.total} available`}>
        <EquipmentImage
          equipment={eq}
          tint={cat?.tint}
          loading={priority ? 'eager' : 'lazy'}
          className="aspect-[4/3.1]"
          imgClassName="p-5 transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-hover:-translate-y-1.5 group-hover:scale-[1.035]"
        >
          <div className="absolute left-3 top-3 flex gap-1.5">
            <AvailabilityBadge free={avail.free} total={avail.total} className="bg-white/95 shadow-xs ring-1 ring-black/5 backdrop-blur" />
            {isNew && <Badge tone="yellow">New</Badge>}
          </div>
          <div className="pointer-events-none absolute inset-x-3 bottom-3 flex translate-y-2 items-center justify-between rounded-xl bg-white/95 px-3 py-2 text-[12px] font-medium text-ink-2 opacity-0 shadow-sm ring-1 ring-black/5 backdrop-blur transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100">
            <span className="flex items-center gap-1.5 truncate">
              <MapPin className="size-3.5 shrink-0 text-ink-4" aria-hidden />
              {loc(eq.location)?.short ?? eq.location}
            </span>
            <span className="flex items-center gap-1 font-semibold text-cobalt-600">
              View <ArrowRight className="size-3.5" aria-hidden />
            </span>
          </div>
        </EquipmentImage>
        <div className="px-1 pt-3.5">
          <p className="text-[12.5px] font-medium text-ink-3">
            {cat?.short} · {eq.brand}
          </p>
          <h3 className="mt-0.5 line-clamp-1 text-[16px] font-bold leading-snug tracking-[-0.01em] text-ink group-hover:text-cobalt-700">{eq.name}</h3>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="flex items-center gap-2">
              <UnitDots free={avail.free} total={avail.total} />
              <span className="num text-[12.5px] font-medium text-ink-3">
                {avail.free}/{avail.total}
              </span>
            </span>
            <span className="flex items-center gap-1 text-[12.5px] font-medium text-ink-3">
              <Clock3 className="size-3.5 text-ink-4" aria-hidden />
              <span className="max-sm:hidden">Up to&nbsp;</span>{eq.maxLoanDays} days
            </span>
          </div>
        </div>
      </Link>
      <FavouriteButton equipment={eq} size="sm" className="absolute right-3 top-3" />
    </article>
  );
}

export function EquipmentRow({ equipment: eq, avail, dates }) {
  const { loc } = useLookup();
  const cat = categoryById[eq.category];
  return (
    <article className="group relative flex items-center gap-4 rounded-[20px] bg-white p-3 ring-1 ring-line transition-shadow hover:shadow-md sm:gap-5">
      <EquipmentImage equipment={eq} tint={cat?.tint} rounded="rounded-[14px]" className="aspect-[4/3] w-28 shrink-0 sm:w-40" imgClassName="p-2.5 transition-transform duration-500 group-hover:scale-105" />
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] font-medium text-ink-3">
          {cat?.short} · {eq.brand}
        </p>
        <h3 className="mt-0.5 truncate text-[16px] font-bold">
          <Link to={detailHref(eq, dates)} className="after:absolute after:inset-0 hover:text-cobalt-700">
            {eq.name}
          </Link>
        </h3>
        <p className="mt-1 line-clamp-1 text-sm text-ink-3 max-sm:hidden">{eq.summary}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] font-medium text-ink-3">
          <span className="flex items-center gap-1">
            <Clock3 className="size-3.5 text-ink-4" aria-hidden /> Up to {eq.maxLoanDays} days
          </span>
          <span className="flex items-center gap-1">
            <MapPin className="size-3.5 text-ink-4" aria-hidden /> {loc(eq.location)?.short ?? eq.location}
          </span>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2 self-stretch justify-between">
        <FavouriteButton equipment={eq} size="sm" variant="plain" className="relative z-10" />
        <AvailabilityBadge free={avail.free} total={avail.total} />
      </div>
    </article>
  );
}

export function EquipmentCardSkeleton() {
  return (
    <div>
      <div className="skeleton aspect-[4/3.1] rounded-[20px]" />
      <div className="skeleton mt-4 h-3 w-24 rounded" />
      <div className="skeleton mt-2 h-4 w-3/4 rounded" />
      <div className="skeleton mt-3 h-3 w-1/2 rounded" />
    </div>
  );
}
