import { rgbToHex } from "../video/ambilightSampler";

export type TriPalette = [string, string, string];

/**
 * Extracts a 3-color ambient palette [primary, secondary, highlight] from an
 * RGBA pixel buffer by sampling 3 horizontal zones and boosting saturation slightly.
 */
export function extractTriPaletteFromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number
): TriPalette {
  const sampleZone = (yStart: number, yEnd: number): string => {
    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;
    for (let y = yStart; y < yEnd; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const a = data[idx + 3];
        if (a < 20) continue;
        r += data[idx];
        g += data[idx + 1];
        b += data[idx + 2];
        count++;
      }
    }
    if (count === 0) return "#38bdf8";
    return rgbToHex(r / count, g / count, b / count);
  };

  const third = Math.max(1, Math.floor(height / 3));
  const c1 = sampleZone(0, third);
  const c2 = sampleZone(third, third * 2);
  const c3 = sampleZone(third * 2, height);
  return [c1, c2, c3];
}

/**
 * Loads an image URL with CORS enabled and extracts its 3-color palette.
 * Falls back cleanly to `fallback` if the host blocks cross-origin pixel reads.
 */
export async function extractPaletteFromImageUrl(
  url: string,
  fallback: TriPalette
): Promise<TriPalette> {
  if (!url || typeof document === "undefined") return fallback;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          resolve(fallback);
          return;
        }
        ctx.drawImage(img, 0, 0, 24, 24);
        const pixels = ctx.getImageData(0, 0, 24, 24);
        resolve(extractTriPaletteFromRgba(pixels.data, 24, 24));
      } catch {
        resolve(fallback);
      }
    };
    img.onerror = () => resolve(fallback);
    img.src = url;
  });
}
