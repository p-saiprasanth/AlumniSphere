import { useId } from 'react';

export default function Input({ id, name, label, error, icon: Icon, className = '', ...props }) {
  const generatedId = useId();
  const inputId = id || name || generatedId;
  const errorId = error ? `${inputId}-error` : undefined;

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-charcoal">
          {label}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" aria-hidden="true">
            <Icon size={17} />
          </div>
        )}
        <input
          id={inputId}
          name={name || inputId}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={errorId}
          className={`input-field ${Icon ? 'pl-10' : ''} ${
            error ? 'border-status-error focus:border-status-error focus:ring-status-error/20' : ''
          }`}
          {...props}
        />
      </div>
      {error && (
        <p id={errorId} className="text-xs text-status-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
