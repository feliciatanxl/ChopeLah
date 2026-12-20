import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ChevronRight, Check, CircleExclamationPoint, ArrowRight } from 'lucide-react';
import { useDataStatus, useDb } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useCurrentUser } from '@/store/session';
import { useApiData } from '@/store/apiData';
import { ApiErrorBanner, ApiLoadingBlock } from '@/components/ui/ApiState';
import { earliestStart, latestStart, modelAvailability, nextAvailableRange, validateDates } from '@/domain/availability';
import { formatRange, loanDays } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { DateRangeField } from '@/components/ui/DatePicker';
import { Button, ButtonLink } from '@/components/ui/Button';
import { AvailabilityBadge } from '@/components/ui/Badge';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';
import { EmptyState } from '@/components/ui/Misc';
import { toast } from '@/store/toast';

/** Kit availability for a date range: per item eligibility + reasons. */
export function useKitRows(kit, dates) {
  const db = useDb();
  return useMemo(() => {
    if (!kit) return [];
    return kit.items
      .map((id) => db.equipment.find((e) => e.id === id))
      .filter(Boolean)
      .map((e) => {
        const a = e.avail && !dates.start ? e.avail : modelAvailability(db, e.id, dates.start || undefined, dates.end || undefined);
        const errs = dates.start && dates.end ? validateDates({ ...dates, maxLoanDays: e.maxLoanDays }, db.settings) : [];
        const reason = errs[0] ?? (a.free === 0 ? 'Fully choped for these dates' : null);
        const next = reason && a.free === 0 && dates.start ? nextAvailableRange(db, e.id, dates.end ? loanDays(dates.start, dates.end) : 2, dates.start, db.settings) : null;
        return { e, a, eligible: Boolean(dates.start && dates.end) && !reason, reason, next };
      });
  }, [db, kit, dates]);
}

