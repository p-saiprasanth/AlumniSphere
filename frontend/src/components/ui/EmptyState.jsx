export default function EmptyState({ icon: Icon, title, description, action, className = '' }) {
  return (
    <div className={`bg-white border border-outline-variant rounded-xl px-6 py-14 text-center ${className}`}>
      {Icon && (
        <div className="w-12 h-12 rounded-full bg-beige flex items-center justify-center mx-auto mb-4">
          <Icon size={22} className="text-on-surface-variant" aria-hidden="true" />
        </div>
      )}
      {title && <h3 className="text-base font-display font-semibold text-charcoal">{title}</h3>}
      {description && (
        <p className="text-sm text-on-surface-variant mt-1.5 max-w-md mx-auto leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-5 flex items-center justify-center gap-3 flex-wrap">{action}</div>}
    </div>
  );
}
