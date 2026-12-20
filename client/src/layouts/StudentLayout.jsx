import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { House, Search, Heart, Inbox, Package, RotateCcwClock, Bell, UserRound, SlidersHorizontal, CircleQuestionMark, LogOut, Menu as MenuIcon, LayoutGrid } from 'lucide-react';
import { motion } from 'motion/react';
import { Logo } from '@/components/brand/Logo';
import { Mascot } from '@/components/brand/Mascot';
import { Avatar } from '@/components/ui/Misc';
import { Menu } from '@/components/ui/Menu';
import { Drawer } from '@/components/ui/Overlay';
import { IconButton } from '@/components/ui/Button';
import { SearchBox } from '@/components/equipment/SearchBox';
import { useCurrentUser } from '@/store/session';
import { useMyLoans, useMyNotifications } from '@/hooks/useData';
import { signOut } from '@/services/auth';
import { cn } from '@/lib/utils';

function useNavGroups() {
  const loans = useMyLoans();
  const notes = useMyNotifications();
  const pending = loans.filter((l) => l.status === 'pending').length;
  const active = loans.filter((l) => ['approved', 'ready', 'on_loan'].includes(l.status)).length;
  const overdue = loans.some((l) => l.eff === 'overdue');
  const unread = notes.filter((n) => !n.read).length;
  return {
    unread,
    groups: [
      {
        label: 'Explore',
        items: [
          { to: '/app', label: 'Home', icon: House, end: true },
          { to: '/browse', label: 'Browse Equipment', icon: Search, match: ['/browse', '/equipment', '/kits'] },
          { to: '/app/favourites', label: 'Favourites', icon: Heart },
        ],
      },
      {
        label: 'My ChopeLah',
        items: [
          { to: '/app/requests', label: 'My Requests', icon: Inbox, count: pending || null },
          { to: '/app/loans', label: 'My Loans', icon: Package, count: active || null, alert: overdue },
          { to: '/app/history', label: 'Borrowing History', icon: RotateCcwClock },
          { to: '/app/notifications', label: 'Notifications', icon: Bell, count: unread || null },
        ],
      },
    ],
  };
}

function SideLink({ item, onNavigate }) {
  const { pathname } = useLocation();
  const Icon = item.icon;
  const matched = item.match?.some((m) => pathname.startsWith(m));
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'group relative flex h-10 items-center gap-3 rounded-xl px-3 font-display text-[14px] font-semibold transition-colors',
          isActive || matched ? 'text-cobalt-700' : 'text-ink-2 hover:bg-mist hover:text-ink',
        )
      }
    >
      {({ isActive }) => (
        <>
          {(isActive || matched) && <motion.span layoutId="student-nav" className="absolute inset-0 rounded-xl bg-cobalt-50" transition={{ type: 'spring', stiffness: 500, damping: 42 }} />}
          <Icon className="relative size-[18px] shrink-0" aria-hidden />
          <span className="relative flex-1 truncate">{item.label}</span>
          {item.count != null && (
            <span className={cn('num relative grid h-5 min-w-5 place-items-center rounded-md px-1.5 text-[11px] font-bold', item.alert ? 'bg-danger text-white' : 'bg-white text-ink-2 ring-1 ring-line')}>{item.count}</span>
          )}
        </>
      )}
    </NavLink>
  );
}

