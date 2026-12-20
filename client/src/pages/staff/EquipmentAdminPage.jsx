import { Fragment, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ChevronRight, Plus, Pencil, Wrench, Archive, RotateCcw, ExternalLink, ChevronDown, ShieldCheck } from 'lucide-react';
import { useDb, useStaffEquipmentQuery } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { api, config } from '@/services';
import { ApiErrorBanner, ApiLoadingBlock } from '@/components/ui/ApiState';
import { toast } from '@/store/toast';
import { unitLiveStatus, holdingLoansForUnit } from '@/domain/availability';
import { nextAssetTag } from '@/domain/inventory';
import { CONDITIONS, conditionLabel } from '@/domain/constants';
import { formatDate, formatDateTime, formatRange, todayISO } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { StaffHeader, Panel, tableCls, rowCls, tdCls, Th } from '@/features/staff/StaffUI';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Modal, ConfirmDialog } from '@/components/ui/Overlay';
import { FormField, Input, Select, Textarea } from '@/components/ui/Field';
import { UnitStatusBadge, Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/Misc';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';

function UnitForm({ equipment, unit, open, onClose }) {
  const db = useDb();
  const [assetTag, setAssetTag] = useState(unit?.assetTag ?? nextAssetTag(db, equipment.tagPrefix));
  const [serial, setSerial] = useState(unit?.serial ?? '');
  const [condition, setCondition] = useState(unit?.condition ?? 'excellent');
  const [location, setLocation] = useState(unit?.location ?? equipment.location);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      if (unit) {
        await api.updateUnit(unit.id, { serial, condition, location, notes });
        toast.success(`${unit.assetTag} updated`);
      } else {
        if (!serial.trim()) throw new Error('Enter the manufacturer serial number.');
        const res = await api.addUnit(equipment.id, { assetTag, serial, condition, location });
        toast.success(`${res.unit.assetTag} added`, { description: 'It’s available to allocate straight away.' });
      }
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title={unit ? `Edit ${unit.assetTag}` : `Add a ${equipment.name} unit`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy}>{unit ? 'Save changes' : 'Add unit'}</Button></>}>
      <div className="grid gap-4 pb-2 sm:grid-cols-2">
        <FormField label="Asset tag" hint={unit ? 'Asset tags can’t be changed.' : 'Suggested next tag. Must be unique.'}>
          {(p) => <Input {...p} value={assetTag} disabled={Boolean(unit)} onChange={(e) => setAssetTag(e.target.value.toUpperCase())} className="font-mono" />}
        </FormField>
        <FormField label="Serial number">
          {(p) => <Input {...p} value={serial} onChange={(e) => setSerial(e.target.value)} className="font-mono" placeholder="e.g. SN4F2K9Q" />}
        </FormField>
        <FormField label="Condition">
          {(p) => (
            <Select {...p} value={condition} onChange={(e) => setCondition(e.target.value)}>
              {CONDITIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField label="Collection point">
          {(p) => (
            <Select {...p} value={location} onChange={(e) => setLocation(e.target.value)}>
              {db.locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        {unit && (
          <FormField label="Inspection note" optional className="sm:col-span-2">
            {(p) => <Textarea {...p} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Recorded in the unit’s condition history if the condition changes" />}
          </FormField>
        )}
      </div>
      {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
    </Modal>
  );
}

function MaintenanceDialog({ unit, open, onClose }) {
  const on = unit.status !== 'maintenance';
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await api.setMaintenance(unit.id, { on, reason });
      toast.success(on ? `${unit.assetTag} sent to maintenance` : `${unit.assetTag} back in service`);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title={on ? `Send ${unit.assetTag} to maintenance` : `Return ${unit.assetTag} to service`} description={on ? 'The unit won’t be offered to students until cleared.' : `In maintenance since ${formatDate(unit.maintenance?.since)}: ${unit.maintenance?.reason}`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy} disabled={on && !reason.trim()}>{on ? 'Send to maintenance' : 'Return to service'}</Button></>}>
      <FormField label={on ? 'Reason' : 'Service note'} optional={!on} error={error}>
        {(p) => <Textarea {...p} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={on ? 'e.g. Lens mount loose, sent for repair' : 'e.g. Sensor cleaned and tested'} data-autofocus />}
      </FormField>
    </Modal>
  );
}

export default function EquipmentAdminPage() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const db = useDb();
  const isHttp = config.apiMode === 'http';
  const staffEqQuery = useStaffEquipmentQuery(id);
  const eq = isHttp ? (staffEqQuery.data?.equipment ?? db.equipment.find((e) => e.id === id)) : db.equipment.find((e) => e.id === id);
  const [form, setForm] = useState(null);
  const [maint, setMaint] = useState(null);
  const [archiveUnit, setArchiveUnit] = useState(null);
  const [archiveModel, setArchiveModel] = useState(false);
  const [expanded, setExpanded] = useState(sp.get('unit'));
  const [busy, setBusy] = useState(false);
  useDocumentTitle(eq?.name ?? 'Equipment');
  if (isHttp && staffEqQuery.loading && !eq) return <ApiLoadingBlock label="Loading equipment units" />;
  if (isHttp && staffEqQuery.error && !eq) return <ApiErrorBanner message={staffEqQuery.error} onRetry={staffEqQuery.retry} />;
  if (!eq) return <EmptyState title="Equipment not found" action={<ButtonLink to="/staff/inventory">Inventory</ButtonLink>} />;

  const cat = db.categories.find((c) => c.id === eq.category);
  const units = isHttp ? (staffEqQuery.data?.units ?? db.units.filter((u) => u.equipmentId === eq.id)) : db.units.filter((u) => u.equipmentId === eq.id);
  const today = todayISO();

  const doArchiveUnit = async () => {
    setBusy(true);
    try {
      await api.archiveUnit(archiveUnit.id);
      toast.success(`${archiveUnit.assetTag} archived`);
      setArchiveUnit(null);
    } catch (e) {
      toast.error('Can’t archive this unit', { description: e.message });
    } finally {
      setBusy(false);
    }
  };
  const doArchiveModel = async () => {
    setBusy(true);
    try {
      if (eq.archived) await api.restoreEquipment(eq.id);
      else await api.archiveEquipment(eq.id);
      toast.success(eq.archived ? `${eq.name} restored` : `${eq.name} archived`);
      setArchiveModel(false);
    } catch (e) {
      toast.error('Can’t archive yet', { description: e.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1.5 text-[13px] font-medium text-ink-3">
        <Link to="/staff/inventory" className="hover:text-ink">
          Inventory
        </Link>
        <ChevronRight className="size-3.5 text-ink-4" aria-hidden />
        <span className="text-ink-2">{eq.name}</span>
      </nav>
      <StaffHeader
        title={eq.name}
        description={`${eq.brand} · ${cat?.name ?? eq.category} · ${db.locations.find((l) => l.id === eq.location)?.name ?? eq.location} · up to ${eq.maxLoanDays} days`}
        actions={
          <>
            {!eq.archived && (
              <ButtonLink to={`/equipment/${eq.id}`} variant="ghost" leftIcon={ExternalLink} target="_blank">
                Student view
              </ButtonLink>
            )}
            <Button variant={eq.archived ? 'secondary' : 'danger-soft'} leftIcon={eq.archived ? RotateCcw : Archive} onClick={() => setArchiveModel(true)}>
              {eq.archived ? 'Restore' : 'Archive model'}
            </Button>
            <ButtonLink to={`/staff/inventory/${eq.id}/edit`} variant="secondary" leftIcon={Pencil}>
              Edit details
            </ButtonLink>
            {!eq.archived && (
              <Button leftIcon={Plus} onClick={() => setForm({})}>
                Add unit
              </Button>
            )}
          </>
        }
      >
        {eq.archived && <Badge tone="neutral" className="mt-2">Archived — hidden from students</Badge>}
      </StaffHeader>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Panel title="Physical units" description="Each unit has its own asset tag, serial number and condition history.">
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead className="bg-porcelain">
                <tr>
                  <Th>Asset tag</Th>
                  <Th>Serial</Th>
                  <Th>Status</Th>
                  <Th>Condition</Th>
                  <Th>Current / next booking</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {units.map((u) => {
                  const live = unitLiveStatus(db, u, today);
                  const holds = holdingLoansForUnit(db, u.id).sort((a, b) => a.start.localeCompare(b.start));
                  const booking = live.loan ?? live.next ?? holds[0];
                  const open = expanded === u.id;
                  return (
                    <Fragment key={u.id}>
                      <tr className={cn(rowCls, open && 'bg-porcelain')}>
                        <td className={tdCls}>
                          <button type="button" onClick={() => setExpanded(open ? null : u.id)} aria-expanded={open} className="flex items-center gap-1.5 font-mono font-bold hover:text-cobalt-700">
                            <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} aria-hidden />
                            {u.assetTag}
                          </button>
                        </td>
                        <td className={cn(tdCls, 'font-mono text-[12.5px] text-ink-2')}>{u.serial || '—'}</td>
                        <td className={tdCls}>
                          <UnitStatusBadge status={live.status} />
                          {u.status === 'maintenance' && <p className="mt-1 max-w-[200px] truncate text-[11.5px] text-ink-3">{u.maintenance?.reason}</p>}
                        </td>
                        <td className={tdCls}>{conditionLabel(u.condition)}</td>
                        <td className={tdCls}>
                          {booking ? (
                            <Link to={`/staff/loans/${booking.id}`} className="text-[13px] hover:text-cobalt-700">
                              <span className="font-mono font-semibold">{booking.id}</span>
                              <span className="block text-[12px] text-ink-3">{formatRange(booking.start, booking.end)}</span>
                            </Link>
                          ) : (
                            <span className="text-ink-4">—</span>
                          )}
                        </td>
                        <td className={cn(tdCls, 'text-right')}>
                          {u.status !== 'retired' ? (
                            <div className="flex justify-end gap-1.5">
                              <Button size="sm" variant="ghost" onClick={() => setForm({ unit: u })} aria-label={`Edit ${u.assetTag}`}>
                                <Pencil className="size-4" aria-hidden />
                              </Button>
                              <Button size="sm" variant="secondary" leftIcon={Wrench} onClick={() => setMaint(u)}>
                                {u.status === 'maintenance' ? 'Clear' : 'Maintain'}
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setArchiveUnit(u)} aria-label={`Archive ${u.assetTag}`}>
                                <Archive className="size-4" aria-hidden />
                              </Button>
                            </div>
                          ) : (
                            <span className="text-[12px] text-ink-4">Archived</span>
                          )}
                        </td>
                      </tr>
                      {open && (
                        <tr key={`${u.id}-x`} className="bg-porcelain">
                          <td colSpan={6} className="px-6 pb-4">
                            <p className="flex items-center gap-1.5 pt-1 text-[12px] font-semibold uppercase tracking-wider text-ink-4">
                              <ShieldCheck className="size-3.5" aria-hidden /> Condition history · acquired {formatDate(u.acquired)}
                            </p>
                            {(u.inspections ?? []).length === 0 ? (
                              <p className="mt-2 text-sm text-ink-3">No inspections recorded yet.</p>
                            ) : (
                              <ol className="mt-2 space-y-1.5">
                                {u.inspections.slice(0, 8).map((ins, i) => (
                                  <li key={i} className="flex flex-wrap gap-x-4 text-[13px]">
                                    <span className="num w-[150px] text-ink-3">{formatDateTime(ins.at)}</span>
                                    <span className="w-[90px] font-semibold capitalize">{ins.stage}</span>
                                    <span className="w-[80px]">{conditionLabel(ins.condition)}</span>
                                    <span className="text-ink-3">{ins.notes}{ins.loanId ? ` · ${ins.loanId}` : ''} · {ins.by}</span>
                                  </li>
                                ))}
                              </ol>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
        <aside className="space-y-5">
          <Panel bodyClassName="p-4">
            <EquipmentImage equipment={eq} tint={cat?.tint ?? '#EEF1F7'} className="aspect-[4/3]" imgClassName="p-5" />
            <p className="mt-3 text-sm text-ink-2">{eq.summary}</p>
          </Panel>
          <Panel title="Details" bodyClassName="p-4">
            <dl className="space-y-2.5 text-[13px]">
              {Object.entries(eq.specs).slice(0, 6).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-ink-3">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </aside>
      </div>

      {form && <UnitForm key={form.unit?.id ?? 'new'} equipment={eq} unit={form.unit} open onClose={() => setForm(null)} />}
      {maint && <MaintenanceDialog key={maint.id} unit={maint} open onClose={() => setMaint(null)} />}
      <ConfirmDialog open={Boolean(archiveUnit)} onClose={() => setArchiveUnit(null)} onConfirm={doArchiveUnit} loading={busy} title={`Archive ${archiveUnit?.assetTag}?`} description="Archived units are kept for the audit trail but can’t be lent out. Units with active or upcoming loans can’t be archived." confirmLabel="Archive unit" />
      <ConfirmDialog open={archiveModel} onClose={() => setArchiveModel(false)} onConfirm={doArchiveModel} loading={busy} tone={eq.archived ? 'brand' : 'danger'} title={eq.archived ? `Restore ${eq.name}?` : `Archive ${eq.name}?`} description={eq.archived ? 'It will reappear in the student catalogue with its units available.' : 'It will be hidden from the catalogue and all units retired. Blocked if any loan is active, upcoming or pending.'} confirmLabel={eq.archived ? 'Restore' : 'Archive model'} />
    </div>
  );
}
