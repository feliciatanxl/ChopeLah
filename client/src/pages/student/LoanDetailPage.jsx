import { Link, useParams } from 'react-router';
import { ChevronRight, MessageSquareText, Info, ShieldCheck, RotateCcw } from 'lucide-react';
import { useDb, useLoanDetailQuery, useLookup } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useCurrentUser } from '@/store/session';
import { config } from '@/services';
import { ApiErrorBanner, ApiLoadingBlock } from '@/components/ui/ApiState';
import { effectiveStatus } from '@/domain/availability';
import { conditionLabel } from '@/mocks/catalog';
import { formatDateTime, formatDayDate, formatRange } from '@/lib/dates';
import { Card, EmptyState } from '@/components/ui/Misc';
import { ButtonLink } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { BorrowTicket } from '@/features/borrowing/BorrowTicket';
import { LoanTimeline } from '@/features/loans/LoanTimeline';
import { LoanActionButtons } from '@/features/loans/LoanActions';
import { loanHeadline } from '@/features/loans/LoanCard';
import { PROJECT_TYPES } from './BorrowPage';

export default function LoanDetailPage() {
  const { loanId } = useParams();
  const db = useDb();
  const user = useCurrentUser();
  const { eq, loc } = useLookup();
  const isHttp = config.apiMode === 'http';
  const detailQuery = useLoanDetailQuery(loanId);
  const loan = isHttp ? detailQuery.data?.loan : db.loans.find((l) => l.id === loanId && l.userId === user.id);
  useDocumentTitle(loan ? `${loan.id}` : 'Loan');
  if (isHttp && detailQuery.loading && !loan) return <ApiLoadingBlock label="Loading loan details" />;
  if (isHttp && detailQuery.error && !loan) return <ApiErrorBanner message={detailQuery.error} onRetry={detailQuery.retry} />;
  if (!loan) return <EmptyState title="We couldn’t find that loan" description="It may belong to another account." action={<ButtonLink to="/app/loans">My loans</ButtonLink>} />;

  const e = (isHttp ? detailQuery.data?.equipment : null) ?? eq(loan.equipmentId) ?? { id: loan.equipmentId, name: loan.equipmentId, category: 'cameras', accessories: [] };
  const l = loc(loan.locationId) ?? { id: loan.locationId, name: loan.locationId, room: '', hours: '' };
  const st = effectiveStatus(loan);
  const head = loanHeadline(loan);
  const isRequest = ['pending', 'rejected', 'cancelled'].includes(loan.status);
  const groupSiblings = isHttp
    ? (detailQuery.data?.siblings ?? [])
    : loan.groupId
      ? db.loans.filter((x) => x.groupId === loan.groupId && x.id !== loan.id)
      : [];

  return (
    <div>
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] font-medium text-ink-3">
        <Link to={isRequest ? '/app/requests' : '/app/loans'} className="hover:text-ink">
          {isRequest ? 'My Requests' : 'My Loans'}
        </Link>
        <ChevronRight className="size-3.5 text-ink-4" aria-hidden />
        <span className="font-mono text-ink-2">{loan.id}</span>
      </nav>
      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] font-extrabold leading-tight sm:text-[34px]">{e.name}</h1>
          <p className={`mt-1 text-[16px] font-semibold ${head.tone}`}>{head.text}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <LoanActionButtons loan={loan} />
          {['returned', 'rejected', 'cancelled'].includes(loan.status) && (
            <ButtonLink to={`/equipment/${e.id}`} leftIcon={RotateCcw}>
              Borrow again
            </ButtonLink>
          )}
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-5">
          {st === 'overdue' && (
            <div role="alert" className="rounded-[22px] bg-danger-soft p-5 text-sm text-ink-2 ring-1 ring-danger/20">
              <p className="font-display text-base font-bold text-danger">This loan is overdue</p>
              <p className="mt-1">Please return it to {l.name} ({l.room}) as soon as you can. {l.hours}.</p>
            </div>
          )}
          {loan.extension && (
            <div className="flex items-start gap-3 rounded-[22px] bg-white p-5 ring-1 ring-line">
              <Info className="mt-0.5 size-5 shrink-0 text-cobalt-500" aria-hidden />
              <div className="text-sm">
                <p className="font-semibold">
                  Extension to {formatDayDate(loan.extension.requestedEnd)}{' '}
                  <Badge tone={loan.extension.status === 'approved' ? 'success' : loan.extension.status === 'rejected' ? 'danger' : 'warning'} size="sm" className="ml-1 align-middle">
                    {loan.extension.status}
                  </Badge>
                </p>
                <p className="mt-1 text-ink-3">“{loan.extension.reason}”</p>
                {loan.extension.remark && <p className="mt-1 text-ink-2">Staff: {loan.extension.remark}</p>}
              </div>
            </div>
          )}
          <Card className="p-5 sm:p-6">
            <h2 className="text-lg font-bold">Tracking</h2>
            <div className="mt-5">
              <LoanTimeline loan={loan} />
            </div>
          </Card>
          <Card className="p-5 sm:p-6">
            <h2 className="text-lg font-bold">Request details</h2>
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div className="sm:col-span-2">
                <dt className="text-ink-3">Purpose</dt>
                <dd className="mt-0.5 font-medium text-ink">{loan.purpose || '—'}</dd>
              </div>
              {[
                ['Project', loan.project?.title],
                ['Type', PROJECT_TYPES.find((t) => t.id === loan.project?.type)?.label],
                ['Module / CCA', loan.project?.module],
                ['Supervisor', loan.project?.supervisor],
                ['Dates', formatRange(loan.start, loan.end)],
                ['Requested', formatDateTime(loan.createdAt)],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-ink-3">{k}</dt>
                    <dd className="mt-0.5 font-medium text-ink">{v}</dd>
                  </div>
                ))}
            </dl>
            {(loan.staffRemark || loan.rejectionReason) && (
              <p className="mt-5 flex items-start gap-2.5 rounded-xl bg-mist px-4 py-3 text-sm text-ink-2">
                <MessageSquareText className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
                <span>
                  <strong className="text-ink">Staff remark:</strong> {loan.rejectionReason || loan.staffRemark}
                </span>
              </p>
            )}
          </Card>
          {(loan.collection || loan.return) && (
            <Card className="p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <ShieldCheck className="size-5 text-cobalt-500" aria-hidden /> Condition records
              </h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {loan.collection && (
                  <li className="rounded-2xl bg-mist p-4 text-sm">
                    <p className="text-[12px] font-semibold uppercase tracking-wider text-ink-4">Pre-loan check</p>
                    <p className="mt-1 font-bold">{conditionLabel(loan.collection.condition)}</p>
                    <p className="mt-0.5 text-ink-3">{formatDateTime(loan.collection.at)} · {loan.collection.by}</p>
                    {loan.collection.notes && <p className="mt-1 text-ink-2">{loan.collection.notes}</p>}
                  </li>
                )}
                {loan.return && (
                  <li className="rounded-2xl bg-mist p-4 text-sm">
                    <p className="text-[12px] font-semibold uppercase tracking-wider text-ink-4">Post-return check</p>
                    <p className="mt-1 font-bold">{conditionLabel(loan.return.condition)}</p>
                    <p className="mt-0.5 text-ink-3">{formatDateTime(loan.return.at)} · {loan.return.by}</p>
                    {(loan.return.notes || loan.return.damage) && <p className="mt-1 text-ink-2">{[loan.return.notes, loan.return.damage].filter(Boolean).join(' · ')}</p>}
                  </li>
                )}
              </ul>
            </Card>
          )}
          {groupSiblings.length > 0 && (
            <Card className="p-5 sm:p-6">
              <h2 className="text-lg font-bold">Requested with this kit</h2>
              <ul className="mt-3 divide-y divide-line">
                {groupSiblings.map((s) => (
                  <li key={s.id} className="flex items-center justify-between py-3 text-sm">
                    <Link to={`/app/requests/${s.id}`} className="font-semibold hover:text-cobalt-700">
                      {eq(s.equipmentId).name}
                    </Link>
                    <span className="font-mono text-xs text-ink-3">{s.id}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
        <aside>
          <div className="lg:sticky lg:top-24">
            <BorrowTicket loan={loan} />
            {loan.status === 'on_loan' && (
              <div className="mx-auto mt-5 max-w-[420px] rounded-[22px] bg-white p-5 text-sm ring-1 ring-line">
                <p className="font-display text-base font-bold">Return instructions</p>
                <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-ink-2">
                  <li>Pack all accessories: {e.accessories.slice(0, 3).join(', ')}{e.accessories.length > 3 ? '…' : ''}</li>
                  <li>Bring it to {l.name}, {l.room}.</li>
                  <li>Staff will inspect it with you and confirm the return.</li>
                </ol>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
