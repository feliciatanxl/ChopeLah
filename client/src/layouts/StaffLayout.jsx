import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import {
  LayoutDashboard, ChartColumn, Boxes, Layers, Wrench, Inbox, Package, PackageCheck, Undo2, TriangleExclamationPoint,
  Users, Bell, ScrollText, Settings, LogOut, Menu as MenuIcon, Search, ExternalLink, Command,
} from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { DemoMenu } from '@/components/demo/DemoMenu';
import { Avatar } from '@/components/ui/Misc';
import { Menu } from '@/components/ui/Menu';
import { Drawer } from '@/components/ui/Overlay';
import { IconButton } from '@/components/ui/Button';
import { useCurrentUser } from '@/store/session';
import { useDb, useMyNotifications } from '@/hooks/useData';
import { signOut } from '@/services/auth';
import { config } from '@/services/config';
import { loanSummary } from '@/domain/stats';
import { cn } from '@/lib/utils';

function useStaffNav() {
  const db = useDb();
  const s = useMemo(() => loanSummary(db), [db]);
  const maint = db.units.filter((u) => u.status === 'maintenance').length;
  return [
    { label: 'Overview', items: [{ to: '/staff', label: 'Dashboard', icon: LayoutDashboard, end: true }, { to: '/staff/analytics', label: 'Analytics', icon: ChartColumn }] },
    {
      label: 'Equipment',
      items: [
        { to: '/staff/inventory', label: 'Inventory', icon: Boxes },
        { to: '/staff/categories', label: 'Categories', icon: Layers },
        { to: '/staff/maintenance', label: 'Maintenance', icon: Wrench, count: maint || null },
      ],
    },
    {
      label: 'Loan Management',
      items: [
        { to: '/staff/approvals', label: 'Approval Queue', icon: Inbox, count: s.queue || null, countLabel: `${s.pending} requests, ${s.extensions} extensions`, tone: 'brand' },
        { to: '/staff/loans', label: 'Active Loans', icon: Package },
        { to: '/staff/collections', label: 'Collections', icon: PackageCheck, count: s.toCollect || null },
        { to: '/staff/returns', label: 'Returns', icon: Undo2, count: s.dueToday || null },
        { to: '/staff/overdue', label: 'Overdue Loans', icon: TriangleExclamationPoint, count: s.overdue || null, tone: 'danger' },
      ],
    },
    {
      label: 'Administration',
      items: [
        { to: '/staff/users', label: 'Users', icon: Users },
        { to: '/staff/notifications', label: 'Notifications', icon: Bell },
        { to: '/staff/audit', label: 'Audit Logs', icon: ScrollText },
        { to: '/staff/settings', label: 'Settings', icon: Settings },
      ],
    },
  ];
}

function NavItem({ it, onNavigate }) {
  return (
    <NavLink
      to={it.to}
      end={it.end}
      onClick={onNavigate}
      className={({ isActive }) => cn('relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors', isActive ? 'text-white' : 'text-white/60 hover:bg-white/5 hover:text-white')}
    >
      {({ isActive }) => (
        <>
          {isActive && <motion.span layoutId="staff-nav" className="absolute inset-0 rounded-lg bg-white/10 ring-1 ring-white/10" transition={{ type: 'spring', stiffness: 500, damping: 42 }} />}
          {isActive && <span className="absolute left-0 top-2 h-5 w-[3px] rounded-r bg-butter-300" aria-hidden />}
          <it.icon className="relative size-[17px] shrink-0" aria-hidden />
          <span className="relative flex-1 truncate">{it.label}</span>
          {it.count != null && <span title={it.countLabel} aria-label={it.countLabel ?? `${it.count}`} className={cn('num relative grid h-5 min-w-5 place-items-center rounded-md px-1.5 text-[11px] font-bold', it.tone === 'danger' ? 'bg-danger text-white' : it.tone === 'brand' ? 'bg-butter-300 text-navy-900' : 'bg-white/10 text-white/80')}>{it.count}</span>}
        </>
      )}
    </NavLink>
  );
}

