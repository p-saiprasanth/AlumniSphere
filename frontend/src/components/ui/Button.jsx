const variants = {
  primary: 'bg-sage-dark text-white hover:bg-primary-600 font-medium border border-sage-dark',
  secondary: 'bg-white text-charcoal hover:bg-surface-low font-medium border border-outline-variant',
  outline: 'bg-transparent border border-sage-dark text-sage-dark hover:bg-sage-light/40 font-medium',
  ghost: 'bg-transparent text-on-surface-variant hover:text-charcoal hover:bg-beige/60 font-medium border border-transparent',
  danger: 'bg-status-error hover:bg-status-error-ink text-white font-medium border border-status-error',
};

const sizes = {
  sm: 'px-3 py-1.5 text-xs rounded-lg',
  md: 'px-4 py-2 text-sm rounded-lg',
  lg: 'px-5 py-2.5 text-sm rounded-lg',
};

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading,
  disabled,
  className = '',
  onClick,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`${variants[variant] || variants.primary} ${sizes[size] || sizes.md} inline-flex items-center justify-center gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage-dark/40 disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      {...props}
    >
      {loading && (
        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      )}
      {children}
    </button>
  );
}
