import { useRouteError, Link } from 'react-router';
import { Mascot } from '@/components/brand/Mascot';
import { buttonClasses } from '@/components/ui/Button';

export function PageFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-label="Loading page">
      <div className="flex items-center gap-2">
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-2 animate-pulse rounded-full bg-cobalt-400" style={{ animationDelay: `${i * 150}ms` }} />
        ))}
      </div>
    </div>
  );
}

export function RouteError() {
  const error = useRouteError();
  if (import.meta.env.DEV) console.error(error);
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-porcelain px-6 text-center">
      <Mascot size={140} mood="worried" />
      <h1 className="mt-6 text-2xl font-extrabold">Alamak, something broke.</h1>
      <p className="mt-2 max-w-md text-ink-3">The page hit an unexpected error. Your demo data is safe — try going back home.</p>
      <div className="mt-6 flex gap-3">
        <Link to="/" className={buttonClasses()}>
          Back to home
        </Link>
        <button type="button" onClick={() => window.location.reload()} className={buttonClasses({ variant: 'secondary' })}>
          Reload
        </button>
      </div>
    </div>
  );
}
