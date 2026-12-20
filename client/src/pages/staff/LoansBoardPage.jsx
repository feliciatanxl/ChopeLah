import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Search, Download, Send, PackageCheck, Undo2, Mail } from 'lucide-react';
import { useDataStatus, useDb, useLookup } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { api, config } from '@/services';
import { useApiData } from '@/store/apiData';
import { ApiErrorBanner, ApiLoadingBlock } from '@/components/ui/ApiState';
import { toast } from '@/store/toast';
import { effectiveStatus, handoverBlocker } from '@/domain/availability';
import { diffDays, formatRange, formatShortDate, todayISO, dueLabel } from '@/lib/dates';
import { cn, downloadFile, toCSV } from '@/lib/utils';
import { StaffHeader, Panel, Th, sortRows, TablePager, PersonCell, EquipmentCell, tableCls, rowCls, tdCls } from '@/features/staff/StaffUI';
import { CollectDialog, ReturnDialog } from '@/features/staff/LoanDialogs';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Field';
import { Segmented, EmptyState } from '@/components/ui/Misc';

const MODES = {
  loans: { title: 'Active Loans', desc: 'Everything currently out with students.', match: (l) => l.status === 'on_loan', sort: { key: 'end', dir: 'asc' } },
  collections: { title: 'Collections', desc: 'Approved requests waiting at the counter. Mark ready once packed, then hand over.', match: (l) => ['approved', 'ready'].includes(l.status), sort: { key: 'start', dir: 'asc' } },
  returns: { title: 'Returns', desc: 'Items due back, soonest first. Inspect and record condition on return.', match: (l) => l.status === 'on_loan', sort: { key: 'end', dir: 'asc' } },
  overdue: { title: 'Overdue Loans', desc: 'Late items needing follow-up. Send an in-app reminder from any loan row.', match: (l) => effectiveStatus(l) === 'overdue', sort: { key: 'end', dir: 'asc' } },
};
const PAGE = 12;

