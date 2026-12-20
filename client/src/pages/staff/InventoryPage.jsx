import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Search, Plus, Download, LayoutGrid, List, Archive, ArrowRight, Pencil } from 'lucide-react';
import { useDataStatus, useDb } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { api, config } from '@/services';
import { useApiData } from '@/store/apiData';
import { ApiErrorBanner, ApiLoadingBlock } from '@/components/ui/ApiState';
import { toast } from '@/store/toast';
import { unitLiveStatus } from '@/domain/availability';
import { conditionLabel } from '@/domain/constants';
import { cn, downloadFile, toCSV } from '@/lib/utils';
import { todayISO } from '@/lib/dates';
import { StaffHeader, Panel, Th, sortRows, TablePager, EquipmentCell, tableCls, rowCls, tdCls } from '@/features/staff/StaffUI';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Field';
import { Segmented, EmptyState } from '@/components/ui/Misc';
import { Drawer, ConfirmDialog } from '@/components/ui/Overlay';
import { Badge, UnitStatusBadge } from '@/components/ui/Badge';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';

const PAGE = 12;

function useInventoryRows(db) {
  return useMemo(() => {
    const today = todayISO();
    return db.equipment.map((e) => {
      const units = db.units.filter((u) => u.equipmentId === e.id);
      const live = units.map((u) => ({ u, s: unitLiveStatus(db, u, today).status }));
      const c = (s) => live.filter((x) => x.s === s).length;
      return { e, units, total: units.filter((u) => u.status !== 'retired').length, available: c('available'), onLoan: c('on_loan'), reserved: c('reserved'), maintenance: c('maintenance'), pending: db.loans.filter((l) => l.equipmentId === e.id && l.status === 'pending').length, live };
    });
  }, [db]);
}

