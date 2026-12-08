import { describe, expect, it } from "vitest";
import { parseLrc } from "./lyricsService";

describe("lyricsService", () => {
  it("parses LRC timestamps into sorted LyricsLine items", () => {
    const lrc = `
      [00:12.50] Second line
      [00:04.00] First line
      [01:02.100] Third line
    `;
    const parsed = parseLrc(lrc);
    expect(parsed).toEqual([
      { timeSec: 4, text: "First line" },
      { timeSec: 12.5, text: "Second line" },
      { timeSec: 62.1, text: "Third line" },
    ]);
  });
});
