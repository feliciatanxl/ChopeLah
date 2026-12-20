import { useState } from 'react';
import { MessageSquareText } from 'lucide-react';
import { useDataStatus, useMyLoans } from '@/hooks/useData';
import { config } from '@/services';
import { useApiData } from '@/store/apiData';
import { ApiErrorBanner, ApiLoadingBlock } from '@/components/ui/ApiState';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { PageHeader, Tabs, EmptyState } from '@/components/ui/Misc';
import { ButtonLink } from '@/components/ui/Button';
import { LoanCard } from '@/features/loans/LoanCard';
import { LoanActionButtons } from '@/features/loans/LoanActions';

const TABS = [
  { id: 'pending', label: 'Pending', match: (l) => l.status === 'pending' },
  { id: 'approved', label: 'Approved', match: (l) => ['approved', 'ready', 'on_loan', 'returned'].includes(l.status) },
  { id: 'rejected', label: 'Rejected', match: (l) => l.status === 'rejected' },
  { id: 'cancelled', label: 'Cancelled', match: (l) => l.status === 'cancelled' },
];

export default function RequestsPage() {
  const loans = useMyLoans();
  const [tab, setTab] = useState('pending');
  const isHttp = config.apiMode === 'http';
  const myLoansStatus = useDataStatus('myLoans');
  useDocumentTitle('My requests');
  const current = TABS.find((t) => t.id === tab);
  const rows = loans.filter(current.match).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  if (isHttp && myLoansStatus.loading && !myLoansStatus.loaded) return <ApiLoadingBlock label="Loading your requests" />;
  if (isHttp && myLoansStatus.error) return <ApiErrorBanner message={myLoansStatus.error} onRetry={() => useApiData.getState().ensureMyLoans(true)} />;

  return (
    <div>
      <PageHeader title="My Requests" description="Everything you’ve asked to borrow, and what staff decided." actions={<ButtonLink to="/browse">New request</ButtonLink>} />
      <Tabs className="mt-6" value={tab} onChange={setTab} tabs={TABS.map((t) => ({ id: t.id, label: t.label, count: loans.filter(t.match).length }))} />
      <div className="mt-6 space-y-3" role="tabpanel">
        {rows.length === 0 ? (
          <EmptyState compact title={`No ${current.label.toLowerCase()} requests`} description={tab === 'pending' ? 'Requests you send appear here until staff review them.' : undefined} />
        ) : (
          rows.map((l) => (
            <div key={l.id} className="space-y-0">
              <LoanCard loan={l} />
              {(l.staffRemark || l.rejectionReason || ['pending', 'approved', 'ready'].includes(l.status)) && (
                <div className="mx-3 flex flex-col gap-3 rounded-b-[18px] border-x border-b border-line bg-white/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  {l.rejectionReason || l.staffRemark ? (
                    <p className="flex items-start gap-2 text-[13px] text-ink-2">
                      <MessageSquareText className="mt-0.5 size-4 shrink-0 text-ink-4" aria-hidden />
                      <span>
                        <span className="font-semibold text-ink">Staff remark:</span> {l.rejectionReason || l.staffRemark}
                      </span>
                    </p>
                  ) : (
                    <p className="text-[13px] text-ink-3">{l.status === 'pending' ? 'Staff usually respond within one working day.' : 'Collect with your pass and student card.'}</p>
                  )}
                  <div className="flex shrink-0 gap-2">
                    <LoanActionButtons loan={l} size="sm" />
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
