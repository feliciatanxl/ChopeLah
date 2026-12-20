import { forwardRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { FlaskConical, RotateCcw, UserRound, LogOut, Check } from 'lucide-react';
import { Menu } from '@/components/ui/Menu';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { api, config } from '@/services';
import { demoSignIn, signOut } from '@/services/auth';
import { DEMO_ACCOUNTS } from '@/mocks/users';
import { useCurrentUser } from '@/store/session';
import { toast } from '@/store/toast';
import { cn } from '@/lib/utils';

const Trigger = forwardRef(function Trigger({ tone, compact, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label="Demo controls: switch account or reset data"
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-semibold ring-1 ring-inset transition-colors',
        tone === 'dark' ? 'text-butter-300 ring-white/15 hover:bg-white/10' : 'bg-butter-100 text-navy-900 ring-butter-300 hover:bg-butter-200',
      )}
      {...props}
    >
      <FlaskConical className="size-4" aria-hidden />
      <span className={cn(compact && 'max-sm:sr-only')}>Demo</span>
    </button>
  );
});

/**
 * Clearly-labelled demonstration controls, placed in each header so they
 * never cover page content. Hidden entirely outside mock/demo mode.
 */
export function DemoMenu({ tone = 'light', compact = true, align = 'end' }) {
  const user = useCurrentUser();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!config.demoAuth || config.apiMode !== 'mock') return null;

  const switchTo = async (id) => {
    const u = await demoSignIn(id);
    toast.success(`Signed in as ${u.name}`, { description: u.role === 'staff' ? 'Staff portal' : 'Student portal' });
    navigate(u.role === 'staff' ? '/staff' : '/app');
  };
  const reset = async () => {
    setBusy(true);
    await api.resetDemo();
    setBusy(false);
    setConfirm(false);
    toast.success('Demo data reset', { description: 'Loans, inventory and notifications are back to the starting state.' });
  };

  return (
    <>
      <Menu
        align={align}
        width="w-[300px]"
        trigger={<Trigger tone={tone} compact={compact} />}
        header={
          <div className="px-3 pb-2 pt-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-butter-600">Demonstration mode</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink-3">Fictional data stored in this browser only. Production sign-in will use Amazon Cognito.</p>
          </div>
        }
        items={[
          { type: 'separator' },
          ...DEMO_ACCOUNTS.map((a) => ({ label: `${a.label} · ${a.hint.split(' · ')[0]}`, icon: user?.id === a.userId ? Check : UserRound, active: user?.id === a.userId, onSelect: () => switchTo(a.userId) })),
          ...(user ? [{ label: 'Sign out', icon: LogOut, onSelect: () => { signOut(); navigate('/'); } }] : []),
          { type: 'separator' },
          { label: 'Reset demo data…', icon: RotateCcw, danger: true, onSelect: () => setConfirm(true) },
        ]}
      />
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={reset}
        loading={busy}
        title="Reset all demo data?"
        description="This restores the original equipment, loans, notifications and audit log in this browser. Any requests you made during the demo will be removed."
        confirmLabel="Reset demo data"
      />
    </>
  );
}
