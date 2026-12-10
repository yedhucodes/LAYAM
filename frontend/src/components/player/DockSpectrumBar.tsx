import { useEffect, useRef } from "react";
import { readLiveFftBinsInto } from "../../services/webAudioDsp";
import { usePlayerStore } from "../../store/playerStore";

interface DockSpectrumBarProps {
  colors: [string, string, string];
  isPlaying: boolean;
}

function isNeutralGray(hex: string): boolean {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return Math.max(r, g, b) - Math.min(r, g, b) < 22;
}

export function DockSpectrumBar({ colors, isPlaying }: DockSpectrumBarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const colorsRef = useRef(colors);
  const playingRef = useRef(isPlaying);

  colorsRef.current = colors;
  playingRef.current = isPlaying;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const maxBars = 140;
    const smoothBins = new Float32Array(maxBars).fill(0.06);
    const peakHeights = new Float32Array(maxBars).fill(0.06);
    const liveFftScratch = new Float32Array(32);
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;
    let lastTime = performance.now();

    const render = (now: number) => {
      if (document.hidden) {
        lastTime = now;
        rafId = window.requestAnimationFrame(render);
        return;
      }

      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const active = playingRef.current;
      const hasLive = active ? readLiveFftBinsInto(liveFftScratch) : false;
      const bins: Float32Array | number[] = hasLive
        ? liveFftScratch
        : usePlayerStore.getState().fftBins;
      const [rawC1, rawC2, rawC3] = colorsRef.current;

      const c1 = isNeutralGray(rawC1) ? "#34d399" : rawC1;
      const c2 = isNeutralGray(rawC2) ? "#22d3ee" : rawC2;
      const c3 = isNeutralGray(rawC3) ? "#a78bfa" : rawC3;

      ctx.clearRect(0, 0, width, height);

      // Slim 3px bars with airy 6px gaps so they never look chunky
      const barWidth = 3;
      const gap = 6;
      const step = barWidth + gap;
      const barCount = Math.min(maxBars, Math.max(20, Math.floor((width + gap) / step)));
      const totalUsedWidth = barCount * barWidth + (barCount - 1) * gap;
      const offsetX = Math.max(0, (width - totalUsedWidth) / 2);

      const barGrad = ctx.createLinearGradient(0, 0, width, 0);
      barGrad.addColorStop(0, c1);
      barGrad.addColorStop(0.5, c2);
      barGrad.addColorStop(1, c3);

      const smoothAlpha = 1 - Math.exp(-dt * (active ? 18 : 8));
      const peakDecay = dt * 0.45;

      for (let i = 0; i < barCount; i++) {
        const distFromCenter = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
        const binIdx = Math.min(31, Math.floor(distFromCenter * 26));
        const rawEnergy = active ? (bins[binIdx] ?? 0.08) : 0.05;
        const target = Math.max(0.06, Math.min(1, rawEnergy));

        smoothBins[i] += (target - smoothBins[i]) * smoothAlpha;
        const norm = Math.max(0.06, Math.min(1, smoothBins[i]));

        if (norm > peakHeights[i]) {
          peakHeights[i] = norm;
        } else {
          peakHeights[i] = Math.max(norm, peakHeights[i] - peakDecay);
        }

        const usableH = Math.max(4, height - 3);
        const barH = Math.max(2, norm * usableH);
        const x = offsetX + i * step;
        const y = height - barH;

        ctx.save();
        ctx.fillStyle = barGrad;
        ctx.shadowColor = c2;
        ctx.shadowBlur = active ? 6 : 0;
        ctx.globalAlpha = active ? 0.65 + norm * 0.35 : 0.2;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, [1.5, 1.5, 0, 0]);
        ctx.fill();
        ctx.restore();

        if (active) {
          const peakY = Math.max(0, height - peakHeights[i] * usableH - 1.5);
          ctx.fillStyle = "#ffffff";
          ctx.globalAlpha = 0.65;
          ctx.beginPath();
          ctx.roundRect(x, peakY, barWidth, 1.5, 0.75);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Real-time audio frequency spectrum"
      className="pointer-events-none w-full h-4 sm:h-5 px-4 sm:px-6 mb-1"
    />
  );
}
