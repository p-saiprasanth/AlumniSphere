export default function ProgressBar({ value = 0, max = 100, label, showValue = true, size = 'md' }) {
  const pct = Math.max(0, Math.min(Math.round((value / max) * 100), 100));
  const heights = { sm: 'h-1.5', md: 'h-2', lg: 'h-3' };

  return (
    <div className="w-full">
      {(label || showValue) && (
        <div className="flex justify-between mb-1.5">
          {label && <span className="text-sm font-medium text-charcoal">{label}</span>}
          {showValue && <span className="text-sm font-medium text-sage-dark">{pct}%</span>}
        </div>
      )}
      <div
        className={`w-full ${heights[size] || heights.md} bg-beige rounded-full overflow-hidden`}
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          style={{ width: `${pct}%` }}
          className={`${heights[size] || heights.md} rounded-full bg-sage-dark transition-all duration-300`}
        />
      </div>
    </div>
  );
}
