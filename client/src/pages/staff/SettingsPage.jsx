import { useEffect, useState } from 'react';
import { RotateCcw, Building } from 'lucide-react';
import { useDb } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { api, config } from '@/services';
import { getDB } from '@/store/db';
import { toast } from '@/store/toast';
import { StaffHeader, Panel } from '@/features/staff/StaffUI';
import { Button } from '@/components/ui/Button';
import { FormField, Input, Switch } from '@/components/ui/Field';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { Badge } from '@/components/ui/Badge';

const FIELDS = [
  { key: 'minLeadDays', label: 'Minimum notice (days)', hint: 'Earliest collection is this many days after today.', min: 0, max: 7 },
  { key: 'bookingWindowDays', label: 'Booking window (days)', hint: 'How far ahead students can request.', min: 7, max: 120 },
  { key: 'maxOpenLoans', label: 'Open requests per student', hint: 'Pending + approved + on loan.', min: 1, max: 20 },
  { key: 'maxExtensionDays', label: 'Maximum extension (days)', hint: 'Per extension request.', min: 0, max: 30 },
  { key: 'reminderDaysBeforeDue', label: 'Return reminder (days before due)', hint: 'Simulated scheduler timing.', min: 0, max: 5 },
];

export default function SettingsPage() {
  const db = useDb();
  const [draft, setDraft] = useState(db.settings);
  useEffect(() => {
    setDraft(db.settings);
  }, [db.settings]);
  const [saving, setSaving] = useState(false);
  const [reset, setReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  useDocumentTitle('Settings');
  const dirty = JSON.stringify(draft) !== JSON.stringify(db.settings);
  const invalid = FIELDS.some((f) => !Number.isInteger(Number(draft[f.key])) || draft[f.key] < f.min || draft[f.key] > f.max);

  const save = async () => {
    setSaving(true);
    try {
      const changed = Object.fromEntries(Object.entries(draft).filter(([k, v]) => db.settings[k] !== v));
      await api.updateSettings(changed);
      toast.success('Borrowing rules updated', { description: 'Logged in the audit trail.' });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl">
      <StaffHeader title="Settings" description="Borrowing rules apply to every new request immediately." />
      <div className="space-y-5">
        <Panel title="Borrowing rules" bodyClassName="p-5">
          <div className="grid gap-5 sm:grid-cols-2">
            {FIELDS.map((f) => (
              <FormField key={f.key} label={f.label} hint={`${f.hint} (${f.min}–${f.max})`} error={draft[f.key] < f.min || draft[f.key] > f.max ? `Between ${f.min} and ${f.max}` : undefined}>
                {(p) => <Input {...p} type="number" min={f.min} max={f.max} value={draft[f.key]} onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value === '' ? '' : Number(e.target.value) }))} />}
              </FormField>
            ))}
          </div>
          <div className="mt-6 border-t border-line pt-5">
            <Switch checked={draft.weekdaysOnly} onChange={(v) => setDraft((d) => ({ ...d, weekdaysOnly: v }))} label="Weekday collection and return only" description="Counters are closed on weekends." />
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" disabled={!dirty} onClick={() => setDraft(db.settings)}>
              Discard
            </Button>
            <Button onClick={save} loading={saving} disabled={!dirty || invalid}>
              Save rules
            </Button>
          </div>
        </Panel>

        <Panel title="Campuses" description="ChopeLah is built for multi-campus rollout. Each campus has its own counters and inventory." bodyClassName="divide-y divide-line">
          {db.campuses.map((c) => (
            <div key={c.id} className="flex items-center gap-4 px-5 py-4">
              <span className="grid size-10 place-items-center rounded-xl bg-mist text-ink-2">
                <Building className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{c.name}</p>
                <p className="text-[13px] text-ink-3">
                  {c.active ? `${db.locations.filter((l) => l.campusId === c.id).length} collection points · ${c.address}` : c.address}
                </p>
              </div>
              <Badge tone={c.active ? 'success' : 'neutral'} dot>
                {c.active ? 'Live' : 'Planned'}
              </Badge>
            </div>
          ))}
        </Panel>

        <Panel title="Environment" bodyClassName="grid gap-3 p-5 text-sm sm:grid-cols-3">
          {[
            ['API mode', config.apiMode === 'mock' ? 'Mock (in-browser)' : 'HTTP'],
            ['Authentication', config.demoAuth ? 'Demo roles' : config.localTestAuth ? 'Local API test' : 'Amazon Cognito'],
            ['Region', config.cognito.region],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-porcelain p-3 ring-1 ring-line">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-4">{k}</p>
              <p className="mt-0.5 font-semibold">{v}</p>
            </div>
          ))}
        </Panel>

        {config.apiMode === 'mock' && (
          <Panel title="Demonstration data" bodyClassName="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ink-2">Restore all equipment, loans, notifications and audit entries in this browser to the starting state.</p>
            <Button variant="danger-soft" leftIcon={RotateCcw} onClick={() => setReset(true)}>
              Reset demo data
            </Button>
          </Panel>
        )}
      </div>
      <ConfirmDialog
        open={reset}
        onClose={() => setReset(false)}
        loading={resetting}
        onConfirm={async () => {
          setResetting(true);
          await api.resetDemo();
          setResetting(false);
          setReset(false);
          setDraft(getDB().settings);
          toast.success('Demo data reset');
        }}
        title="Reset all demo data?"
        description="Everything returns to the seeded state. This only affects this browser."
        confirmLabel="Reset"
      />
    </div>
  );
}
