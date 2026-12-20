import { useId, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Search, CornerDownLeft } from 'lucide-react';
import { DateRangeField } from '@/components/ui/DatePicker';
import { Button } from '@/components/ui/Button';
import { earliestStart, latestStart } from '@/domain/availability';
import { useDb } from '@/hooks/useData';
import { useComboboxNavigation } from '@/hooks/useComboboxNavigation';
import { suggest } from '@/domain/catalogue';
import { artUrl } from '@/components/equipment/EquipmentImage';
import { categoryById } from '@/domain/constants';
import { cn } from '@/lib/utils';

/** Keyword + dates search that carries everything into the catalogue URL. */
export function HeroSearch({ className }) {
  const db = useDb();
  const navigate = useNavigate();
  const id = useId();
  const [q, setQ] = useState('');
  const [dates, setDates] = useState({ start: '', end: '' });
  const hits = useMemo(() => (q.trim() ? suggest(db, q, 6) : []), [db, q]);

  const dateQuery = (extra = {}) => {
    const p = new URLSearchParams(extra);
    if (dates.start) p.set('start', dates.start);
    if (dates.end) p.set('end', dates.end);
    return p;
  };
  const openItem = (e) => {
    const p = dateQuery().toString();
    navigate(`/equipment/${e.id}${p ? `?${p}` : ''}`);
  };
  const searchAll = () => {
    const p = dateQuery(q.trim() ? { q: q.trim() } : {});
    if (dates.start && dates.end) p.set('avail', '1');
    navigate(`/browse${p.toString() ? `?${p}` : ''}`);
  };
  const combo = useComboboxNavigation({ count: hits.length, onPick: (i) => openItem(hits[i]), onSubmit: searchAll });
  const expanded = combo.open && hits.length > 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        searchAll();
      }}
      role="search"
      aria-label="Find equipment"
      className={cn('relative rounded-[24px] bg-white p-2 shadow-[0_18px_40px_-18px_rgba(16,24,40,0.28)] ring-1 ring-line', className)}
    >
      <div className="flex flex-col gap-1 md:flex-row md:items-stretch lg:flex-col xl:flex-row">
        <div className="relative flex min-w-0 flex-[1.15] flex-col justify-center rounded-2xl px-4 py-2.5 transition-colors focus-within:bg-mist hover:bg-mist">
          <label htmlFor={`${id}-q`} className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">
            Equipment
          </label>
          <input
            id={`${id}-q`}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              combo.onInput();
            }}
            onFocus={combo.show}
            onBlur={() => setTimeout(combo.hide, 120)}
            onKeyDown={combo.onKeyDown}
            placeholder="Camera, laptop, mic…"
            role="combobox"
            aria-expanded={expanded}
            aria-controls={`${id}-list`}
            aria-autocomplete="list"
            aria-activedescendant={expanded && combo.active >= 0 ? `${id}-opt-${combo.active}` : undefined}
            className="mt-0.5 w-full bg-transparent text-[15px] font-semibold text-ink placeholder:font-medium placeholder:text-ink-4 focus:outline-none"
            autoComplete="off"
          />
          {expanded && (
            <ul
              id={`${id}-list`}
              role="listbox"
              aria-label="Suggestions"
              className="absolute left-0 right-0 top-full z-50 mt-3 max-h-[min(380px,calc(100dvh-140px))] overflow-y-auto overscroll-contain rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-line md:right-auto md:w-[360px]"
            >
              {hits.map((e, i) => (
                <li
                  key={e.id}
                  id={`${id}-opt-${i}`}
                  role="option"
                  aria-selected={i === combo.active}
                  onMouseDown={(ev) => ev.preventDefault()}
                  onMouseEnter={() => combo.setActive(i)}
                  onClick={() => openItem(e)}
                  className={cn('flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2', i === combo.active ? 'bg-cobalt-50 ring-2 ring-inset ring-cobalt-500' : 'hover:bg-mist')}
                >
                  <img src={e.photos?.[0] ?? artUrl(e.art)} alt="" className="size-10 shrink-0 rounded-lg object-contain p-0.5" style={{ background: categoryById[e.category]?.tint }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{e.name}</span>
                    <span className="block text-xs text-ink-3">
                      {categoryById[e.category]?.short} · up to {e.maxLoanDays} days
                    </span>
                  </span>
                  {i === combo.active && <CornerDownLeft className="size-3.5 shrink-0 text-ink-4" aria-hidden />}
                </li>
              ))}
            </ul>
          )}
        </div>
        <span className="hidden w-px self-stretch bg-line md:block lg:hidden xl:block" aria-hidden />
        <div className="min-w-0 flex-[1.3]">
          <DateRangeField value={dates} onChange={setDates} min={earliestStart(db.settings)} max={latestStart(db.settings)} tone="bare" className="h-full" />
        </div>
        <Button type="submit" size="xl" className="md:h-auto md:min-h-14 md:w-auto md:px-7 lg:h-14 lg:w-full xl:h-auto xl:min-h-14 xl:w-auto" leftIcon={Search}>
          Search
        </Button>
      </div>
    </form>
  );
}
