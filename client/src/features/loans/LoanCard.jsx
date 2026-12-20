import { Link } from 'react-router';
import { ArrowRight, MapPin, CalendarDays, QrCode } from 'lucide-react';
import { StatusBadge } from '@/components/ui/Badge';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';
import { useLookup } from '@/hooks/useData';
import { effectiveStatus } from '@/domain/availability';
import { diffDays, dueLabel, formatRange, startsLabel, todayISO } from '@/lib/dates';
import { cn } from '@/lib/utils';

export function loanHeadline(loan, today = todayISO()) {
  const st = effectiveStatus(loan, today);
  if (st === 'overdue') return { text: dueLabel(loan.end, today), tone: 'text-danger' };
  if (st === 'on_loan') {
    const d = diffDays(today, loan.end);
    return { text: dueLabel(loan.end, today), tone: d <= 1 ? 'text-warning' : 'text-ink-2' };
  }
  if (st === 'ready' || st === 'approved') return { text: `Collect ${startsLabel(loan.start, today).toLowerCase()}`, tone: 'text-cobalt-700' };
  if (st === 'pending') return { text: 'Waiting for staff approval', tone: 'text-warning' };
  if (st === 'returned') return { text: loan.return?.lateDays ? `Returned ${loan.return.lateDays} day${loan.return.lateDays > 1 ? 's' : ''} late` : 'Returned on time', tone: 'text-ink-3' };
  if (st === 'rejected') return { text: 'Not approved', tone: 'text-danger' };
  return { text: 'Cancelled', tone: 'text-ink-3' };
}

/** Rich loan card with real equipment imagery. `size="lg"` for the dashboard hero slots. */
export function LoanCard({ loan, to, size = 'md', className, action }) {
  const { eq, loc, cat, unit } = useLookup();
  const e = eq(loan.equipmentId);
  const st = effectiveStatus(loan);
  const head = loanHeadline(loan);
  const href = to ?? (['pending', 'rejected', 'cancelled'].includes(loan.status) ? `/app/requests/${loan.id}` : `/app/loans/${loan.id}`);
  return (
    <article className={cn('group relative flex gap-4 rounded-[22px] bg-white p-3 ring-1 transition-shadow hover:shadow-md sm:gap-5', st === 'overdue' ? 'ring-danger/30' : 'ring-line', size === 'lg' && 'flex-col sm:flex-row sm:p-4', className)}>
      <EquipmentImage equipment={e} tint={cat(e?.category)?.tint} rounded="rounded-[16px]" className={cn('shrink-0', size === 'lg' ? 'aspect-[4/3] w-full sm:w-52' : 'aspect-[4/3] w-24 sm:w-32')} imgClassName="p-2.5 transition-transform duration-500 group-hover:scale-105" />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={st} size="sm" />
          <span className="font-mono text-[11.5px] font-semibold text-ink-4">{loan.id}</span>
        </div>
        <h3 className="mt-1.5 line-clamp-1 font-display text-[16px] font-bold">
          <Link to={href} className="after:absolute after:inset-0 hover:text-cobalt-700">
            {e?.name ?? loan.equipmentName ?? loan.equipmentId}
          </Link>
        </h3>
        <p className={cn('mt-0.5 text-sm font-semibold', head.tone)}>{head.text}</p>
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 text-[12.5px] font-medium text-ink-3">
          <span className="flex items-center gap-1.5">
            <CalendarDays className="size-3.5 text-ink-4" aria-hidden /> {formatRange(loan.start, loan.end)}
          </span>
          <span className="flex items-center gap-1.5 max-sm:hidden">
            <MapPin className="size-3.5 text-ink-4" aria-hidden /> {loc(loan.locationId)?.short}
          </span>
          {(loan.unitTag || loan.unitId) && <span className="font-mono max-sm:hidden">{loan.unitTag ?? unit(loan.unitId)?.assetTag}</span>}
        </div>
      </div>
      <div className="relative z-10 hidden shrink-0 items-center sm:flex">
        {action ?? (
          <span className="grid size-9 place-items-center rounded-full bg-mist text-ink-2 transition-colors group-hover:bg-cobalt-500 group-hover:text-white" aria-hidden>
            {['approved', 'ready'].includes(loan.status) ? <QrCode className="size-4" /> : <ArrowRight className="size-4" />}
          </span>
        )}
      </div>
    </article>
  );
}
