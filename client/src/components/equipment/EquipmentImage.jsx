import { cn } from '@/lib/utils';

export const artUrl = (art) => `/images/equipment/${art}.svg`;

export function imageFor(eq, index = 0) {
  if (eq?.photos?.length) return eq.photos[Math.min(index, eq.photos.length - 1)];
  return artUrl(eq?.art ?? 'camera-sony-a6400');
}

/** Studio-lit product image with consistent framing. */
export function EquipmentImage({ equipment, className, imgClassName, tint, rounded = 'rounded-[18px]', loading = 'lazy', sizes, alt, children }) {
  const src = imageFor(equipment);
  return (
    <div className={cn('relative overflow-hidden', rounded, className)} style={tint === 'transparent' ? undefined : { background: `radial-gradient(110% 85% at 50% 12%, #ffffff 0%, rgb(255 255 255 / 0) 60%), ${tint ?? '#EEF1F7'}` }}>
      <img
        src={src}
        alt={alt ?? equipment?.name ?? ''}
        loading={loading}
        decoding="async"
        sizes={sizes}
        draggable={false}
        className={cn('h-full w-full object-contain', imgClassName)}
      />
      {children}
    </div>
  );
}