export default function InventoryPage() {
  const db = useDb();
  const all = useInventoryRows(db);
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState(sp.get('cat') ?? '');
  const status = sp.get('status') ?? 'active';
  const [view, setView] = useState('table');
  const [sort, setSort] = useState({ key: 'name', dir: 'asc' });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState([]);
  const [drawer, setDrawer] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const isHttp = config.apiMode === 'http';
  const invStatus = useDataStatus('staffInventory');
  useDocumentTitle('Inventory');

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    let r = all.filter((x) => (status === 'archived' ? x.e.archived : !x.e.archived));
    if (status === 'available') r = r.filter((x) => x.available > 0);
    if (status === 'out') r = r.filter((x) => x.available === 0);
    if (status === 'maintenance') r = r.filter((x) => x.maintenance > 0);
    if (cat) r = r.filter((x) => x.e.category === cat);
    if (s) r = r.filter((x) => [x.e.name, x.e.brand, x.e.id, ...x.units.map((u) => u.assetTag), ...x.units.map((u) => u.serial)].some((v) => v?.toLowerCase().includes(s)));
    return sortRows(r, sort, { name: (x) => x.e.name, category: (x) => x.e.category, total: (x) => x.total, available: (x) => x.available, onLoan: (x) => x.onLoan, maxLoan: (x) => x.e.maxLoanDays });
  }, [all, q, cat, status, sort]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const p = Math.min(page, pages);
  const visible = rows.slice((p - 1) * PAGE, p * PAGE);
  const onSort = (key) => setSort((s) => ({ key, dir: s?.key === key && s.dir === 'asc' ? 'desc' : 'asc' }));
  const allOnPage = visible.length > 0 && visible.every((x) => selected.includes(x.e.id));
  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const exportCsv = () => {
    const source = selected.length ? db.units.filter((u) => selected.includes(u.equipmentId)) : db.units.filter((u) => rows.some((r) => r.e.id === u.equipmentId));
    const csv = toCSV(source, [
      { label: 'Asset tag', value: 'assetTag' },
      { label: 'Serial', value: 'serial' },
      { label: 'Model', value: (u) => db.equipment.find((e) => e.id === u.equipmentId)?.name },
      { label: 'Category', value: (u) => db.equipment.find((e) => e.id === u.equipmentId)?.category },
      { label: 'Status', value: (u) => unitLiveStatus(db, u).status },
      { label: 'Condition', value: (u) => conditionLabel(u.condition) },
      { label: 'Location', value: (u) => db.locations.find((l) => l.id === u.location)?.name },
      { label: 'Acquired', value: 'acquired' },
    ]);
    downloadFile(`chopelah-inventory-${todayISO()}.csv`, csv);
    toast.success(`Exported ${source.length} units`);
  };

  const archiveSelected = async () => {
    setBusy(true);
    const failed = [];
    for (const id of selected) {
      try {
        await api.archiveEquipment(id);
      } catch (e) {
        failed.push(`${db.equipment.find((x) => x.id === id)?.name}: ${e.message}`);
      }
    }
    setBusy(false);
    setConfirm(false);
    const ok = selected.length - failed.length;
    if (ok) toast.success(`Archived ${ok} model${ok > 1 ? 's' : ''}`);
    if (failed.length) toast.error(`${failed.length} couldn’t be archived`, { description: failed[0] });
    setSelected([]);
  };

  const d = drawer ? all.find((x) => x.e.id === drawer) : null;

  return (
    <div>
      <StaffHeader
        title="Inventory"
        description={`${all.filter((x) => !x.e.archived).length} models · ${db.units.filter((u) => u.status !== 'retired').length} physical units`}
        actions={
          <>
            <Button variant="secondary" leftIcon={Download} onClick={exportCsv}>
              {selected.length ? `Export ${selected.length} selected` : 'Export CSV'}
            </Button>
            <ButtonLink to="/staff/inventory/new" leftIcon={Plus}>
              Add equipment
            </ButtonLink>
          </>
        }
      />
      <Panel>
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center">
          <div className="lg:w-[300px]">
            <Input icon={Search} size="sm" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Name, brand, asset tag, serial…" aria-label="Search inventory" />
          </div>
          <Select size="sm" value={cat} onChange={(e) => { setCat(e.target.value); setPage(1); }} aria-label="Category" className="lg:w-[200px]">
            <option value="">All categories</option>
            {db.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select size="sm" value={status} onChange={(e) => { setSp(e.target.value === 'active' ? {} : { status: e.target.value }, { replace: true }); setPage(1); }} aria-label="Status" className="lg:w-[190px]">
            <option value="active">All active</option>
            <option value="available">Has units available</option>
            <option value="out">Fully out</option>
            <option value="maintenance">Has maintenance</option>
            <option value="archived">Archived</option>
          </Select>
          <div className="flex items-center gap-2 lg:ml-auto">
            {selected.length > 0 && (
              <>
                <span className="num text-[13px] font-semibold text-ink-2">{selected.length} selected</span>
                <Button size="sm" variant="danger-soft" leftIcon={Archive} onClick={() => setConfirm(true)}>
                  Archive
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelected([])}>
                  Clear
                </Button>
              </>
            )}
            <Segmented size="sm" label="View" value={view} onChange={setView} options={[{ id: 'table', label: 'Table view', icon: List, iconOnly: true }, { id: 'grid', label: 'Grid view', icon: LayoutGrid, iconOnly: true }]} />
          </div>
        </div>

        {isHttp && invStatus.error && <div className="p-4"><ApiErrorBanner message={invStatus.error} onRetry={() => useApiData.getState().ensureStaffInventory(true)} /></div>}
        {isHttp && invStatus.loading && !invStatus.loaded ? (
          <div className="p-4"><ApiLoadingBlock label="Loading inventory" /></div>
        ) : rows.length === 0 ? (
          <EmptyState compact title="No equipment matches" description="Try a different search or filter." />
        ) : view === 'table' ? (
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead className="bg-porcelain">
                <tr>
                  <th scope="col" className="w-10 px-4">
                    <input type="checkbox" aria-label="Select all on this page" checked={allOnPage} onChange={() => setSelected((s) => (allOnPage ? s.filter((id) => !visible.some((x) => x.e.id === id)) : [...new Set([...s, ...visible.map((x) => x.e.id)])]))} className="size-4 accent-[#3155F5]" />
                  </th>
                  <Th sortKey="name" sort={sort} onSort={onSort}>Model</Th>
                  <Th sortKey="category" sort={sort} onSort={onSort}>Category</Th>
                  <Th sortKey="total" sort={sort} onSort={onSort} align="right">Units</Th>
                  <Th sortKey="available" sort={sort} onSort={onSort} align="right">Available</Th>
                  <Th sortKey="onLoan" sort={sort} onSort={onSort} align="right">Out</Th>
                  <Th>Unit status</Th>
                  <Th sortKey="maxLoan" sort={sort} onSort={onSort} align="right">Max loan</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {visible.map((x) => (
                  <tr key={x.e.id} className={cn(rowCls, selected.includes(x.e.id) && 'bg-cobalt-50/50')}>
                    <td className="px-4">
                      <input type="checkbox" aria-label={`Select ${x.e.name}`} checked={selected.includes(x.e.id)} onChange={() => toggle(x.e.id)} className="size-4 accent-[#3155F5]" />
                    </td>
                    <td className={cn(tdCls, 'max-w-[300px]')}>
                      <button type="button" onClick={() => setDrawer(x.e.id)} className="text-left hover:text-cobalt-700">
                        <EquipmentCell equipment={x.e} tint={db.categories.find((c) => c.id === x.e.category)?.tint} sub={`${x.e.brand} · ${x.e.tagPrefix}`} />
                      </button>
                    </td>
                    <td className={tdCls}>{db.categories.find((c) => c.id === x.e.category)?.short}</td>
                    <td className={cn(tdCls, 'num text-right font-semibold')}>{x.total}</td>
                    <td className={cn(tdCls, 'num text-right font-semibold', x.available === 0 ? 'text-danger' : 'text-success')}>{x.available}</td>
                    <td className={cn(tdCls, 'num text-right')}>{x.onLoan + x.reserved}</td>
                    <td className={tdCls}>
                      <span className="flex h-2 w-28 overflow-hidden rounded-full bg-mist" role="img" aria-label={`${x.available} available, ${x.onLoan} on loan, ${x.reserved} reserved, ${x.maintenance} maintenance`}>
                        {[['available', 'bg-success'], ['on_loan', 'bg-cobalt-500'], ['reserved', 'bg-cobalt-200'], ['maintenance', 'bg-warning']].map(([k, c]) => (
                          <span key={k} className={c} style={{ width: `${(x.live.filter((l) => l.s === k).length / Math.max(1, x.total)) * 100}%` }} />
                        ))}
                      </span>
                      {x.pending > 0 && <span className="mt-1 block text-[11.5px] font-semibold text-warning">{x.pending} pending</span>}
                    </td>
                    <td className={cn(tdCls, 'num text-right')}>{x.e.maxLoanDays}d</td>
                    <td className={cn(tdCls, 'text-right')}>
                      <Link to={`/staff/inventory/${x.e.id}`} className="inline-grid size-8 place-items-center rounded-lg text-ink-3 hover:bg-mist hover:text-ink" aria-label={`Manage ${x.e.name}`}>
                        <ArrowRight className="size-4" aria-hidden />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-4 p-4 md:grid-cols-3 xl:grid-cols-4">
            {visible.map((x) => (
              <li key={x.e.id}>
                <button type="button" onClick={() => setDrawer(x.e.id)} className={cn('group block w-full rounded-2xl p-2 text-left ring-1 transition-shadow hover:shadow-md', selected.includes(x.e.id) ? 'ring-cobalt-500' : 'ring-line')}>
                  <EquipmentImage equipment={x.e} tint={db.categories.find((c) => c.id === x.e.category)?.tint} rounded="rounded-xl" className="aspect-[4/3]" imgClassName="p-3" />
                  <div className="px-1.5 pb-1 pt-2.5">
                    <p className="truncate text-[14px] font-bold">{x.e.name}</p>
                    <p className="num mt-0.5 text-[12.5px] text-ink-3">
                      <span className="font-semibold text-success">{x.available}</span> / {x.total} available{x.maintenance ? ` · ${x.maintenance} in maintenance` : ''}
                    </p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
        <TablePager page={p} pages={pages} total={rows.length} pageSize={PAGE} onPage={setPage} />
      </Panel>

      <Drawer
        open={Boolean(d)}
        onClose={() => setDrawer(null)}
        title={d?.e.name}
        description={d ? `${d.e.brand} · ${db.categories.find((c) => c.id === d.e.category)?.name}` : ''}
        footer={
          d && (
            <>
              <ButtonLink to={`/staff/inventory/${d.e.id}/edit`} variant="secondary" leftIcon={Pencil} className="flex-1">
                Edit
              </ButtonLink>
              <ButtonLink to={`/staff/inventory/${d.e.id}`} className="flex-[2]" rightIcon={ArrowRight}>
                Manage units
              </ButtonLink>
            </>
          )
        }
      >
        {d && (
          <div className="p-5">
            <EquipmentImage equipment={d.e} tint={db.categories.find((c) => c.id === d.e.category)?.tint} className="aspect-[4/3]" imgClassName="p-6" />
            <div className="mt-4 grid grid-cols-4 gap-2 text-center">
              {[['Units', d.total], ['Free', d.available], ['Out', d.onLoan + d.reserved], ['Maint.', d.maintenance]].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-porcelain py-2 ring-1 ring-line">
                  <p className="text-[11px] font-semibold text-ink-3">{k}</p>
                  <p className="num font-display text-lg font-extrabold">{v}</p>
                </div>
              ))}
            </div>
            <h3 className="mt-6 text-sm font-bold">Physical units</h3>
            <ul className="mt-2 divide-y divide-line rounded-xl ring-1 ring-line">
              {d.live.filter((l) => l.u.status !== 'retired' || status === 'archived').map(({ u, s }) => (
                <li key={u.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                  <span>
                    <span className="font-mono font-bold">{u.assetTag}</span>
                    <span className="ml-2 text-[12px] text-ink-3">{u.serial}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-[12px] text-ink-3">{conditionLabel(u.condition)}</span>
                    <UnitStatusBadge status={s} />
                  </span>
                </li>
              ))}
            </ul>
            {d.e.archived && <Badge tone="neutral" className="mt-4">Archived</Badge>}
          </div>
        )}
      </Drawer>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={archiveSelected}
        loading={busy}
        title={`Archive ${selected.length} model${selected.length > 1 ? 's' : ''}?`}
        description="Archived equipment is hidden from students. Models with pending, upcoming or active loans are skipped automatically."
        confirmLabel="Archive"
      />
    </div>
  );
}