export function StudentLayout() {
  const user = useCurrentUser();
  const { groups, unread } = useNavGroups();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => setDrawer(false), [location.pathname]);

  const doSignOut = () => {
    signOut();
    navigate('/');
  };
  const accountItems = [
    { label: 'Profile', icon: UserRound, to: '/app/profile' },
    { label: 'Preferences', icon: SlidersHorizontal, to: '/app/preferences' },
    { label: 'Help & Support', icon: CircleQuestionMark, to: '/help' },
    { type: 'separator' },
    { label: 'Sign Out', icon: LogOut, onSelect: doSignOut },
  ];

  const sidebar = (onNavigate) => (
    <nav aria-label="Student" className="flex flex-col gap-6">
      {groups.map((g) => (
        <div key={g.label}>
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-4">{g.label}</p>
          <div className="space-y-0.5">
            {g.items.map((it) => (
              <SideLink key={it.to} item={it} onNavigate={onNavigate} />
            ))}
          </div>
        </div>
      ))}
    </nav>
  );

  if (!user) return null;
  return (
    <div className="min-h-dvh bg-porcelain lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-white px-3 py-5 lg:flex">
        <Link to="/app" className="mb-7 px-3" aria-label="ChopeLah home">
          <Logo size={32} />
        </Link>
        {sidebar()}
        <Link to="/help" className="group mt-auto flex items-center gap-3 rounded-2xl bg-butter-100 p-3 transition-colors hover:bg-butter-200">
          <Mascot size={44} mood="wink" blink={false} />
          <span className="min-w-0">
            <span className="block text-[13px] font-bold text-navy-900">Need a hand?</span>
            <span className="block text-xs text-navy-700">Rules, counters & FAQs</span>
          </span>
        </Link>
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-line bg-white/85 backdrop-blur-xl">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <Link to="/app" className="lg:hidden" aria-label="ChopeLah home">
              <Logo size={30} wordmark={false} />
            </Link>
            <SearchBox size="sm" className="max-w-[460px] flex-1" placeholder="Search equipment" />
            <div className="ml-auto flex items-center gap-1.5">
              <IconButton label={`Notifications${unread ? `, ${unread} unread` : ''}`} icon={Bell} badge={unread} onClick={() => navigate('/app/notifications')} />
              <Menu
                trigger={
                  <button type="button" className="flex items-center gap-2.5 rounded-full p-0.5 pr-1 transition-colors hover:bg-mist sm:pr-3" aria-label="Account menu">
                    <Avatar user={user} size={34} />
                    <span className="hidden text-left sm:block">
                      <span className="block text-[13px] font-bold leading-tight">{user.firstName || user.name || 'Student'}</span>
                      {user.studentId && <span className="block text-[11px] leading-tight text-ink-3">{user.studentId}</span>}
                    </span>
                  </button>
                }
                header={
                  <div className="px-3 pb-2 pt-2">
                    <p className="text-sm font-bold">{user.name || 'Student'}</p>
                    {(user.course || user.email) && <p className="truncate text-xs text-ink-3">{user.course || user.email}</p>}
                  </div>
                }
                items={[{ type: 'separator' }, ...accountItems]}
              />
            </div>
          </div>
        </header>

        <main id="main" className="min-w-0 flex-1 px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
          <div className="mx-auto max-w-[1180px]">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {[
            { to: '/app', label: 'Home', icon: House, end: true },
            { to: '/browse', label: 'Browse', icon: LayoutGrid, match: ['/browse', '/equipment', '/kits'] },
            { to: '/app/loans', label: 'Loans', icon: Package, alert: groups[1].items[1].alert },
            { to: '/app/notifications', label: 'Alerts', icon: Bell, count: unread },
          ].map((it) => (
            <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => cn('relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold', isActive || it.match?.some((m) => location.pathname.startsWith(m)) ? 'text-cobalt-600' : 'text-ink-3')}>
              <span className="relative">
                <it.icon className="size-[22px]" aria-hidden />
                {(it.count > 0 || it.alert) && <span className="absolute -right-1 -top-0.5 size-2.5 rounded-full bg-danger ring-2 ring-white" />}
              </span>
              {it.label}
            </NavLink>
          ))}
          <button type="button" onClick={() => setDrawer(true)} className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold text-ink-3">
            <MenuIcon className="size-[22px]" aria-hidden />
            More
          </button>
        </div>
      </nav>
      <Drawer open={drawer} onClose={() => setDrawer(false)} side="left" width="max-w-[320px]" title="ChopeLah">
        <div className="flex items-center gap-3 border-b border-line px-6 py-4">
          <Avatar user={user} size={40} />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{user.name || 'Student'}</p>
            {(user.studentId || user.email) && <p className="truncate text-xs text-ink-3">{user.studentId || user.email}</p>}
          </div>
        </div>
        <div className="p-3">{sidebar(() => setDrawer(false))}</div>
        <div className="border-t border-line p-3">
          {accountItems.filter((a) => a.type !== 'separator').map((a) =>
            a.to ? (
              <Link key={a.label} to={a.to} className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-ink-2 hover:bg-mist">
                <a.icon className="size-[18px]" aria-hidden /> {a.label}
              </Link>
            ) : (
              <button key={a.label} type="button" onClick={a.onSelect} className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-ink-2 hover:bg-mist">
                <a.icon className="size-[18px]" aria-hidden /> {a.label}
              </button>
            ),
          )}
        </div>
      </Drawer>
    </div>
  );
}
