import { AnimatePresence, motion } from "motion/react";

interface RollingNumberProps {
  value: number | string;
  className?: string;
}

/**
 * Principle #1: Rolling Numbers — smoothly rolls numeric/count updates
 * vertically (<= 220ms) with tabular-nums instead of hard-swapping text.
 */
export function RollingNumber({ value, className = "" }: RollingNumberProps) {
  const display = String(value);
  return (
    <span
      className={`relative inline-flex overflow-hidden align-baseline tabular-nums ${className}`}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={display}
          initial={{ y: "65%", opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={{ y: "-65%", opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block tabular-nums"
        >
          {display}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
