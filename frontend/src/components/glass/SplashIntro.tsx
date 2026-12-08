import { motion } from "motion/react";
import { useEffect } from "react";
import { LiquidLogo3D } from "./LiquidLogo3D";

interface SplashIntroProps {
  onDone: () => void;
}

export function SplashIntro({ onDone }: SplashIntroProps) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 2400);
    return () => window.clearTimeout(timer);
  }, [onDone]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.03, filter: "blur(10px)" }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      onClick={onDone}
      role="status"
      aria-label="Loading LAYAM"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#06070a]/95 backdrop-blur-2xl cursor-pointer select-none px-6"
    >
      {/* Expanding Iridescent Ambient Halo */}
      <motion.div
        aria-hidden="true"
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: [0.6, 1.15, 1.0], opacity: [0, 0.65, 0.45] }}
        transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute h-72 w-72 rounded-full bg-gradient-to-tr from-cyan-400/35 via-purple-500/30 to-rose-400/30 blur-3xl"
      />

      {/* Centered 3D Glass Logo Entry */}
      <motion.div
        initial={{ scale: 0.6, rotateY: -30, opacity: 0, filter: "blur(12px)" }}
        animate={{ scale: 1, rotateY: 0, opacity: 1, filter: "blur(0px)" }}
        transition={{ type: "spring", stiffness: 220, damping: 20, delay: 0.08 }}
        className="relative z-10 mb-6"
      >
        <LiquidLogo3D size={108} accentHex="#38bdf8" bassEnergy={0.65} isPlaying />
      </motion.div>

      {/* Brand Wordmark */}
      <motion.h1
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
        className="font-display relative z-10 text-4xl sm:text-5xl font-extrabold tracking-[0.22em] text-white"
      >
        LAYAM
      </motion.h1>

      {/* Short Poetic Quote */}
      <motion.p
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.52, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 mt-3 text-center text-sm sm:text-base font-medium text-zinc-400 max-w-md"
      >
        Pure lossless sound. Zero ads. Wrapped in liquid light.
      </motion.p>

      {/* Subtle Feature Micro-Line */}
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.78 }}
        className="font-mono relative z-10 mt-2 text-[11px] uppercase tracking-[0.2em] text-zinc-500"
      >
        24-Bit FLAC • Spotify Connect • Ad-Free YouTube • Ambilight
      </motion.p>

      {/* Clean Studio Progress Beam */}
      <div className="relative z-10 mt-7 h-0.5 w-44 overflow-hidden rounded-full bg-white/10">
        <motion.div
          initial={{ x: "-100%" }}
          animate={{ x: "0%" }}
          transition={{ duration: 2.0, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
          className="h-full w-full rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.65)]"
        />
      </div>
    </motion.div>
  );
}
