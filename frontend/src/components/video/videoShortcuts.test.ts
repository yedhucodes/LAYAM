import { describe, expect, it } from "vitest";
import { resolveYouTubeShortcut } from "./videoShortcuts";

const baseCtx = {
  currentTime: 30,
  duration: 100,
  volume: 0.5,
  muted: false,
  isPlaying: true,
  playbackRate: 1,
};

describe("resolveYouTubeShortcut", () => {
  it("handles J/L 10s seek and Arrow 5s seek", () => {
    expect(resolveYouTubeShortcut("j", false, baseCtx)).toEqual({
      type: "seek_to",
      time: 20,
      hud: "-10s",
    });
    expect(resolveYouTubeShortcut("l", false, baseCtx)).toEqual({
      type: "seek_to",
      time: 40,
      hud: "+10s",
    });
    expect(resolveYouTubeShortcut("ArrowLeft", false, baseCtx)).toEqual({
      type: "seek_to",
      time: 25,
      hud: "-5s",
    });
  });

  it("handles 0-9 percentage jumps and speed < / >", () => {
    expect(resolveYouTubeShortcut("5", false, baseCtx)).toEqual({
      type: "seek_to",
      time: 50,
      hud: "50%",
    });
    expect(resolveYouTubeShortcut(">", true, baseCtx)).toEqual({
      type: "set_speed",
      rate: 1.25,
      hud: "1.25x",
    });
  });

  it("handles frame stepping only when paused", () => {
    expect(resolveYouTubeShortcut(".", false, baseCtx)).toBeNull();
    const res = resolveYouTubeShortcut(".", false, { ...baseCtx, isPlaying: false });
    expect(res?.type).toBe("seek_to");
    expect(res?.hud).toBe("+1 Frame");
  });
});
