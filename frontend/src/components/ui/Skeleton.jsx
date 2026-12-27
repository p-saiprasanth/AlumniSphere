export function SkeletonLine({ width = 'w-full', height = 'h-4' }) {
  return <div className={`skeleton ${width} ${height}`} aria-hidden="true" />;
}

export function SkeletonCircle({ size = 'w-11 h-11' }) {
  return <div className={`skeleton ${size} rounded-full shrink-0`} aria-hidden="true" />;
}

export function SkeletonCard() {
  return (
    <div className="bg-white border border-outline-variant rounded-xl p-5 space-y-4">
      <div className="flex items-center gap-3">
        <SkeletonCircle />
        <div className="space-y-2 flex-1">
          <SkeletonLine width="w-1/2" />
          <SkeletonLine width="w-3/4" height="h-3" />
        </div>
      </div>
      <div className="space-y-2">
        <SkeletonLine />
        <SkeletonLine width="w-5/6" />
      </div>
      <div className="flex gap-2">
        <SkeletonLine width="w-16" height="h-6" />
        <SkeletonLine width="w-20" height="h-6" />
      </div>
    </div>
  );
}
