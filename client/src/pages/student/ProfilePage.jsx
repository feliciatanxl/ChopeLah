import { useDataStatus, useDb, useMyLoans } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useCurrentUser } from '@/store/session';
import { useApiData } from '@/store/apiData';
import { ApiErrorBanner } from '@/components/ui/ApiState';
import { PageHeader, Card, Avatar, KeyValue } from '@/components/ui/Misc';
import { ButtonLink } from '@/components/ui/Button';
import { Info } from 'lucide-react';

export default function ProfilePage() {
  const user = useCurrentUser();
  const db = useDb();
  const loans = useMyLoans();
  const meStatus = useDataStatus('me');
  useDocumentTitle('Profile');
  const returned = loans.filter((l) => l.status === 'returned');
  const late = returned.filter((l) => l.return?.lateDays > 0).length;
  const campusName = (db.campuses ?? []).find((c) => c.id === user?.campusId)?.name || '—';
  return (
    <div className="max-w-3xl">
      <PageHeader title="Profile" />
      {meStatus.error && (
        <ApiErrorBanner
          message="Unable to retrieve your information. Please refresh the page."
          onRetry={() => useApiData.getState().ensureMe(true)}
          className="mt-6"
        />
      )}
      <Card className="mt-8 p-6">
        <div className="flex items-center gap-4">
          <Avatar user={user} size={64} />
          <div className="min-w-0">
            <p className="font-display text-xl font-bold">{user?.name || 'Student'}</p>
            <p className="text-sm text-ink-3">{user?.email || '—'}</p>
          </div>
        </div>
        <dl className="mt-6 grid gap-5 border-t border-line pt-6 sm:grid-cols-2">
          <KeyValue label="Student ID">{user?.studentId || '—'}</KeyValue>
          <KeyValue label="Course">{user?.course || '—'}</KeyValue>
          <KeyValue label="Year of study">{user?.year ? `Year ${user.year}` : '—'}</KeyValue>
          <KeyValue label="Home campus">{campusName}</KeyValue>
          <KeyValue label="Loans completed">{returned.length}</KeyValue>
          <KeyValue label="Late returns">{late}</KeyValue>
        </dl>
      </Card>
      <p className="mt-4 flex items-start gap-2 text-[13px] text-ink-3">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> Profile details come from your school account record and can’t be edited here.
      </p>
      <div className="mt-6 flex gap-3">
        <ButtonLink to="/app/preferences" variant="secondary">
          Notification preferences
        </ButtonLink>
        <ButtonLink to="/app/history" variant="ghost">
          Borrowing history
        </ButtonLink>
      </div>
    </div>
  );
}
