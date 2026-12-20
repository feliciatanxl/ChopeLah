import { useState } from 'react';
import { Link } from 'react-router';
import { MapPin, Info } from 'lucide-react';
import { useDataStatus, useLookup, useMyLoans } from '@/hooks/useData';
import { config } from '@/services';
import { useApiData } from '@/store/apiData';
import { ApiErrorBanner, ApiLoadingBlock } from '@/components/ui/ApiState';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { PageHeader, Tabs, EmptyState } from '@/components/ui/Misc';
import { ButtonLink } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { LoanCard } from '@/features/loans/LoanCard';
import { LoanActionButtons } from '@/features/loans/LoanActions';
import { diffDays, formatDayDate, loanDays, todayISO } from '@/lib/dates';
import { cn } from '@/lib/utils';

function Remaining({ loan }) {
  const total = loanDays(loan.start, loan.end);
  const used = Math.min(total, Math.max(0, diffDays(loan.start, todayISO()) + 1));
  const pct = Math.round((used / total) * 100);
  const overdue = loan.eff === 'overdue';
  return (
    <div className="min-w-[160px]">
      <div className="flex justify-between text-[12px] font-semibold">
        <span className={overdue ? 'text-danger' : 'text-ink-2'}>{overdue ? `${diffDays(loan.end, todayISO())} days late` : `${Math.max(0, total - used)} of ${total} days left`}</span>
        <span className="num text-ink-4">{pct}%</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-mist" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Loan period used">
        <div className={cn('h-full rounded-full', overdue ? 'bg-danger' : pct > 75 ? 'bg-warning' : 'bg-cobalt-500')} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  );
}

export default function LoansPage() {
  const loans = useMyLoans();
  const { loc } = useLookup();
  const [tab, setTab] = useState('current');
  const isHttp = config.apiMode === 'http';
  const myLoansStatus = useDataStatus('myLoans');
  useDocumentTitle('My loans');
  const current = loans.filter((l) => l.status === 'on_loan').sort((a, b) => a.end.localeCompare(b.end));
  const collect = loans.filter((l) => ['approved', 'ready'].includes(l.status)).sort((a, b) => a.start.localeCompare(b.start));
  const rows = tab === 'current' ? current : collect;

  if (isHttp && myLoansStatus.loading && !myLoansStatus.loaded) return <ApiLoadingBlock label="Loading your loans" />;
  if (isHttp && myLoansStatus.error) return <ApiErrorBanner message={myLoansStatus.error} onRetry={() => useApiData.getState().ensureMyLoans(true)} />;

  return (
    <div>
      <PageHeader title="My Loans" description="Items you have, and items waiting for you at the counter." actions={<ButtonLink to="/app/history" variant="secondary">Borrowing history</ButtonLink>} />
      <Tabs
        className="mt-6"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'current', label: 'On loan', count: current.length },
          { id: 'collect', label: 'To collect', count: collect.length },
        ]}
      />
      <div className="mt-6 space-y-4" role="tabpanel">
        {rows.length === 0 ? (
          <EmptyState compact title={tab === 'current' ? 'Nothing on loan' : 'Nothing to collect'} description="Approved requests show up here with a collection pass." action={<ButtonLink to="/browse">Browse equipment</ButtonLink>} />
        ) : (
          rows.map((l) => {
            const location = loc(l.locationId);
            return (
              <div key={l.id} className="overflow-hidden rounded-[24px] bg-white ring-1 ring-line">
                <LoanCard loan={l} className="rounded-none ring-0 hover:shadow-none" />
                <div className="grid gap-4 border-t border-line px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
                    {l.status === 'on_loan' ? <Remaining loan={l} /> : <Badge tone="brand">Collect from {formatDayDate(l.start)}</Badge>}
                    <p className="flex items-start gap-2 text-[13px] text-ink-2">
                      <MapPin className="mt-0.5 size-4 shrink-0 text-ink-4" aria-hidden />
                      <span>
                        {l.status === 'on_loan' ? 'Return to' : 'Collect at'} <strong className="font-semibold text-ink">{location.name}</strong>, {location.room} · {location.hours}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <LoanActionButtons loan={l} size="sm" />
                    <ButtonLink to={`/app/loans/${l.id}`} size="sm" variant={l.status === 'on_loan' ? 'soft' : 'primary'}>
                      {l.status === 'on_loan' ? 'Track loan' : 'Collection pass'}
                    </ButtonLink>
                  </div>
                  {l.extension?.status === 'pending' && (
                    <p className="flex items-center gap-2 text-[13px] font-medium text-warning sm:col-span-2">
                      <Info className="size-4" aria-hidden /> Extension to {formatDayDate(l.extension.requestedEnd)} is waiting for staff.
                    </p>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
      <p className="mt-8 text-center text-sm text-ink-3">
        Looking for an older loan? <Link to="/app/history" className="font-semibold text-cobalt-600 hover:underline">See your history</Link>
      </p>
    </div>
  );
}
