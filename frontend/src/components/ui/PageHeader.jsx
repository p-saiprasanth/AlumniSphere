export default function PageHeader({ title, subtitle, action, className = '' }) {
  return (
    <div className={`flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 ${className}`}>
      <div className="min-w-0">
        <h1 className="text-2xl sm:text-[28px] font-display font-semibold text-charcoal leading-tight tracking-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-on-surface-variant mt-1 leading-relaxed">{subtitle}</p>
        )}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0 flex-wrap">{action}</div>}
    </div>
  );
}
