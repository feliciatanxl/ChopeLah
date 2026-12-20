import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Check, X, TriangleExclamationPoint, Package, Clock3, Ban } from 'lucide-react';
import { useDataStatus, useDb, useLookup } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { api, config } from '@/services';
import { useApiData } from '@/store/apiData';
import { ApiErrorBanner, ApiLoadingBlock } from '@/components/ui/ApiState';
import { toast } from '@/store/toast';
import { effectiveStatus, freeUnits, isUnitFree, nextAvailableRange, rangesOverlap, effectiveEnd } from '@/domain/availability';
import { HOLDING_STATUSES } from '@/domain/constants';
import { conditionLabel } from '@/mocks/catalog';
import { diffDays, formatDayDate, formatRange, formatShortDate, loanDays, relativeTime, todayISO } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { StaffHeader, Panel } from '@/features/staff/StaffUI';
import { RejectDialog, ExtensionDecision } from '@/features/staff/LoanDialogs';
import { Tabs, Avatar, EmptyState } from '@/components/ui/Misc';
import { Badge, UnitStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Field';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';
import { PROJECT_TYPES } from '@/pages/student/BorrowPage';

function QueueItem({ loan, active, onSelect, flags }) {
  const { eq, user } = useLookup();
  const u = user(loan.userId);
  return (
    <li>
      <button type="button" onClick={onSelect} aria-current={active ? 'true' : undefined} className={cn('relative flex w-full gap-3 px-4 py-3.5 text-left transition-colors', active ? 'bg-cobalt-50' : 'hover:bg-porcelain')}>
        {active && <span className="absolute inset-y-0 left-0 w-[3px] bg-cobalt-500" aria-hidden />}
        <Avatar user={u} size={34} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-[13.5px] font-semibold">{u?.name ?? loan.userId}</span>
            <span className="shrink-0 text-[11.5px] text-ink-4">{relativeTime(loan.extension?.requestedAt ?? loan.createdAt)}</span>
          </span>
          <span className="block truncate text-[13px] text-ink-2">{eq(loan.equipmentId)?.name ?? loan.equipmentId}</span>
          <span className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="num text-[12px] font-medium text-ink-3">{flags.ext ? `→ ${formatShortDate(loan.extension.requestedEnd)}` : formatRange(loan.start, loan.end)}</span>
            {flags.conflict && <Badge size="sm" tone="warning">No unit free</Badge>}
            {flags.overdue && <Badge size="sm" tone="danger">Has overdue</Badge>}
            {flags.urgent && <Badge size="sm" tone="brand">Starts soon</Badge>}
            {loan.groupId && <Badge size="sm" tone="yellow">Kit</Badge>}
          </span>
        </span>
      </button>
    </li>
  );
}

function BorrowerCard({ userId }) {
  const db = useDb();
  const u = db.users.find((x) => x.id === userId);
  const mine = db.loans.filter((l) => l.userId === userId);
  const returned = mine.filter((l) => l.status === 'returned');
  const late = returned.filter((l) => l.return?.lateDays > 0).length;
  const overdue = mine.filter((l) => effectiveStatus(l) === 'overdue');
  const open = mine.filter((l) => ['pending', 'approved', 'ready', 'on_loan'].includes(l.status)).length;
  return (
    <div className="rounded-2xl bg-porcelain p-4 ring-1 ring-line">
      <div className="flex items-center gap-3">
        <Avatar user={u} size={40} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{u?.name ?? userId}</p>
          <p className="truncate text-[12.5px] text-ink-3">
            {u?.studentId} · {u?.course} · Year {u?.year}
          </p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
        {[
          ['Completed', returned.length],
          ['Late', late, late > 1 ? 'text-warning' : ''],
          ['Open', open],
          ['Overdue', overdue.length, overdue.length ? 'text-danger' : ''],
        ].map(([k, v, c]) => (
          <div key={k} className="rounded-xl bg-white py-2 ring-1 ring-line">
            <dt className="text-[11px] font-semibold text-ink-3">{k}</dt>
            <dd className={cn('num font-display text-lg font-extrabold', c)}>{v}</dd>
          </div>
        ))}
      </dl>
      {overdue.length > 0 && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-danger-soft px-3 py-2 text-[12.5px] font-medium text-danger">
          <TriangleExclamationPoint className="mt-px size-4 shrink-0" aria-hidden /> Currently has {overdue.map((l) => db.equipment.find((e) => e.id === l.equipmentId)?.name).join(', ')} overdue.
        </p>
      )}
    </div>
  );
}

