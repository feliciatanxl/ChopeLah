import { useMemo } from 'react';
import { Link } from 'react-router';
import { Boxes, CircleCheck, Package, Inbox, TriangleExclamationPoint, Wrench, ArrowRight, CalendarPlus, Ban, Clock3 } from 'lucide-react';
import { useDataStatus, useDb, useLookup } from '@/hooks/useData';
import { config } from '@/services';
import { useApiData } from '@/store/apiData';
import { ApiErrorBanner, ApiLoadingBlock } from '@/components/ui/ApiState';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useCurrentUser } from '@/store/session';
import { attentionItems, inventorySummary, loanSummary, topCategories, upcomingSchedule, utilisationByCategory, weeklyTrend } from '@/domain/stats';
import { formatDayDate, formatShortDate, greeting, relativeTime, todayISO, diffDays } from '@/lib/dates';
import { cn, pluralise } from '@/lib/utils';
import { StaffHeader, Panel, Kpi, PersonCell } from '@/features/staff/StaffUI';
import { TrendChart, BarsChart } from '@/features/staff/Charts';
import { StatusBadge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';

const ATTN = {
  overdue: { icon: TriangleExclamationPoint, tone: 'bg-danger-soft text-danger', label: (it, l) => `${l.eq(it.loan.equipmentId).name} is ${it.days} day${it.days > 1 ? 's' : ''} overdue`, sub: (it, l) => `${l.user(it.loan.userId).name} · ${it.loan.id}`, to: (it) => `/staff/loans/${it.loan.id}` },
  conflict: { icon: Ban, tone: 'bg-warning-soft text-warning', label: (it, l) => `No free unit for ${l.eq(it.loan.equipmentId).name}`, sub: (it, l) => `${l.user(it.loan.userId).name} requested ${formatShortDate(it.loan.start)} – ${formatShortDate(it.loan.end)}`, to: (it) => `/staff/approvals?loan=${it.loan.id}` },
  urgent: { icon: Clock3, tone: 'bg-cobalt-50 text-cobalt-600', label: (it) => `Pending request starts ${diffDays(todayISO(), it.loan.start) <= 0 ? 'today' : 'tomorrow'}`, sub: (it, l) => `${l.eq(it.loan.equipmentId).name} · ${l.user(it.loan.userId).name}`, to: (it) => `/staff/approvals?loan=${it.loan.id}` },
  extension: { icon: CalendarPlus, tone: 'bg-cobalt-50 text-cobalt-600', label: (it, l) => `Extension request · ${l.eq(it.loan.equipmentId).name}`, sub: (it, l) => `${l.user(it.loan.userId).name} → ${formatShortDate(it.loan.extension.requestedEnd)}`, to: (it) => `/staff/approvals?tab=extensions&loan=${it.loan.id}` },
  maintenance: { icon: Wrench, tone: 'bg-mist text-ink-2', label: (it) => `${it.unit.assetTag} in maintenance`, sub: (it, l) => `${l.eq(it.unit.equipmentId).name} · ${it.unit.maintenance?.reason ?? ''}`, to: () => '/staff/maintenance' },
};

export default function DashboardPage() {
  const db = useDb();
  const user = useCurrentUser();
  const lookup = useLookup();
  const today = todayISO();
  const isHttp = config.apiMode === 'http';
  const loansStatus = useDataStatus('staffLoans');
  const invStatus = useDataStatus('staffInventory');
  useDocumentTitle('Staff dashboard');

  const inv = useMemo(() => inventorySummary(db, today), [db, today]);
  const ls = useMemo(() => loanSummary(db, today), [db, today]);
  const trend = useMemo(() => weeklyTrend(db, 10, today), [db, today]);
  const util = useMemo(() => utilisationByCategory(db, 30, today).sort((a, b) => b.utilisation - a.utilisation), [db, today]);
  const cats = useMemo(() => topCategories(db, 60, today), [db, today]);
  const sched = useMemo(() => upcomingSchedule(db, 2, today), [db, today]);
  const attention = useMemo(() => attentionItems(db, today), [db, today]);
  const activity = db.audit.slice(0, 8);

  if (isHttp && (loansStatus.loading || invStatus.loading) && !loansStatus.loaded) {
    return <ApiLoadingBlock label="Loading staff dashboard" />;
  }
  if (isHttp && (loansStatus.error || invStatus.error)) {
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
        title={`${greeting()}, ${user.firstName || user.name || 'Staff'}`}
        description={`${formatDayDate(today)} · ${(db.campuses ?? []).find((c) => c.id === user?.campusId)?.name || 'Campus'} · ${pluralise(ls.pending, 'request')} and ${pluralise(ls.extensions, 'extension')} waiting, ${pluralise(sched.collections.filter((l) => l.start <= today).length, 'collection')} and ${pluralise(ls.dueToday, 'return')} due today.`}
        actions={
          <>
            <ButtonLink to="/staff/inventory/new" variant="secondary">
              Add equipment
            </ButtonLink>
            <ButtonLink to={ls.pending || !ls.extensions ? '/staff/approvals' : '/staff/approvals?tab=extensions'} rightIcon={ArrowRight}>
              {ls.queue ? `Open approval queue (${ls.queue})` : 'Approval queue'}
            </ButtonLink>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Total units" value={inv.total} hint={`${inv.models} models`} icon={Boxes} to="/staff/inventory" />
        <Kpi label="Available now" value={inv.available} hint={`${inv.total ? Math.round((inv.available / inv.total) * 100) : 0}% of fleet`} icon={CircleCheck} tone="success" to="/staff/inventory?status=available" />
        <Kpi label="Active loans" value={ls.active} hint={`${inv.reserved} reserved today`} icon={Package} to="/staff/loans" />
        <div className="rounded-2xl bg-white p-4 ring-1 ring-line">
          <div className="flex items-center justify-between gap-2">
            <Link to="/staff/approvals" className="text-[12.5px] font-semibold text-ink-3 hover:text-ink">
              Approval queue
            </Link>
            <Inbox className="size-4 text-cobalt-600" aria-hidden />
          </div>
          <p className="num mt-2 font-display text-[28px] font-extrabold leading-none text-cobalt-600" aria-label={`${ls.queue} items in the approval queue`}>
            {ls.queue}
          </p>
          <p className="mt-1.5 flex flex-wrap gap-x-2 text-[12px] text-ink-3">
            <Link to="/staff/approvals" className="hover:text-cobalt-700 hover:underline">
              {pluralise(ls.pending, 'request')}
            </Link>
            <span aria-hidden>·</span>
            <Link to="/staff/approvals?tab=extensions" className="hover:text-cobalt-700 hover:underline">
              {pluralise(ls.extensions, 'extension')}
            </Link>
          </p>
        </div>
        <Kpi label="Overdue" value={ls.overdue} hint={ls.overdue ? 'Needs follow-up' : 'All on time'} icon={TriangleExclamationPoint} tone={ls.overdue ? 'danger' : 'default'} to="/staff/overdue" />
        <Kpi label="In maintenance" value={inv.maintenance} hint="Unavailable to lend" icon={Wrench} tone={inv.maintenance ? 'warning' : 'default'} to="/staff/maintenance" />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Panel title="Needs attention" description="Prioritised by urgency" action={<span className="num rounded-md bg-mist px-2 py-0.5 text-xs font-bold text-ink-2">{attention.length}</span>}>
          {attention.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-ink-3">Nothing needs attention. Shiok.</p>
          ) : (
            <ul className="max-h-[360px] divide-y divide-line overflow-y-auto">
              {attention.slice(0, 10).map((it, i) => {
                const m = ATTN[it.kind];
                return (
                  <li key={i}>
                    <Link to={m.to(it)} className="flex items-center gap-3 px-5 py-3 hover:bg-porcelain">
                      <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', m.tone)}>
                        <m.icon className="size-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-semibold">{m.label(it, lookup)}</span>
                        <span className="block truncate text-[12.5px] text-ink-3">{m.sub(it, lookup)}</span>
                      </span>
                      <ArrowRight className="size-4 shrink-0 text-ink-4" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Today & tomorrow" description="Collections and returns at all counters" bodyClassName="grid divide-y divide-line sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          {[
            ['Collections', sched.collections, '/staff/collections', (l) => (l.start <= today ? 'Today' : formatShortDate(l.start))],
            ['Returns', sched.returns, '/staff/returns', (l) => (l.end < today ? `${diffDays(l.end, today)}d late` : l.end === today ? 'Today' : formatShortDate(l.end))],
          ].map(([title, rows, to, when]) => (
            <div key={title} className="min-w-0">
              <div className="flex items-center justify-between px-5 pb-1 pt-3.5">
                <h3 className="text-[12px] font-semibold uppercase tracking-wider text-ink-3">{title}</h3>
                <Link to={to} className="text-[12.5px] font-semibold text-cobalt-600 hover:underline">
                  Open
                </Link>
              </div>
              {rows.length === 0 ? (
                <p className="px-5 py-6 text-sm text-ink-3">None scheduled.</p>
              ) : (
                <ul className="max-h-[300px] overflow-y-auto px-2 pb-2">
                  {rows.slice(0, 6).map((l) => (
                    <li key={l.id}>
                      <Link to={`/staff/loans/${l.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-porcelain">
                        <EquipmentImage equipment={lookup.eq(l.equipmentId)} tint={lookup.cat(lookup.eq(l.equipmentId).category)?.tint} rounded="rounded-lg" className="size-9 shrink-0" imgClassName="p-0.5" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-semibold">{lookup.eq(l.equipmentId).name}</span>
                          <span className="block truncate text-[12px] text-ink-3">{lookup.user(l.userId).name} · {lookup.unit(l.unitId)?.assetTag}</span>
                        </span>
                        <span className={cn('shrink-0 text-[12px] font-semibold', when(l).includes('late') ? 'text-danger' : 'text-ink-2')}>{when(l)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="Borrowing trend" description="Requests submitted vs items collected, last 10 weeks" bodyClassName="p-4">
          <TrendChart data={trend} desc={`Weekly requests over 10 weeks. Latest week: ${trend.at(-1)?.requests ?? 0} requests, ${trend.at(-1)?.loans ?? 0} collections.`} />
        </Panel>
        <Panel title="Most borrowed categories" description="Loans in the last 60 days" bodyClassName="p-4">
          <BarsChart data={cats} dataKey="loans" desc="Loans by category" highlight={3} height={260} />
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="Utilisation" description="Share of unit-days on loan, last 30 days" bodyClassName="p-4">
          <BarsChart data={util} dataKey="utilisation" suffix="%" desc="Utilisation by category" highlight={3} height={260} />
        </Panel>
        <Panel title="Recent activity" action={<Link to="/staff/audit" className="text-[12.5px] font-semibold text-cobalt-600 hover:underline">Audit log</Link>}>
          <ul className="divide-y divide-line">
            {activity.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-5 py-2.5">
                <PersonCell user={db.users.find((u) => u.id === a.userId) ?? { name: a.userName, avatarHue: 0 }} sub={relativeTime(a.at)} />
                <span className="ml-auto min-w-0 text-right">
                  <span className="block truncate text-[13px] font-medium">{a.action}</span>
                  <span className="block truncate font-mono text-[11.5px] text-ink-3">{a.loanId ?? lookup.unit(a.unitId)?.assetTag ?? ''}</span>
                </span>
                {a.to && ['pending', 'approved', 'ready', 'on_loan', 'returned', 'rejected', 'cancelled', 'overdue'].includes(a.to) && <StatusBadge status={a.to} short size="sm" className="hidden sm:inline-flex" />}
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
