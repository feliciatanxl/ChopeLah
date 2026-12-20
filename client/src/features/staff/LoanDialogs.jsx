import { useState } from 'react';
import { Link } from 'react-router';
import { useDb } from '@/hooks/useData';
import { handoverBlocker } from '@/domain/availability';
import { api } from '@/services';
import { toast } from '@/store/toast';
import { useLookup } from '@/hooks/useData';
import { CONDITIONS } from '@/domain/constants';
import { formatDayDate, diffDays, todayISO } from '@/lib/dates';
import { Modal } from '@/components/ui/Overlay';
import { Button } from '@/components/ui/Button';
import { FormField, Textarea, Checkbox } from '@/components/ui/Field';
import { cn } from '@/lib/utils';

function ConditionPicker({ value, onChange }) {
  return (
    <div role="radiogroup" aria-label="Condition" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {CONDITIONS.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={value === c.id}
          onClick={() => onChange(c.id)}
          className={cn(
            'h-10 rounded-xl text-sm font-semibold ring-1 transition-colors',
            value === c.id ? (c.id === 'damaged' ? 'bg-danger text-white ring-danger' : 'bg-navy-900 text-white ring-navy-900') : 'bg-white text-ink-2 ring-line-strong hover:ring-ink-4',
          )}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}

export const REJECT_REASONS = [
  'All units are reserved for a module assessment on these dates.',
  'This item needs written supervisor approval. Please resubmit with your supervisor’s name.',
  'Please return your overdue item before making a new request.',
  'The purpose is unclear — please add more detail and resubmit.',
];

export function RejectDialog({ loan, open, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await api.rejectLoan(loan.id, reason);
      toast.success(`Rejected ${loan.id}`, { description: 'The student has been notified with your reason.' });
      onClose();
      onDone?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title={`Reject ${loan?.id}`} description="The student sees this reason, so keep it clear and kind." footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" onClick={submit} loading={busy} disabled={reason.trim().length < 5}>Reject request</Button></>}>
      <div className="flex flex-wrap gap-2">
        {REJECT_REASONS.map((r) => (
          <button key={r} type="button" onClick={() => setReason(r)} className="rounded-lg bg-mist px-2.5 py-1.5 text-left text-[12.5px] font-medium text-ink-2 hover:bg-line">
            {r.split(' — ')[0].split('.')[0]}
          </button>
        ))}
      </div>
      <FormField label="Reason" className="mt-4" error={error}>
        {(p) => <Textarea {...p} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} data-autofocus />}
      </FormField>
    </Modal>
  );
}

const REALLOCATABLE = ['UNIT_OUT', 'CONFLICT', 'UNIT_UNAVAILABLE', 'BAD_UNIT'];

export function CollectDialog({ loan, open, onClose }) {
  const { eq, unit } = useLookup();
  const db = useDb();
  const blocker = loan ? handoverBlocker(db, loan) : null;
  const [condition, setCondition] = useState(unit(loan?.unitId)?.condition ?? 'good');
  const [notes, setNotes] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!loan) return null;
  const e = eq(loan.equipmentId);
  const early = todayISO() < loan.start;
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      // One call: approved → ready → on loan is validated and committed together.
      await api.handOver(loan.id, { condition, notes });
      toast.success(`${unit(loan.unitId)?.assetTag} handed over`, { description: `${e.name} is now on loan until ${formatDayDate(loan.end)}.` });
      onClose();
    } catch (err) {
      setError({ message: err.message, code: err.code });
    } finally {
      setBusy(false);
    }
  };
  const problem = error || (blocker ? { message: blocker.message, code: blocker.code } : null);
  return (
    <Modal open={open} onClose={onClose} title="Confirm collection" description={`${e.name} · ${unit(loan.unitId)?.assetTag ?? 'no unit'} · ${loan.id}`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy} disabled={!checked || Boolean(blocker)}>Confirm handover</Button></>}>
      {problem && (
        <div role="alert" className="mb-4 rounded-xl bg-danger-soft px-3.5 py-3 text-[13px] text-danger">
          <p className="font-semibold">Can’t hand this over</p>
          <p className="mt-0.5 font-medium">{problem.message}</p>
          {REALLOCATABLE.includes(problem.code) && (
            <Link to={`/staff/loans/${loan.id}?realloc=1`} onClick={onClose} className="mt-2 inline-block font-semibold text-cobalt-700 underline underline-offset-2">
              Reallocate to another unit
            </Link>
          )}
        </div>
      )}
      {early && !problem && <p className="mb-4 rounded-xl bg-warning-soft px-3.5 py-2.5 text-[13px] font-medium text-warning">Early collection — the loan will start today instead of {formatDayDate(loan.start)}.</p>}
      <p className="mb-2 text-sm font-semibold">Pre-loan condition</p>
      <ConditionPicker value={condition} onChange={setCondition} />
      <FormField label="Inspection notes" optional className="mt-4">
        {(p) => <Textarea {...p} rows={2} value={notes} onChange={(ev) => setNotes(ev.target.value)} placeholder="e.g. Minor scuff on base plate, all accessories present" />}
      </FormField>
      <div className="mt-4">
        <Checkbox checked={checked} onChange={setChecked} label="Student card checked and all accessories handed over" />
      </div>
    </Modal>
  );
}