/** Global search across loan references, asset tags, serials, equipment and people. */
function StaffSearch() {
  const db = useDb();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    const out = [];
    db.loans.filter((l) => l.id.toLowerCase().includes(s)).slice(0, 4).forEach((l) => out.push({ k: l.id, label: l.id, sub: db.equipment.find((e) => e.id === l.equipmentId)?.name, to: `/staff/loans/${l.id}`, type: 'Loan' }));
    db.units.filter((u) => u.assetTag.toLowerCase().includes(s) || u.serial.toLowerCase().includes(s)).slice(0, 4).forEach((u) => out.push({ k: u.id, label: u.assetTag, sub: `${db.equipment.find((e) => e.id === u.equipmentId)?.name} · ${u.serial}`, to: `/staff/inventory/${u.equipmentId}?unit=${u.id}`, type: 'Unit' }));
    db.equipment.filter((e) => e.name.toLowerCase().includes(s)).slice(0, 4).forEach((e) => out.push({ k: e.id, label: e.name, sub: e.brand, to: `/staff/inventory/${e.id}`, type: 'Model' }));
    db.users.filter((u) => u.name.toLowerCase().includes(s) || (u.studentId ?? '').toLowerCase().includes(s)).slice(0, 3).forEach((u) => out.push({ k: u.id, label: u.name, sub: u.studentId ?? u.title, to: `/staff/users?u=${u.id}`, type: 'Person' }));
    return out;
  }, [db, q]);
  const go = (r) => {
    setOpen(false);
    setQ('');
    navigate(r.to);
  };
  return (
    <div className="relative w-full max-w-[440px]">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
      <input
        ref={ref}
        type="search"
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls="staff-search-list"
        aria-label="Search loans, asset tags, equipment and people"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(results.length - 1, a + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === 'Enter' && results[active]) go(results[active]);
          else if (e.key === 'Escape') setOpen(false);
        }}
        placeholder="Search CL- ref, asset tag, serial, student…"
        className="h-10 w-full rounded-xl bg-mist pl-9 pr-16 text-sm text-ink placeholder:text-ink-4 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cobalt-500 [&::-webkit-search-cancel-button]:hidden"
      />
      <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 items-center gap-0.5 rounded-md bg-white px-1.5 py-0.5 text-[11px] font-semibold text-ink-3 ring-1 ring-line sm:flex">
        <Command className="size-3" aria-hidden />K
      </kbd>
      {open && q.trim().length >= 2 && (
        <ul id="staff-search-list" role="listbox" className="absolute inset-x-0 top-full z-50 mt-2 max-h-[360px] overflow-y-auto rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-line">
          {results.length === 0 && <li className="px-3 py-3 text-sm text-ink-3">No matches for “{q}”</li>}
          {results.map((r, i) => (
            <li key={r.type + r.k} role="option" aria-selected={i === active} onMouseDown={(e) => e.preventDefault()} onClick={() => go(r)} onMouseEnter={() => setActive(i)} className={cn('flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2', i === active && 'bg-mist')}>
              <span className="w-14 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-ink-4">{r.type}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{r.label}</span>
                <span className="block truncate text-xs text-ink-3">{r.sub}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function StaffLayout() {
  const user = useCurrentUser();
  const groups = useStaffNav();
  const notes = useMyNotifications();
  const unread = notes.filter((n) => !n.read).length;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => setDrawer(false), [pathname]);
  if (!user) return null;

  const nav = (onNavigate) => (
    <nav aria-label="Staff" className="space-y-5">
      {groups.map((g) => (
        <div key={g.label}>
          <p className="px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-white/35">{g.label}</p>
          <div className="space-y-0.5">
            {g.items.map((it) => (
              <NavItem key={it.to} it={it} onNavigate={onNavigate} />
            ))}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-dvh bg-[#F5F6FA] lg:grid lg:grid-cols-[244px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-navy-900 px-3 py-5 scrollbar-none lg:flex">
        <Link to="/staff" className="mb-6 flex items-center gap-2 px-2" aria-label="ChopeLah staff home">
          <Logo tone="light" size={30} />
          <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-butter-300">Staff</span>
        </Link>
        {nav()}
        <div className="mt-auto pt-6">
          <Link to="/" className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-medium text-white/50 hover:text-white">
            <ExternalLink className="size-3.5" aria-hidden /> View student site
          </Link>
          <p className="px-2.5 pt-1 text-[11px] text-white/30">North Campus · {config.apiMode === 'http' ? 'API connected' : 'Demo data'}</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur-xl">
          <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
            <IconButton label="Open navigation" icon={MenuIcon} className="lg:hidden" onClick={() => setDrawer(true)} />
            <StaffSearch />
            <div className="ml-auto flex items-center gap-1.5">
              <DemoMenu />
              <IconButton label={`Notifications${unread ? `, ${unread} unread` : ''}`} icon={Bell} badge={unread} onClick={() => navigate('/staff/notifications')} />
              <Menu
                trigger={
                  <button type="button" className="flex items-center gap-2 rounded-full p-0.5 pr-1 hover:bg-mist sm:pr-3" aria-label="Account menu">
                    <Avatar user={user} size={32} />
                    <span className="hidden text-left sm:block">
                      <span className="block text-[13px] font-bold leading-tight">{user.name}</span>
                      <span className="block text-[11px] leading-tight text-ink-3">{user.title}</span>
                    </span>
                  </button>
                }
                items={[
                  { label: 'Settings', icon: Settings, to: '/staff/settings' },
                  { label: 'Audit logs', icon: ScrollText, to: '/staff/audit' },
                  { type: 'separator' },
                  { label: 'Sign out', icon: LogOut, onSelect: () => { signOut(); navigate('/'); } },
                ]}
              />
            </div>
          </div>
        </header>
        <main id="main" className="min-w-0 flex-1 px-4 pb-16 pt-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1360px]">
            <Outlet />
          </div>
        </main>
      </div>
      <Drawer open={drawer} onClose={() => setDrawer(false)} side="left" width="max-w-[280px]" className="bg-navy-900">
        <div className="p-4">
          <div className="mb-5 flex items-center gap-2 px-2">
            <Logo tone="light" size={28} />
          </div>
          {nav(() => setDrawer(false))}
        </div>
      </Drawer>
    </div>
  );
}
