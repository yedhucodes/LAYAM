import { describe, expect, it } from "vitest";
import { Track } from "../types/music";
import { usePlayerStore } from "./playerStore";

const SAMPLE_TRACK: Track = {
  id: "test-1",
  title: "Test Track",
  artist: "Test Artist",
  album: "Test Album",
  durationSec: 200,
  coverUrl: "/layam-logo.svg",
  accentColors: ["#f4f4f5", "#a1a1aa", "#52525b"],
  source: "youtube",
  sourceUri: "yt://test1",
  quality: { codec: "OPUS", sampleRateHz: 48000, bitrateKbps: 160, lossless: false },
  liked: false,
};

describe("playerStore", () => {
  it("plays added tracks, toggles play state, and seeks within bounds", () => {
    const store = usePlayerStore.getState();
    store.playTrack(SAMPLE_TRACK);
    expect(usePlayerStore.getState().isPlaying).toBe(true);

    store.togglePlay();
    expect(usePlayerStore.getState().isPlaying).toBe(false);

    store.seek(99999);
    expect(usePlayerStore.getState().positionSec).toBe(200);
  });

  it("applies EQ presets and clamps custom band gain", () => {
    const store = usePlayerStore.getState();
    store.applyEqPreset("Studio Reference");
    expect(usePlayerStore.getState().eqBands.every((b) => b.gainDb === 0)).toBe(true);

    store.setEqBandGain(0, 24);
    expect(usePlayerStore.getState().eqBands[0].gainDb).toBe(12);
  });

  it("syncs liked songs into the Liked Songs playlist", () => {
    const store = usePlayerStore.getState();
    store.playTrack(SAMPLE_TRACK);
    store.toggleLike(SAMPLE_TRACK.id);
    const likedPl = usePlayerStore
      .getState()
      .playlists.find((p) => p.id === "pl-liked");
    expect(likedPl?.trackIds).toContain(SAMPLE_TRACK.id);
  });

  it("supports creating playlists and managing auth session", () => {
    const store = usePlayerStore.getState();
    store.createPlaylist("Late Night Mix");
    const created = usePlayerStore
      .getState()
      .playlists.find((p) => p.name === "Late Night Mix");
    expect(created).toBeDefined();
    if (created) {
      store.addTrackToPlaylist(created.id, SAMPLE_TRACK);
      expect(
        usePlayerStore
          .getState()
          .playlists.find((p) => p.id === created.id)?.trackIds
      ).toContain(SAMPLE_TRACK.id);
    }

    store.setAuthSession(
      { id: "u1", name: "Yedhu", email: "yedhu@layam.app" },
      "tok-1"
    );
    expect(usePlayerStore.getState().authUser?.name).toBe("Yedhu");
    store.logout();
    expect(usePlayerStore.getState().authUser).toBeNull();
  });

  it("advances nextTrack() using genre-ranked recommendations and records history", () => {
    const store = usePlayerStore.getState();
    store.playTrack(SAMPLE_TRACK);
    store.toggleGenre("malayalam");

    const recTrack = {
      ...SAMPLE_TRACK,
      id: "rec-mal-1",
      title: "Malayalam Hit",
      artist: "Sushin Shyam",
      genreTag: "malayalam",
    };
    const otherTrack = {
      ...SAMPLE_TRACK,
      id: "rec-other-1",
      title: "Random Song",
      artist: "Other Artist",
      genreTag: "phonk",
    };
    store.setRecommendationCandidates([otherTrack, recTrack]);
    store.nextTrack();

    const state = usePlayerStore.getState();
    expect(state.currentTrack.id).toBe("rec-mal-1");
    expect(state.playHistory[0]?.trackId).toBe(SAMPLE_TRACK.id);
  });

  it("accumulates totalListeningSec, totalPlaysCount, and supports profile/settings views", () => {
    const store = usePlayerStore.getState();
    const initialPlays = store.totalPlaysCount;
    store.playTrack(SAMPLE_TRACK);
    store.addListeningSeconds(125);
    store.setActiveView("profile");
    expect(usePlayerStore.getState().activeView).toBe("profile");
    store.setActiveView("settings");

    const next = usePlayerStore.getState();
    expect(next.activeView).toBe("settings");
    expect(next.totalListeningSec).toBeGreaterThanOrEqual(125);
    expect(next.totalPlaysCount).toBe(initialPlays + 1);
  });

  it("navigates view history forward and backward via goBackView and goForwardView", () => {
    const store = usePlayerStore.getState();
    store.setActiveView("home");
    store.setActiveView("profile");
    store.setActiveView("settings");
    expect(usePlayerStore.getState().activeView).toBe("settings");

    store.goBackView();
    expect(usePlayerStore.getState().activeView).toBe("profile");

    store.goBackView();
    expect(usePlayerStore.getState().activeView).toBe("home");

    store.goForwardView();
    expect(usePlayerStore.getState().activeView).toBe("profile");
  });
});
