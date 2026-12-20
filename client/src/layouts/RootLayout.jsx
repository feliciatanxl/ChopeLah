import { useEffect, useRef, useState } from 'react';
import { Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { FlaskConical, RotateCcw, UserRound, X } from 'lucide-react';
import { Toaster } from '@/components/ui/Misc';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { api, config } from '@/services';
import { demoSignIn, signOut } from '@/services/auth';
import { DEMO_ACCOUNTS } from '@/mocks/users';
import { useCurrentUser } from '@/store/session';
import { toast } from '@/store/toast';
import { cn } from '@/lib/utils';

function useHashScroll() {
  const { hash, pathname } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    return () => clearTimeout(t);
  }, [hash, pathname]);
}

/** Clearly-labelled demo controls: switch role, reset local data. */
function DemoControls() {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const user = useCurrentUser();
  const navigate = useNavigate();
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!config.demoAuth || config.apiMode !== 'mock') return null;

  const switchTo = async (id) => {
    setOpen(false);
    const u = await demoSignIn(id);
    toast.success(`Signed in as ${u.name}`, { description: u.role === 'staff' ? 'Staff portal' : 'Student portal' });
    navigate(u.role === 'staff' ? '/staff' : '/app');
  };
  const reset = async () => {
    setBusy(true);
    await api.resetDemo();
    setBusy(false);
    setConfirm(false);
    setOpen(false);
    toast.success('Demo data reset', { description: 'Loans, inventory and notifications are back to the starting state.' });
  };

  return (
    <div ref={ref} className="fixed bottom-5 right-5 z-[60] hidden lg:block">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.15 }}
            className="absolute bottom-12 right-0 w-[300px] rounded-2xl bg-navy-900 p-3 text-white shadow-lg ring-1 ring-white/10"
            role="dialog"
            aria-label="Demo controls"
          >
            <div className="flex items-center justify-between px-1 pb-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-butter-300">Demonstration mode</p>
              <button type="button" onClick={() => setOpen(false)} className="rounded p-1 text-white/60 hover:text-white" aria-label="Close demo controls">
                <X className="size-4" />
              </button>
            </div>
            <p className="px-1 pb-3 text-[12.5px] leading-relaxed text-white/70">Fictional data stored in this browser only. Production sign-in will use Amazon Cognito.</p>
            <div className="space-y-1">
              {DEMO_ACCOUNTS.map((a) => (
                <button key={a.userId} type="button" onClick={() => switchTo(a.userId)} className={cn('flex w-full items-start gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/10', user?.id === a.userId && 'bg-white/10')}>
                  <UserRound className="mt-0.5 size-4 shrink-0 text-cobalt-300" aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{a.label}</span>
                    <span className="block truncate text-xs text-white/60">{a.hint}</span>
                  </span>
                </button>
              ))}
              {user && (
                <button type="button" onClick={() => { signOut(); setOpen(false); navigate('/'); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-semibold hover:bg-white/10">
                  <X className="size-4 text-white/60" aria-hidden /> Sign out
                </button>
              )}
            </div>
            <div className="mt-2 border-t border-white/10 pt-2">
              <button type="button" onClick={() => setConfirm(true)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-semibold text-butter-300 hover:bg-white/10">
                <RotateCcw className="size-4" aria-hidden /> Reset demo data
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex h-10 items-center gap-2 rounded-full bg-navy-900 pl-3 pr-4 text-[13px] font-semibold text-white shadow-lg ring-1 ring-white/10 transition hover:bg-navy-800"
      >
        <FlaskConical className="size-4 text-butter-300" aria-hidden />
        Demo
      </button>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={reset}
        loading={busy}
        title="Reset all demo data?"
        description="This restores the original equipment, loans, notifications and audit log in this browser. Any requests you made during the demo will be removed."
        confirmLabel="Reset demo data"
      />
    </div>
  );
}

export function RootLayout() {
  useHashScroll();
  return (
    <>
      <a href="#main" className="sr-only z-[100] rounded-lg bg-cobalt-500 px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <Outlet />
      <Toaster />
      <DemoControls />
      <ScrollRestoration getKey={(loc) => loc.pathname} />
    </>
  );
}
