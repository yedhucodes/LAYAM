import { afterEach, describe, expect, it, vi } from "vitest";
import { Track } from "../types/music";
import { getUpcomingQueueTracks, resolveSpotifyTrackToYoutube, resolveTrackVideoRoute, scoreYoutubeCandidate } from "./ytRouteResolver";

afterEach(() => vi.unstubAllGlobals());

const makeTrack = (id: string, sourceUri = `yt://${id}`): Track => ({
  id,
  title: `Track ${id}`,
  artist: "Artist",
  album: "Album",
  durationSec: 180,
  coverUrl: "",
  accentColors: ["#ffffff", "#888888", "#222222"],
  source: "youtube",
  sourceUri,
  quality: { codec: "OPUS", sampleRateHz: 48000, bitrateKbps: 160, lossless: false },
  liked: false,
});

describe("ytRouteResolver", () => {
  it("keeps a shared video route alive when background prefetch is cancelled", async () => {
    let finishFetch: ((response: unknown) => void) | undefined;
    const fetchMock = vi.fn(() => new Promise((resolve) => { finishFetch = resolve; }));
    vi.stubGlobal("fetch", fetchMock);
    const track = makeTrack("video-route-handoff");
    const prefetch = new AbortController();
    const background = resolveTrackVideoRoute(track, 720, prefetch.signal);
    const playback = resolveTrackVideoRoute(track, 720);
    prefetch.abort();
    await vi.waitFor(() => expect(finishFetch).toBeDefined());
    finishFetch?.({ ok: true, json: async () => ({ videoId: "ready-video", durationSec: 180 }) });
    expect(await background).toBeNull();
    expect((await playback)?.videoId).toBe("ready-video");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("requests a different source after the first Spotify stream fails", async () => {
    const fetchMock = vi.fn(async (input: string) => {
      const excluded = new URL(input, "http://localhost").searchParams.get("exclude");
      const videoId = excluded ? "second-video" : "first-video";
      return { ok: true, json: async () => ({ videoId, streamUrl: `/api/yt/stream?id=${videoId}`, title: "Song", score: 100 }) };
    });
    vi.stubGlobal("fetch", fetchMock);
    const spotifyTrack = { ...makeTrack("sp-route-retry", "spotify:track:example"), source: "spotify" as const };
    const first = await resolveSpotifyTrackToYoutube(spotifyTrack);
    const alternate = await resolveSpotifyTrackToYoutube(spotifyTrack, undefined, first?.videoId);
    expect(first?.videoId).toBe("first-video");
    expect(alternate?.videoId).toBe("second-video");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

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

  it("extracts up to 3 upcoming non-blob queue tracks after the active track", () => {
    const queue = [
      makeTrack("t1"),
      makeTrack("t2"),
      makeTrack("t3", "blob:local-file"),
      makeTrack("t4"),
      makeTrack("t5"),
      makeTrack("t6"),
    ];
    const upcoming = getUpcomingQueueTracks(queue, queue[0], 3);
    expect(upcoming.map((t) => t.id)).toEqual(["t2", "t4", "t5"]);
  });
});
