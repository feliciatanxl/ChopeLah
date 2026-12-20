import { motion, useReducedMotion } from 'motion/react';

const PIECES = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2;
  const dist = 120 + (i % 3) * 40;
  return {
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist * 0.7 - 30,
    r: (i * 47) % 360,
    c: ['#3155F5', '#FFE477', '#101828', '#97AAFF'][i % 4],
    s: i % 2 ? 'rounded-full' : 'rounded-[3px]',
    w: 8 + (i % 3) * 3,
  };
});

/** A brief, one-shot celebration. Static for reduced motion. */
export function SuccessBurst() {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <div className="pointer-events-none absolute left-1/2 top-24 z-0" aria-hidden>
      {PIECES.map((p, i) => (
        <motion.span
          key={i}
          className={`absolute ${p.s}`}
          style={{ width: p.w, height: p.w * (i % 2 ? 1 : 0.5), background: p.c }}
          initial={{ x: 0, y: 0, opacity: 0, rotate: 0, scale: 0.4 }}
          animate={{ x: p.x, y: [0, p.y, p.y + 60], opacity: [0, 1, 0], rotate: p.r, scale: 1 }}
          transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1], delay: 0.25 + (i % 5) * 0.03 }}
        />
      ))}
    </div>
  );
}
