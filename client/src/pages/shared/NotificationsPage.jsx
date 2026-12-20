import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Bell, CheckCheck, CircleCheck, CircleX, Clock3, TriangleExclamationPoint, Inbox, Sparkles, Package, Undo2, CalendarPlus, Funnel, Settings2, Send } from 'lucide-react';
import { useDb, useMyNotifications } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useCurrentUser } from '@/store/session';
import { api } from '@/services';
import { upcomingReminders } from '@/domain/automations';
import { formatDayDate, relativeTime, toSGDate, todayISO } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { PageHeader, EmptyState, Card } from '@/components/ui/Misc';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Menu } from '@/components/ui/Menu';
import { Badge } from '@/components/ui/Badge';

const TYPE = {
  approved: { icon: CircleCheck, tone: 'bg-success-soft text-success', group: 'loans' },
  ready: { icon: Package, tone: 'bg-cobalt-50 text-cobalt-600', group: 'loans' },
  collected: { icon: Package, tone: 'bg-cobalt-50 text-cobalt-600', group: 'loans' },
  rejected: { icon: CircleX, tone: 'bg-danger-soft text-danger', group: 'requests' },
  submitted: { icon: Inbox, tone: 'bg-mist text-ink-2', group: 'requests' },
  cancelled: { icon: CircleX, tone: 'bg-mist text-ink-2', group: 'requests' },
  request: { icon: Inbox, tone: 'bg-cobalt-50 text-cobalt-600', group: 'requests' },
  collection_reminder: { icon: Clock3, tone: 'bg-butter-100 text-butter-600', group: 'reminders' },
  return_reminder: { icon: Clock3, tone: 'bg-warning-soft text-warning', group: 'reminders' },
  overdue: { icon: TriangleExclamationPoint, tone: 'bg-danger-soft text-danger', group: 'reminders' },
  returned: { icon: Undo2, tone: 'bg-success-soft text-success', group: 'loans' },
  extension: { icon: CalendarPlus, tone: 'bg-cobalt-50 text-cobalt-600', group: 'loans' },
  new_equipment: { icon: Sparkles, tone: 'bg-butter-100 text-butter-600', group: 'equipment' },
  waitlist: { icon: Sparkles, tone: 'bg-butter-100 text-butter-600', group: 'equipment' },
};
const FILTERS = [
  { id: 'all', label: 'All notifications' },
  { id: 'unread', label: 'Unread only' },
  { id: 'requests', label: 'Requests' },
  { id: 'loans', label: 'Loans & collections' },
  { id: 'reminders', label: 'Reminders & overdue' },
  { id: 'equipment', label: 'New equipment & waitlist' },
];

export default function NotificationsPage() {
  const user = useCurrentUser();
  const db = useDb();
  const notes = useMyNotifications();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  useDocumentTitle('Notifications');
  const isStaff = user.role === 'staff';
  const unread = notes.filter((n) => !n.read);
  const rows = notes.filter((n) => (filter === 'all' ? true : filter === 'unread' ? !n.read : TYPE[n.type]?.group === filter));
  const today = todayISO();
  const groups = [
    { label: 'Today', items: rows.filter((n) => toSGDate(n.at) === today) },
    { label: 'Earlier', items: rows.filter((n) => toSGDate(n.at) !== today) },
  ].filter((g) => g.items.length);

  const upcoming = useMemo(() => {
    const all = upcomingReminders(db, today, 7);
    return isStaff ? all : all.filter((r) => r.loan.userId === user.id);
  }, [db, today, isStaff, user.id]);

  const open = (n) => {
    if (!n.read) api.markNotificationsRead([n.id]);
    if (n.link) navigate(n.link);
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        description={unread.length ? `${unread.length} unread` : 'You’re all caught up.'}
        actions={
          <>
            <Menu
              trigger={
                <Button variant="secondary" leftIcon={Funnel}>
                  {FILTERS.find((f) => f.id === filter).label}
                </Button>
              }
              items={FILTERS.map((f) => ({ label: f.label, onSelect: () => setFilter(f.id), active: filter === f.id }))}
            />
            <Button variant="secondary" leftIcon={CheckCheck} disabled={!unread.length} onClick={() => api.markNotificationsRead(unread.map((n) => n.id))}>
              Mark all as read
            </Button>
            {!isStaff && (
              <ButtonLink to="/app/preferences" variant="ghost" leftIcon={Settings2}>
                Preferences
              </ButtonLink>
            )}
          </>
        }
      />

      <div className="mt-8 grid gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          {groups.length === 0 ? (
            <EmptyState title="No notifications here" description={filter === 'all' ? 'Approvals, reminders and new equipment will appear here.' : 'Try a different filter.'} />
          ) : (
            groups.map((g) => (
              <section key={g.label} className="mb-8" aria-label={g.label}>
                <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-wider text-ink-4">{g.label}</h2>
                <ul className="divide-y divide-line overflow-hidden rounded-[22px] bg-white ring-1 ring-line">
                  {g.items.map((n) => {
                    const t = TYPE[n.type] ?? { icon: Bell, tone: 'bg-mist text-ink-2' };
                    return (
                      <li key={n.id}>
                        <button type="button" onClick={() => open(n)} className={cn('flex w-full gap-4 px-4 py-4 text-left transition-colors hover:bg-porcelain sm:px-5', !n.read && 'bg-cobalt-50/40')}>
                          <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', t.tone)}>
                            <t.icon className="size-[18px]" aria-hidden />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className={cn('text-[15px]', n.read ? 'font-semibold text-ink-2' : 'font-bold text-ink')}>{n.title}</span>
                              {n.simulated && <Badge size="sm" tone="neutral">Simulated</Badge>}
                            </span>
                            <span className="mt-0.5 block text-sm text-ink-3">{n.body}</span>
                            <span className="mt-1 block text-[12px] font-medium text-ink-4">{relativeTime(n.at)}</span>
                          </span>
                          {!n.read && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-cobalt-500" aria-label="Unread" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </div>
        <aside>
          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Send className="size-4 text-cobalt-500" aria-hidden />
              <h2 className="font-display text-base font-bold">Reminder preview</h2>
            </div>
            <p className="mt-1.5 text-[13px] text-ink-3">What the daily scheduler will send in the next 7 days. Simulated in this demo — EventBridge Scheduler + SNS will deliver these in production.</p>
            {upcoming.length === 0 ? (
              <p className="mt-4 rounded-xl bg-mist px-3 py-3 text-sm text-ink-3">No reminders scheduled.</p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {upcoming.slice(0, 8).map((r, i) => {
                  const e = db.equipment.find((x) => x.id === r.loan.equipmentId);
                  const u = db.users.find((x) => x.id === r.loan.userId);
                  return (
                    <li key={i} className="rounded-xl bg-porcelain px-3 py-2.5 ring-1 ring-line">
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn('text-[12px] font-bold', r.kind.startsWith('Overdue') ? 'text-danger' : 'text-ink-2')}>{r.kind}</span>
                        <span className="text-[12px] text-ink-4">{r.when === today ? 'Today, 8:00 am' : `${formatDayDate(r.when)}, 8:00 am`}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[13px] font-medium">{e?.name}</p>
                      {isStaff && <p className="truncate text-[12px] text-ink-3">{u?.name} · {r.loan.id}</p>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
