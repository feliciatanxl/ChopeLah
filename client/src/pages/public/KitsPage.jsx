import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { useDb } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useCurrentUser } from '@/store/session';
import { modelAvailability } from '@/domain/availability';
import { artUrl } from '@/components/equipment/EquipmentImage';
import { cn } from '@/lib/utils';

export default function KitsPage() {
  const db = useDb();
  const user = useCurrentUser();
  useDocumentTitle('Project kits');
  return (
    <div className={cn(user?.role !== 'student' && 'container-page pt-6 sm:pt-10')}>
      <p className="eyebrow">Project kits</p>
      <h1 className="mt-2 max-w-2xl text-[32px] font-extrabold leading-tight sm:text-[42px]">Everything for the project, in one request.</h1>
      <p className="mt-3 max-w-xl text-[16px] text-ink-3">Kits group the gear that usually goes together. Pick your dates once and see which items are free — then request the ones you need.</p>
      <ul className="mt-10 grid gap-5 md:grid-cols-2">
        {db.kits.map((k) => {
          const items = k.items.map((id) => db.equipment.find((e) => e.id === id)).filter(Boolean);
          const ready = items.filter((e) => (e.avail ?? modelAvailability(db, e.id)).free > 0).length;
          return (
            <li key={k.id}>
              <Link to={`/kits/${k.id}`} className="group relative flex h-full flex-col overflow-hidden rounded-[28px] p-6 ring-1 ring-black/5 transition-shadow hover:shadow-lg sm:p-7" style={{ background: k.accent }}>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-[22px] font-extrabold">{k.name}</h2>
                    <p className="mt-1 max-w-xs text-[15px] text-ink-2">{k.tagline}</p>
                  </div>
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white shadow-sm transition-transform group-hover:translate-x-1" aria-hidden>
                    <ArrowRight className="size-4" />
                  </span>
                </div>
                <div className="mt-6 grid grid-cols-4 gap-2">
                  {items.map((e) => (
                    <div key={e.id} className="aspect-square rounded-2xl bg-white/70 p-2">
                      <img src={artUrl(e.art)} alt="" className="h-full w-full object-contain" loading="lazy" />
                    </div>
                  ))}
                </div>
                <p className="num mt-5 text-[13px] font-semibold text-ink-2">
                  {items.length} items · <span className={ready === items.length ? 'text-success' : 'text-warning'}>{ready === items.length ? 'all available today' : `${ready} of ${items.length} available today`}</span>
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
