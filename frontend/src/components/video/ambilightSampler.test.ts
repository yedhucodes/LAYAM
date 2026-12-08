import { describe, expect, it } from "vitest";
import { extractEdgeColorsFromRgba, lerpHexColor } from "./ambilightSampler";

describe("ambilightSampler", () => {
  it("extracts distinct top, right, bottom, and left edge colors", () => {
    const w = 10;
    const h = 10;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        data[idx] = y < 2 ? 255 : 0; // Red top
        data[idx + 1] = x >= 8 ? 255 : 0; // Green right
        data[idx + 2] = y >= 8 ? 255 : 0; // Blue bottom
        data[idx + 3] = 255;
      }
    }

    const [top, right, bottom] = extractEdgeColorsFromRgba(data, w, h);
    expect(top.slice(1, 3)).toBe("ff");
    expect(right.slice(3, 5)).toBe("ff");
    expect(bottom.slice(5, 7)).toBe("ff");
  });

  it("smoothly interpolates hex colors", () => {
    const mid = lerpHexColor("#000000", "#ffffff", 0.5);
    expect(mid).toBe("#808080");
  });
});
