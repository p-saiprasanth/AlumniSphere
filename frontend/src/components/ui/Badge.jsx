const colorMap = {
  primary: 'bg-sage-light text-sage-ink border border-sage-light',
  sage: 'bg-sage-light text-sage-ink border border-sage-light',
  purple: 'bg-beige text-charcoal border border-outline-variant',
  pink: 'bg-terracotta-light text-terracotta-ink border border-terracotta-light',
  terracotta: 'bg-terracotta-light text-terracotta-ink border border-terracotta-light',
  green: 'bg-status-success-bg text-status-success border border-status-success-bg',
  amber: 'bg-status-warning-bg text-status-warning border border-status-warning-bg',
  red: 'bg-status-error-bg text-status-error-ink border border-status-error-bg',
  gray: 'bg-surface-low text-on-surface-variant border border-outline-variant',
  neutral: 'bg-surface-low text-on-surface-variant border border-outline-variant',
};

export default function Badge({ children, color = 'primary', size = 'sm', className = '', ...props }) {
  const sizeClass = size === 'sm' ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-xs';
  return (
    <span
      className={`inline-flex items-center font-medium rounded-md ${sizeClass} ${
        colorMap[color] || colorMap.primary
      } ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}
