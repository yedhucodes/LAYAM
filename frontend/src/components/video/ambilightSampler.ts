export type EdgePalette = [string, string, string, string];

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
  );
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
  if (Number.isNaN(n)) return [56, 189, 248];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Exponentially smooths between previous and target hex colors to avoid
 * harsh Ambilight strobing across fast video cuts.
 */
export function lerpHexColor(prevHex: string, nextHex: string, alpha = 0.14): string {
  const [r1, g1, b1] = hexToRgb(prevHex);
  const [r2, g2, b2] = hexToRgb(nextHex);
  return rgbToHex(
    r1 + (r2 - r1) * alpha,
    g1 + (g2 - g1) * alpha,
    b1 + (b2 - b1) * alpha
  );
}

/**
 * Samples the top, right, bottom, and left perimeter strips from an RGBA buffer
 * of size `width x height` and returns [top, right, bottom, left] hex colors.
 */
export function extractEdgeColorsFromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number
): EdgePalette {
  const avgRegion = (x0: number, y0: number, x1: number, y1: number): string => {
    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const idx = (y * width + x) * 4;
        r += data[idx];
        g += data[idx + 1];
        b += data[idx + 2];
        count++;
      }
    }
    if (count === 0) return "#38bdf8";
    return rgbToHex(r / count, g / count, b / count);
  };

  const stripY = Math.max(1, Math.floor(height * 0.18));
  const stripX = Math.max(1, Math.floor(width * 0.15));

  const top = avgRegion(0, 0, width, stripY);
  const bottom = avgRegion(0, height - stripY, width, height);
  const left = avgRegion(0, 0, stripX, height);
  const right = avgRegion(width - stripX, 0, width, height);

  return [top, right, bottom, left];
}

/**
 * Computes the maximum absolute per-channel RGB difference across all four
 * perimeter colors in two EdgePalettes (0..255).
 */
export function maxColorChannelDelta(a: EdgePalette, b: EdgePalette): number {
  let maxDelta = 0;
  for (let i = 0; i < 4; i++) {
    const [r1, g1, b1] = hexToRgb(a[i]);
    const [r2, g2, b2] = hexToRgb(b[i]);
    maxDelta = Math.max(
      maxDelta,
      Math.abs(r1 - r2),
      Math.abs(g1 - g2),
      Math.abs(b1 - b2)
    );
  }
  return maxDelta;
}
