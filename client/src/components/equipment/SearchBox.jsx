import { useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Search, CornerDownLeft, Clock3 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useDb } from '@/hooks/useData';
import { suggest } from '@/domain/catalogue';
import { categoryById } from '@/mocks/catalog';
import { artUrl } from './EquipmentImage';

const POPULAR = ['Camera', 'MacBook', 'Quest 3', 'Wireless mic', 'Raspberry Pi', 'Projector'];

/**
 * Combobox search with live suggestions (ARIA 1.2 combobox pattern).
 * Enter with no highlighted option searches the catalogue.
 */
export function SearchBox({ placeholder = 'Search cameras, laptops, mics…', className, inputClassName, size = 'md', onSubmit, defaultValue = '', autoFocus, extraParams = '' }) {
  const db = useDb();
  const navigate = useNavigate();
  const [q, setQ] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef(null);
  const id = useId();
  const results = useMemo(() => suggest(db, q, 6), [db, q]);
  const catHits = useMemo(() => (q.trim() ? db.categories.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()) || c.short.toLowerCase().startsWith(q.trim().toLowerCase())).slice(0, 2) : []), [db, q]);
  const options = q.trim()
    ? [...catHits.map((c) => ({ kind: 'cat', c })), ...results.map((e) => ({ kind: 'eq', e }))]
    : POPULAR.map((p) => ({ kind: 'term', p }));

  const go = (opt) => {
    setOpen(false);
    if (!opt) {
      if (onSubmit) onSubmit(q.trim());
      else navigate(`/browse?${new URLSearchParams({ ...(q.trim() ? { q: q.trim() } : {}) }).toString()}${extraParams}`);
      return;
    }
    if (opt.kind === 'eq') navigate(`/equipment/${opt.e.id}`);
    if (opt.kind === 'cat') navigate(`/browse?cat=${opt.c.id}${extraParams}`);
    if (opt.kind === 'term') {
      setQ(opt.p);
      if (onSubmit) onSubmit(opt.p);
      else navigate(`/browse?q=${encodeURIComponent(opt.p)}${extraParams}`);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(options.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(-1, a - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(active >= 0 ? options[active] : null);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActive(-1);
    }
  };

  const h = size === 'lg' ? 'h-14 text-base' : size === 'sm' ? 'h-10 text-sm' : 'h-11 text-[15px]';

  return (
    <div className={cn('relative', className)}>
      <Search className={cn('pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-3', size === 'lg' ? 'size-5' : 'size-[18px]')} aria-hidden />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
        aria-label="Search equipment"
        autoComplete="off"
        autoFocus={autoFocus}
        value={q}
        placeholder={placeholder}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={onKeyDown}
        className={cn('w-full rounded-2xl bg-white pl-11 pr-4 text-ink ring-1 ring-inset ring-line-strong placeholder:text-ink-4 transition-shadow hover:ring-ink-4 focus:outline-none focus:ring-2 focus:ring-cobalt-500 [&::-webkit-search-cancel-button]:hidden', h, size === 'lg' && 'pl-12', inputClassName)}
      />
      {open && options.length > 0 && (
        <ul id={`${id}-list`} role="listbox" aria-label={q.trim() ? 'Suggestions' : 'Popular searches'} className="absolute inset-x-0 top-full z-50 mt-2 max-h-[380px] overflow-y-auto rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-line">
          {!q.trim() && <li className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-ink-4" role="presentation">Popular searches</li>}
          {options.map((o, i) => (
            <li
              key={o.kind + (o.e?.id ?? o.c?.id ?? o.p)}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => go(o)}
              onMouseEnter={() => setActive(i)}
              className={cn('flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-sm', i === active ? 'bg-mist' : '')}
            >
              {o.kind === 'eq' && (
                <>
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg" style={{ background: categoryById[o.e.category]?.tint }}>
                    <img src={o.e.photos?.[0] ?? artUrl(o.e.art)} alt="" className="size-9 object-contain" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">{o.e.name}</span>
                    <span className="block truncate text-xs text-ink-3">{categoryById[o.e.category]?.name}</span>
                  </span>
                </>
              )}
              {o.kind === 'cat' && (
                <>
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-cobalt-50 text-cobalt-600">
                    <Search className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink">All {o.c.name}</span>
                    <span className="block text-xs text-ink-3">Category</span>
                  </span>
                </>
              )}
              {o.kind === 'term' && (
                <>
                  <Clock3 className="ml-1 size-4 text-ink-4" aria-hidden />
                  <span className="flex-1 font-medium text-ink-2">{o.p}</span>
                </>
              )}
              {i === active && <CornerDownLeft className="size-3.5 text-ink-4" aria-hidden />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
