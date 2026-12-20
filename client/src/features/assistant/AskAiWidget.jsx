import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Sparkles, X, Send, ArrowRight, RotateCcw } from 'lucide-react';
import { Mascot } from '@/components/brand/Mascot';
import { artUrl } from '@/components/equipment/EquipmentImage';
import { categoryById } from '@/domain/constants';
import { FAQS } from '@/features/home/Faq';
import { useDb } from '@/hooks/useData';
import { useCurrentUser } from '@/store/session';
import { suggest } from '@/domain/catalogue';
import { modelAvailability } from '@/domain/availability';
import { cn } from '@/lib/utils';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'any', 'do', 'you', 'have', 'got', 'can', 'i', 'borrow', 'chope',
  'find', 'show', 'me', 'for', 'need', 'looking', 'to', 'what', 'which', 'in', 'on', 'at', 'of',
  'now', 'today', 'available', 'free', 'stock', 'equipment', 'gear', 'item', 'items', 'please',
]);

function extractSearchQuery(text) {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP_WORDS.has(w));
  return words.join(' ').trim();
}

function buildReply(rawText, { db, user }) {
  const q = rawText.trim().toLowerCase();
  const settings = db.settings ?? {};
  const locations = db.locations ?? [];

  if (/\b(hello|hi|hey|help)\b/.test(q) && q.split(/\s+/).length <= 3) {
    return {
      text: 'Hi! Ask me about available cameras, mics, or laptops, counter hours, borrowing limits, or how Chopelah works.',
      links: [
        { to: '/browse', label: 'Browse catalogue' },
        { to: '/kits', label: 'Project kits' },
      ],
    };
  }

  if (/my\s+(loan|request|chope|overdue|status)|check\s+my/.test(q) || (user?.role === 'staff' && /queue|pending|approval/.test(q))) {
    if (!user) {
      return {
        text: 'Sign in first so I can summarise your requests, active loans, or staff approval queue.',
        links: [{ to: '/sign-in', label: 'Sign in' }],
      };
    }
    if (user.role === 'staff') {
      const pending = (db.loans ?? []).filter((l) => l.status === 'pending').length;
      const ext = (db.loans ?? []).filter((l) => l.status === 'on_loan' && l.extension?.status === 'pending').length;
      const onLoan = (db.loans ?? []).filter((l) => l.status === 'on_loan').length;
      return {
        text: `Staff queue summary: ${pending} pending request${pending === 1 ? '' : 's'}, ${ext} extension request${ext === 1 ? '' : 's'}, and ${onLoan} item${onLoan === 1 ? '' : 's'} currently out on loan.`,
        links: [
          { to: '/staff/approvals', label: 'Open approval queue' },
          { to: '/staff/loans', label: 'Loans board' },
        ],
      };
    }
    const mine = (db.loans ?? []).filter((l) => l.userId === user.id);
    const pending = mine.filter((l) => l.status === 'pending').length;
    const ready = mine.filter((l) => l.status === 'ready').length;
    const out = mine.filter((l) => l.status === 'on_loan').length;
    const overdue = mine.filter((l) => l.eff === 'overdue').length;
    return {
      text: `You currently have ${pending} pending request${pending === 1 ? '' : 's'}, ${ready} ready for pickup, and ${out} active loan${out === 1 ? '' : 's'}${overdue ? ` (${overdue} overdue)` : ''}.`,
      links: [
        { to: '/app/loans', label: 'My loans' },
        { to: '/app/requests', label: 'My requests' },
      ],
    };
  }

  if (/location|counter|where|collect|pickup|hour|open|weekend/.test(q)) {
    const locLines = locations.map((l) => `${l.name} (${l.room}, ${l.hours})`).join('; ');
    const rule = settings.weekdaysOnly
      ? 'Counters operate on weekdays only — both collection and return dates must fall on a weekday.'
      : 'Check individual counter hours before booking.';
    return {
      text: `${rule}${locLines ? ` Collection points: ${locLines}.` : ''}`,
      links: [{ to: '/help#collection-points', label: 'Collection details' }],
    };
  }

  if (/rule|limit|how long|max|extend|extension|late|overdue|damage|broken|break/.test(q)) {
    if (/damage|broken|break/.test(q)) {
      return {
        text: FAQS[5].a,
        links: [{ to: '/help#damage', label: 'Damage reporting guide' }],
      };
    }
    if (/late|overdue/.test(q)) {
      return {
        text: FAQS[4].a,
        links: [{ to: '/help#borrowing-rules', label: 'Borrowing rules' }],
      };
    }
    return {
      text: `You can hold up to ${settings.maxOpenLoans ?? 5} open requests/loans at once, book at least ${settings.minLeadDays ?? 1} working day ahead (up to ${settings.bookingWindowDays ?? 60} days out), and request one extension of up to ${settings.maxExtensionDays ?? 7} days while on loan.`,
      links: [{ to: '/help#borrowing-rules', label: 'Full borrowing rules' }],
    };
  }

  if (/kit|bundle|pack/.test(q)) {
    const kits = (db.kits ?? []).slice(0, 3).map((k) => k.name);
    return {
      text: kits.length
        ? `Ready-made project kits bundle compatible gear into one request: ${kits.join(', ')}.`
        : 'Browse our curated project kits to book matched equipment together.',
      links: [{ to: '/kits', label: 'Browse project kits' }],
    };
  }

  const cleaned = extractSearchQuery(rawText);
  const matches = cleaned ? suggest(db, cleaned, 3) : [];
  if (matches.length > 0) {
    const items = matches.map((eq) => {
      const avail = db.units?.length ? modelAvailability(db, eq.id) : (eq.avail ?? { free: 0, total: 0 });
      return { eq, free: avail.free, total: avail.total };
    });
    return {
      text: `Here ${items.length === 1 ? 'is a match' : 'are the closest matches'} in the ChopeLah catalogue:`,
      items,
      links: [{ to: `/browse?q=${encodeURIComponent(cleaned)}`, label: 'View all matches' }],
    };
  }

  return {
    text: 'I can help you find free cameras, audio gear, laptops, or VR headsets, check counter hours, or explain borrowing limits. Try naming an item or asking about pickup rules.',
    links: [
      { to: '/browse', label: 'Browse equipment' },
      { to: '/help', label: 'Help Centre' },
    ],
  };
}

