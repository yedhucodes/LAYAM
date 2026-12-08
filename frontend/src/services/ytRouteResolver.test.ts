import { describe, expect, it } from "vitest";
import { scoreYoutubeCandidate } from "./ytRouteResolver";

describe("ytRouteResolver", () => {
  it("prefers official audio with matching duration over live/remix covers", () => {
    const track = {
      title: "Midnight City",
      artist: "M83",
      durationSec: 243,
    };

    const official = scoreYoutubeCandidate(track, {
      id: "1",
      title: "M83 - Midnight City (Official Audio)",
      channel: "M83 - Topic",
      durationSec: 244,
      streamUrl: "https://example.com/1",
    });

    const liveRemix = scoreYoutubeCandidate(track, {
      id: "2",
      title: "Midnight City (Live Slowed Remix)",
      channel: "Random Channel",
      durationSec: 290,
      streamUrl: "https://example.com/2",
    });

    expect(official).toBeGreaterThan(liveRemix);
  });
});
