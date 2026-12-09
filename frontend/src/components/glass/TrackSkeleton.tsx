import { motion } from "motion/react";

interface TrackSkeletonProps {
  count?: number;
  label?: string;
}

/**
 * Principles #10 (Labor Illusion) & #13 (Skeleton Screens):
 * Shows shimmering obsidian-glass track placeholders with contextual progress.
 */
export function TrackSkeleton({ count = 4, label }: TrackSkeletonProps) {
  return (
    <div className="space-y-2.5">
      {label && (
        <p className="text-[11px] font-medium text-emerald-300/90 animate-pulse px-1">
          {label}
        </p>
      )}
      <div className="rounded-2xl bg-white/[0.03] border border-white/10 divide-y divide-white/[0.06] overflow-hidden">
        {Array.from({ length: count }).map((_, idx) => (
          <motion.div
            key={idx}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: idx * 0.04 }}
            className="flex items-center gap-3 px-3.5 py-2.5"
          >
            <div className="h-10 w-10 rounded-lg bg-white/[0.08] animate-pulse shrink-0" />
            <div className="flex-1 space-y-1.5 min-w-0">
              <div className="h-3 w-2/5 rounded-full bg-white/[0.1] animate-pulse" />
              <div className="h-2.5 w-1/4 rounded-full bg-white/[0.06] animate-pulse" />
            </div>
            <div className="h-5 w-12 rounded-full bg-white/[0.06] animate-pulse shrink-0" />
          </motion.div>
        ))}
      </div>
    </div>
  );
}
