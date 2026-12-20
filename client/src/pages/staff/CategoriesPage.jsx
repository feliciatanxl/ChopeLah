import { useMemo } from 'react';
import { Link } from 'react-router';
import { Info } from 'lucide-react';
import { useDb } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { utilisationByCategory } from '@/domain/stats';
import { unitLiveStatus } from '@/domain/availability';
import { StaffHeader } from '@/features/staff/StaffUI';
import { artUrl } from '@/components/equipment/EquipmentImage';

export default function CategoriesPage() {
  const db = useDb();
  useDocumentTitle('Categories');
  const util = useMemo(() => Object.fromEntries(utilisationByCategory(db).map((u) => [u.id, u.utilisation])), [db]);
  return (
    <div>
      <StaffHeader title="Categories" description="How the catalogue is organised for students." />
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {db.categories.map((c) => {
          const models = db.equipment.filter((e) => e.category === c.id && !e.archived);
          const units = db.units.filter((u) => u.status !== 'retired' && models.some((m) => m.id === u.equipmentId));
          const free = units.filter((u) => unitLiveStatus(db, u).status === 'available').length;
          return (
            <li key={c.id}>
              <Link to={`/staff/inventory?cat=${c.id}`} className="block overflow-hidden rounded-2xl bg-white ring-1 ring-line transition-shadow hover:shadow-md">
                <div className="flex h-28 items-center justify-center" style={{ background: c.tint }}>
                  <img src={artUrl(c.art)} alt="" className="h-24 object-contain" />
                </div>
                <div className="p-4">
                  <p className="font-display font-bold">{c.name}</p>
                  <p className="mt-0.5 text-[12.5px] text-ink-3">{c.blurb}</p>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                    {[['Models', models.length], ['Units', units.length], ['Free', free]].map(([k, v]) => (
                      <div key={k} className="rounded-lg bg-porcelain py-1.5">
                        <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-4">{k}</dt>
                        <dd className="num font-display text-base font-extrabold">{v}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="mt-3">
                    <div className="flex justify-between text-[12px] font-semibold text-ink-3">
                      <span>30-day utilisation</span>
                      <span className="num text-ink">{util[c.id]}%</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-mist">
                      <div className="h-full rounded-full bg-cobalt-500" style={{ width: `${util[c.id]}%` }} />
                    </div>
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-6 flex items-start gap-2 text-[13px] text-ink-3">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> Categories are fixed in this build so student navigation stays consistent. Adding or renaming categories is planned for the admin API (Part 3).
      </p>
    </div>
  );
}
