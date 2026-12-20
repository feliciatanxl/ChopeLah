import { Link } from 'react-router';
import { ChevronLeft, ChevronRight, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar } from '@/components/ui/Misc';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';

export function StaffHeader({ title, description, actions, children }) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <h1 className="text-[24px] font-extrabold leading-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-3">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, action, children, className, bodyClassName, description }) {
  return (
    <section className={cn('min-w-0 rounded-2xl bg-white ring-1 ring-line', className)}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="truncate font-display text-[15px] font-bold">{title}</h2>
            {description && <p className="truncate text-[12.5px] text-ink-3">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function Kpi({ label, value, hint, tone = 'default', to, icon: Icon }) {
  const toneCls = { default: 'text-ink', danger: 'text-danger', warning: 'text-warning', success: 'text-success', brand: 'text-cobalt-600' }[tone];
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-semibold text-ink-3">{label}</span>
        {Icon && <Icon className={cn('size-4', tone === 'default' ? 'text-ink-4' : toneCls)} aria-hidden />}
      </div>
      <p className={cn('num mt-2 font-display text-[28px] font-extrabold leading-none', toneCls)}>{value}</p>
      {hint && <p className="mt-1.5 truncate text-[12px] text-ink-3">{hint}</p>}
    </>
  );
  const cls = 'block rounded-2xl bg-white p-4 ring-1 ring-line transition-shadow';
  return to ? (
    <Link to={to} className={cn(cls, 'hover:shadow-md hover:ring-line-strong')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Sortable header cell. */
export function Th({ children, sort, sortKey, onSort, className, align = 'left' }) {
  const active = Boolean(sortKey) && sort?.key === sortKey;
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined} className={cn('whitespace-nowrap px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wider text-ink-3', align === 'right' && 'text-right', className)}>
      {sortKey ? (
        <button type="button" onClick={() => onSort(sortKey)} className={cn('inline-flex items-center gap-1 uppercase tracking-wider hover:text-ink', active && 'text-ink')}>
          {children}
          <Icon className="size-3" aria-hidden />
        </button>
      ) : (
        children
      )}
    </th>
  );
}

export function useSort(initial) {
  return initial;
}

export function sortRows(rows, sort, accessors) {
  if (!sort) return rows;
  const get = accessors[sort.key];
  const out = [...rows].sort((a, b) => {
    const x = get(a);
    const y = get(b);
    if (typeof x === 'number' && typeof y === 'number') return x - y;
    return String(x ?? '').localeCompare(String(y ?? ''));
  });
  return sort.dir === 'desc' ? out.reverse() : out;
}

export function TablePager({ page, pages, total, pageSize, onPage }) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-ink-3">
      <span className="num">
        {from}–{to} of {total}
      </span>
      <div className="flex items-center gap-1">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page" className="grid size-8 place-items-center rounded-lg ring-1 ring-line hover:bg-mist disabled:opacity-40">
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <span className="num px-2 font-semibold text-ink">
          {page} / {pages}
        </span>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page" className="grid size-8 place-items-center rounded-lg ring-1 ring-line hover:bg-mist disabled:opacity-40">
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}

export function PersonCell({ user, sub }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar user={user} size={28} />
      <span className="min-w-0">
        <span className="block truncate text-[13.5px] font-semibold text-ink">{user?.name}</span>
        <span className="block truncate text-[12px] text-ink-3">{sub ?? user?.studentId ?? user?.title}</span>
      </span>
    </span>
  );
}

export function EquipmentCell({ equipment, tint, sub }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <EquipmentImage equipment={equipment} tint={tint} rounded="rounded-lg" className="size-10 shrink-0" imgClassName="p-0.5" />
      <span className="min-w-0">
        <span className="block truncate text-[13.5px] font-semibold text-ink">{equipment?.name}</span>
        {sub && <span className="block truncate text-[12px] text-ink-3">{sub}</span>}
      </span>
    </span>
  );
}

export const tableCls = 'w-full min-w-[720px] border-collapse text-left text-[13.5px]';
export const rowCls = 'border-t border-line transition-colors hover:bg-porcelain';
export const tdCls = 'px-4 py-3 align-middle';
