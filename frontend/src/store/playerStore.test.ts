import { describe, expect, it } from "vitest";
import { AudioDevice, Track } from "../types/music";
import { EMPTY_PLACEHOLDER_TRACK, usePlayerStore } from "./playerStore";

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
  it("keeps the video route while audio loading events update status", () => {
    const store = usePlayerStore.getState();
    store.setRoutingState("routed", "/api/yt/stream?id=video123", "video123");
    store.setRoutingState("resolving", "/api/yt/stream?id=video123");
    expect(usePlayerStore.getState().resolvedVideoId).toBe("video123");
    store.setRoutingState("fallback", null, null);
    expect(usePlayerStore.getState().resolvedVideoId).toBeNull();
  });

  it("plays added tracks, toggles play state, and seeks within bounds", () => {
    const store = usePlayerStore.getState();
    store.playTrack(SAMPLE_TRACK);
    expect(usePlayerStore.getState().isPlaying).toBe(true);

    store.togglePlay();
    expect(usePlayerStore.getState().isPlaying).toBe(false);

    store.seek(99999);
    expect(usePlayerStore.getState().positionSec).toBe(200);
  });

  it("keeps independent audio and video positions and resets them for a new song", () => {
    const store = usePlayerStore.getState();
    store.playTrack(SAMPLE_TRACK);
    store.setPositionFromAudio(42, "audio");
    store.setStreamDurationSec(201, "audio");
    store.switchToVideoMode();
    expect(usePlayerStore.getState().positionSec).toBe(42);
    store.setStreamDurationSec(190, "video");
    store.seek(80);
    store.switchToAudioMode();
    expect(usePlayerStore.getState().positionSec).toBe(42);
    expect(usePlayerStore.getState().streamDurationSec).toBe(201);
    store.setPositionFromAudio(99, "video");
    expect(usePlayerStore.getState().positionSec).toBe(42);
    store.switchToVideoMode();
    expect(usePlayerStore.getState().positionSec).toBe(80);
    expect(usePlayerStore.getState().streamDurationSec).toBe(190);

    store.playTrack({ ...SAMPLE_TRACK, id: "test-next", title: "Next Track" });
    expect(usePlayerStore.getState().positionSec).toBe(0);
    expect(usePlayerStore.getState().audioPositionSec).toBeNull();
    expect(usePlayerStore.getState().videoPositionSec).toBeNull();
  });

  it("starts the next song at zero after video playback", () => {
    const first = { ...SAMPLE_TRACK, id: "next-start-first" };
    const second = { ...SAMPLE_TRACK, id: "next-start-second" };
    const store = usePlayerStore.getState();
    const previous = usePlayerStore.getState();
    store.playTrack(first);
    usePlayerStore.setState({ queue: [first, second], autoplayEnabled: false, shuffle: false });
    store.switchToVideoMode();
    store.seek(85);
    store.setStreamDurationSec(210, "video");
    store.nextTrack();
    const next = usePlayerStore.getState();
    expect(next.currentTrack.id).toBe(second.id);
    expect(next.positionSec).toBe(0);
    expect(next.videoPositionSec).toBeNull();
    expect(next.streamDurationSec).toBeNull();
    usePlayerStore.setState({
      queue: previous.queue,
      autoplayEnabled: previous.autoplayEnabled,
      shuffle: previous.shuffle,
    });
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
    usePlayerStore.setState({ queue: [SAMPLE_TRACK] });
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

  it("enqueues, removes, reorders, and clears queue items safely", () => {
    const store = usePlayerStore.getState();
    store.clearQueue();
    expect(usePlayerStore.getState().queue).toEqual([]);

    const t1: Track = { ...SAMPLE_TRACK, id: "q-1", title: "Queue One" };
    const t2: Track = { ...SAMPLE_TRACK, id: "q-2", title: "Queue Two" };
    const t3: Track = { ...SAMPLE_TRACK, id: "q-3", title: "Queue Three" };

    store.enqueueTrack(EMPTY_PLACEHOLDER_TRACK);
    expect(usePlayerStore.getState().queue).toEqual([]);

    store.enqueueTrack(t1);
    store.enqueueTrack(t2);
    store.enqueueTrack(t3);
    store.enqueueTrack(t2); // duplicate should be ignored
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([
      "q-1",
      "q-2",
      "q-3",
    ]);

    store.moveQueueItem(0, 2);
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([
      "q-2",
      "q-3",
      "q-1",
    ]);

    // out-of-bounds or no-op moves do not corrupt queue
    store.moveQueueItem(-1, 1);
    store.moveQueueItem(0, 99);
    store.moveQueueItem(1, 1);
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([
      "q-2",
      "q-3",
      "q-1",
    ]);

    store.removeFromQueue("q-3");
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([
      "q-2",
      "q-1",
    ]);

    store.clearQueue();
    expect(usePlayerStore.getState().queue).toEqual([]);
  });

  it("saves queue as a playlist and renames playlists", () => {
    const store = usePlayerStore.getState();
    store.clearQueue();
    expect(store.saveQueueAsPlaylist("Empty Queue")).toBeNull();

    const t1: Track = {
      ...SAMPLE_TRACK,
      id: "sq-1",
      title: "Saved One",
      coverUrl: "https://example.com/cover.jpg",
    };
    const t2: Track = { ...SAMPLE_TRACK, id: "sq-2", title: "Saved Two" };
    store.enqueueTrack(t1);
    store.enqueueTrack(t2);

    const createdId = store.saveQueueAsPlaylist("  Roadtrip Queue  ");
    expect(createdId).not.toBeNull();
    const createdPl = usePlayerStore
      .getState()
      .playlists.find((p) => p.id === createdId);
    expect(createdPl?.name).toBe("Roadtrip Queue");
    expect(createdPl?.trackIds).toEqual(["sq-1", "sq-2"]);
    expect(createdPl?.coverUrl).toBe("https://example.com/cover.jpg");

    if (createdId) {
      store.renamePlaylist(createdId, "  Night Drive  ");
      expect(
        usePlayerStore.getState().playlists.find((p) => p.id === createdId)?.name
      ).toBe("Night Drive");

      // blank rename is ignored
      store.renamePlaylist(createdId, "   ");
      expect(
        usePlayerStore.getState().playlists.find((p) => p.id === createdId)?.name
      ).toBe("Night Drive");
    }
  });

  it("updates librarySortBy, sleep timer modes, devices, and restores library snapshots", () => {
    const store = usePlayerStore.getState();

    store.setLibrarySortBy("lossless");
    expect(usePlayerStore.getState().librarySortBy).toBe("lossless");
    store.setLibrarySortBy("duration");
    expect(usePlayerStore.getState().librarySortBy).toBe("duration");

    const beforeMs = Date.now();
    store.setSleepTimer("30m");
    let state = usePlayerStore.getState();
    expect(state.sleepTimerMode).toBe("30m");
    expect(state.sleepTimerEndsAt).not.toBeNull();
    expect(state.sleepTimerEndsAt!).toBeGreaterThanOrEqual(
      beforeMs + 29 * 60_000
    );

    store.setSleepTimer("end_of_track");
    state = usePlayerStore.getState();
    expect(state.sleepTimerMode).toBe("end_of_track");
    expect(state.sleepTimerEndsAt).toBeNull();

    store.clearSleepTimer();
    state = usePlayerStore.getState();
    expect(state.sleepTimerMode).toBe("off");
    expect(state.sleepTimerEndsAt).toBeNull();

    const customDevices: AudioDevice[] = [
      {
        id: "dev-dac",
        name: "USB Audio DAC",
        backend: "WASAPI Shared",
        maxSampleRateHz: 192000,
        isDefault: false,
      },
      {
        id: "dev-speakers",
        name: "Speakers",
        backend: "WASAPI Shared",
        maxSampleRateHz: 48000,
        isDefault: true,
      },
    ];
    store.setDevices(customDevices);
    expect(usePlayerStore.getState().devices).toEqual(customDevices);
    expect(usePlayerStore.getState().activeDeviceId).toBe("dev-speakers");

    store.setActiveDevice("dev-dac");
    store.setDevices(customDevices);
    expect(usePlayerStore.getState().activeDeviceId).toBe("dev-dac");

    // Snapshot capture and restore
    const snapTrack: Track = { ...SAMPLE_TRACK, id: "snap-1", title: "Snap" };
    store.clearQueue();
    store.enqueueTrack(snapTrack);
    store.createPlaylist("Snapshot Playlist");
    const snapshotPl = usePlayerStore
      .getState()
      .playlists.find((p) => p.name === "Snapshot Playlist");
    if (snapshotPl) {
      store.setSelectedPlaylistId(snapshotPl.id);
    }

    const snapState = usePlayerStore.getState();
    const snapshot = {
      tracks: snapState.tracks,
      playlists: snapState.playlists,
      queue: snapState.queue,
      selectedPlaylistId: snapState.selectedPlaylistId,
    };

    store.clearQueue();
    if (snapshotPl) {
      store.deletePlaylist(snapshotPl.id);
    }
    expect(usePlayerStore.getState().queue).toEqual([]);
    expect(usePlayerStore.getState().selectedPlaylistId).toBeNull();

    store.restoreLibrarySnapshot(snapshot);
    const restored = usePlayerStore.getState();
    expect(restored.queue.map((t) => t.id)).toEqual(["snap-1"]);
    expect(
      restored.playlists.some((p) => p.name === "Snapshot Playlist")
    ).toBe(true);
    expect(restored.selectedPlaylistId).toBe(snapshot.selectedPlaylistId);
  });

  it("manual nextTrack() skips to a different track even under repeatMode 'one' or shuffle, while autoAdvance repeats 'one'", () => {
    const t1: Track = { ...SAMPLE_TRACK, id: "skip-1", title: "Track One" };
    const t2: Track = { ...SAMPLE_TRACK, id: "skip-2", title: "Track Two" };
    usePlayerStore.setState({
      tracks: [t1, t2],
      queue: [t1, t2],
      currentTrack: t1,
      positionSec: 42,
      repeatMode: "one",
      shuffle: true,
      autoplayEnabled: false,
      recommendedTracks: [],
    });

    // Manual skip should advance to t2 instead of restarting t1
    usePlayerStore.getState().nextTrack();
    expect(usePlayerStore.getState().currentTrack.id).toBe("skip-2");

    // Auto-advance on track end should honor repeatMode "one"
    usePlayerStore.getState().seek(55);
    usePlayerStore.getState().nextTrack({ autoAdvance: true });
    expect(usePlayerStore.getState().currentTrack.id).toBe("skip-2");
    expect(usePlayerStore.getState().positionSec).toBe(0);
  });
});
