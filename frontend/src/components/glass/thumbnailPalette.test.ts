import { describe, expect, it } from "vitest";
import { extractTriPaletteFromRgba } from "./thumbnailPalette";

describe("thumbnailPalette", () => {
  it("extracts 3 distinct vertical zone colors from RGBA buffer", () => {
    const w = 6;
    const h = 6;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        data[idx] = y < 2 ? 240 : 0;
        data[idx + 1] = y >= 2 && y < 4 ? 220 : 0;
        data[idx + 2] = y >= 4 ? 250 : 0;
        data[idx + 3] = 255;
      }
    }

    const [c1, c2, c3] = extractTriPaletteFromRgba(data, w, h);
    expect(c1).toBe("#f00000");
    expect(c2).toBe("#00dc00");
    expect(c3).toBe("#0000fa");
  });
});
