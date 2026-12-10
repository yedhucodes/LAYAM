import { expect, it } from "vitest";
import type { Track } from "../../types/music";
import { applySnapshot, type SyncSnapshot } from "./syncModel";

const track = (id: string, source: Track["source"]): Track => ({
  id, source, sourceUri: source === "local" ? "layam-file:local" : `yt://${id}`,
  title: id, artist: "Artist", album: "Album", durationSec: 180,
  coverUrl: "", accentColors: ["#fff", "#aaa", "#111"],
  quality: { codec: "OPUS", sampleRateHz: 48000, lossless: false }, liked: true,
});

it("restores another account without carrying over online favorites or removing local files", () => {
  const oldAccount = track("old-favorite", "spotify");
  const localFile = track("local-file", "local");
  const nextAccount = track("next-favorite", "youtube");
  const snapshot: SyncSnapshot = {
    preferences: { selectedGenres: ["jazz"], autoplayEnabled: false },
    tracks: [nextAccount], playlists: [],
  };
  const restored = applySnapshot({ tracks: [oldAccount, localFile], playlists: [] }, snapshot);
  expect(restored.tracks.map((item) => item.id)).toEqual(["local-file", "next-favorite"]);
  expect(restored.selectedGenres).toEqual(["jazz"]);
});
