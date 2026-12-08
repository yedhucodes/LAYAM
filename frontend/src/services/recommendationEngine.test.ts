import { describe, expect, it } from "vitest";
import { Track } from "../types/music";
import {
  rankRecommendations,
  scoreTrackRecommendation,
} from "./recommendationEngine";

function makeTrack(
  id: string,
  title: string,
  artist: string,
  genreTag?: string
): Track & { genreTag?: string } {
  return {
    id,
    title,
    artist,
    album: "Test Album",
    durationSec: 195,
    coverUrl: "https://example.com/cover.jpg",
    accentColors: ["#f4f4f5", "#a1a1aa", "#52525b"],
    source: "youtube",
    sourceUri: `yt://${id}`,
    quality: {
      codec: "OPUS",
      sampleRateHz: 48000,
      bitrateKbps: 160,
      lossless: false,
    },
    liked: false,
    genreTag,
  };
}

describe("recommendationEngine", () => {
  it("scores tracks matching selected genres higher than unrelated genres", () => {
    const malayalamTrack = makeTrack("t1", "Illuminati", "Sushin Shyam", "malayalam");
    const phonkTrack = makeTrack("t2", "Drift Phonk", "Kordhell", "phonk");

    const ctx = {
      selectedGenres: ["malayalam"],
      artistWeights: {},
      playHistory: [],
      likedTrackIds: new Set<string>(),
      currentHour: 20,
    };

    const s1 = scoreTrackRecommendation(malayalamTrack, ctx);
    const s2 = scoreTrackRecommendation(phonkTrack, ctx);

    expect(s1.matchScore).toBeGreaterThan(s2.matchScore);
    expect(s1.reason).toContain("Malayalam");
  });

  it("boosts liked/high-affinity artists and suppresses recently skipped tracks", () => {
    const favoriteArtistTrack = makeTrack("t1", "Risk It All", "Bruno Mars", "pop");
    const skippedTrack = makeTrack("t2", "Skipped Song", "Unknown Artist", "pop");

    const ctx = {
      selectedGenres: ["pop"],
      artistWeights: { "bruno mars": 6 },
      playHistory: [
        {
          trackId: "t2",
          title: "Skipped Song",
          artist: "Unknown Artist",
          playedAt: Date.now(),
          completionRatio: 0.1,
          skippedEarly: true,
        },
      ],
      likedTrackIds: new Set<string>(["t1"]),
      currentHour: 10,
    };

    const sFav = scoreTrackRecommendation(favoriteArtistTrack, ctx);
    const sSkip = scoreTrackRecommendation(skippedTrack, ctx);

    expect(sFav.matchScore).toBeGreaterThan(sSkip.matchScore + 25);
  });

  it("applies artist-spread diversity so the same artist does not appear back-to-back", () => {
    const candidates = [
      makeTrack("a1", "Song One", "Artist A", "lofi"),
      makeTrack("a2", "Song Two", "Artist A", "lofi"),
      makeTrack("b1", "Song Three", "Artist B", "lofi"),
    ];

    const ranked = rankRecommendations(candidates, {
      selectedGenres: ["lofi"],
      artistWeights: { "artist a": 5 },
      playHistory: [],
      likedTrackIds: new Set<string>(),
      currentHour: 23,
    });

    expect(ranked).toHaveLength(3);
    expect(ranked[0].track.artist).toBe("Artist A");
    expect(ranked[1].track.artist).toBe("Artist B");
    expect(ranked[2].track.artist).toBe("Artist A");
  });
});
