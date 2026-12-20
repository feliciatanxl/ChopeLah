import { Link } from 'react-router';
import { Clock3, MapPin, ShieldCheck, Wrench, CalendarDays } from 'lucide-react';
import { useDb } from '@/hooks/useData';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { DEFAULT_SETTINGS } from '@/domain/constants';
import { Faq, FAQS } from '@/features/home/Faq';
import { Mascot } from '@/components/brand/Mascot';
import { SearchBox } from '@/components/equipment/SearchBox';

const MORE = [
  { q: 'Can I collect on behalf of a friend?', a: 'No. The borrower named on the request must collect with their own student card, so the loan is recorded against the right person.' },
  { q: 'Can I borrow several items at once?', a: 'Yes — up to the open-request limit (5 by default). Project kits let you request a whole set in one go.' },
  { q: 'How do I cancel?', a: 'Open My Requests and choose Cancel. Pending requests and approved bookings that haven’t been collected can be cancelled anytime.' },
];

export default function HelpPage() {
  const db = useDb();
  const settings = { ...DEFAULT_SETTINGS, ...(db.settings ?? {}) };
  useDocumentTitle('Help Centre');
  return (
    <div className="container-page pt-6 sm:pt-10">
      <div className="relative overflow-hidden rounded-[32px] bg-cobalt-500 px-6 py-12 text-white sm:px-12">
        <div className="relative z-10 max-w-xl">
          <p className="font-display text-sm font-semibold uppercase tracking-[0.1em] text-butter-300">Help Centre</p>
          <h1 className="mt-3 text-[36px] font-extrabold leading-tight text-white sm:text-[48px]">How can we help?</h1>
          <p className="mt-3 text-[17px] text-white/80">Borrowing rules, counter hours and what to do when something goes wrong.</p>
          <SearchBox className="mt-7 max-w-md" placeholder="Search equipment instead…" />
        </div>
        <Mascot size={200} mood="happy" prop="magnifier" className="absolute -bottom-4 right-10 hidden md:block" />
      </div>

      <div className="mt-14 grid gap-12 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-14">
          <section id="borrowing-rules" aria-labelledby="rules" className="scroll-mt-24">
            <h2 id="rules" className="text-[28px] font-extrabold">Borrowing rules</h2>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
              {[
                [CalendarDays, 'Weekdays only', 'Collection and return dates must be Monday to Friday.'],
                [Clock3, `Book ${settings.minLeadDays}–${settings.bookingWindowDays} days ahead`, 'The earliest collection is the next working day.'],
                [ShieldCheck, `${settings.maxOpenLoans} open requests`, 'Pending, approved and on-loan items all count.'],
                [CalendarDays, `Extend up to ${settings.maxExtensionDays} days`, 'If nobody else has choped the unit after you.'],
              ].map(([Icon, t, d]) => (
                <li key={t} className="rounded-2xl bg-white p-5 ring-1 ring-line">
                  <Icon className="size-5 text-cobalt-500" aria-hidden />
                  <p className="mt-3 font-display font-bold">{t}</p>
                  <p className="mt-1 text-sm text-ink-3">{d}</p>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="faq">
            <h2 id="faq" className="text-[28px] font-extrabold">Frequently asked</h2>
            <Faq items={[...FAQS, ...MORE]} className="mt-6" />
          </section>
          <section id="damage" aria-labelledby="damage-h" className="scroll-mt-24 rounded-[24px] bg-butter-200 p-6 sm:p-8">
            <Wrench className="size-6 text-navy-900" aria-hidden />
            <h2 id="damage-h" className="mt-3 text-2xl font-extrabold">Something broke or went missing?</h2>
            <p className="mt-2 max-w-lg text-[15px] text-navy-800">Don’t try to fix it. Bring everything to the counter you borrowed from and tell staff what happened. They’ll record it on the return inspection so the next borrower gets a working item.</p>
            <Link to="/app/loans" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 font-display text-sm font-bold text-white">
              View your active loans →
            </Link>
          </section>
        </div>
        <aside id="collection-points" className="scroll-mt-24">
          <div className="lg:sticky lg:top-24">
            <h2 className="text-xl font-bold">Collection points</h2>
            {db.locations.length === 0 ? (
              <div className="mt-4 rounded-2xl bg-white p-5 text-sm text-ink-3 ring-1 ring-line">
                Collection counter locations and opening hours will appear here once campus services are available.
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {db.locations.map((l) => (
                  <li key={l.id} className="rounded-2xl bg-white p-5 ring-1 ring-line">
                    <p className="flex items-center gap-2 font-display font-bold">
                      <MapPin className="size-4 text-cobalt-500" aria-hidden /> {l.name}
                    </p>
                    <p className="mt-1 text-sm text-ink-3">{l.room}</p>
                    <p className="mt-2 text-sm text-ink-2">{l.directions}</p>
                    <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold">
                      <Clock3 className="size-4 text-ink-3" aria-hidden /> {l.hours}
                    </p>
                    <Link to={`/browse?loc=${l.id}`} className="mt-3 inline-block text-[13px] font-semibold text-cobalt-600 hover:underline">
                      Equipment at this counter →
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
