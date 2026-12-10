import { motion } from "motion/react";

interface TrackSkeletonProps {
  count?: number;
  label?: string;
  statusLabel?: string;
}

/**
 * Principles #10 (Labor Illusion) & #13 (Skeleton Screens):
 * Shows shimmering obsidian-glass track placeholders with contextual progress.
 */
export function TrackSkeleton({
  count = 4,
  label,
  statusLabel,
}: TrackSkeletonProps) {
  const displayLabel = statusLabel ?? label;

  return (
    <div className="space-y-2.5" role="status" aria-live="polite">
      {displayLabel && (
        <p className="text-[11px] font-medium text-emerald-300/90 px-1 flex items-center gap-2">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>{displayLabel}</span>
        </p>
      )}
      <div className="rounded-2xl bg-white/[0.03] border border-white/10 divide-y divide-white/[0.06] overflow-hidden">
        {Array.from({ length: count }).map((_, idx) => (
          <motion.div
            key={idx}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: Math.min(idx * 0.025, 0.16) }}
            className="flex items-center gap-3 px-3.5 py-2.5"
          >
            <div className="h-10 w-10 rounded-lg skeleton-shimmer shrink-0" />
            <div className="flex-1 space-y-1.5 min-w-0">
              <div className="h-3 w-2/5 rounded-full skeleton-shimmer" />
              <div className="h-2.5 w-1/4 rounded-full skeleton-shimmer" />
            </div>
            <div className="h-5 w-12 rounded-full skeleton-shimmer shrink-0" />
          </motion.div>
        ))}
      </div>
    </div>
  );
}
