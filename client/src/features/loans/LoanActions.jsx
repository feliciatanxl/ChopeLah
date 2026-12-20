import { useMemo, useState } from 'react';
import { CalendarPlus, X } from 'lucide-react';
import { api } from '@/services';
import { toast } from '@/store/toast';
import { useDb } from '@/hooks/useData';
import { isUnitFree, effectiveStatus } from '@/domain/availability';
import { addDays, formatDayDate, isWeekend } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Modal, ConfirmDialog } from '@/components/ui/Overlay';
import { FormField, Textarea } from '@/components/ui/Field';

export function canCancel(loan) {
  return ['pending', 'approved', 'ready'].includes(loan.status);
}
export function canExtend(loan) {
  return loan.status === 'on_loan' && effectiveStatus(loan) !== 'overdue' && loan.extension?.status !== 'pending';
}

export function ExtensionDialog({ loan, open, onClose }) {
  const db = useDb();
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const options = useMemo(() => {
    const out = [];
    for (let i = 1; i <= db.settings.maxExtensionDays; i += 1) {
      const d = addDays(loan.end, i);
      if (isWeekend(d)) continue;
      out.push({ d, free: isUnitFree(db, loan.unitId, addDays(loan.end, 1), d, { excludeLoanId: loan.id }) });
    }
    return out;
  }, [db, loan]);

  const submit = async () => {
    setError('');
    setBusy(true);
    try {
      await api.requestExtension(loan.id, { newEnd: date, reason });
      toast.success('Extension requested', { description: `Staff will review your request to keep it until ${formatDayDate(date)}.` });
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Request more time"
      description={`Currently due ${formatDayDate(loan.end)}. You can extend by up to ${db.settings.maxExtensionDays} days if nobody else has choped the unit.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={busy} disabled={!date || reason.trim().length < 5}>
            Send request
          </Button>
        </>
      }
    >
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">New return date</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {options.map((o) => (
            <button
              key={o.d}
              type="button"
              disabled={!o.free}
              aria-pressed={date === o.d}
              onClick={() => setDate(o.d)}
              className={cn('rounded-xl px-3 py-2.5 text-left text-sm ring-1 transition-colors', date === o.d ? 'bg-cobalt-500 font-semibold text-white ring-cobalt-500' : 'bg-white ring-line-strong hover:ring-ink-4', !o.free && 'cursor-not-allowed bg-mist text-ink-4 line-through ring-line')}
            >
              <span className="block font-semibold">{formatDayDate(o.d)}</span>
              <span className={cn('text-xs', date === o.d ? 'text-white/80' : 'text-ink-3')}>{o.free ? `+${Math.round((Date.parse(o.d) - Date.parse(loan.end)) / 864e5)} days` : 'Booked'}</span>
            </button>
          ))}
        </div>
        {!options.some((o) => o.free) && <p className="mt-2 text-sm text-danger">This unit is booked straight after your loan, so it can’t be extended.</p>}
      </fieldset>
      <FormField label="Why do you need more time?" className="mt-5" error={error}>
        {(p) => <Textarea {...p} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. My presentation was moved to next Wednesday" />}
      </FormField>
    </Modal>
  );
}

export function CancelDialog({ loan, open, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await api.cancelLoan(loan.id, 'Cancelled by borrower');
      toast.success('Request cancelled', { description: loan.status === 'pending' ? 'It has been removed from the approval queue.' : 'The unit has been released for others.' });
      onClose();
      onDone?.();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return <ConfirmDialog open={open} onClose={onClose} onConfirm={go} loading={busy} title={loan.status === 'pending' ? 'Cancel this request?' : 'Cancel this booking?'} description={loan.status === 'pending' ? 'Staff won’t review it. You can always chope it again later.' : 'Your allocated unit will be released for other students. This can’t be undone.'} confirmLabel="Yes, cancel" />;
}

export function LoanActionButtons({ loan, size = 'md' }) {
  const [ext, setExt] = useState(false);
  const [cancel, setCancel] = useState(false);
  return (
    <>
      {canExtend(loan) && (
        <Button variant="secondary" size={size} leftIcon={CalendarPlus} onClick={() => setExt(true)}>
          Request extension
        </Button>
      )}
      {canCancel(loan) && (
        <Button variant="danger-soft" size={size} leftIcon={X} onClick={() => setCancel(true)}>
          {loan.status === 'pending' ? 'Cancel request' : 'Cancel booking'}
        </Button>
      )}
      {ext && <ExtensionDialog loan={loan} open={ext} onClose={() => setExt(false)} />}
      <CancelDialog loan={loan} open={cancel} onClose={() => setCancel(false)} />
    </>
  );
}
