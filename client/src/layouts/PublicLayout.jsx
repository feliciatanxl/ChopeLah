import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Menu as MenuIcon, LayoutDashboard, LogOut, Heart, Package, Bell, ArrowRight, MapPin } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { Mascot } from '@/components/brand/Mascot';
import { ButtonLink, IconButton } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Overlay';
import { Menu } from '@/components/ui/Menu';
import { Avatar } from '@/components/ui/Misc';
import { useCurrentUser } from '@/store/session';
import { useDb } from '@/hooks/useData';
import { signOut } from '@/services/auth';
import { cn } from '@/lib/utils';

const NAV = [
  { to: '/browse', label: 'Browse Equipment' },
  { to: '/kits', label: 'Project Kits' },
  { to: '/#how-it-works', label: 'How It Works' },
  { to: '/help', label: 'Help Centre' },
];

export function SiteHeader() {
  const user = useCurrentUser();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => setOpen(false), [location.pathname, location.hash]);

  const portal = user?.role === 'staff' ? '/staff' : '/app';
  const doSignOut = () => {
    signOut();
    navigate('/');
  };

  return (
    <header className={cn('sticky top-0 z-40 transition-[background-color,box-shadow,backdrop-filter] duration-200', scrolled ? 'bg-white/85 shadow-[0_1px_0_var(--color-line)] backdrop-blur-xl' : 'bg-porcelain/0')}>
      <div className="container-page flex h-[68px] items-center gap-6">
        <Link to="/" aria-label="ChopeLah home" className="shrink-0 rounded-lg">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 lg:flex">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                cn('rounded-lg px-3 py-2 font-display text-[14.5px] font-semibold transition-colors', isActive && !n.to.includes('#') ? 'text-cobalt-600' : 'text-ink-2 hover:text-ink')
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <>
              <ButtonLink to={portal} variant="secondary" size="md" className="max-sm:hidden" leftIcon={LayoutDashboard}>
                {user.role === 'staff' ? 'Staff portal' : 'My ChopeLah'}
              </ButtonLink>
              <Menu
                trigger={
                  <button type="button" className="rounded-full ring-offset-2 focus-visible:outline-2 focus-visible:outline-cobalt-500" aria-label="Account menu">
                    <Avatar user={user} size={38} />
                  </button>
                }
                header={
                  <div className="px-3 pb-2 pt-2">
                    <p className="text-sm font-bold">{user.name}</p>
                    <p className="truncate text-xs text-ink-3">{user.email}</p>
                  </div>
                }
                items={[
                  { type: 'separator' },
                  { label: user.role === 'staff' ? 'Staff dashboard' : 'My ChopeLah', icon: LayoutDashboard, to: portal },
                  ...(user.role === 'student'
                    ? [
                        { label: 'My loans', icon: Package, to: '/app/loans' },
                        { label: 'Favourites', icon: Heart, to: '/app/favourites' },
                        { label: 'Notifications', icon: Bell, to: '/app/notifications' },
                      ]
                    : []),
                  { type: 'separator' },
                  { label: 'Sign out', icon: LogOut, onSelect: doSignOut },
                ]}
              />
            </>
          ) : (
            <>
              <ButtonLink to="/sign-in" variant="ghost" className="max-sm:hidden">
                Sign In
              </ButtonLink>
              <ButtonLink to="/account-setup" variant="dark" className="max-sm:h-9 max-sm:px-3 max-sm:text-[13px] max-[359px]:hidden">
                Get Started
              </ButtonLink>
            </>
          )}
          <IconButton label="Open menu" icon={MenuIcon} className="lg:hidden" onClick={() => setOpen(true)} />
        </div>
      </div>
      <Drawer open={open} onClose={() => setOpen(false)} title="Menu" width="max-w-[340px]">
        <nav aria-label="Mobile" className="flex flex-col p-3">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} className="flex items-center justify-between rounded-xl px-3 py-3.5 font-display text-[17px] font-bold text-ink hover:bg-mist">
              {n.label}
              <ArrowRight className="size-4 text-ink-4" aria-hidden />
            </Link>
          ))}
        </nav>
        <div className="mx-6 border-t border-line pt-5">
          {user ? (
            <div className="space-y-2">
              <ButtonLink to={portal} className="w-full" size="lg">
                {user.role === 'staff' ? 'Staff portal' : 'My ChopeLah'}
              </ButtonLink>
              <button type="button" onClick={doSignOut} className="w-full py-3 text-sm font-semibold text-ink-3">
                Sign out
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <ButtonLink to="/account-setup" variant="dark" size="lg" className="w-full">
                Get Started
              </ButtonLink>
              <ButtonLink to="/sign-in" variant="secondary" size="lg" className="w-full">
                Sign In
              </ButtonLink>
            </div>
          )}
        </div>
        <div className="mt-8 flex justify-center">
          <Mascot size={96} mood="wink" pose="wave" />
        </div>
      </Drawer>
    </header>
  );
}

export function SiteFooter() {
  const db = useDb();
  const locations = db.locations ?? [];
  const activeCampus = (db.campuses ?? []).find((c) => c.active)?.name;
  const cols = [
    {
      title: 'Borrow',
      links: [
        { to: '/browse', label: 'Browse equipment' },
        { to: '/kits', label: 'Project kits' },
        { to: '/browse?avail=1', label: 'Available now' },
        { to: '/#how-it-works', label: 'How it works' },
      ],
    },
    {
      title: 'Support',
      links: [
        { to: '/help', label: 'Help Centre' },
        { to: '/help#borrowing-rules', label: 'Borrowing rules' },
        { to: '/help#collection-points', label: 'Collection points' },
        { to: '/help#damage', label: 'Report damage' },
      ],
    },
    {
      title: 'Account',
      links: [
        { to: '/sign-in', label: 'Sign in' },
        { to: '/account-setup', label: 'Set up your account' },
        { to: '/app/loans', label: 'My loans' },
        { to: '/staff', label: 'Staff portal' },
      ],
    },
  ];
  return (
    <footer className="relative mt-32 bg-navy-900 text-white">
      <div className="container-page grid gap-12 py-16 lg:grid-cols-[1.3fr_2fr]">
        <div>
          <Logo tone="light" />
          <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-white/70">
            See it. Chope it. Borrow it. The campus equipment loan service for students and staff.
          </p>
          {locations.length > 0 && (
            <ul className="mt-6 space-y-2.5 text-sm text-white/70">
              <li className="flex items-center gap-2.5">
                <MapPin className="size-4 text-butter-300" aria-hidden /> {locations.length} collection {locations.length === 1 ? 'point' : 'points'}
                {activeCampus ? ` · ${activeCampus}` : ''}
              </li>
            </ul>
          )}
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {cols.map((c) => (
            <div key={c.title}>
              <h2 className="font-display text-[13px] font-semibold uppercase tracking-[0.08em] text-white/50">{c.title}</h2>
              <ul className="mt-4 space-y-3">
                {c.links.map((l) => (
                  <li key={l.label}>
                    <Link to={l.to} className="text-[15px] text-white/85 transition-colors hover:text-butter-300">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-3 py-6 text-[13px] text-white/50 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} ChopeLah</p>
          <div className="flex gap-5 pr-28 sm:pr-36">
            <Link to="/terms" className="hover:text-white">
              Terms of use
            </Link>
            <Link to="/privacy" className="hover:text-white">
              Privacy
            </Link>
          </div>
        </div>
      </div>
      <Mascot size={120} mood="happy" pose="sit" className="pointer-events-none absolute -top-[96px] right-[8%] hidden lg:block" />
    </footer>
  );
}

export function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}