export function AskAiWidget() {
  const db = useDb();
  const user = useCurrentUser();
  const { pathname } = useLocation();
  const dialogId = useId();
  const [open, setOpen] = useState(false);

  const hasStudentNav =
    user?.role === 'student' &&
    (pathname.startsWith('/app') || pathname === '/browse' || pathname.startsWith('/equipment') || pathname.startsWith('/kits'));
  const hasEquipmentBar = pathname.startsWith('/equipment/');
  const hasBorrowBar = pathname.startsWith('/borrow/');
  const launcherBottomCls =
    hasStudentNav && hasEquipmentBar
      ? 'bottom-[144px] lg:bottom-5'
      : hasEquipmentBar
        ? 'bottom-[84px] lg:bottom-5'
        : hasBorrowBar
          ? 'bottom-[84px] sm:bottom-5'
          : hasStudentNav
            ? 'bottom-[80px] lg:bottom-5'
            : 'bottom-4 sm:bottom-5';
  const dialogBottomCls =
    hasStudentNav && hasEquipmentBar
      ? 'bottom-[200px] lg:bottom-[78px]'
      : hasEquipmentBar
        ? 'bottom-[140px] lg:bottom-[78px]'
        : hasBorrowBar
          ? 'bottom-[140px] sm:bottom-[78px]'
          : hasStudentNav
            ? 'bottom-[136px] lg:bottom-[78px]'
            : 'bottom-[72px] sm:bottom-[78px]';
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState(() => [
    {
      id: 'welcome',
      from: 'ai',
      text: 'Hi! Need help finding gear, checking counter hours, or understanding borrowing rules? Ask me anything.',
      links: [{ to: '/browse', label: 'Browse catalogue' }],
    },
  ]);

  const inputRef = useRef(null);
  const listRef = useRef(null);
  const launcherRef = useRef(null);

  const suggestions = useMemo(() => {
    const base = ['Any cameras free?', 'Counter hours & locations', 'Borrowing rules & limits'];
    if (user?.role === 'staff') return ['Pending approval queue', ...base.slice(0, 2)];
    if (user?.role === 'student') return ['Check my loans', ...base.slice(0, 2)];
    return base;
  }, [user]);

  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        launcherRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open]);

  const sendMessage = (text) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const userMsg = { id: `u-${Date.now()}`, from: 'user', text: trimmed };
    const reply = buildReply(trimmed, { db, user });
    const aiMsg = { id: `a-${Date.now() + 1}`, from: 'ai', ...reply };
    setMessages((prev) => [...prev, userMsg, aiMsg]);
    setInput('');
  };

  const resetChat = () => {
    setMessages([
      {
        id: 'welcome',
        from: 'ai',
        text: 'Hi! Need help finding gear, checking counter hours, or understanding borrowing rules? Ask me anything.',
        links: [{ to: '/browse', label: 'Browse catalogue' }],
      },
    ]);
  };

  return (
    <div className="print:hidden">
      <AnimatePresence>
        {open && (
          <motion.section
            id={dialogId}
            role="dialog"
            aria-label="ChopeLah AI Assistant"
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              'fixed right-4 z-50 flex h-[min(510px,calc(100dvh-7.5rem))] w-[372px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[24px] bg-white shadow-[0_24px_60px_-15px_rgba(16,24,40,0.35)] ring-1 ring-line sm:right-5',
              dialogBottomCls,
            )}
          >
            <header className="flex items-center gap-3 bg-navy-900 px-4 py-3.5 text-white">
              <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10">
                <Mascot size={30} mood="happy" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-bold leading-tight">ChopeLah AI</p>
                <p className="truncate text-[11.5px] text-white/65">Catalogue search, hours &amp; loan help</p>
              </div>
              <button
                type="button"
                onClick={resetChat}
                aria-label="Reset conversation"
                className="grid size-8 place-items-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter-300"
              >
                <RotateCcw className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  launcherRef.current?.focus();
                }}
                aria-label="Close AI assistant"
                className="grid size-8 place-items-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter-300"
              >
                <X className="size-4" aria-hidden />
              </button>
            </header>

            <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {messages.map((m) => (
                <div key={m.id} className={cn('flex flex-col gap-1.5', m.from === 'user' ? 'items-end' : 'items-start')}>
                  <div
                    className={cn(
                      'max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed',
                      m.from === 'user' ? 'rounded-br-md bg-cobalt-500 text-white' : 'rounded-bl-md bg-mist text-ink',
                    )}
                  >
                    <p>{m.text}</p>
                    {m.items && m.items.length > 0 && (
                      <ul className="mt-2.5 space-y-1.5">
                        {m.items.map(({ eq, free, total }) => (
                          <li key={eq.id}>
                            <Link
                              to={`/equipment/${eq.id}`}
                              onClick={() => setOpen(false)}
                              className="flex items-center gap-2.5 rounded-xl bg-white p-2 ring-1 ring-line transition-shadow hover:shadow-sm"
                            >
                              <img
                                src={eq.photos?.[0] ?? artUrl(eq.art)}
                                alt=""
                                className="size-9 shrink-0 rounded-lg object-contain p-0.5"
                                style={{ background: categoryById[eq.category]?.tint ?? '#EEF1F7' }}
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-xs font-bold text-ink">{eq.name}</span>
                                <span className={cn('block text-[11px] font-semibold', free > 0 ? 'text-success' : 'text-danger')}>
                                  {free} of {total} free · up to {eq.maxLoanDays}d
                                </span>
                              </span>
                              <ArrowRight className="size-3.5 shrink-0 text-ink-4" aria-hidden />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                    {m.links && m.links.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.links.map((l) => (
                          <Link
                            key={l.to}
                            to={l.to}
                            onClick={() => setOpen(false)}
                            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-cobalt-600 ring-1 ring-line hover:bg-cobalt-50"
                          >
                            {l.label} <ArrowRight className="size-3" aria-hidden />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-line bg-porcelain/70 px-3 py-2.5">
              <div className="mb-2 flex flex-wrap gap-1.5">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => sendMessage(s)}
                    className="rounded-full bg-white px-2.5 py-1 text-[11.5px] font-semibold text-ink-2 ring-1 ring-line transition-colors hover:bg-cobalt-50 hover:text-cobalt-700"
                  >
                    {s}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage(input);
                }}
                className="flex items-center gap-2"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask about gear, dates, rules…"
                  aria-label="Message ChopeLah AI"
                  className="h-10 min-w-0 flex-1 rounded-xl bg-white px-3 text-[13.5px] text-ink ring-1 ring-line-strong placeholder:text-ink-4 focus:outline-none focus:ring-2 focus:ring-cobalt-500"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  disabled={!input.trim()}
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-cobalt-500 text-white transition-colors hover:bg-cobalt-600 disabled:pointer-events-none disabled:opacity-45"
                >
                  <Send className="size-4" aria-hidden />
                </button>
              </form>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <button
        ref={launcherRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={dialogId}
        className={cn(
          'fixed right-4 z-40 inline-flex h-11 items-center gap-2 rounded-full bg-navy-900 px-4 font-display text-sm font-semibold text-white shadow-[0_12px_28px_-8px_rgba(16,24,40,0.5)] ring-1 ring-white/15 transition-[background-color,transform] duration-150 hover:bg-navy-800 active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt-500 sm:right-5',
          launcherBottomCls,
        )}
      >
        {open ? (
          <>
            <X className="size-4 text-butter-300" aria-hidden />
            <span>Close</span>
          </>
        ) : (
          <>
            <Sparkles className="size-4 text-butter-300" aria-hidden />
            <span>Ask AI</span>
          </>
        )}
      </button>
    </div>
  );
}
