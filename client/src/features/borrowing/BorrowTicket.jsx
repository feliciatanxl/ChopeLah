import { QRCodeSVG } from 'qrcode.react';
import { MapPin, CalendarDays, UserRound, Clock3 } from 'lucide-react';
import { StatusBadge } from '@/components/ui/Badge';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';
import { formatDayDate, loanDays } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { useLookup } from '@/hooks/useData';
import { effectiveStatus } from '@/domain/availability';

/**
 * The ChopeLah ticket — modelled on a physical collection receipt.
 * The QR encodes only an opaque loan reference (no personal data). Staff
 * still verify identity with the student card; in production the reference is
 * looked up through the authenticated staff API.
 */
export function BorrowTicket({ loan, className, compact = false }) {
  const { eq, unit, user, loc, cat } = useLookup();
  const equipment = eq(loan.equipmentId);
  const borrower = user(loan.userId);
  const location = loc(loan.locationId);
  const status = effectiveStatus(loan);
  const showQr = ['approved', 'ready'].includes(loan.status);
  const days = loanDays(loan.start, loan.end);
  const assetTag = loan.unitTag ?? (loan.unitId ? unit(loan.unitId)?.assetTag : null);

  return (
    <article aria-label={`Loan ticket ${loan.id}`} className={cn('relative mx-auto w-full max-w-[420px] drop-shadow-[0_24px_40px_rgba(16,24,40,0.16)]', className)}>
      {/* Top stub */}
      <div className="relative rounded-t-[26px] bg-white px-6 pb-5 pt-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-4">Loan reference</p>
            <p className="mt-0.5 font-mono text-lg font-bold tracking-wide text-ink">{loan.id}</p>
          </div>
          <StatusBadge status={status} />
        </div>
        <div className="mt-5 flex items-center gap-4">
          <EquipmentImage equipment={equipment} tint={cat(equipment?.category)?.tint} rounded="rounded-2xl" className="size-[84px] shrink-0" imgClassName="p-2" />
          <div className="min-w-0">
            <p className="text-[12px] font-semibold text-cobalt-600">{cat(equipment?.category)?.short}</p>
            <p className="font-display text-[18px] font-bold leading-snug text-ink">{equipment?.name ?? loan.equipmentName ?? loan.equipmentId}</p>
            {assetTag && <p className="mt-0.5 font-mono text-[13px] font-semibold text-ink-3">Unit {assetTag}</p>}
          </div>
        </div>
      </div>

      {/* Perforation */}
      <div className="relative h-6 bg-white" aria-hidden>
        <span className="absolute -left-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-porcelain" />
        <span className="absolute -right-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-porcelain" />
        <span className="absolute inset-x-6 top-1/2 border-t-2 border-dashed border-line" />
      </div>

      {/* Body */}
      <div className="rounded-b-[26px] bg-white px-6 pb-6 pt-3">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
          <div>
            <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-4"><CalendarDays className="size-3.5" aria-hidden />Collect</dt>
            <dd className="mt-1 text-[15px] font-bold text-ink">{formatDayDate(loan.start)}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-4"><CalendarDays className="size-3.5" aria-hidden />Return</dt>
            <dd className="mt-1 text-[15px] font-bold text-ink">{formatDayDate(loan.end)}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-4"><UserRound className="size-3.5" aria-hidden />Borrower</dt>
            <dd className="mt-1 truncate text-[15px] font-semibold text-ink">{borrower?.name || loan.userName || '—'}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-4"><Clock3 className="size-3.5" aria-hidden />Duration</dt>
            <dd className="num mt-1 text-[15px] font-semibold text-ink">{days} day{days > 1 ? 's' : ''}</dd>
          </div>
          <div className="col-span-2">
            <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-4"><MapPin className="size-3.5" aria-hidden />Collection point</dt>
            <dd className="mt-1 text-[15px] font-semibold text-ink">{location?.name ?? loan.locationId ?? '—'}</dd>
            {(location?.room || location?.hours) && (
              <dd className="text-[13px] text-ink-3">
                {[location.room, location.hours].filter(Boolean).join(' · ')}
              </dd>
            )}
          </div>
        </dl>
        {!compact && (
          <div className={cn('mt-5 flex items-center gap-4 rounded-2xl p-4', showQr ? 'bg-navy-900 text-white' : 'bg-mist')}>
            {showQr ? (
              <>
                <div className="rounded-xl bg-white p-2">
                  <QRCodeSVG value={`chopelah:loan:${loan.id}`} size={84} level="M" fgColor="#101828" title={`Collection code for ${loan.id}`} />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-butter-300">Collection pass</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-white/80">Show this at the counter with your student card. Staff will check the unit with you before handover.</p>
                </div>
              </>
            ) : (
              <p className="text-[13px] leading-relaxed text-ink-2">
                {loan.status === 'pending' && 'Waiting for staff approval. Your collection pass appears here once a unit is allocated to you.'}
                {loan.status === 'on_loan' && `On loan — return to ${location?.name} by ${formatDayDate(loan.end)}.`}
                {loan.status === 'returned' && 'Returned. Thanks for taking care of it!'}
                {loan.status === 'rejected' && `Not approved: ${loan.rejectionReason}`}
                {loan.status === 'cancelled' && 'This request was cancelled.'}
              </p>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
