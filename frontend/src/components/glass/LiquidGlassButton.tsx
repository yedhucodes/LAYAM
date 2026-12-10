import { motion } from "motion/react";
import { ButtonHTMLAttributes, ReactNode, useState } from "react";

interface LiquidGlassButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  variant?: "primary" | "ghost" | "pill";
  active?: boolean;
}

export function LiquidGlassButton({
  children,
  variant = "ghost",
  active = false,
  className = "",
  ...rest
}: LiquidGlassButtonProps) {
  const [spot, setSpot] = useState({ x: 50, y: 50, hovering: false });

  const base =
    "group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-full font-medium transition-colors select-none cursor-pointer focus-visible:outline-2 focus-visible:outline-white/70 focus-visible:outline-offset-2 disabled:opacity-40 disabled:cursor-not-allowed";

  const variants = {
    primary:
      "px-5 py-2.5 text-sm font-semibold text-zinc-950 bg-zinc-100 hover:bg-white border border-white/80 shadow-[0_6px_24px_rgba(255,255,255,0.2)]",
    pill:
      "px-3.5 py-1.5 text-xs text-zinc-200 bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-md",
    ghost:
      "p-2.5 text-zinc-400 hover:text-white hover:bg-white/[0.08] border border-transparent hover:border-white/[0.1] backdrop-blur-md",
  };

  return (
    <motion.button
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setSpot({
          x: ((e.clientX - rect.left) / rect.width) * 100,
          y: ((e.clientY - rect.top) / rect.height) * 100,
          hovering: true,
        });
      }}
      onPointerLeave={() => setSpot((s) => ({ ...s, hovering: false }))}
      whileHover={{ y: -1, scale: 1.03 }}
      whileTap={{ scaleX: 1.05, scaleY: 0.92 }}
      transition={{ type: "spring", stiffness: 480, damping: 24, mass: 0.65 }}
      className={`${base} ${variants[variant]} ${
        active
          ? variant === "primary"
            ? "bg-white text-zinc-950"
            : "bg-white/[0.16] text-white border-white/30"
          : ""
      } ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      {/* Subtle studio light spotlight */}
      <span
        aria-hidden="true"
        style={{
          opacity: spot.hovering ? 1 : 0,
          background:
            variant === "primary"
              ? `radial-gradient(circle at ${spot.x}% ${spot.y}%, rgba(255,255,255,0.55), transparent 65%)`
              : `radial-gradient(circle at ${spot.x}% ${spot.y}%, rgba(255,255,255,0.18), transparent 68%)`,
        }}
        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
      />

      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {children}
      </span>
    </motion.button>
  );
}
