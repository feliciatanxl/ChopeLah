import { useDb } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useCurrentUser } from '@/store/session';
import { api } from '@/services';
import { toast } from '@/store/toast';
import { PageHeader, Card } from '@/components/ui/Misc';
import { Switch } from '@/components/ui/Field';
import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';

export default function PreferencesPage() {
  const db = useDb();
  const user = useCurrentUser();
  useDocumentTitle('Preferences');
  const pref = { subscriptions: [], collectionReminders: true, returnReminders: true, email: true, push: true, ...(db.preferences[user.id] ?? {}) };
  const save = async (patch, msg = 'Preferences saved') => {
    try {
      await api.updatePreferences(patch);
      toast.success(msg, { duration: 2000 });
    } catch (e) {
      toast.error(e.message || 'Unable to update preferences right now.');
    }
  };
  const toggleSub = (id) => {
    const on = pref.subscriptions.includes(id);
    save({ subscriptions: on ? pref.subscriptions.filter((x) => x !== id) : [...pref.subscriptions, id] }, on ? 'Unsubscribed' : 'Subscribed — we’ll tell you about new arrivals');
  };

  return (
    <div className="max-w-3xl">
      <PageHeader title="Preferences" description="Choose how ChopeLah keeps you in the loop." />
      <Card className="mt-8 divide-y divide-line">
        <div className="p-5 sm:p-6">
          <h2 className="font-display text-base font-bold">Reminders</h2>
          <div className="mt-4 space-y-5">
            <Switch checked={pref.collectionReminders} onChange={(v) => save({ collectionReminders: v })} label="Collection reminders" description="The day before and the morning of your collection date." />
            <Switch checked={pref.returnReminders} onChange={(v) => save({ returnReminders: v })} label="Return reminders" description="One day before your item is due." />
            <div className="rounded-xl bg-mist px-4 py-3 text-[13px] text-ink-3">Overdue alerts are always sent — they can’t be turned off.</div>
          </div>
        </div>
        <div className="p-5 sm:p-6">
          <h2 className="font-display text-base font-bold">Channels</h2>
          <div className="mt-4 space-y-5">
            <Switch checked={pref.email} onChange={(v) => save({ email: v })} label="Email" description={user?.email ? `Sent to ${user.email}` : 'Sent to your school email'} />
            <Switch checked={pref.push} onChange={(v) => save({ push: v })} label="In-app notifications" description="Shown in the bell menu." />
          </div>
          <p className="mt-4 text-[12.5px] text-ink-4">Changes take effect for future loan updates and notifications.</p>
        </div>
        <div className="p-5 sm:p-6">
          <h2 className="font-display text-base font-bold">New equipment alerts</h2>
          <p className="mt-1 text-sm text-ink-3">Get notified when staff add equipment to these categories.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {db.categories.map((c) => {
              const on = pref.subscriptions.includes(c.id);
              return (
                <button key={c.id} type="button" aria-pressed={on} onClick={() => toggleSub(c.id)} className={cn('flex h-10 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold ring-1 transition-colors', on ? 'bg-cobalt-500 text-white ring-cobalt-500' : 'bg-white text-ink-2 ring-line-strong hover:ring-ink-4')}>
                  {on && <Check className="size-4" aria-hidden />}
                  {c.name}
                </button>
              );
            })}
          </div>
        </div>
      </Card>
    </div>
  );
}
