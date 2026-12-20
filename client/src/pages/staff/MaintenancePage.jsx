import { useState } from 'react';
import { Link } from 'react-router';
import { Wrench, CircleCheck } from 'lucide-react';
import { useDb, useLookup } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { api } from '@/services';
import { toast } from '@/store/toast';
import { diffDays, formatDate, todayISO } from '@/lib/dates';
import { conditionLabel } from '@/domain/constants';
import { cn } from '@/lib/utils';
import { StaffHeader, Panel, EquipmentCell, tableCls, rowCls, tdCls, Th } from '@/features/staff/StaffUI';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Overlay';
import { FormField, Textarea, Select } from '@/components/ui/Field';
import { EmptyState } from '@/components/ui/Misc';
import { activeHolds } from '@/domain/inventory';

export default function MaintenancePage() {
  const db = useDb();
  const { eq, cat } = useLookup();
  const today = todayISO();
  const [clear, setClear] = useState(null);
  const [send, setSend] = useState(false);
  const [note, setNote] = useState('');
  const [unitId, setUnitId] = useState('');
  const [busy, setBusy] = useState(false);
  useDocumentTitle('Maintenance');
  const units = db.units.filter((u) => u.status === 'maintenance').sort((a, b) => (a.maintenance?.since ?? '').localeCompare(b.maintenance?.since ?? ''));
  const candidates = db.units.filter((u) => u.status === 'available' && activeHolds(db, u.id).length === 0);

  const run = async (fn, msg) => {
    setBusy(true);
    try {
      await fn();
      toast.success(msg);
      setClear(null);
      setSend(false);
      setNote('');
      setUnitId('');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <StaffHeader title="Maintenance" description="Units that can’t be lent until they’re serviced and cleared." actions={<Button leftIcon={Wrench} onClick={() => setSend(true)}>Log maintenance</Button>} />
      <Panel>
        {units.length === 0 ? (
          <EmptyState compact mood="happy" title="Everything is in service" />
        ) : (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead className="bg-porcelain">
                <tr>
                  <Th>Unit</Th>
                  <Th>Equipment</Th>
                  <Th>Reason</Th>
                  <Th>Since</Th>
                  <Th>Condition</Th>
                  <Th align="right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {units.map((u) => {
                  const days = diffDays(u.maintenance?.since ?? today, today);
                  const e = eq(u.equipmentId);
                  return (
                    <tr key={u.id} className={rowCls}>
                      <td className={cn(tdCls, 'font-mono font-bold')}>
                        <Link to={`/staff/inventory/${u.equipmentId}?unit=${u.id}`} className="hover:text-cobalt-700">
                          {u.assetTag}
                        </Link>
                      </td>
                      <td className={cn(tdCls, 'max-w-[240px]')}>
                        <EquipmentCell equipment={e} tint={cat(e?.category)?.tint} />
                      </td>
                      <td className={cn(tdCls, 'max-w-[300px] text-ink-2')}>{u.maintenance?.reason}</td>
                      <td className={tdCls}>
                        {formatDate(u.maintenance?.since)}
                        <p className={cn('text-[12px]', days > 7 ? 'font-semibold text-warning' : 'text-ink-3')}>{days} day{days === 1 ? '' : 's'}</p>
                      </td>
                      <td className={tdCls}>{conditionLabel(u.condition)}</td>
                      <td className={cn(tdCls, 'text-right')}>
                        <Button size="sm" variant="secondary" leftIcon={CircleCheck} onClick={() => setClear(u)}>
                          Return to service
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Modal open={Boolean(clear)} onClose={() => setClear(null)} title={`Return ${clear?.assetTag} to service`} description={clear?.maintenance?.reason} footer={<><Button variant="secondary" onClick={() => setClear(null)}>Cancel</Button><Button loading={busy} onClick={() => run(() => api.setMaintenance(clear.id, { on: false, reason: note }), `${clear.assetTag} is available again`)}>Return to service</Button></>}>
        <FormField label="Service note" optional>
          {(p) => <Textarea {...p} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was done?" data-autofocus />}
        </FormField>
      </Modal>
      <Modal open={send} onClose={() => setSend(false)} title="Log maintenance" description="Only units with no active or upcoming loans can be taken out of service." footer={<><Button variant="secondary" onClick={() => setSend(false)}>Cancel</Button><Button loading={busy} disabled={!unitId || !note.trim()} onClick={() => run(() => api.setMaintenance(unitId, { on: true, reason: note }), 'Unit sent to maintenance')}>Send to maintenance</Button></>}>
        <FormField label="Unit">
          {(p) => (
            <Select {...p} value={unitId} onChange={(e) => setUnitId(e.target.value)}>
              <option value="">Choose a unit…</option>
              {candidates.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.assetTag} — {eq(u.equipmentId)?.name}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField label="Reason" className="mt-4">
          {(p) => <Textarea {...p} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />}
        </FormField>
      </Modal>
    </div>
  );
}
