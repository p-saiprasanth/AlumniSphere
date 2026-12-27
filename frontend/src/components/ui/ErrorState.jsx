import { AlertCircle, RefreshCw } from 'lucide-react';
import Button from './Button';

export default function ErrorState({
  title = 'Unable to load content',
  message = 'Something went wrong while fetching data. Please try again.',
  onRetry,
  retryLabel = 'Try again',
  className = '',
}) {
  return (
    <div
      className={`bg-status-error-bg/60 border border-status-error/30 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${className}`}
      role="alert"
    >
      <div className="flex items-start gap-3">
        <AlertCircle size={20} className="text-status-error shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-status-error-ink">{title}</p>
          <p className="text-sm text-status-error-ink/85 mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="shrink-0">
          <RefreshCw size={14} aria-hidden="true" /> {retryLabel}
        </Button>
      )}
    </div>
  );
}
