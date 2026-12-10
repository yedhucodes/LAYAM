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

  it("handles N, P, Shift+ArrowLeft, Shift+ArrowRight, and Escape", () => {
    expect(resolveYouTubeShortcut("n", false, baseCtx)).toEqual({
      type: "next_track",
      hud: "Next Track",
    });
    expect(resolveYouTubeShortcut("N", true, baseCtx)).toEqual({
      type: "next_track",
      hud: "Next Track",
    });
    expect(resolveYouTubeShortcut("p", false, baseCtx)).toEqual({
      type: "prev_track",
      hud: "Previous Track",
    });
    expect(resolveYouTubeShortcut("P", true, baseCtx)).toEqual({
      type: "prev_track",
      hud: "Previous Track",
    });
    expect(resolveYouTubeShortcut("ArrowLeft", true, baseCtx)).toEqual({
      type: "prev_track",
      hud: "Previous Track",
    });
    expect(resolveYouTubeShortcut("ArrowRight", true, baseCtx)).toEqual({
      type: "next_track",
      hud: "Next Track",
    });
    expect(resolveYouTubeShortcut("Escape", false, baseCtx)).toEqual({
      type: "escape",
      hud: "Close",
    });
  });

  it("does NOT handle ? so App.tsx remains the single owner of global ShortcutsModal", () => {
    expect(resolveYouTubeShortcut("?", false, baseCtx)).toBeNull();
    expect(resolveYouTubeShortcut("?", true, baseCtx)).toBeNull();
  });
});
