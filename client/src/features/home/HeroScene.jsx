import { useEffect, useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform, useReducedMotion } from 'motion/react';
import { Mascot } from '@/components/brand/Mascot';
import { artUrl } from '@/components/equipment/EquipmentImage';
import { addDays, formatShortDate, nextWeekday, todayISO } from '@/lib/dates';

function useLayer(sx, sy, depth) {
  return { x: useTransform(sx, (v) => v * depth), y: useTransform(sy, (v) => v * depth) };
}

/**
 * Signature composition: Chope, the tissue-packet mascot, sits on a camera to
 * reserve it on a hawker-centre marble table — exactly how Singaporeans chope
 * a seat. Pure DOM + SVG, so it renders instantly and needs no WebGL. Pointer
 * parallax is subtle, spring-damped and disabled for reduced motion / touch.
 */
export function HeroScene() {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 120, damping: 20, mass: 0.6 });
  const sy = useSpring(my, { stiffness: 120, damping: 20, mass: 0.6 });
  const back = useLayer(sx, sy, 6);
  const mid = useLayer(sx, sy, 11);
  const front = useLayer(sx, sy, 18);
  const sun = useLayer(sx, sy, -8);

  useEffect(() => {
    if (reduce) return undefined;
    const el = ref.current;
    if (!el || !window.matchMedia('(pointer: fine)').matches) return undefined;
    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      mx.set(((e.clientX - r.left) / r.width - 0.5) * 2);
      my.set(((e.clientY - r.top) / r.height - 0.5) * 2);
    };
    const onLeave = () => {
      mx.set(0);
      my.set(0);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [reduce, mx, my]);

  const start = nextWeekday(addDays(todayISO(), 2));
  const end = addDays(start, 2);

  const img = (src, style, alt = '') => <img src={artUrl(src)} alt={alt} draggable={false} className="absolute select-none" style={style} />;

  return (
    <div ref={ref} className="relative mx-auto aspect-[1/1.04] w-full max-w-[600px]" role="img" aria-label="Chope, the ChopeLah tissue-packet mascot, sitting on a mirrorless camera to reserve it, on a hawker-centre table with a laptop, VR headset and headphones.">
      {/* Stage */}
      <div className="absolute inset-[0_0_6%_0] overflow-hidden rounded-[36px] bg-cobalt-500">
        <div className="absolute inset-0 bg-[radial-gradient(70%_55%_at_45%_38%,#5873ff_0%,rgba(49,85,245,0)_70%)]" />
        <svg className="absolute inset-x-0 bottom-0 h-[46%] w-full opacity-[0.16]" preserveAspectRatio="none" aria-hidden>
          <defs>
            <pattern id="hero-tiles" width="26" height="26" patternUnits="userSpaceOnUse">
              <rect x="1" y="1" width="24" height="24" rx="3" fill="none" stroke="#fff" strokeWidth="1" />
            </pattern>
            <linearGradient id="hero-fade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset="1" stopColor="#fff" stopOpacity="1" />
            </linearGradient>
            <mask id="hero-mask">
              <rect width="100%" height="100%" fill="url(#hero-fade)" />
            </mask>
          </defs>
          <rect width="100%" height="100%" fill="url(#hero-tiles)" mask="url(#hero-mask)" />
        </svg>
        <motion.div style={sun} className="absolute right-[7%] top-[7%] aspect-square w-[30%] rounded-full bg-butter-300" />
        <motion.div style={sun} className="absolute right-[13%] top-[13%] aspect-square w-[18%] rounded-full bg-butter-200/60" />
      </div>

      {/* Hawker-centre marble table */}
      <motion.svg style={back} viewBox="0 0 100 104" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        <defs>
          <radialGradient id="marble" cx="0.4" cy="0.3" r="0.8">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.7" stopColor="#f2f4f8" />
            <stop offset="1" stopColor="#dfe4ec" />
          </radialGradient>
          <linearGradient id="pedestal" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#1d2939" />
            <stop offset="0.45" stopColor="#344054" />
            <stop offset="1" stopColor="#101828" />
          </linearGradient>
          <filter id="tshadow" x="-20%" y="-50%" width="140%" height="200%">
            <feGaussianBlur stdDeviation="1.4" />
          </filter>
        </defs>
        <rect x="46" y="78" width="8" height="20" fill="url(#pedestal)" />
        <ellipse cx="50" cy="98.2" rx="17" ry="2.6" fill="#0a1020" opacity="0.35" filter="url(#tshadow)" />
        <ellipse cx="50" cy="97.6" rx="14" ry="2.2" fill="#1d2939" />
        <ellipse cx="50" cy="80" rx="44" ry="9.2" fill="#0a1020" opacity="0.28" filter="url(#tshadow)" />
        <ellipse cx="50" cy="71.6" rx="44" ry="9.4" fill="#c9d0db" />
        <ellipse cx="50" cy="70" rx="44" ry="9.2" fill="url(#marble)" />
        <path d="M14 69c8-3 14 1 22-1s12-4 20-2M58 74c7-1 11 2 18 0s8-3 12-2M24 73c5 1 9-1 13 0" stroke="#c3cad6" strokeWidth="0.35" fill="none" opacity="0.9" />
        <path d="M66 65c4 1 8-1 12 0" stroke="#c3cad6" strokeWidth="0.3" fill="none" />
      </motion.svg>

      {/* Products on the table */}
      <motion.div style={back} className="absolute inset-0">
        {img('laptop-macbook-air', { left: '7%', top: '38.5%', width: '48%' })}
        {img('headphones-sony-xm5', { left: '59%', top: '45%', width: '35%' })}
      </motion.div>
      <motion.div style={mid} className="absolute inset-0">
        {img('camera-sony-a6400', { left: '25%', top: '41.5%', width: '52%' })}
        {/* Chope sitting on the camera */}
        <div className="absolute" style={{ left: '35.5%', top: '31.2%', width: '29%' }}>
          <motion.div
            initial={reduce ? false : { y: -40, opacity: 0, rotate: -8 }}
            animate={{ y: 0, opacity: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.35 }}
          >
            <Mascot size="100%" mood="happy" pose="sit" className="h-auto w-full drop-shadow-[0_10px_14px_rgba(10,16,32,0.25)]" />
          </motion.div>
        </div>
      </motion.div>
      <motion.div style={front} className="absolute inset-0">
        {img('vr-meta-quest-3', { left: '6%', top: '57%', width: '32%' })}
        {/* Reservation tag hanging off the camera strap lug */}
        <motion.div
          initial={reduce ? false : { rotate: 18 }}
          animate={{ rotate: [18, -6, 4, 0] }}
          transition={{ duration: 1.6, delay: 0.9, ease: 'easeOut' }}
          style={{ left: '66.5%', top: '58%', transformOrigin: '50% 0%' }}
          className="absolute w-[24%]"
        >
          <div className="mx-auto h-[26px] w-px bg-navy-900/70" />
          <div className="relative rounded-[10px] bg-butter-300 px-3 pb-2.5 pt-3 shadow-[0_10px_20px_-8px_rgba(10,16,32,0.45)]">
            <span className="absolute left-1/2 top-1.5 size-2 -translate-x-1/2 rounded-full bg-cobalt-500 ring-2 ring-butter-100" />
            <p className="mt-1 text-center font-display text-[clamp(9px,1.6vw,12px)] font-extrabold uppercase tracking-[0.14em] text-navy-900">Choped!</p>
            <p className="text-center font-mono text-[clamp(8px,1.4vw,11px)] font-semibold text-navy-800">CAM-002</p>
          </div>
        </motion.div>
      </motion.div>

      {/* Context card: what a chope looks like */}
      <motion.div
        style={front}
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6, duration: 0.5 }}
        className="absolute left-[5%] top-[6%] w-[56%] max-w-[290px] rounded-2xl bg-white/95 p-3 shadow-lg ring-1 ring-black/5 backdrop-blur sm:p-3.5"
      >
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-success-soft">
            <svg viewBox="0 0 20 20" className="size-4 text-success" aria-hidden>
              <path d="M5 10.5l3.2 3L15 6.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12px] font-bold text-ink sm:text-[13px]">Sony Alpha A6400</p>
            <p className="truncate text-[11px] text-ink-3 sm:text-[12px]">
              {formatShortDate(start)} – {formatShortDate(end)} · Ready to collect
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
