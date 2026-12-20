import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Search, Info } from 'lucide-react';
import { useDb } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { effectiveStatus } from '@/domain/availability';
import { formatRange } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { StaffHeader, Panel, PersonCell, tableCls, rowCls, tdCls, Th } from '@/features/staff/StaffUI';
import { Input } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Misc';
import { Drawer } from '@/components/ui/Overlay';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Link } from 'react-router';

export default function UsersPage() {
  const db = useDb();
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('all');
  useDocumentTitle('Users');
  const rows = useMemo(
    () =>
      db.users
        .filter((u) => role === 'all' || u.role === role)
        .filter((u) => [u.name, u.email, u.studentId].some((x) => x?.toLowerCase().includes(q.trim().toLowerCase())))
        .map((u) => {
          const loans = db.loans.filter((l) => l.userId === u.id);
          return { u, loans, active: loans.filter((l) => ['approved', 'ready', 'on_loan'].includes(l.status)).length, overdue: loans.filter((l) => effectiveStatus(l) === 'overdue').length, late: loans.filter((l) => l.return?.lateDays > 0).length };
        }),
    [db, q, role],
  );
  const sel = rows.find((r) => r.u.id === sp.get('u')) ?? (sp.get('u') ? { u: db.users.find((x) => x.id === sp.get('u')), loans: db.loans.filter((l) => l.userId === sp.get('u')) } : null);

  return (
    <div>
      <StaffHeader title="Users" description="Students and staff with access to ChopeLah at North Campus." />
      <Panel>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center">
          <div className="sm:w-[300px]">
            <Input icon={Search} size="sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email or student ID" aria-label="Search users" />
          </div>
          <Segmented size="sm" label="Role" value={role} onChange={setRole} options={[{ id: 'all', label: 'All' }, { id: 'student', label: 'Students' }, { id: 'staff', label: 'Staff' }]} />
        </div>
        <div className="overflow-x-auto">
          <table className={tableCls}>
            <thead className="bg-porcelain">
              <tr>
                <Th>Name</Th>
                <Th>Role</Th>
                <Th>Programme / title</Th>
                <Th align="right">Loans</Th>
                <Th align="right">Active</Th>
                <Th align="right">Late returns</Th>
                <Th>Standing</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ u, loans, active, overdue, late }) => (
                <tr key={u.id} className={cn(rowCls, 'cursor-pointer')} onClick={() => setSp({ u: u.id })}>
                  <td className={cn(tdCls, 'max-w-[260px]')}>
                    <button type="button" className="text-left" onClick={() => setSp({ u: u.id })}>
                      <PersonCell user={u} sub={u.email} />
                    </button>
                  </td>
                  <td className={tdCls}>
                    <Badge tone={u.role === 'staff' ? 'dark' : 'brand'}>{u.role === 'staff' ? 'Staff' : 'Student'}</Badge>
                  </td>
                  <td className={cn(tdCls, 'max-w-[260px] truncate text-ink-2')}>{u.course ?? u.title}</td>
                  <td className={cn(tdCls, 'num text-right')}>{u.role === 'student' ? loans.length : '—'}</td>
                  <td className={cn(tdCls, 'num text-right')}>{u.role === 'student' ? active : '—'}</td>
                  <td className={cn(tdCls, 'num text-right', late > 1 && 'font-semibold text-warning')}>{u.role === 'student' ? late : '—'}</td>
                  <td className={tdCls}>{u.role === 'student' ? overdue ? <Badge tone="danger" dot>Has overdue</Badge> : <Badge tone="success" dot>Good</Badge> : <span className="text-ink-4">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <p className="mt-4 flex items-start gap-2 text-[13px] text-ink-3">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> Accounts are read-only here. Students sign up with their school email; staff accounts are created by an administrator in the Cognito “staff” group.
      </p>
      <Drawer open={Boolean(sel?.u)} onClose={() => setSp({})} title={sel?.u?.name} description={sel?.u?.email}>
        {sel?.u && (
          <div className="p-5">
            <PersonCell user={sel.u} sub={sel.u.studentId ?? sel.u.title} />
            <h3 className="mt-6 text-sm font-bold">Loan history</h3>
            {sel.loans.length === 0 ? (
              <p className="mt-2 text-sm text-ink-3">No loans.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line rounded-xl ring-1 ring-line">
                {[...sel.loans].sort((a, b) => b.start.localeCompare(a.start)).slice(0, 20).map((l) => (
                  <li key={l.id}>
                    <Link to={`/staff/loans/${l.id}`} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm hover:bg-porcelain">
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{db.equipment.find((e) => e.id === l.equipmentId)?.name}</span>
                        <span className="text-[12px] text-ink-3">{formatRange(l.start, l.end)} · {l.id}</span>
                      </span>
                      <StatusBadge status={effectiveStatus(l)} short size="sm" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
