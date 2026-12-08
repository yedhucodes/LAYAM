import { motion } from "motion/react";
import { useId, useState } from "react";

interface LiquidLogo3DProps {
  size?: number;
  accentHex?: string;
  bassEnergy?: number;
  isPlaying?: boolean;
}

/**
 * LAYAM — 6-Shard Lotus-Beat Prism Vector Logo
 * Combines sharp radial geometric symmetry with chromatic liquid-glass rims,
 * silver-pearl specular highlights, 3D cursor tilt, and bass-reactive pulse.
 */
export function LiquidLogo3D({
  size = 40,
  accentHex = "#38bdf8",
  bassEnergy = 0.25,
  isPlaying = false,
}: LiquidLogo3DProps) {
  const uid = useId().replace(/:/g, "");
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const glowScale = isPlaying ? 1 + bassEnergy * 0.14 : 1;

  const shardAngles = [28, 92, 154, 206, 268, 332];
  const shardPath = "M 60 51 L 49 28 L 60 12 L 71 28 Z";

  return (
    <motion.div
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width - 0.5;
        const py = (e.clientY - rect.top) / rect.height - 0.5;
        setTilt({ rx: -py * 24, ry: px * 24 });
      }}
      onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
      animate={{
        rotateX: tilt.rx,
        rotateY: tilt.ry,
        scale: glowScale,
      }}
      transition={{ type: "spring", stiffness: 320, damping: 22 }}
      style={{
        width: size,
        height: size,
        transformPerspective: 420,
        filter: `drop-shadow(0 0 ${isPlaying ? 14 : 8}px ${accentHex}66)`,
      }}
      className="relative shrink-0 cursor-pointer flex items-center justify-center select-none"
      title="LAYAM — Lossless Liquid Glass Media Player"
    >
      <svg
        viewBox="0 0 120 120"
        className="w-full h-full overflow-visible"
        aria-label="LAYAM Vector Logo"
      >
        <defs>
          <linearGradient id={`${uid}-fill`} x1="18%" y1="12%" x2="84%" y2="88%">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="45%" stopColor="#bae6fd" />
            <stop offset="78%" stopColor="#ddd6fe" />
            <stop offset="100%" stopColor="#67e8f9" />
          </linearGradient>

          <linearGradient id={`${uid}-rim`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#5eead4" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#c084fc" />
          </linearGradient>

          <linearGradient id={`${uid}-spec`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="60%" stopColor="#ffffff" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {shardAngles.map((deg, idx) => (
          <g
            key={deg}
            transform={`rotate(${deg} 60 60) translate(0 ${
              isPlaying ? -(bassEnergy * (idx % 2 === 0 ? 2.8 : 1.6)) : 0
            })`}
          >
            <path
              d={shardPath}
              fill={`url(#${uid}-fill)`}
              stroke={`url(#${uid}-rim)`}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d={shardPath}
              fill={`url(#${uid}-spec)`}
              transform="scale(0.84)"
              style={{ transformOrigin: "60px 30px" }}
            />
          </g>
        ))}
      </svg>
    </motion.div>
  );
}
