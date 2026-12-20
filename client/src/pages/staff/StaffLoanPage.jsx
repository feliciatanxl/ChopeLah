import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ChevronRight, PackageCheck, Undo2, CalendarPlus, Repeat, X, Inbox, Send } from 'lucide-react';
import { useDb, useLoanDetailQuery, useLookup } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { api, config } from '@/services';
import { ApiErrorBanner, ApiLoadingBlock } from '@/components/ui/ApiState';
import { toast } from '@/store/toast';
import { effectiveStatus, isUnitFree, handoverBlocker } from '@/domain/availability';
import { conditionLabel } from '@/mocks/catalog';
import { formatDateTime, formatRange, todayISO } from '@/lib/dates';
import { StaffHeader, Panel, PersonCell } from '@/features/staff/StaffUI';
import { CollectDialog, ReturnDialog, ExtensionDecision } from '@/features/staff/LoanDialogs';
import { LoanTimeline } from '@/features/loans/LoanTimeline';
import { BorrowTicket } from '@/features/borrowing/BorrowTicket';
import { StatusBadge } from '@/components/ui/Badge';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Modal, ConfirmDialog } from '@/components/ui/Overlay';
import { EmptyState } from '@/components/ui/Misc';

export default function StaffLoanPage() {
  const { loanId } = useParams();
  const db = useDb();
  const { eq, user, unit, loc } = useLookup();
  const isHttp = config.apiMode === 'http';
  const detailQuery = useLoanDetailQuery(loanId);
  const loan = isHttp ? (detailQuery.data?.loan ?? db.loans.find((l) => l.id === loanId)) : db.loans.find((l) => l.id === loanId);
  const [sp, setSp] = useSearchParams();
  const [dialog, setDialogState] = useState(sp.get('realloc') ? 'realloc' : null);
  const setDialog = (d) => {
    setDialogState(d);
    if (!d && sp.get('realloc')) setSp({}, { replace: true });
  };
  const [busy, setBusy] = useState(false);
  useDocumentTitle(loanId);
  if (isHttp && detailQuery.loading && !loan) return <ApiLoadingBlock label="Loading loan" />;
  if (isHttp && detailQuery.error && !loan) return <ApiErrorBanner message={detailQuery.error} onRetry={detailQuery.retry} />;
  if (!loan) return <EmptyState title="Loan not found" action={<ButtonLink to="/staff/loans">Active loans</ButtonLink>} />;
  const e = (isHttp ? detailQuery.data?.equipment : null) ?? eq(loan.equipmentId) ?? { id: loan.equipmentId, name: loan.equipmentId, category: 'cameras' };
  const u = (isHttp ? detailQuery.data?.borrower : null) ?? user(loan.userId) ?? { id: loan.userId, name: loan.userId, email: '', studentId: '', course: '', avatarHue: 200 };
  const allocatedUnit = (isHttp ? detailQuery.data?.unit : null) ?? unit(loan.unitId);
  const st = effectiveStatus(loan);
  const audit = isHttp ? (detailQuery.data?.audit ?? db.audit.filter((a) => a.loanId === loan.id)) : db.audit.filter((a) => a.loanId === loan.id);
  const from = loan.start < todayISO() ? todayISO() : loan.start;
  const altUnits = db.units.filter((x) => x.equipmentId === loan.equipmentId && x.id !== loan.unitId && isUnitFree(db, x.id, from, loan.end, { excludeLoanId: loan.id }));
  const blocker = ['approved', 'ready'].includes(loan.status) ? handoverBlocker(db, loan) : null;

  const run = async (fn, msg) => {
    setBusy(true);
    try {
      await fn();
      toast.success(msg);
      setDialog(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1.5 text-[13px] font-medium text-ink-3">
        <Link to="/staff/loans" className="hover:text-ink">
          Loans
        </Link>
        <ChevronRight className="size-3.5 text-ink-4" aria-hidden />
        <span className="font-mono text-ink-2">{loan.id}</span>
      </nav>
      <StaffHeader
        title={e.name}
        description={`${loan.id} · ${allocatedUnit?.assetTag ?? 'No unit allocated'} · ${formatRange(loan.start, loan.end)}`}
        actions={
          <>
            {loan.status === 'pending' && <ButtonLink to={`/staff/approvals?loan=${loan.id}`} leftIcon={Inbox}>Review in queue</ButtonLink>}
            {loan.status === 'approved' && <Button variant="secondary" onClick={() => run(() => api.markReady(loan.id), 'Marked ready for collection')} loading={busy}>Mark ready</Button>}
            {['approved', 'ready'].includes(loan.status) && <Button variant="secondary" leftIcon={Repeat} onClick={() => setDialog('realloc')}>Reallocate unit</Button>}
            {['approved', 'ready'].includes(loan.status) && <Button leftIcon={PackageCheck} onClick={() => setDialog('collect')}>Hand over</Button>}
            {loan.extension?.status === 'pending' && loan.status === 'on_loan' && <Button variant="secondary" leftIcon={CalendarPlus} onClick={() => setDialog('ext')}>Review extension</Button>}
            {st === 'overdue' && <Button variant="secondary" leftIcon={Send} onClick={() => run(() => api.sendReminder(loan.id), 'Reminder sent (simulated)')}>Send reminder</Button>}
            {loan.status === 'on_loan' && <Button leftIcon={Undo2} onClick={() => setDialog('return')}>Confirm return</Button>}
            {['pending', 'approved', 'ready'].includes(loan.status) && <Button variant="danger-soft" leftIcon={X} onClick={() => setDialog('cancel')}>Cancel</Button>}
          </>
        }
      >
        <div className="mt-2">
          <StatusBadge status={st} />
        </div>
        {blocker && (
          <p role="alert" className="mt-3 max-w-2xl rounded-xl bg-danger-soft px-3.5 py-2.5 text-[13px] font-medium text-danger">
            Handover blocked: {blocker.message}
          </p>
        )}
      </StaffHeader>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-5">
          <Panel title="Borrower" bodyClassName="p-5">
            <PersonCell user={u} sub={`${u.studentId} · ${u.course}`} />
            <p className="mt-3 text-sm text-ink-2">{loan.purpose}</p>
            <a href={`mailto:${u.email}`} className="mt-2 inline-block text-[13px] font-semibold text-cobalt-600 hover:underline">
              {u.email}
            </a>
          </Panel>
          <Panel title="Timeline" bodyClassName="p-5">
            <LoanTimeline loan={loan} />
          </Panel>
          {(loan.collection || loan.return) && (
            <Panel title="Condition records" bodyClassName="grid gap-3 p-5 sm:grid-cols-2">
              {[['Pre-loan', loan.collection], ['Post-return', loan.return]].filter(([, r]) => r).map(([k, r]) => (
                <div key={k} className="rounded-xl bg-porcelain p-4 text-sm ring-1 ring-line">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-4">{k}</p>
                  <p className="mt-1 font-bold">{conditionLabel(r.condition)}{r.lateDays ? ` · ${r.lateDays} days late` : ''}</p>
                  <p className="text-[12.5px] text-ink-3">{formatDateTime(r.at)} · {r.by}</p>
                  {(r.notes || r.damage) && <p className="mt-1 text-ink-2">{[r.notes, r.damage].filter(Boolean).join(' · ')}</p>}
                </div>
              ))}
            </Panel>
          )}
          <Panel title="Audit trail for this loan">
            <ul className="divide-y divide-line">
              {audit.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5 text-[13px]">
                  <span className="num w-[150px] shrink-0 text-ink-3">{formatDateTime(a.at)}</span>
                  <span className="font-semibold">{a.action}</span>
                  <span className="text-ink-3">{a.userName}</span>
                  {a.note && <span className="w-full text-ink-3 sm:ml-auto sm:w-auto">{a.note}</span>}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
        <aside>
          <BorrowTicket loan={loan} />
          <p className="mt-3 text-center text-[12.5px] text-ink-3">Collect at {loc(loan.locationId)?.name ?? loan.locationId}</p>
        </aside>
      </div>

      {dialog === 'collect' && <CollectDialog loan={loan} open onClose={() => setDialog(null)} />}
      {dialog === 'return' && <ReturnDialog loan={loan} open onClose={() => setDialog(null)} />}
      {dialog === 'ext' && <ExtensionDecision loan={loan} open onClose={() => setDialog(null)} />}
      <ConfirmDialog open={dialog === 'cancel'} onClose={() => setDialog(null)} loading={busy} onConfirm={() => run(() => api.cancelLoan(loan.id, 'Cancelled by staff'), `${loan.id} cancelled`)} title={`Cancel ${loan.id}?`} description="The student will be notified and any allocated unit is released." confirmLabel="Cancel loan" />
      <Modal open={dialog === 'realloc'} onClose={() => setDialog(null)} title="Reallocate unit" description="Swap to another unit that is free for the rest of this loan.">
        {altUnits.length === 0 && <p className="pb-4 text-sm text-ink-3">No other {e.name} unit is free for {formatRange(from, loan.end)}. Ask the student to change dates, or cancel the booking.</p>}
        <ul className="space-y-2 pb-3">
          {altUnits.map((x) => (
            <li key={x.id}>
              <button type="button" disabled={busy} onClick={() => run(() => api.reallocateUnit(loan.id, x.id), `Reallocated to ${x.assetTag}`)} className="flex w-full items-center justify-between rounded-xl px-4 py-3 text-left ring-1 ring-line hover:bg-porcelain">
                <span className="font-mono font-bold">{x.assetTag}</span>
                <span className="text-sm text-ink-3">{conditionLabel(x.condition)} · {x.serial}</span>
              </button>
            </li>
          ))}
        </ul>
      </Modal>
    </div>
  );
}
