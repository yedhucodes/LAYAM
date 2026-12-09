import { AnimatePresence, motion } from "motion/react";

interface RollingNumberProps {
  value: number | string;
  className?: string;
}

/**
 * Principle #1: Rolling Numbers — smoothly rolls numeric/count updates
 * vertically (< 260ms) instead of hard-swapping text.
 */
export function RollingNumber({ value, className = "" }: RollingNumberProps) {
  const display = String(value);
  return (
    <span className={`relative inline-flex overflow-hidden align-baseline ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={display}
          initial={{ y: "65%", opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={{ y: "-65%", opacity: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block"
        >
          {display}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
