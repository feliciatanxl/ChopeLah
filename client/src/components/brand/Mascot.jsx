import { useId } from 'react';
import { cn } from '@/lib/utils';

/**
 * "Chope" — ChopeLah's tissue-packet mascot. Soft 3D shading is done with
 * layered gradients so it stays crisp at any size and weighs ~3 KB.
 *
 * mood: happy | wink | wow | worried | calm
 * pose: idle | wave | cheer | hold | sit
 * prop: none | ticket | magnifier | clock
 */
export function Mascot({ size = 160, mood = 'happy', pose = 'idle', prop = 'none', className, title, blink = true, viewBox = '0 0 200 200' }) {
  const raw = useId().replace(/:/g, '');
  const id = (s) => `${raw}-${s}`;
  const armUpL = pose === 'cheer';
  const armUpR = pose === 'wave' || pose === 'cheer';
  const holding = pose === 'hold' || prop !== 'none';
  const sitting = pose === 'sit';

  const eyes = {
    happy: (
      <>
        <Eye cx={80} raw={raw} blink={blink} />
        <Eye cx={120} raw={raw} blink={blink} />
      </>
    ),
    wink: (
      <>
        <Eye cx={80} raw={raw} blink={false} />
        <path d="M112 112q8-7 16 0" stroke="#101828" strokeWidth="5" strokeLinecap="round" fill="none" />
      </>
    ),
    wow: (
      <>
        <Eye cx={80} raw={raw} r={9.5} blink={false} />
        <Eye cx={120} raw={raw} r={9.5} blink={false} />
      </>
    ),
    worried: (
      <>
        <path d="M70 97l14 4" stroke="#101828" strokeWidth="4" strokeLinecap="round" />
        <path d="M130 97l-14 4" stroke="#101828" strokeWidth="4" strokeLinecap="round" />
        <Eye cx={80} raw={raw} blink={blink} />
        <Eye cx={120} raw={raw} blink={blink} />
      </>
    ),
    calm: (
      <>
        <path d="M72 112q8 7 16 0" stroke="#101828" strokeWidth="5" strokeLinecap="round" fill="none" />
        <path d="M112 112q8 7 16 0" stroke="#101828" strokeWidth="5" strokeLinecap="round" fill="none" />
      </>
    ),
  }[mood];

  const mouth = {
    happy: <path d="M91 126q9 9 18 0" stroke="#101828" strokeWidth="4.5" strokeLinecap="round" fill="#E2425A" fillOpacity="0" />,
    wink: <path d="M89 125q11 12 22 0z" fill="#101828" />,
    wow: <ellipse cx="100" cy="130" rx="6.5" ry="7.5" fill="#101828" />,
    worried: <path d="M91 131q9-6 18 0" stroke="#101828" strokeWidth="4.5" strokeLinecap="round" fill="none" />,
    calm: <path d="M93 127q7 5 14 0" stroke="#101828" strokeWidth="4.5" strokeLinecap="round" fill="none" />,
  }[mood];

  return (
    <svg
      width={size}
      height={size}
      viewBox={viewBox}
      className={cn('overflow-visible', className)}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        <linearGradient id={id('body')} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor="#6E89FF" />
          <stop offset="0.45" stopColor="#3155F5" />
          <stop offset="1" stopColor="#1F3BC4" />
        </linearGradient>
        <radialGradient id={id('hl')} cx="0.3" cy="0.2" r="0.6">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('tissue')} x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DCE3F3" />
        </linearGradient>
        <linearGradient id={id('band')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFEF9F" />
          <stop offset="1" stopColor="#FDD544" />
        </linearGradient>
        <linearGradient id={id('limb')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#24324F" />
          <stop offset="1" stopColor="#101828" />
        </linearGradient>
        <style>{`
          @keyframes ${raw}blink { 0%, 92%, 100% { transform: scaleY(1); } 95% { transform: scaleY(0.1); } }
          .${raw}-eye { transform-box: fill-box; transform-origin: center; animation: ${raw}blink 5.2s infinite; }
        `}</style>
      </defs>

      {/* legs */}
      {sitting ? (
        <>
          <path d="M74 168q-2 14 -16 18" stroke={`url(#${id('limb')})`} strokeWidth="11" strokeLinecap="round" fill="none" />
          <path d="M126 168q2 14 16 18" stroke={`url(#${id('limb')})`} strokeWidth="11" strokeLinecap="round" fill="none" />
          <ellipse cx="54" cy="187" rx="11" ry="7" fill="#fff" stroke="#101828" strokeWidth="3" />
          <ellipse cx="146" cy="187" rx="11" ry="7" fill="#fff" stroke="#101828" strokeWidth="3" />
        </>
      ) : (
        <>
          <rect x="72" y="160" width="12" height="26" rx="6" fill={`url(#${id('limb')})`} />
          <rect x="116" y="160" width="12" height="26" rx="6" fill={`url(#${id('limb')})`} />
          <ellipse cx="76" cy="188" rx="13" ry="7.5" fill="#fff" stroke="#101828" strokeWidth="3" />
          <ellipse cx="124" cy="188" rx="13" ry="7.5" fill="#fff" stroke="#101828" strokeWidth="3" />
        </>
      )}

      {/* arms (behind body when down) */}
      {!armUpL && !holding && <path d="M42 112q-14 14 -10 30" stroke={`url(#${id('limb')})`} strokeWidth="11" strokeLinecap="round" fill="none" />}
      {armUpL && <path d="M42 104q-20 -10 -18 -34" stroke={`url(#${id('limb')})`} strokeWidth="11" strokeLinecap="round" fill="none" />}
      {!armUpR && !holding && <path d="M158 112q14 14 10 30" stroke={`url(#${id('limb')})`} strokeWidth="11" strokeLinecap="round" fill="none" />}
      {armUpR && <path d="M158 104q20 -10 18 -34" stroke={`url(#${id('limb')})`} strokeWidth="11" strokeLinecap="round" fill="none" />}
      {armUpL && <circle cx="24" cy="68" r="8" fill="#fff" stroke="#101828" strokeWidth="3" />}
      {armUpR && <circle cx="176" cy="68" r="8" fill="#fff" stroke="#101828" strokeWidth="3" />}

      {/* tissue puff */}
      <path
        d="M70 66c-6-14 6-26 18-20 4-14 26-14 30 0 12-6 24 6 18 20 -22 8 -44 8 -66 0z"
        fill={`url(#${id('tissue')})`}
        stroke="#C8D2EA"
        strokeWidth="1.5"
      />
      <path d="M92 50q6 8 2 18M110 48q-2 10 4 18" stroke="#C8D2EA" strokeWidth="2" fill="none" strokeLinecap="round" />

      {/* packet body */}
      <path
        d="M34 92c0-18 10-28 30-29 24-1 48-1 72 0 20 1 30 11 30 29v46c0 18-10 28-30 29-24 1-48 1-72 0-20-1-30-11-30-29z"
        fill={`url(#${id('body')})`}
      />
      <path
        d="M34 92c0-18 10-28 30-29 24-1 48-1 72 0 20 1 30 11 30 29v46c0 18-10 28-30 29-24 1-48 1-72 0-20-1-30-11-30-29z"
        fill={`url(#${id('hl')})`}
      />
      {/* opening slit */}
      <rect x="72" y="66" width="56" height="10" rx="5" fill="#1C35AD" />
      <rect x="76" y="66" width="48" height="5" rx="2.5" fill="#fff" opacity="0.85" />
      {/* yellow packaging band */}
      <path d="M34 144h132v-2c0 16-10 24-30 25-24 1-48 1-72 0-20-1-30-9-30-25z" fill={`url(#${id('band')})`} />
      <path d="M86 152l6 6 12-11" stroke="#1C35AD" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {/* sheen */}
      <path d="M46 84c4-10 12-12 22-12" stroke="#fff" strokeOpacity="0.6" strokeWidth="5" strokeLinecap="round" fill="none" />

      {/* face */}
      <ellipse cx="66" cy="122" rx="9" ry="6" fill="#FF8FA8" opacity="0.55" />
      <ellipse cx="134" cy="122" rx="9" ry="6" fill="#FF8FA8" opacity="0.55" />
      {eyes}
      {mouth}

      {/* arms in front when holding */}
      {holding && (
        <>
          <path d="M42 112q-6 22 22 26" stroke={`url(#${id('limb')})`} strokeWidth="11" strokeLinecap="round" fill="none" />
          <path d="M158 112q6 22 -22 26" stroke={`url(#${id('limb')})`} strokeWidth="11" strokeLinecap="round" fill="none" />
        </>
      )}
      {prop === 'ticket' && (
        <g transform="rotate(-8 100 146)">
          <rect x="66" y="132" width="68" height="32" rx="6" fill="#fff" stroke="#101828" strokeWidth="3" />
          <circle cx="66" cy="148" r="5" fill="#3155F5" />
          <circle cx="134" cy="148" r="5" fill="#3155F5" />
          <path d="M78 142h30M78 152h20" stroke="#3155F5" strokeWidth="3.5" strokeLinecap="round" />
          <rect x="112" y="140" width="12" height="14" rx="2" fill="#FFE477" stroke="#101828" strokeWidth="2" />
        </g>
      )}
      {prop === 'magnifier' && (
        <g>
          <circle cx="150" cy="128" r="18" fill="#E8F0FF" fillOpacity="0.6" stroke="#101828" strokeWidth="5" />
          <path d="M163 141l14 14" stroke="#101828" strokeWidth="7" strokeLinecap="round" />
          <path d="M142 120q4-5 10-4" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" />
        </g>
      )}
      {prop === 'clock' && (
        <g>
          <circle cx="100" cy="146" r="20" fill="#fff" stroke="#101828" strokeWidth="4" />
          <path d="M100 134v13l8 5" stroke="#C62828" strokeWidth="4" strokeLinecap="round" fill="none" />
        </g>
      )}
      {holding && (
        <>
          <circle cx="64" cy="138" r="7" fill="#fff" stroke="#101828" strokeWidth="3" />
          <circle cx="136" cy="138" r="7" fill="#fff" stroke="#101828" strokeWidth="3" />
        </>
      )}
    </svg>
  );
}

function Eye({ cx, r = 8, blink: b, raw }) {
  return (
    <g className={b ? `${raw}-eye` : undefined}>
      <ellipse cx={cx} cy={110} rx={r * 0.85} ry={r} fill="#101828" />
      <circle cx={cx + r * 0.3} cy={110 - r * 0.4} r={r * 0.32} fill="#fff" />
    </g>
  );
}