export default function KitDetailPage() {
  const { kitId } = useParams();
  const db = useDb();
  const refStatus = useDataStatus('reference');
  const user = useCurrentUser();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const kit = db.kits.find((k) => k.id === kitId);
  const dates = { start: sp.get('start') ?? '', end: sp.get('end') ?? '' };
  const rows = useKitRows(kit, dates);
  const [unselected, setUnselected] = useState([]);
  useDocumentTitle(kit?.name ?? 'Kit');
  const shell = cn(user?.role !== 'student' && 'container-page pt-6 sm:pt-8');

  if (refStatus.loading && !kit) return <div className={shell}><ApiLoadingBlock label="Loading project kit" /></div>;
  if (refStatus.error && !kit) {
    return (
      <div className={shell}>
        <ApiErrorBanner
          message="We couldn’t load this project kit. Please try again."
          onRetry={() => {
            useApiData.getState().ensureReference(true);
            useApiData.getState().ensurePublicEquipment(true);
          }}
        />
      </div>
    );
  }
  if (!kit) return <div className={shell}><EmptyState title="Kit not found" action={<ButtonLink to="/kits">All kits</ButtonLink>} /></div>;

  const selected = rows.filter((r) => r.eligible && !unselected.includes(r.e.id));
  const setDates = (v) => setSp(new URLSearchParams(Object.entries(v).filter(([, x]) => x)), { replace: true, preventScrollReset: true });
  const maxDays = rows.length ? Math.min(...rows.map((r) => r.e.maxLoanDays)) : 0;
  const maxSpan = rows.length ? Math.max(...rows.map((r) => r.e.maxLoanDays)) : 0;

  const go = () => {
    const target = `/borrow/kit/${kit.id}?start=${dates.start}&end=${dates.end}&items=${selected.map((r) => r.e.id).join(',')}`;
    if (!user) navigate('/sign-in', { state: { from: target } });
    else if (user.role !== 'student') toast.info('Use a student account to request kits');
    else navigate(target);
  };

  return (
    <div className={cn(user?.role !== 'student' && 'container-page pt-6 sm:pt-8')}>
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] font-medium text-ink-3">
        <Link to="/kits" className="hover:text-ink">
          Project kits
        </Link>
        <ChevronRight className="size-3.5 text-ink-4" aria-hidden />
        <span className="text-ink-2">{kit.name}</span>
      </nav>
      <div className="mt-5 overflow-hidden rounded-[32px] p-6 sm:p-10" style={{ background: kit.accent }}>
        <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <h1 className="text-[32px] font-extrabold leading-tight sm:text-[44px]">{kit.name}</h1>
            <p className="mt-3 max-w-md text-[17px] text-ink-2">{kit.tagline}</p>
            <div className="mt-7 max-w-md">
              <DateRangeField value={dates} onChange={setDates} min={earliestStart(db.settings)} max={latestStart(db.settings)} />
              <p className="mt-2 text-[13px] text-ink-2">Items in this kit can be borrowed for up to {maxDays}–{maxSpan} days each.</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {rows.map(({ e }) => (
              <div key={e.id} className="aspect-[4/3] rounded-2xl bg-white/70 p-3">
                <img src={`/images/equipment/${e.art}.svg`} alt="" className="h-full w-full object-contain" />
              </div>
            ))}
          </div>
        </div>
      </div>

      <section aria-labelledby="kit-items" className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <h2 id="kit-items" className="text-xl font-bold">
            What’s in the kit {dates.start && dates.end && <span className="font-medium text-ink-3">· {formatRange(dates.start, dates.end)}</span>}
          </h2>
          <ul className="mt-5 space-y-3">
            {rows.map((r) => {
              const on = r.eligible && !unselected.includes(r.e.id);
              return (
                <li key={r.e.id} className={cn('flex items-center gap-4 rounded-[22px] bg-white p-3 ring-1 transition-colors', on ? 'ring-cobalt-300' : 'ring-line')}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    aria-disabled={!r.eligible}
                    aria-label={`Include ${r.e.name}`}
                    onClick={() => r.eligible && setUnselected((u) => (u.includes(r.e.id) ? u.filter((x) => x !== r.e.id) : [...u, r.e.id]))}
                    className={cn('grid size-6 shrink-0 place-items-center rounded-lg ring-1 transition-colors', on ? 'bg-cobalt-500 text-white ring-cobalt-500' : 'bg-white ring-line-strong', !r.eligible && 'cursor-not-allowed bg-mist')}
                  >
                    {on && <Check className="size-4" strokeWidth={3} aria-hidden />}
                  </button>
                  <EquipmentImage equipment={r.e} tint={db.categories.find((c) => c.id === r.e.category)?.tint} rounded="rounded-[14px]" className="aspect-[4/3] w-24 shrink-0" imgClassName="p-2" />
                  <div className="min-w-0 flex-1">
                    <Link to={`/equipment/${r.e.id}`} className="block truncate font-display text-[15px] font-bold hover:text-cobalt-700">
                      {r.e.name}
                    </Link>
                    <p className="mt-0.5 text-[13px] text-ink-3">Up to {r.e.maxLoanDays} days</p>
                    {r.reason && dates.start && (
                      <p className="mt-1 flex items-center gap-1.5 text-[12.5px] font-medium text-danger">
                        <CircleExclamationPoint className="size-3.5" aria-hidden /> {r.reason}
                        {!r.next && r.a.free === 0 && <span className="ml-1 text-ink-3">No {loanDays(dates.start, dates.end || dates.start)}-day window left in the booking period.</span>}
                        {r.next && (
                          <button type="button" onClick={() => setDates(r.next)} className="ml-1 font-semibold text-cobalt-600 underline-offset-2 hover:underline">
                            Try {formatRange(r.next.start, r.next.end)}
                          </button>
                        )}
                      </p>
                    )}
                  </div>
                  <AvailabilityBadge free={r.a.free} total={r.a.total} className="max-sm:hidden" />
                </li>
              );
            })}
          </ul>
        </div>
        <aside>
          <div className="rounded-[24px] bg-white p-5 ring-1 ring-line lg:sticky lg:top-24">
            <p className="font-display text-lg font-bold">Your kit request</p>
            {!dates.start || !dates.end ? (
              <p className="mt-2 text-sm text-ink-3">Choose your dates to check every item at once.</p>
            ) : (
              <p className="mt-2 text-sm text-ink-2">
                <strong className="num">{selected.length}</strong> of {rows.length} items selected for {formatRange(dates.start, dates.end)}.
              </p>
            )}
            <Button size="lg" className="mt-5 w-full" disabled={!selected.length} onClick={go} rightIcon={ArrowRight}>
              Chope {selected.length || ''} item{selected.length === 1 ? '' : 's'}
            </Button>
            <p className="mt-3 text-[12.5px] text-ink-3">Each item becomes its own request in the approval queue, linked as one kit.</p>
          </div>
        </aside>
      </section>
    </div>
  );
}
