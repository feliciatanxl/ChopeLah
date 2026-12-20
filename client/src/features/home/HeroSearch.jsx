import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Search } from 'lucide-react';
import { DateRangeField } from '@/components/ui/DatePicker';
import { Button } from '@/components/ui/Button';
import { earliestStart, latestStart } from '@/domain/availability';
import { useDb } from '@/hooks/useData';
import { suggest } from '@/domain/catalogue';
import { artUrl } from '@/components/equipment/EquipmentImage';
import { cn } from '@/lib/utils';

/** Keyword + dates search that carries everything into the catalogue URL. */
export function HeroSearch({ className }) {
  const db = useDb();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [dates, setDates] = useState({ start: '', end: '' });
  const [focus, setFocus] = useState(false);
  const hits = q.trim() ? suggest(db, q, 4) : [];

  const submit = (e) => {
    e?.preventDefault();
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (dates.start) p.set('start', dates.start);
    if (dates.end) p.set('end', dates.end);
    if (dates.start && dates.end) p.set('avail', '1');
    navigate(`/browse${p.toString() ? `?${p}` : ''}`);
  };

  return (
    <form onSubmit={submit} role="search" aria-label="Find equipment" className={cn('relative rounded-[24px] bg-white p-2 shadow-[0_18px_40px_-18px_rgba(16,24,40,0.28)] ring-1 ring-line', className)}>
      <div className="flex flex-col gap-1 md:flex-row md:items-stretch lg:flex-col xl:flex-row">
        <label className="relative flex min-w-0 flex-[1.15] flex-col justify-center rounded-2xl px-4 py-2.5 transition-colors focus-within:bg-mist hover:bg-mist">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">Equipment</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={() => setFocus(true)}
            onBlur={() => setTimeout(() => setFocus(false), 150)}
            placeholder="Camera, MacBook, Quest 3…"
            className="mt-0.5 w-full bg-transparent text-[15px] font-semibold text-ink placeholder:font-medium placeholder:text-ink-4 focus:outline-none"
            aria-label="What equipment do you need?"
            autoComplete="off"
          />
          {focus && hits.length > 0 && (
            <ul className="absolute left-0 right-0 top-full z-50 mt-3 rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-line md:right-auto md:w-[340px]" role="listbox" aria-label="Suggestions">
              {hits.map((e) => (
                <li key={e.id} role="option" aria-selected="false">
                  <button type="button" onMouseDown={(ev) => ev.preventDefault()} onClick={() => navigate(`/equipment/${e.id}${dates.start ? `?start=${dates.start}&end=${dates.end}` : ''}`)} className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-mist">
                    <img src={e.photos?.[0] ?? artUrl(e.art)} alt="" className="size-10 rounded-lg bg-mist object-contain p-0.5" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{e.name}</span>
                      <span className="block text-xs text-ink-3">Up to {e.maxLoanDays} days</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </label>
        <span className="hidden w-px self-stretch bg-line md:block lg:hidden xl:block" aria-hidden />
        <div className="min-w-0 flex-[1.3]">
          <DateRangeField value={dates} onChange={setDates} min={earliestStart(db.settings)} max={latestStart(db.settings)} tone="bare" className="h-full [&>button]:rounded-2xl [&>button]:border-0" />
        </div>
        <Button type="submit" size="xl" className="md:w-auto md:px-7 lg:w-full xl:w-auto" leftIcon={Search}>
          Search
        </Button>
      </div>
    </form>
  );
}
