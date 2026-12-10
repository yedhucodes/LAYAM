import { describe, expect, it, vi } from "vitest";
import { PlaybackTimingProbe } from "./playbackMetrics";

describe("PlaybackTimingProbe", () => {
  it("ignores retired tracks and measures route, load, and rebuffer stages", () => {
    vi.stubGlobal("localStorage", { getItem: () => "[]", setItem: () => {} });
    const probe = new PlaybackTimingProbe();
    probe.begin("old", "youtube", 100);
    probe.begin("current", "local", 200);
    probe.routeReady("old", 230);
    probe.routeReady("current", 240);
    probe.mediaLoad("current", 250);
    expect(probe.playing("old", 260)).toBeNull();
    expect(probe.playing("current", 300)).toMatchObject({
      source: "local", playEventMs: 100, routeMs: 40, mediaLoadMs: 50,
    });
    probe.waiting("current", 350);
    expect(probe.playing("current", 420)?.rebufferMs).toBe(70);
    vi.unstubAllGlobals();
  });
});
