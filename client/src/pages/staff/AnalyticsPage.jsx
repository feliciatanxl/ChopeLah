import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Download } from 'lucide-react';
import { useDataStatus, useDb } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useApiData } from '@/store/apiData';
import { ApiErrorBanner, ApiLoadingBlock } from '@/components/ui/ApiState';
import { returnPunctuality, topCategories, topEquipment, utilisationByCategory, weeklyTrend } from '@/domain/stats';
import { effectiveStatus } from '@/domain/availability';
import { todayISO } from '@/lib/dates';
import { downloadFile, toCSV } from '@/lib/utils';
import { StaffHeader, Panel, Kpi, EquipmentCell } from '@/features/staff/StaffUI';
import { TrendChart, BarsChart } from '@/features/staff/Charts';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Misc';

export default function AnalyticsPage() {
  const db = useDb();
  const loansStatus = useDataStatus('staffLoans');
  const invStatus = useDataStatus('staffInventory');
  const today = todayISO();
  const [range, setRange] = useState('60');
  useDocumentTitle('Analytics');
  const days = Number(range);
  const trend = useMemo(() => weeklyTrend(db, Math.round(days / 7), today), [db, days, today]);
  const util = useMemo(() => utilisationByCategory(db, Math.min(days, 60), today).sort((a, b) => b.utilisation - a.utilisation), [db, days, today]);
  const cats = useMemo(() => topCategories(db, days, today), [db, days, today]);
  const top = useMemo(() => topEquipment(db, days, 8, today), [db, days, today]);
  const punct = useMemo(() => returnPunctuality(db), [db]);
  const decided = db.loans.filter((l) => l.history.length > 1 && ['approved', 'rejected'].includes(l.history[1]?.status));
  const approvalRate = decided.length ? Math.round((decided.filter((l) => l.history[1].status === 'approved').length / decided.length) * 100) : 0;
  const requests = trend.reduce((n, w) => n + w.requests, 0);

  const exportLoans = () => {
    const csv = toCSV(db.loans, [
      { label: 'Loan', value: 'id' },
      { label: 'Equipment', value: (l) => db.equipment.find((e) => e.id === l.equipmentId)?.name },
      { label: 'Category', value: (l) => db.equipment.find((e) => e.id === l.equipmentId)?.category },
      { label: 'Student ID', value: (l) => db.users.find((u) => u.id === l.userId)?.studentId },
      { label: 'Start', value: 'start' },
      { label: 'End', value: 'end' },
      { label: 'Status', value: (l) => effectiveStatus(l, today) },
      { label: 'Late days', value: (l) => l.return?.lateDays ?? '' },
      { label: 'Created', value: 'createdAt' },
    ]);
    downloadFile(`chopelah-loans-${today}.csv`, csv);
  };

  if ((loansStatus.loading || invStatus.loading) && !loansStatus.loaded) {
    return <ApiLoadingBlock label="Loading analytics" />;
  }
  if (loansStatus.error || invStatus.error) {
    return (
      <ApiErrorBanner
        message={loansStatus.error || invStatus.error}
        onRetry={() => useApiData.getState().refreshAfterMutation(['all'])}
      />
    );
  }

  return (
    <div>
      <StaffHeader
        title="Analytics"
        description="All figures are computed live from the loan and inventory records."
        actions={
          <>
            <Segmented label="Range" value={range} onChange={setRange} options={[{ id: '28', label: '4 weeks' }, { id: '60', label: '8 weeks' }, { id: '84', label: '12 weeks' }]} />
            <Button variant="secondary" leftIcon={Download} onClick={exportLoans}>
              Export loans
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Requests" value={requests} hint={`Last ${Math.round(days / 7)} weeks`} />
        <Kpi label="Approval rate" value={`${approvalRate}%`} hint={`${decided.length} decisions`} tone="brand" />
        <Kpi label="On-time returns" value={`${punct.onTimeRate}%`} hint={`${punct.late} late of ${punct.returned}`} tone={punct.onTimeRate >= 90 ? 'success' : 'warning'} />
        <Kpi label="Busiest category" value={cats[0]?.name ?? '—'} hint={`${cats[0]?.loans ?? 0} loans`} />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="Weekly demand" description="Requests vs collections" bodyClassName="p-4">
          <TrendChart data={trend} height={300} desc={`Weekly requests and collections over ${trend.length} weeks`} />
        </Panel>
        <Panel title="Loans by category" bodyClassName="p-4">
          <BarsChart data={cats} dataKey="loans" desc="Loans by category" highlight={3} height={300} />
        </Panel>
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Panel title="Utilisation by category" description="Unit-days on loan ÷ unit-days available" bodyClassName="p-4">
          <BarsChart data={util} dataKey="utilisation" suffix="%" layout="horizontal" desc="Utilisation by category" highlight={3} height={280} />
        </Panel>
        <Panel title="Most borrowed equipment">
          <ol className="divide-y divide-line">
            {top.map((t, i) => (
              <li key={t.equipment.id} className="flex items-center gap-4 px-5 py-2.5">
                <span className="num w-5 text-sm font-bold text-ink-4">{i + 1}</span>
                <Link to={`/staff/inventory/${t.equipment.id}`} className="min-w-0 flex-1 hover:text-cobalt-700">
                  <EquipmentCell equipment={t.equipment} tint={db.categories.find((c) => c.id === t.equipment.category)?.tint} sub={t.equipment.brand} />
                </Link>
                <span className="h-1.5 w-24 overflow-hidden rounded-full bg-mist" aria-hidden>
                  <span className="block h-full rounded-full bg-cobalt-500" style={{ width: `${(t.loans / Math.max(1, top[0]?.loans ?? 1)) * 100}%` }} />
                </span>
                <span className="num w-14 text-right text-sm font-semibold">{t.loans} loans</span>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </div>
  );
}
