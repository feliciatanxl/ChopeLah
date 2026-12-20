import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Search, Download, Lock } from 'lucide-react';
import { useDataStatus, useDb } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { config } from '@/services';
import { useApiData } from '@/store/apiData';
import { ApiErrorBanner, ApiLoadingBlock } from '@/components/ui/ApiState';
import { formatDateTime, todayISO } from '@/lib/dates';
import { cn, downloadFile, toCSV } from '@/lib/utils';
import { STATUS_META } from '@/domain/constants';
import { StaffHeader, Panel, TablePager, tableCls, rowCls, tdCls, Th } from '@/features/staff/StaffUI';
import { Input, Select } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

const PAGE = 20;
const label = (s) => STATUS_META[s]?.short ?? s;

export default function AuditPage() {
  const db = useDb();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const isHttp = config.apiMode === 'http';
  const auditStatus = useDataStatus('staffAudit');
  useDocumentTitle('Audit logs');
  const actions = useMemo(() => [...new Set(db.audit.map((a) => a.action))].sort(), [db]);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return db.audit.filter((a) => (!role || a.role === role) && (!action || a.action === action) && (!s || [a.loanId, a.userName, db.units.find((u) => u.id === a.unitId)?.assetTag, db.equipment.find((e) => e.id === a.equipmentId)?.name, a.note].some((x) => x?.toLowerCase().includes(s))));
  }, [db, q, role, action]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const p = Math.min(page, pages);

  const exportCsv = () => {
    downloadFile(
      `chopelah-audit-${todayISO()}.csv`,
      toCSV(rows, [
        { label: 'Timestamp (UTC)', value: 'at' },
        { label: 'User', value: 'userName' },
        { label: 'Role', value: 'role' },
        { label: 'Action', value: 'action' },
        { label: 'Equipment', value: (a) => db.equipment.find((e) => e.id === a.equipmentId)?.name },
        { label: 'Unit', value: (a) => db.units.find((u) => u.id === a.unitId)?.assetTag },
        { label: 'Loan', value: 'loanId' },
        { label: 'From', value: 'from' },
        { label: 'To', value: 'to' },
        { label: 'Note', value: 'note' },
      ]),
    );
  };

  return (
    <div>
      <StaffHeader title="Audit Logs" description="A chronological, read-only record of every change made in ChopeLah." actions={<Button variant="secondary" leftIcon={Download} onClick={exportCsv}>Export {rows.length} entries</Button>}>
        <p className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-3">
          <Lock className="size-3.5" aria-hidden /> Entries can’t be edited or deleted. In production they are written by the API to an append-only DynamoDB table.
        </p>
      </StaffHeader>
      <Panel>
        <div className="flex flex-col gap-3 border-b border-line p-4 md:flex-row md:items-center">
          <div className="md:w-[300px]">
            <Input icon={Search} size="sm" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Loan ref, asset tag, person, note…" aria-label="Search audit log" />
          </div>
          <Select size="sm" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} aria-label="Action" className="md:w-[240px]">
            <option value="">All actions</option>
            {actions.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </Select>
          <Select size="sm" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} aria-label="Role" className="md:w-[160px]">
            <option value="">All roles</option>
            <option value="student">Student</option>
            <option value="staff">Staff</option>
            <option value="system">Automation</option>
          </Select>
        </div>
        {isHttp && auditStatus.error && <div className="p-4"><ApiErrorBanner message={auditStatus.error} onRetry={() => useApiData.getState().ensureStaffAudit(true)} /></div>}
        {isHttp && auditStatus.loading && !auditStatus.loaded ? (
          <div className="p-4"><ApiLoadingBlock label="Loading audit log" /></div>
        ) : (
        <div className="overflow-x-auto">
          <table className={cn(tableCls, 'min-w-[980px]')}>
            <thead className="bg-porcelain">
              <tr>
                <Th>Timestamp (SGT)</Th>
                <Th>User</Th>
                <Th>Action</Th>
                <Th>Equipment</Th>
                <Th>Loan</Th>
                <Th>Status change</Th>
                <Th>Note</Th>
              </tr>
            </thead>
            <tbody>
              {rows.slice((p - 1) * PAGE, p * PAGE).map((a) => (
                <tr key={a.id} className={rowCls}>
                  <td className={cn(tdCls, 'num whitespace-nowrap text-[12.5px] text-ink-2')}>{formatDateTime(a.at)}</td>
                  <td className={cn(tdCls, 'whitespace-nowrap')}>
                    <span className="font-semibold">{a.userName}</span>
                    <Badge size="sm" tone={a.role === 'staff' ? 'dark' : a.role === 'system' ? 'neutral' : 'brand'} className="ml-2 capitalize">
                      {a.role === 'system' ? 'auto' : a.role}
                    </Badge>
                  </td>
                  <td className={cn(tdCls, 'whitespace-nowrap font-medium')}>{a.action}</td>
                  <td className={cn(tdCls, 'max-w-[200px] truncate text-ink-2')}>
                    {db.equipment.find((e) => e.id === a.equipmentId)?.name ?? '—'}
                    {a.unitId && <span className="ml-1.5 font-mono text-[12px] text-ink-3">{db.units.find((u) => u.id === a.unitId)?.assetTag}</span>}
                  </td>
                  <td className={tdCls}>
                    {a.loanId ? (
                      <Link to={`/staff/loans/${a.loanId}`} className="font-mono text-[12.5px] font-semibold text-cobalt-600 hover:underline">
                        {a.loanId}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={cn(tdCls, 'whitespace-nowrap text-[12.5px]')}>{a.from || a.to ? `${label(a.from) ?? '—'} → ${label(a.to) ?? '—'}` : '—'}</td>
                  <td className={cn(tdCls, 'max-w-[260px] truncate text-[12.5px] text-ink-3')} title={a.note}>
                    {a.note || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
        <TablePager page={p} pages={pages} total={rows.length} pageSize={PAGE} onPage={setPage} />
      </Panel>
    </div>
  );
}
