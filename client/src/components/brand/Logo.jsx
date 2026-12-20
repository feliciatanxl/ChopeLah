import { cn } from '@/lib/utils';
import { Mascot } from './Mascot';

/**
 * ChopeLah logo mark: uses the waving Chope mascot icon cropped tightly so it
 * stays crisp from navbar / sidebar icons up to display placements.
 */
export function LogoMark({ size = 36, className }) {
  return (
    <Mascot
      size={size}
      mood="happy"
      pose="wave"
      blink={false}
      viewBox="14 28 178 174"
      className={cn('shrink-0', className)}
    />
  );
}

export function Logo({ className, tone = 'dark', size = 34, wordmark = true }) {
  const text = tone === 'light' ? 'text-white' : 'text-navy-900';
  const lah = tone === 'light' ? 'text-butter-300' : 'text-cobalt-500';
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark size={size} />
      {wordmark && (
        <span className={cn('font-display text-[21px] font-extrabold leading-none tracking-[-0.035em] max-[359px]:sr-only', text)}>
          Chope<span className={lah}>Lah</span>
        </span>
      )}
    </span>
  );
}
