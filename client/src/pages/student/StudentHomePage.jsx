import { useMemo } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { ArrowRight, QrCode, TriangleExclamationPoint, Search, Clock3 } from 'lucide-react';
import { useDb, useFavourites, useMyLoans, useRecent } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useCurrentUser } from '@/store/session';
import { modelAvailability } from '@/domain/availability';
import { diffDays, dueLabel, formatDayDate, greeting, todayISO } from '@/lib/dates';
import { pluralise } from '@/lib/utils';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Misc';
import { Mascot } from '@/components/brand/Mascot';
import { EquipmentCard } from '@/components/equipment/EquipmentCard';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';
import { SearchBox } from '@/components/equipment/SearchBox';
import { LoanCard } from '@/features/loans/LoanCard';
import { BorrowTicket } from '@/features/borrowing/BorrowTicket';

function Section({ title, action, children, className }) {
  return (
    <section className={className}>
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 className="text-[19px] font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function UpNextCard({ to, tone, icon: Icon, kicker, equipment, line, cta }) {
  const blue = tone === 'blue';
  return (
    <Link to={to} className={`group relative flex min-h-[200px] overflow-hidden rounded-[24px] p-5 transition-shadow hover:shadow-lg sm:p-6 ${blue ? 'bg-cobalt-500 text-white' : 'bg-butter-200 text-navy-900'}`}>
      <div className="relative z-10 flex max-w-[62%] flex-col">
        <p className={`flex items-center gap-2 text-[13px] font-semibold ${blue ? 'text-butter-300' : 'text-navy-800'}`}>
          <Icon className="size-4" aria-hidden /> {kicker}
        </p>
        <p className={`mt-2 font-display text-[20px] font-bold leading-snug ${blue ? 'text-white' : ''}`}>{equipment?.name}</p>
        <p className={`mt-1 text-[13.5px] ${blue ? 'text-white/80' : 'text-navy-800'}`}>{line}</p>
        <span className={`mt-auto inline-flex w-fit items-center gap-2 rounded-xl px-3.5 py-2 pt-2 font-display text-[13px] font-bold ${blue ? 'bg-white text-cobalt-700' : 'bg-navy-900 text-white'}`} style={{ marginTop: 'auto' }}>
          {cta} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </span>
      </div>
      <EquipmentImage equipment={equipment} tint="transparent" rounded="" className="pointer-events-none absolute -right-4 bottom-0 top-0 my-auto h-[78%] w-[52%]" imgClassName="drop-shadow-xl transition-transform duration-500 group-hover:-translate-y-1" />
    </Link>
  );
}

export default function StudentHomePage() {
  const db = useDb();
  const user = useCurrentUser();
  const loans = useMyLoans();
  const favs = useFavourites();
  const recent = useRecent();
  const today = todayISO();
  useDocumentTitle('Home');

  const overdue = loans.filter((l) => l.eff === 'overdue');
  const toCollect = loans.filter((l) => ['approved', 'ready'].includes(l.status)).sort((a, b) => a.start.localeCompare(b.start));
  const active = loans.filter((l) => l.eff === 'on_loan').sort((a, b) => a.end.localeCompare(b.end));
  const pending = loans.filter((l) => l.status === 'pending');
  const nextReturn = active[0];

  const summary = (() => {
    const bits = [];
    if (overdue.length) bits.push(`${pluralise(overdue.length, 'item')} overdue`);
    if (toCollect.length) bits.push(`${pluralise(toCollect.length, 'item')} to collect`);
    if (active.length) bits.push(`${active.length} on loan`);
    if (pending.length) bits.push(`${pluralise(pending.length, 'request')} waiting for approval`);
    return bits.length ? `You have ${bits.join(', ').replace(/, ([^,]*)$/, ' and $1')}.` : 'Nothing on loan right now. What are you working on next?';
  })();

  const recommended = useMemo(() => {
    const subs = db.preferences[user.id]?.subscriptions ?? [];
    const seenCats = new Set([...recent, ...favs].map((id) => db.equipment.find((e) => e.id === id)?.category).filter(Boolean));
    subs.forEach((s) => seenCats.add(s));
    const mine = new Set(loans.filter((l) => ['pending', 'approved', 'ready', 'on_loan'].includes(l.status)).map((l) => l.equipmentId));
    return db.equipment
      .filter((e) => !e.archived && seenCats.has(e.category) && !mine.has(e.id))
      .map((e) => ({ e, a: modelAvailability(db, e.id) }))
      .filter((x) => x.a.free > 0)
      .sort((a, b) => b.e.popularity - a.e.popularity)
      .slice(0, 4);
  }, [db, user.id, recent, favs, loans]);

  const recentItems = recent.map((id) => db.equipment.find((e) => e.id === id)).filter(Boolean).slice(0, 4);

  return (
    <div className="space-y-12">
      {/* Greeting */}
      <div className="relative overflow-hidden rounded-[28px] bg-navy-900 px-6 py-7 text-white sm:px-9 sm:py-9">
        <div className="relative z-10 max-w-xl">
          <p className="text-sm font-semibold text-butter-300">{formatDayDate(today)}</p>
          <h1 className="mt-2 text-[30px] font-extrabold leading-tight text-white sm:text-[38px]">
            {greeting()}, {user.firstName}.
          </h1>
          <p className="mt-2 text-[16px] text-white/75">{summary}</p>
          <SearchBox size="md" className="mt-6 max-w-md" inputClassName="ring-0" placeholder="What do you need next?" />
        </div>
        <Mascot size={170} mood={overdue.length ? 'worried' : 'happy'} pose={overdue.length ? 'idle' : 'wave'} prop={overdue.length ? 'clock' : 'none'} className="absolute -bottom-5 right-6 hidden md:block lg:right-12" />
        <div className="absolute -right-20 -top-24 size-72 rounded-full bg-cobalt-500/40" aria-hidden />
      </div>

      {/* Overdue takes priority over everything */}
      {overdue.length > 0 && (
        <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} role="alert" className="rounded-[24px] bg-danger-soft p-5 ring-1 ring-danger/20 sm:p-6">
          <div className="flex items-start gap-3">
            <TriangleExclamationPoint className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden />
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold text-danger">Please return {overdue.length > 1 ? 'these items' : 'this item'} as soon as possible</h2>
              <p className="mt-1 text-sm text-ink-2">New requests are paused until overdue equipment is back. Other students are waiting for it.</p>
              <div className="mt-4 space-y-3">
                {overdue.map((l) => (
                  <LoanCard key={l.id} loan={l} />
                ))}
              </div>
            </div>
          </div>
        </motion.section>
      )}

      {/* Up next + collection pass */}
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-10">
          {(toCollect.length > 0 || nextReturn) && (
            <Section title="Up next">
              <div className="grid gap-4 md:grid-cols-2">
                {toCollect[0] && (
                  <UpNextCard
                    to={`/app/loans/${toCollect[0].id}`}
                    tone="blue"
                    icon={QrCode}
                    kicker="Ready for collection"
                    equipment={db.equipment.find((e) => e.id === toCollect[0].equipmentId)}
                    line={`${diffDays(today, toCollect[0].start) <= 0 ? 'Collect today' : `From ${formatDayDate(toCollect[0].start)}`} · ${db.locations.find((l) => l.id === toCollect[0].locationId)?.short}`}
                    cta="Collection pass"
                  />
                )}
                {nextReturn && (
                  <UpNextCard
                    to={`/app/loans/${nextReturn.id}`}
                    tone="yellow"
                    icon={Clock3}
                    kicker="Next return"
                    equipment={db.equipment.find((e) => e.id === nextReturn.equipmentId)}
                    line={`${dueLabel(nextReturn.end, today)} · ${formatDayDate(nextReturn.end)}`}
                    cta="Return details"
                  />
                )}
              </div>
            </Section>
          )}
          <Section
            title="Active loans & requests"
            action={
              <Link to="/app/loans" className="text-sm font-semibold text-cobalt-600 hover:underline">
                All loans
              </Link>
            }
          >
            {[...active, ...toCollect, ...pending].length ? (
              <div className="space-y-3">
                {[...active, ...toCollect, ...pending].map((l) => (
                  <LoanCard key={l.id} loan={l} />
                ))}
              </div>
            ) : (
              <EmptyState compact title="No active loans" description="Find something for your next project." action={<ButtonLink to="/browse">Browse equipment</ButtonLink>} />
            )}
          </Section>
        </div>
        {toCollect[0] && (
          <Section title="Your collection pass" className="xl:sticky xl:top-24 xl:self-start">
            <BorrowTicket loan={toCollect[0]} />
          </Section>
        )}
      </div>
      {recommended.length > 0 && (
        <Section
          title="Recommended for you"
          action={
            <Link to="/browse" className="flex items-center gap-1 text-sm font-semibold text-cobalt-600 hover:underline">
              Browse all <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          }
        >
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
            {recommended.map(({ e, a }) => (
              <li key={e.id}>
                <EquipmentCard equipment={e} avail={a} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {recentItems.length > 0 && (
        <Section title="Recently viewed">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {recentItems.map((e) => (
              <li key={e.id}>
                <Link to={`/equipment/${e.id}`} className="group flex items-center gap-3 rounded-2xl bg-white p-2 ring-1 ring-line hover:shadow-sm">
                  <EquipmentImage equipment={e} tint={db.categories.find((c) => c.id === e.category)?.tint} rounded="rounded-xl" className="aspect-square w-14 shrink-0" imgClassName="p-1" />
                  <span className="line-clamp-2 text-[13px] font-semibold group-hover:text-cobalt-700">{e.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Link to="/browse" className="group flex items-center gap-4 rounded-[22px] bg-white p-5 ring-1 ring-line hover:shadow-sm">
        <span className="grid size-11 place-items-center rounded-2xl bg-cobalt-50 text-cobalt-600">
          <Search className="size-5" aria-hidden />
        </span>
        <span className="flex-1">
          <span className="block font-display font-bold">Browse the full catalogue</span>
          <span className="block text-sm text-ink-3">{db.equipment.filter((e) => !e.archived).length} models across {db.categories.length} categories</span>
        </span>
        <ArrowRight className="size-5 text-ink-4 transition-transform group-hover:translate-x-1" aria-hidden />
      </Link>
    </div>
  );
}