function UnitAllocator({ loan, value, onChange }) {
  const db = useDb();
  const today = todayISO();
  const units = db.units.filter((u) => u.equipmentId === loan.equipmentId && u.status !== 'retired');
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">Allocate a unit</legend>
      <ul className="space-y-2">
        {units.map((u) => {
          const free = isUnitFree(db, u.id, loan.start, loan.end, { excludeLoanId: loan.id });
          const clash = db.loans.find((l) => l.unitId === u.id && l.id !== loan.id && HOLDING_STATUSES.includes(l.status) && rangesOverlap(loan.start, loan.end, l.start, effectiveEnd(l, today)));
          return (
            <li key={u.id}>
              <label className={cn('flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 ring-1 transition-colors', value === u.id ? 'bg-cobalt-50 ring-cobalt-500' : 'bg-white ring-line hover:ring-line-strong', !free && 'cursor-not-allowed bg-porcelain opacity-75')}>
                <input type="radio" name="unit" value={u.id} checked={value === u.id} disabled={!free} onChange={() => onChange(u.id)} className="size-4 accent-[#3155F5]" />
                <span className="font-mono text-[13px] font-bold">{u.assetTag}</span>
                <span className="text-[12.5px] text-ink-3">{conditionLabel(u.condition)}</span>
                <span className="ml-auto text-right text-[12px]">
                  {u.status === 'maintenance' ? (
                    <UnitStatusBadge status="maintenance" />
                  ) : free ? (
                    <span className="font-semibold text-success">Free for these dates</span>
                  ) : (
                    <span className="font-medium text-ink-3">
                      Held by <Link to={`/staff/loans/${clash?.id}`} className="font-mono font-semibold text-cobalt-600 hover:underline">{clash?.id}</Link> until {formatShortDate(effectiveEnd(clash, today))}
                    </span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

function RequestDetail({ loan, onDone }) {
  const db = useDb();
  const { eq, cat, loc, user } = useLookup();
  const e = eq(loan.equipmentId);
  const free = freeUnits(db, loan.equipmentId, loan.start, loan.end, { excludeLoanId: loan.id });
  const [unitId, setUnitId] = useState(free[0]?.id ?? '');
  const [remark, setRemark] = useState('');
  const [busy, setBusy] = useState(false);
  const [reject, setReject] = useState(false);
  const days = loanDays(loan.start, loan.end);
  const next = free.length === 0 ? nextAvailableRange(db, loan.equipmentId, days, loan.start, db.settings, undefined, { excludeLoanId: loan.id }) : null;
  const siblings = loan.groupId ? db.loans.filter((l) => l.groupId === loan.groupId && l.id !== loan.id) : [];

  useEffect(() => {
    setUnitId(free[0]?.id ?? '');
    setRemark('');
  }, [loan.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const approve = async () => {
    setBusy(true);
    try {
      await api.approveLoan(loan.id, { unitId, remark });
      toast.success(`Approved ${loan.id}`, { description: `${db.units.find((u) => u.id === unitId)?.assetTag} allocated to ${user(loan.userId).name}. They’ve been notified.` });
      onDone();
    } catch (err) {
      toast.error('Couldn’t approve', { description: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="flex items-start gap-4 border-b border-line p-5">
        <EquipmentImage equipment={e} tint={cat(e.category)?.tint} rounded="rounded-xl" className="aspect-[4/3] w-24 shrink-0" imgClassName="p-1.5" />
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[12px] font-semibold text-ink-3">{loan.id} · submitted {relativeTime(loan.createdAt)}</p>
          <h2 className="mt-0.5 truncate font-display text-lg font-bold">{e?.name ?? loan.equipmentId}</h2>
          <p className="text-[13px] text-ink-3">
            {loc(loan.locationId)?.name ?? loan.locationId} · max {e?.maxLoanDays ?? '—'} days
          </p>
        </div>
      </div>
      <div className="space-y-5 p-5">
        <BorrowerCard userId={loan.userId} />
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ['Collect', formatDayDate(loan.start), diffDays(todayISO(), loan.start) <= 1 ? 'text-cobalt-700' : ''],
            ['Return', formatDayDate(loan.end), ''],
            ['Duration', `${days} of ${e?.maxLoanDays ?? '—'} days`, days > (e?.maxLoanDays ?? 30) ? 'text-danger' : ''],
          ].map(([k, v, c]) => (
            <div key={k} className="rounded-xl bg-white p-3 ring-1 ring-line">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-4">{k}</p>
              <p className={cn('mt-0.5 text-sm font-bold', c)}>{v}</p>
            </div>
          ))}
        </div>
        <div>
          <p className="text-sm font-semibold">Purpose</p>
          <p className="mt-1 text-sm text-ink-2">{loan.purpose || '—'}</p>
          {(loan.project?.title || loan.project?.module || loan.project?.supervisor) && (
            <p className="mt-1.5 text-[13px] text-ink-3">{[PROJECT_TYPES.find((t) => t.id === loan.project.type)?.label, loan.project.title, loan.project.module, loan.project.supervisor && `Supervisor: ${loan.project.supervisor}`].filter(Boolean).join(' · ')}</p>
          )}
          {e?.requirements?.length > 0 && (
            <p className="mt-2 text-[12.5px] text-ink-3">
              <strong className="font-semibold text-ink-2">Item requires:</strong> {e.requirements.join('; ')}
            </p>
          )}
        </div>
        {siblings.length > 0 && (
          <p className="rounded-xl bg-butter-100 px-3.5 py-2.5 text-[13px] text-navy-800">
            Part of a kit request with {siblings.map((s) => eq(s.equipmentId).name).join(', ')}.
          </p>
        )}
        <UnitAllocator loan={loan} value={unitId} onChange={setUnitId} />
        {free.length === 0 && (
          <div className="rounded-xl bg-warning-soft px-4 py-3 text-[13px] text-warning">
            <p className="font-semibold">Every unit is allocated or in maintenance for these dates.</p>
            {next ? <p className="mt-0.5 text-ink-2">Next free window for {days} days: <strong>{formatRange(next.start, next.end)}</strong>. Suggest it in your rejection.</p> : <p className="mt-0.5 text-ink-2">No unit is free for {days} days in a row within the booking period.</p>}
          </div>
        )}
        <div>
          <label htmlFor="remark" className="mb-1.5 block text-sm font-semibold">
            Note to student <span className="font-normal text-ink-3">(optional)</span>
          </label>
          <Textarea id="remark" rows={2} value={remark} onChange={(ev) => setRemark(ev.target.value)} placeholder="e.g. Batteries charged. Please bring your own SD card." />
        </div>
      </div>
      <div className="sticky bottom-0 flex gap-2 border-t border-line bg-white/95 p-4 backdrop-blur">
        <Button variant="danger-soft" leftIcon={X} onClick={() => setReject(true)}>
          Reject
        </Button>
        <Button className="flex-1" leftIcon={Check} onClick={approve} loading={busy} disabled={!unitId}>
          Approve & allocate {db.units.find((u) => u.id === unitId)?.assetTag ?? ''}
        </Button>
      </div>
      {reject && <RejectDialog key={loan.id} loan={loan} open={reject} onClose={() => setReject(false)} onDone={onDone} />}
    </div>
  );
}

function ExtensionDetail({ loan }) {
  const { eq, user, unit } = useLookup();
  const db = useDb();
  const [open, setOpen] = useState(false);
  const free = isUnitFree(db, loan.unitId, loan.end < loan.extension.requestedEnd ? formatIsoPlus(loan.end) : loan.end, loan.extension.requestedEnd, { excludeLoanId: loan.id });
  return (
    <div className="space-y-5 p-5">
      <div>
        <p className="font-mono text-[12px] font-semibold text-ink-3">{loan.id} · {unit(loan.unitId)?.assetTag}</p>
        <h2 className="font-display text-lg font-bold">{eq(loan.equipmentId).name}</h2>
      </div>
      <BorrowerCard userId={loan.userId} />
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-white p-3 ring-1 ring-line">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-4">Current return</p>
          <p className="mt-0.5 text-sm font-bold">{formatDayDate(loan.end)}</p>
        </div>
        <div className="rounded-xl bg-cobalt-50 p-3 ring-1 ring-cobalt-200">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-cobalt-700">Requested</p>
          <p className="mt-0.5 text-sm font-bold">{formatDayDate(loan.extension.requestedEnd)}</p>
        </div>
      </div>
      <p className="rounded-xl bg-mist px-4 py-3 text-sm text-ink-2">“{loan.extension.reason}” — {user(loan.userId).firstName}</p>
      <p className={cn('flex items-center gap-2 text-sm font-semibold', free ? 'text-success' : 'text-danger')}>
        {free ? <Check className="size-4" aria-hidden /> : <Ban className="size-4" aria-hidden />}
        {free ? 'Unit is free for the extra days' : 'Unit is booked by someone else during the extra days'}
      </p>
      <Button className="w-full" onClick={() => setOpen(true)}>
        Review extension
      </Button>
      {open && <ExtensionDecision loan={loan} open={open} onClose={() => setOpen(false)} />}
    </div>
  );
}
function formatIsoPlus(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export default function ApprovalsPage() {
  const db = useDb();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') === 'extensions' ? 'extensions' : 'requests';
  const today = todayISO();
  const isHttp = config.apiMode === 'http';
  const loansStatus = useDataStatus('staffLoans');
  useDocumentTitle('Approval queue');

  const overdueUsers = useMemo(() => new Set(db.loans.filter((l) => effectiveStatus(l, today) === 'overdue').map((l) => l.userId)), [db, today]);
  const pending = useMemo(() => db.loans.filter((l) => l.status === 'pending').sort((a, b) => a.start.localeCompare(b.start) || a.createdAt.localeCompare(b.createdAt)), [db]);
  const extensions = useMemo(() => db.loans.filter((l) => l.status === 'on_loan' && l.extension?.status === 'pending'), [db]);
  const list = tab === 'requests' ? pending : extensions;
  const selectedId = sp.get('loan');
  const selected = list.find((l) => l.id === selectedId) ?? list[0] ?? null;

  if (isHttp && loansStatus.loading && !loansStatus.loaded) return <ApiLoadingBlock label="Loading approval queue" />;
  if (isHttp && loansStatus.error) return <ApiErrorBanner message={loansStatus.error} onRetry={() => useApiData.getState().ensureStaffLoans(true)} />;
  const select = (id) => {
    const next = new URLSearchParams(sp);
    next.set('loan', id);
    setSp(next, { replace: true });
  };
  const afterDecision = () => {
    const idx = list.findIndex((l) => l.id === selected?.id);
    const nextItem = list[idx + 1] ?? list[idx - 1];
    const next = new URLSearchParams(sp);
    if (nextItem) next.set('loan', nextItem.id);
    else next.delete('loan');
    setSp(next, { replace: true });
  };

  return (
    <div>
      <StaffHeader title="Approval Queue" description="Oldest collection dates first. Approving allocates a specific physical unit." />
      <Tabs
        value={tab}
        onChange={(t) => setSp(t === 'extensions' ? { tab: t } : {}, { replace: true })}
        tabs={[
          { id: 'requests', label: 'Borrowing requests', count: pending.length },
          { id: 'extensions', label: 'Extension requests', count: extensions.length },
        ]}
      />
      {list.length === 0 ? (
        <Panel className="mt-5">
          <EmptyState mood="happy" title="Queue cleared" description="No requests are waiting. New ones will appear here automatically." />
        </Panel>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          <Panel className="overflow-hidden lg:sticky lg:top-20 lg:self-start">
            <ul className="divide-y divide-line lg:max-h-[calc(100dvh-220px)] lg:overflow-y-auto" aria-label="Queue">
              {list.map((l) => (
                <QueueItem
                  key={l.id}
                  loan={l}
                  active={selected?.id === l.id}
                  onSelect={() => select(l.id)}
                  flags={{
                    ext: tab === 'extensions',
                    conflict: tab === 'requests' && freeUnits(db, l.equipmentId, l.start, l.end, { excludeLoanId: l.id }).length === 0,
                    overdue: overdueUsers.has(l.userId),
                    urgent: tab === 'requests' && diffDays(today, l.start) <= 1,
                  }}
                />
              ))}
            </ul>
          </Panel>
          <Panel className="overflow-hidden">
            <AnimatePresence mode="wait">
              {selected && (
                <motion.div key={selected.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
                  {tab === 'requests' ? <RequestDetail loan={selected} onDone={afterDecision} /> : <ExtensionDetail loan={selected} />}
                </motion.div>
              )}
            </AnimatePresence>
          </Panel>
        </div>
      )}
      <p className="mt-6 flex items-center gap-2 text-[12.5px] text-ink-4">
        <Clock3 className="size-3.5" aria-hidden /> Unapproved requests expire automatically on their collection date. <Package className="ml-2 size-3.5" aria-hidden /> Kit items are approved individually.
      </p>
    </div>
  );
}
