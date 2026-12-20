import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useDataStatus, useMyLoans, useLookup } from '@/hooks/useData';
import { config } from '@/services';
import { useApiData } from '@/store/apiData';
import { ApiErrorBanner, ApiLoadingBlock } from '@/components/ui/ApiState';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { PageHeader, EmptyState, Segmented } from '@/components/ui/Misc';
import { StatusBadge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';
import { formatRange, monthLabel } from '@/lib/dates';
import { groupBy } from '@/lib/utils';

export default function HistoryPage() {
  const loans = useMyLoans();
  const { eq, cat } = useLookup();
  const [filter, setFilter] = useState('returned');
  const isHttp = config.apiMode === 'http';
  const myLoansStatus = useDataStatus('myLoans');
  useDocumentTitle('Borrowing history');
  const closed = loans.filter((l) => (filter === 'all' ? ['returned', 'rejected', 'cancelled'].includes(l.status) : l.status === 'returned')).sort((a, b) => b.end.localeCompare(a.end));
  const returned = loans.filter((l) => l.status === 'returned');
  const onTime = returned.filter((l) => !l.return?.lateDays).length;
  const groups = useMemo(() => groupBy(closed, (l) => l.end.slice(0, 7)), [closed]);

  if (isHttp && myLoansStatus.loading && !myLoansStatus.loaded) return <ApiLoadingBlock label="Loading borrowing history" />;
  if (isHttp && myLoansStatus.error) return <ApiErrorBanner message={myLoansStatus.error} onRetry={() => useApiData.getState().ensureMyLoans(true)} />;

  return (
    <div>
      <PageHeader title="Borrowing History" description="Everything you’ve borrowed and returned." actions={<Segmented label="Show" value={filter} onChange={setFilter} options={[{ id: 'returned', label: 'Returned' }, { id: 'all', label: 'All closed' }]} />} />
      {returned.length > 0 && (
        <dl className="mt-6 grid grid-cols-3 gap-3 sm:max-w-xl">
          {[
            ['Loans completed', returned.length],
            ['Returned on time', `${Math.round((onTime / returned.length) * 100)}%`],
            ['Different items', new Set(returned.map((l) => l.equipmentId)).size],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-white p-4 ring-1 ring-line">
              <dt className="text-[12px] font-semibold text-ink-3">{k}</dt>
              <dd className="num mt-1 font-display text-2xl font-extrabold">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {closed.length === 0 ? (
        <EmptyState className="mt-6" title="No history yet" description="Your returned loans will be listed here." action={<ButtonLink to="/browse">Browse equipment</ButtonLink>} />
      ) : (
        <div className="mt-8 space-y-8">
          {Object.entries(groups).map(([month, items]) => (
            <section key={month} aria-label={monthLabel(`${month}-01`)}>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-4">{monthLabel(`${month}-01`)}</h2>
              <ul className="mt-3 divide-y divide-line overflow-hidden rounded-[22px] bg-white ring-1 ring-line">
                {items.map((l) => {
                  const e = eq(l.equipmentId);
                  return (
                    <li key={l.id}>
                      <Link to={`/app/${l.status === 'returned' ? 'loans' : 'requests'}/${l.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-porcelain">
                        <EquipmentImage equipment={e} tint={cat(e?.category)?.tint} rounded="rounded-xl" className="aspect-square w-14 shrink-0" imgClassName="p-1" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-semibold">{e?.name ?? l.equipmentName ?? l.equipmentId}</p>
                          <p className="text-[13px] text-ink-3">
                            {formatRange(l.start, l.end)} · <span className="font-mono">{l.id}</span>
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <StatusBadge status={l.status} size="sm" />
                          {l.return?.lateDays > 0 && <span className="text-[12px] font-medium text-warning">{l.return.lateDays}d late</span>}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