export default function LoansBoardPage() {
  const db = useDb();
  const { pathname } = useLocation();
  const mode = pathname.split('/')[2] ?? 'loans';
  const cfg = MODES[mode] ?? MODES.loans;
  const { eq, user, unit, loc, cat } = useLookup();
  const today = todayISO();
  const [q, setQ] = useState('');
  const [location, setLocation] = useState('');
  const [when, setWhen] = useState('all');
  const [sort, setSort] = useState(cfg.sort);
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(null);
  const isHttp = config.apiMode === 'http';
  const loansStatus = useDataStatus('staffLoans');
  useDocumentTitle(cfg.title);

  const [lastMode, setLastMode] = useState(mode);
  if (lastMode !== mode) {
    setLastMode(mode);
    setSort(cfg.sort);
    setPage(1);
    setWhen('all');
  }

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    let r = db.loans.filter(cfg.match);
    if (location) r = r.filter((l) => l.locationId === location);
    if (when !== 'all') {
      const key = mode === 'collections' ? 'start' : 'end';
      r = r.filter((l) => (when === 'today' ? l[key] <= today : diffDays(today, l[key]) <= 3));
    }
    if (s) r = r.filter((l) => [l.id, eq(l.equipmentId)?.name, user(l.userId)?.name, user(l.userId)?.studentId, unit(l.unitId)?.assetTag].some((x) => x?.toLowerCase().includes(s)));
    return sortRows(r, sort, {
      ref: (l) => l.id,
      equipment: (l) => eq(l.equipmentId)?.name,
      borrower: (l) => user(l.userId)?.name,
      start: (l) => l.start,
      end: (l) => l.end,
    });
  }, [db, cfg, q, location, when, sort, mode, today, eq, user, unit]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const visible = rows.slice((Math.min(page, pages) - 1) * PAGE, Math.min(page, pages) * PAGE);
  const onSort = (key) => setSort((s) => ({ key, dir: s?.key === key && s.dir === 'asc' ? 'desc' : 'asc' }));

  const exportCsv = () => {
    const csv = toCSV(rows, [
      { label: 'Loan', value: 'id' },
      { label: 'Equipment', value: (l) => eq(l.equipmentId)?.name },
      { label: 'Unit', value: (l) => unit(l.unitId)?.assetTag },
      { label: 'Borrower', value: (l) => user(l.userId)?.name },
      { label: 'Student ID', value: (l) => user(l.userId)?.studentId },
      { label: 'Collect', value: 'start' },
      { label: 'Return', value: 'end' },
      { label: 'Status', value: (l) => effectiveStatus(l) },
      { label: 'Location', value: (l) => loc(l.locationId)?.name },
    ]);
    downloadFile(`chopelah-${mode}-${today}.csv`, csv);
    toast.success(`Exported ${rows.length} rows`);
  };

  const markReady = async (l) => {
    setBusy(l.id);
    try {
      await api.markReady(l.id);
      toast.success(`${l.id} marked ready`, { description: 'The student has been told it’s ready to collect.' });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };
  const remind = async (l) => {
    setBusy(l.id);
    try {
      await api.sendReminder(l.id);
      toast.success('In-app reminder sent', { description: `${user(l.userId)?.name || 'The student'} will see it in their notifications.` });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <StaffHeader
        title={cfg.title}
        description={cfg.desc}
        actions={
          <Button variant="secondary" leftIcon={Download} onClick={exportCsv} disabled={!rows.length}>
            Export CSV
          </Button>
        }
      />
      <Panel>
        <div className="flex flex-col gap-3 border-b border-line p-4 md:flex-row md:items-center">
          <div className="md:w-[320px]">
            <Input icon={Search} size="sm" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Ref, student, asset tag…" aria-label="Search loans" />
          </div>
          <Select size="sm" value={location} onChange={(e) => { setLocation(e.target.value); setPage(1); }} aria-label="Collection point" className="md:w-[200px]">
            <option value="">All counters</option>
            {db.locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </Select>
          {mode !== 'overdue' && (
            <Segmented
              size="sm"
              label="When"
              value={when}
              onChange={(v) => { setWhen(v); setPage(1); }}
              options={[
                { id: 'all', label: 'All' },
                { id: 'today', label: mode === 'collections' ? 'Due today' : 'Due today / late' },
                { id: 'soon', label: 'Next 3 days' },
              ]}
            />
          )}
          <span className="num text-[13px] text-ink-3 md:ml-auto">{rows.length} loans</span>
        </div>
        {isHttp && loansStatus.error && <div className="p-4"><ApiErrorBanner message={loansStatus.error} onRetry={() => useApiData.getState().ensureStaffLoans(true)} /></div>}
        {isHttp && loansStatus.loading && !loansStatus.loaded ? (
          <div className="p-4"><ApiLoadingBlock label="Loading loans" /></div>
        ) : rows.length === 0 ? (
          <EmptyState compact mood="happy" title={mode === 'overdue' ? 'Nothing overdue' : 'Nothing here'} description={mode === 'overdue' ? 'Every item is back on time.' : 'Try clearing the filters.'} />
        ) : (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead className="bg-porcelain">
                <tr>
                  <Th sortKey="ref" sort={sort} onSort={onSort}>Loan</Th>
                  <Th sortKey="equipment" sort={sort} onSort={onSort}>Equipment</Th>
                  <Th sortKey="borrower" sort={sort} onSort={onSort}>Borrower</Th>
                  <Th sortKey={mode === 'collections' ? 'start' : 'end'} sort={sort} onSort={onSort}>{mode === 'collections' ? 'Collect' : 'Due'}</Th>
                  <Th>Status</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {visible.map((l) => {
                  const st = effectiveStatus(l, today);
                  const e = eq(l.equipmentId);
                  const u = user(l.userId);
                  return (
                    <tr key={l.id} className={rowCls}>
                      <td className={tdCls}>
                        <Link to={`/staff/loans/${l.id}`} className="font-mono text-[13px] font-semibold text-cobalt-600 hover:underline">
                          {l.id}
                        </Link>
                        <p className="text-[12px] text-ink-3">{loc(l.locationId)?.short}</p>
                      </td>
                      <td className={cn(tdCls, 'max-w-[260px]')}>
                        <EquipmentCell equipment={e} tint={cat(e?.category)?.tint} sub={unit(l.unitId)?.assetTag} />
                      </td>
                      <td className={cn(tdCls, 'max-w-[220px]')}>
                        <PersonCell user={u} />
                      </td>
                      <td className={tdCls}>
                        <p className="font-semibold">{mode === 'collections' ? formatShortDate(l.start) : formatShortDate(l.end)}</p>
                        <p className={cn('text-[12px]', st === 'overdue' ? 'font-semibold text-danger' : 'text-ink-3')}>{mode === 'collections' ? formatRange(l.start, l.end) : dueLabel(l.end, today)}</p>
                      </td>
                      <td className={tdCls}>
                        <StatusBadge status={st} short />
                        {l.extension?.status === 'pending' && <p className="mt-1 text-[11.5px] font-semibold text-warning">Extension pending</p>}
                        {['approved', 'ready'].includes(l.status) && handoverBlocker(db, l, today) && <p className="mt-1 text-[11.5px] font-semibold text-danger">Unit not available</p>}
                      </td>
                      <td className={cn(tdCls, 'text-right')}>
                        <div className="flex justify-end gap-1.5">
                          {l.status === 'approved' && (
                            <Button size="sm" variant="secondary" onClick={() => markReady(l)} loading={busy === l.id}>
                              Mark ready
                            </Button>
                          )}
                          {['approved', 'ready'].includes(l.status) && (
                            <Button size="sm" leftIcon={PackageCheck} onClick={() => setDialog({ kind: 'collect', loan: l })}>
                              Hand over
                            </Button>
                          )}
                          {st === 'overdue' && (
                            <>
                              <Button size="sm" variant="secondary" leftIcon={Send} onClick={() => remind(l)} loading={busy === l.id}>
                                Remind
                              </Button>
                              <a href={`mailto:${u?.email ?? ''}?subject=${encodeURIComponent(`Overdue: ${e?.name ?? l.equipmentId} (${l.id})`)}`} className="grid size-8 place-items-center rounded-[10px] text-ink-2 ring-1 ring-line-strong hover:bg-mist" aria-label={`Email ${u?.name ?? 'borrower'}`} title={`Email ${u?.email ?? ''}`}>
                                <Mail className="size-4" aria-hidden />
                              </a>
                            </>
                          )}
                          {l.status === 'on_loan' && (
                            <Button size="sm" variant={st === 'overdue' ? 'primary' : 'secondary'} leftIcon={Undo2} onClick={() => setDialog({ kind: 'return', loan: l })}>
                              Return
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <TablePager page={Math.min(page, pages)} pages={pages} total={rows.length} pageSize={PAGE} onPage={setPage} />
      </Panel>
      {dialog?.kind === 'collect' && <CollectDialog key={dialog.loan.id} loan={dialog.loan} open onClose={() => setDialog(null)} />}
      {dialog?.kind === 'return' && <ReturnDialog key={dialog.loan.id} loan={dialog.loan} open onClose={() => setDialog(null)} />}
    </div>
  );
}
