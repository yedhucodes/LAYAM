import { describe, expect, it } from "vitest";
import { Track } from "../types/music";
import { buildDiscordPresencePayload } from "./discordRpc";

const SAMPLE: Track = {
  id: "sp-1",
  title: "Eeranmegham",
  artist: "M.G. Sreekumar",
  album: "Chithram",
  durationSec: 272,
  coverUrl: "https://example.com/art.jpg",
  accentColors: ["#34d399", "#22d3ee", "#a78bfa"],
  source: "youtube",
  sourceUri: "yt://abc123",
  quality: {
    codec: "FLAC",
    bitDepth: 24,
    sampleRateHz: 96000,
    lossless: true,
  },
  liked: false,
};

describe("discordRpc", () => {
  it("builds Listening payload with live start/end timestamps while playing", () => {
    const payload = buildDiscordPresencePayload({
      clientId: "1234567890",
      track: SAMPLE,
      isPlaying: true,
      positionSec: 30,
      durationSec: 272,
      mediaMode: "audio",
      nowMs: 1_700_000_000_000,
    });

    expect(payload.activityType).toBe("listening");
    expect(payload.details).toBe("Eeranmegham");
    expect(payload.state).toContain("FLAC 24b/96k");
    expect(payload.startTs).toBe(1_700_000_000 - 30);
    expect(payload.endTs).toBe(1_700_000_000 - 30 + 272);
    expect(payload.largeImage).toBe("https://example.com/art.jpg");
  });

  it("omits timestamps when paused and uses layam_cover fallback for local files", () => {
    const localTrack: Track = {
      ...SAMPLE,
      coverUrl: "/layam-logo.svg",
      source: "local",
    };

    const payload = buildDiscordPresencePayload({
      clientId: "1234567890",
      track: localTrack,
      isPlaying: false,
      positionSec: 45,
      durationSec: 272,
      mediaMode: "video",
    });

    expect(payload.activityType).toBe("watching");
    expect(payload.startTs).toBeUndefined();
    expect(payload.endTs).toBeUndefined();
    expect(payload.largeImage).toBe("layam_cover");
    expect(payload.smallText).toBe("Paused on LAYAM");
  });
});
