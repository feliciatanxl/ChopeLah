import { RefreshCw, TriangleExclamationPoint } from 'lucide-react';
import { Button } from './Button';

export function ApiErrorBanner({ message, onRetry, className = '' }) {
  if (!message) return null;
  return (
    <div role="alert" className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger ring-1 ring-danger/20 ${className}`}>
      <span className="flex items-center gap-2 font-medium">
        <TriangleExclamationPoint className="size-4 shrink-0" aria-hidden />
        {message}
      </span>
      {onRetry && (
        <Button size="sm" variant="secondary" leftIcon={RefreshCw} onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function ApiLoadingBlock({ label = 'Loading…' }) {
  return (
    <div aria-busy="true" aria-label={label} className="space-y-4 py-6">
      <div className="skeleton h-8 w-56 rounded-xl" />
      <div className="skeleton h-32 w-full rounded-[22px]" />
      <div className="skeleton h-48 w-full rounded-[22px]" />
    </div>
  );
}
