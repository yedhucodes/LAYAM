import { describe, expect, it } from "vitest";
import type { Track } from "../types/music";
import { selectUpcomingTrack } from "./playbackQueue";

const track = (id: string) => ({ id } as Track);

describe("selectUpcomingTrack", () => {
  it("plays the explicit queue before recommendations", () => {
    const current = track("current");
    const queued = track("queued");
    const recommendation = track("recommendation");
    expect(selectUpcomingTrack({
      queue: [current, queued], currentTrack: current, shuffle: false,
      autoplayEnabled: true, queueMode: "recommended",
      recommendedTracks: [{ track: recommendation }], recentTrackIds: [],
    })?.id).toBe("queued");
  });

  it("uses a fresh recommendation after the queue, and does not restart radio", () => {
    const current = track("current");
    const recommended = track("fresh");
    const snapshot = {
      queue: [current], currentTrack: current, shuffle: false,
      autoplayEnabled: true, queueMode: "recommended" as const,
      recommendedTracks: [{ track: recommended }], recentTrackIds: [],
    };
    expect(selectUpcomingTrack(snapshot)?.id).toBe("fresh");
    expect(selectUpcomingTrack({ ...snapshot, queueMode: "radio" })).toBeUndefined();
  });

  it("stops automatic playback at the queue end unless repeat all is enabled", () => {
    const first = track("first");
    const last = track("last");
    const snapshot = {
      queue: [first, last], currentTrack: last, shuffle: false,
      autoplayEnabled: false, queueMode: "recommended" as const,
      recommendedTracks: [], recentTrackIds: [], autoAdvance: true,
      repeatMode: "off" as const,
    };
    expect(selectUpcomingTrack(snapshot)).toBeUndefined();
    expect(selectUpcomingTrack({ ...snapshot, repeatMode: "all" })?.id).toBe("first");
  });
});
