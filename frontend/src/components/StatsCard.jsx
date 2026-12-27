export default function StatsCard({ icon: Icon, label, value, subtitle, trend }) {
  return (
    <div className="bg-white border border-outline-variant rounded-xl p-5 transition-colors duration-150 hover:border-sage">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-on-surface-variant">{label}</p>
          <p className="text-3xl font-display font-semibold text-charcoal mt-1.5 leading-none">{value}</p>
          {subtitle && <p className="text-xs text-on-surface-variant mt-2">{subtitle}</p>}
          {trend && <p className="text-xs text-sage-dark mt-2">{trend}</p>}
        </div>
        {Icon && (
          <div className="w-9 h-9 rounded-lg bg-beige flex items-center justify-center shrink-0">
            <Icon size={18} className="text-sage-dark" aria-hidden="true" />
          </div>
        )}
      </div>
    </div>
  );
}