export function ReturnDialog({ loan, open, onClose }) {
  const { eq, unit } = useLookup();
  const [condition, setCondition] = useState('good');
  const [notes, setNotes] = useState('');
  const [damage, setDamage] = useState('');
  const [maint, setMaint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!loan) return null;
  const e = eq(loan.equipmentId);
  const late = Math.max(0, diffDays(loan.end, todayISO()));
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await api.confirmReturn(loan.id, { condition, notes, damage, sendToMaintenance: maint || condition === 'damaged' });
      toast.success(`${unit(loan.unitId)?.assetTag} returned`, { description: maint || condition === 'damaged' ? 'Unit moved to maintenance.' : 'Unit is available again.' });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Confirm return" description={`${e.name} · ${unit(loan.unitId)?.assetTag} · ${loan.id}`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy}>Confirm return</Button></>}>
      {late > 0 && <p className="mb-4 rounded-xl bg-danger-soft px-3.5 py-2.5 text-[13px] font-medium text-danger">Returned {late} day{late > 1 ? 's' : ''} late. This will be recorded.</p>}
      <p className="mb-2 text-sm font-semibold">Post-return condition</p>
      <ConditionPicker value={condition} onChange={setCondition} />
      <FormField label="Inspection notes" optional className="mt-4">
        {(p) => <Textarea {...p} rows={2} value={notes} onChange={(ev) => setNotes(ev.target.value)} placeholder="e.g. All accessories present, battery 40%" />}
      </FormField>
      <FormField label="Damage report" optional className="mt-4" hint="Describe any new damage or missing parts.">
        {(p) => <Textarea {...p} rows={2} value={damage} onChange={(ev) => setDamage(ev.target.value)} />}
      </FormField>
      <div className="mt-4">
        <Checkbox checked={maint || condition === 'damaged'} disabled={condition === 'damaged'} onChange={setMaint} label="Send unit to maintenance" description={condition === 'damaged' ? 'Damaged units always go to maintenance.' : 'The unit won’t be lent out until it’s cleared.'} />
      </div>
      {error && <p role="alert" className="mt-3 text-sm font-medium text-danger">{error}</p>}
    </Modal>
  );
}

export function ExtensionDecision({ loan, open, onClose }) {
  const [remark, setRemark] = useState('');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  if (!loan?.extension) return null;
  const decide = async (approve) => {
    setBusy(approve ? 'a' : 'r');
    setError('');
    try {
      await api.decideExtension(loan.id, { approve, remark });
      toast.success(approve ? 'Extension approved' : 'Extension rejected', { description: 'The student has been notified.' });
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title={`Extension · ${loan.id}`} description={`From ${formatDayDate(loan.end)} to ${formatDayDate(loan.extension.requestedEnd)}`} footer={<><Button variant="danger-soft" onClick={() => decide(false)} loading={busy === 'r'}>Reject</Button><Button onClick={() => decide(true)} loading={busy === 'a'}>Approve extension</Button></>}>
      <p className="rounded-xl bg-mist px-4 py-3 text-sm text-ink-2">“{loan.extension.reason}”</p>
      <FormField label="Remark to student" hint="Required when rejecting." className="mt-4" error={error}>
        {(p) => <Textarea {...p} rows={2} value={remark} onChange={(e) => setRemark(e.target.value)} />}
      </FormField>
    </Modal>
  );
}
