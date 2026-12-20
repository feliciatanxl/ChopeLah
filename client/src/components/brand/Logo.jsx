import { cn } from '@/lib/utils';

/**
 * ChopeLah mark: a tissue packet (the hawker-centre "chope") with a reservation
 * tick, inside a cobalt tile. Works from 16px favicon up.
 */
export function LogoMark({ size = 36, className, tone = 'brand' }) {
  const tile = tone === 'light' ? '#FFFFFF' : tone === 'yellow' ? '#FFE477' : '#3155F5';
  const packet = tone === 'light' ? '#3155F5' : '#FFFFFF';
  const slit = tone === 'light' ? '#1C35AD' : '#C2CFFF';
  const tick = tone === 'yellow' ? '#3155F5' : '#FFE477';
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true" focusable="false">
      <rect width="40" height="40" rx="11" fill={tile} />
      {/* tissue puff */}
      <path d="M15.2 13.4c-.3-2.9 2-4.6 4.1-3.6 1.1-1.9 4.4-1.6 5 .7 2-.3 3.2 1.6 2.4 3.3-3.8.9-7.6.8-11.5-.4Z" fill={packet} opacity={tone === 'light' ? 1 : 0.92} />
      {/* packet */}
      <rect x="8" y="13" width="24" height="17" rx="6" fill={packet} />
      <rect x="14" y="14.6" width="12" height="2.6" rx="1.3" fill={slit} />
      {/* tick */}
      <path d="M14.6 22.6l3.4 3.3 7.4-7" fill="none" stroke={tick} strokeWidth="3.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ className, tone = 'dark', size = 34, wordmark = true }) {
  const text = tone === 'light' ? 'text-white' : 'text-navy-900';
  const lah = tone === 'light' ? 'text-butter-300' : 'text-cobalt-500';
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark size={size} tone={tone === 'light' ? 'yellow' : 'brand'} />
      {wordmark && (
        <span className={cn('font-display text-[21px] font-extrabold leading-none tracking-[-0.035em] max-[359px]:sr-only', text)}>
          Chope<span className={lah}>Lah</span>
        </span>
      )}
    </span>
  );
}
