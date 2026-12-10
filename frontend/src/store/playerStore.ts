import { create } from "zustand";
import { persist } from "zustand/middleware";
import { createPlayerStorage } from "./playerStorage";
import {
  PlayHistoryEntry,
  rankRecommendations,
  ScoredTrack,
} from "../services/recommendationEngine";
import {
  ActiveView,
  AmbientSettings,
  AudioDevice,
  EqBand,
  LibraryUndoSnapshot,
  LyricsLine,
  MediaKind,
  Playlist,
  SleepTimerMode,
  SortByOption,
  SpotifyConnectDevice,
  Track,
  VideoQualityOption,
} from "../types/music";

let playlistSeq = 0;

const SLEEP_TIMER_MINUTES: Record<
  Exclude<SleepTimerMode, "off" | "end_of_track">,
  number
> = {
  "15m": 15,
  "30m": 30,
  "45m": 45,
  "60m": 60,
};

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  isGuest?: boolean;
}

export const DEFAULT_EQ_BANDS: EqBand[] = [
  { freqHz: 32, label: "32", gainDb: 0 },
  { freqHz: 64, label: "64", gainDb: 0 },
  { freqHz: 125, label: "125", gainDb: 0 },
  { freqHz: 250, label: "250", gainDb: 0 },
  { freqHz: 500, label: "500", gainDb: 0 },
  { freqHz: 1000, label: "1k", gainDb: 0 },
  { freqHz: 2000, label: "2k", gainDb: 0 },
  { freqHz: 4000, label: "4k", gainDb: 0 },
  { freqHz: 8000, label: "8k", gainDb: 0 },
  { freqHz: 16000, label: "16k", gainDb: 0 },
];

export const EQ_PRESETS: Record<string, number[]> = {
  "Studio Reference": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  "Liquid Warmth": [1.5, 2.0, 0.5, -0.5, 0, 0.5, 1.5, 2.0, 1.5, 1.0],
  "Sub Bass Boost": [5.5, 4.5, 3.0, 1.0, 0, 0, 0.5, 1.0, 1.0, 0.5],
  "Vocal Clarity": [-1.5, -1.0, 0, 1.5, 3.0, 3.5, 2.5, 1.5, 0.5, 0],
  "Late Night": [2.0, 1.5, 0.5, 0, -0.5, 0, 1.0, 1.5, 2.0, 1.5],
};

export const EMPTY_PLACEHOLDER_TRACK: Track = {
  id: "empty-idle",
  title: "Select a song or search above",
  artist: "LAYAM",
  album: "Ready to play",
  durationSec: 0,
  coverUrl: "/layam-logo.svg",
  accentColors: ["#f4f4f5", "#a1a1aa", "#52525b"],
  source: "local",
  sourceUri: "",
  quality: {
    codec: "FLAC",
    bitDepth: 24,
    sampleRateHz: 96000,
    lossless: true,
  },
  liked: false,
};

interface PlayerStore {
  activeView: ActiveView;
  viewHistory: ActiveView[];
  viewHistoryIndex: number;
  tracks: Track[];
  playlists: Playlist[];
  queue: Track[];
  currentTrack: Track;
  isPlaying: boolean;
  positionSec: number;
  audioPositionSec: number | null;
  videoPositionSec: number | null;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeatMode: "off" | "all" | "one";
  crossfadeSec: number;
  wasapiExclusive: boolean;
  activeDeviceId: string;
  devices: AudioDevice[];
  authUser: AuthUser | null;
  authToken: string | null;
  cloudSyncStatus: string;
  spotifyConnected: boolean;
  spotifyUser: string | null;
  spotifyClientId: string;
  routeSpotifyViaYoutube: boolean;
  routingStatus: "idle" | "resolving" | "routed" | "fallback";
  resolvedStreamUrl: string | null;
  resolvedVideoId: string | null;
  streamDurationSec: number | null;
  audioDurationSec: number | null;
  videoDurationSec: number | null;
  videoQuality: VideoQualityOption;
  spotifyDevices: SpotifyConnectDevice[];
  eqEnabled: boolean;
  eqPresetName: string;
  eqBands: EqBand[];
  fftBins: number[];
  lyrics: LyricsLine[];
  lastSeekAt: number;
  searchQuery: string;
  rightPanelOpen: boolean;
  rightPanelTab: "now" | "connect" | "queue";
  libraryFilter: "all" | "playlists" | "albums" | "artists";
  librarySortBy: SortByOption;
  sleepTimerMode: SleepTimerMode;
  sleepTimerEndsAt: number | null;
  feedFilter: "all" | "music" | "spotify" | "youtube" | "lossless" | "videos" | "liked";
  selectedPlaylistId: string | null;
  mediaMode: MediaKind;
  videoTheaterMode: boolean;
  videoPipOpen: boolean;
  playbackRate: number;
  ambientSettings: AmbientSettings;
  ambientEdgeColors: [string, string, string, string];
  extractedPalette: [string, string, string];
  selectedGenres: string[];
  artistWeights: Record<string, number>;
  playHistory: PlayHistoryEntry[];
  autoplayEnabled: boolean;
  recommendationCandidates: Array<Track & { genreTag?: string }>;
  recommendedTracks: ScoredTrack[];
  queueMode: "recommended" | "radio";
  discordRpcEnabled: boolean;
  discordClientId: string;
  totalListeningSec: number;
  totalPlaysCount: number;

  setActiveView: (view: ActiveView) => void;
  goBackView: () => void;
  goForwardView: () => void;
  setSearchQuery: (q: string) => void;
  setRightPanelOpen: (open: boolean) => void;
  setRightPanelTab: (tab: "now" | "connect" | "queue") => void;
  setLibraryFilter: (f: "all" | "playlists" | "albums" | "artists") => void;
  setLibrarySortBy: (sortBy: SortByOption) => void;
  setSleepTimer: (mode: SleepTimerMode) => void;
  clearSleepTimer: () => void;
  setFeedFilter: (
    f: "all" | "music" | "spotify" | "youtube" | "lossless" | "videos" | "liked"
  ) => void;
  setSelectedPlaylistId: (id: string | null) => void;
  setMediaMode: (mode: MediaKind) => void;
  setVideoTheaterMode: (theater: boolean) => void;
  setVideoPipOpen: (pip: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  setAmbientSettings: (patch: Partial<AmbientSettings>) => void;
  setAmbientEdgeColors: (edges: [string, string, string, string]) => void;
  setExtractedPalette: (palette: [string, string, string]) => void;
  setLyrics: (lyrics: LyricsLine[]) => void;
  setPositionFromAudio: (sec: number, mode?: MediaKind) => void;
  setFftBins: (bins: number[]) => void;

  setAuthSession: (user: AuthUser | null, token: string | null) => void;
  logout: () => void;

  createPlaylist: (name: string) => void;
  renamePlaylist: (playlistId: string, name: string) => void;
  deletePlaylist: (playlistId: string) => void;
  addTrackToPlaylist: (playlistId: string, track: Track) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  enqueueTrack: (track: Track) => void;
  removeFromQueue: (trackId: string) => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  saveQueueAsPlaylist: (name?: string) => string | null;
  restoreLibrarySnapshot: (snapshot: LibraryUndoSnapshot) => void;

  playTrack: (track: Track) => void;
  togglePlay: () => void;
  nextTrack: (opts?: { autoAdvance?: boolean }) => void;
  prevTrack: () => void;
  seek: (sec: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  toggleLike: (trackId: string) => void;
  setWasapiExclusive: (enabled: boolean) => void;
  setActiveDevice: (deviceId: string) => void;
  setDevices: (devices: AudioDevice[]) => void;
  setEqEnabled: (enabled: boolean) => void;
  setEqBandGain: (index: number, gainDb: number) => void;
  applyEqPreset: (name: string) => void;
  setCrossfadeSec: (sec: number) => void;
  connectSpotify: (user?: string) => void;
  disconnectSpotify: () => void;
  setSpotifyClientId: (id: string) => void;
  setRouteSpotifyViaYoutube: (enabled: boolean) => void;
  setRoutingState: (
    status: "idle" | "resolving" | "routed" | "fallback",
    streamUrl?: string | null,
    videoId?: string | null
  ) => void;
  setStreamDurationSec: (sec: number | null, mode?: MediaKind) => void;
  setVideoQuality: (q: VideoQualityOption) => void;
  switchToVideoMode: () => void;
  switchToAudioMode: () => void;
  mergeSpotifyLibrary: (
    user: string,
    newTracks: Track[],
    newPlaylists: Playlist[]
  ) => void;
  addTracks: (newTracks: Track[]) => void;
  hydrateHomeFeed: (liveTracks: Track[]) => void;
  toggleGenre: (genreId: string) => void;
  setAutoplayEnabled: (enabled: boolean) => void;
  setDiscordRpcEnabled: (enabled: boolean) => void;
  setDiscordClientId: (id: string) => void;
  addListeningSeconds: (sec: number) => void;
  setRecommendationCandidates: (
    candidates: Array<Track & { genreTag?: string }>
  ) => void;
  startSongRadio: (seedTrack: Track, radioTracks: Track[]) => void;
  appendAutoplayTracks: (relatedTracks: Track[]) => void;
  tickSimulation: () => void;
}

export const usePlayerStore = create<PlayerStore>()(
  persist(
    (set, get) => ({
      activeView: "home",
      viewHistory: ["home"],
      viewHistoryIndex: 0,
      tracks: [],
      playlists: [],
      queue: [],
      currentTrack: EMPTY_PLACEHOLDER_TRACK,
      isPlaying: false,
      positionSec: 0,
      audioPositionSec: null,
      videoPositionSec: null,
      volume: 0.8,
      muted: false,
      shuffle: false,
      repeatMode: "off",
      crossfadeSec: 3,
      wasapiExclusive: true,
      activeDeviceId: "wasapi-default",
      devices: [
        {
          id: "wasapi-default",
          name: "System Default Output",
          backend: "WASAPI Exclusive",
          maxSampleRateHz: 192000,
          isDefault: true,
        },
      ],
      authUser: null,
      authToken: null,
      cloudSyncStatus: "Local only",
      spotifyConnected: false,
      spotifyUser: null,
      spotifyClientId: "",
      routeSpotifyViaYoutube: true,
      routingStatus: "idle",
      resolvedStreamUrl: null,
      resolvedVideoId: null,
      streamDurationSec: null,
      audioDurationSec: null,
      videoDurationSec: null,
      videoQuality: "720p",
      spotifyDevices: [
        {
          id: "layam-this-device",
          name: "LAYAM (This Device)",
          type: "Computer",
          isActive: true,
          volumePercent: 80,
        },
      ],
      eqEnabled: true,
      eqPresetName: "Studio Reference",
      eqBands: DEFAULT_EQ_BANDS,
      fftBins: Array.from({ length: 32 }, () => 0.1),
      lyrics: [],
      lastSeekAt: 0,
      searchQuery: "",
      rightPanelOpen: true,
      rightPanelTab: "now",
      libraryFilter: "all",
      librarySortBy: "default",
      sleepTimerMode: "off",
      sleepTimerEndsAt: null,
      feedFilter: "all",
      selectedPlaylistId: null,
      mediaMode: "audio",
      videoTheaterMode: false,
      videoPipOpen: false,
      playbackRate: 1.0,
      ambientSettings: {
        enabled: true,
        intensity: 0.85,
        blurPx: 72,
      },
      ambientEdgeColors: ["#f4f4f5", "#a1a1aa", "#52525b", "#3f3f46"],
      extractedPalette: ["#f4f4f5", "#a1a1aa", "#52525b"],
      selectedGenres: ["pop", "lofi"],
      artistWeights: {},
      playHistory: [],
      autoplayEnabled: true,
      recommendationCandidates: [],
      recommendedTracks: [],
      queueMode: "recommended",
      discordRpcEnabled: true,
      discordClientId: "",
      totalListeningSec: 0,
      totalPlaysCount: 0,

      setActiveView: (view) =>
        set((s) => {
          if (s.activeView === view) return s;
          const sliced = s.viewHistory.slice(0, s.viewHistoryIndex + 1);
          const nextHist = [...sliced, view].slice(-20);
          return {
            activeView: view,
            viewHistory: nextHist,
            viewHistoryIndex: nextHist.length - 1,
          };
        }),
      goBackView: () =>
        set((s) => {
          if (s.viewHistoryIndex <= 0) return s;
          const nextIdx = s.viewHistoryIndex - 1;
          return {
            activeView: s.viewHistory[nextIdx],
            viewHistoryIndex: nextIdx,
          };
        }),
      goForwardView: () =>
        set((s) => {
          if (s.viewHistoryIndex >= s.viewHistory.length - 1) return s;
          const nextIdx = s.viewHistoryIndex + 1;
          return {
            activeView: s.viewHistory[nextIdx],
            viewHistoryIndex: nextIdx,
          };
        }),
      setSearchQuery: (q) => set({ searchQuery: q }),
      setRightPanelOpen: (open) => set({ rightPanelOpen: open }),
      setRightPanelTab: (tab) => set({ rightPanelTab: tab, rightPanelOpen: true }),
      setLibraryFilter: (f) => set({ libraryFilter: f }),
      setLibrarySortBy: (librarySortBy) => set({ librarySortBy }),
      setSleepTimer: (mode) => {
        if (mode === "off" || mode === "end_of_track") {
          set({ sleepTimerMode: mode, sleepTimerEndsAt: null });
          return;
        }
        const mins = SLEEP_TIMER_MINUTES[mode];
        set({
          sleepTimerMode: mode,
          sleepTimerEndsAt: Date.now() + mins * 60_000,
        });
      },
      clearSleepTimer: () => set({ sleepTimerMode: "off", sleepTimerEndsAt: null }),
      setFeedFilter: (f) => set({ feedFilter: f, selectedPlaylistId: null }),
      setSelectedPlaylistId: (id) => set({ selectedPlaylistId: id }),
      setMediaMode: (mode) => set({ mediaMode: mode }),
      setVideoTheaterMode: (theater) => set({ videoTheaterMode: theater }),
      setVideoPipOpen: (pip) => set({ videoPipOpen: pip }),
      setPlaybackRate: (rate) => set({ playbackRate: rate }),
      setAmbientSettings: (patch) =>
        set((s) => ({ ambientSettings: { ...s.ambientSettings, ...patch } })),
      setAmbientEdgeColors: (edges) => set({ ambientEdgeColors: edges }),
      setExtractedPalette: (palette) => set({ extractedPalette: palette }),
      setLyrics: (lyrics) => set({ lyrics }),
      setPositionFromAudio: (sec, mode = "audio") => set((s) => {
        if (s.mediaMode !== mode || !Number.isFinite(sec)) return s;
        const positionSec = Math.max(0, sec);
        return mode === "video"
          ? { positionSec, videoPositionSec: positionSec }
          : { positionSec, audioPositionSec: positionSec };
      }),
      setFftBins: (fftBins) => set({ fftBins }),

      setAuthSession: (authUser, authToken) => set({ authUser, authToken }),
      logout: () => {
        set({ authUser: null, authToken: null, cloudSyncStatus: "Local only" });
        void import("../services/cloud/firebaseAuth").then((m) => m.logoutFirebase()).catch(() => {
          set({ cloudSyncStatus: "Sign out failed. Please retry." });
        });
      },

      createPlaylist: (name) => {
        const clean = name.trim();
        if (!clean) return;
        const id = `pl-user-${Date.now()}`;
        set((s) => ({
          playlists: [
            {
              id,
              name: clean,
              description: "Custom LAYAM playlist",
              coverUrl:
                s.currentTrack.coverUrl !== "/layam-logo.svg"
                  ? s.currentTrack.coverUrl
                  : "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=400&q=80",
              source: "mixed",
              trackIds: [],
            },
            ...s.playlists,
          ],
        }));
      },

      renamePlaylist: (playlistId, name) => {
        const clean = name.trim();
        if (!clean) return;
        set((s) => ({
          playlists: s.playlists.map((p) =>
            p.id === playlistId ? { ...p, name: clean } : p
          ),
        }));
      },

      deletePlaylist: (playlistId) =>
        set((s) => ({
          playlists: s.playlists.filter((p) => p.id !== playlistId),
          selectedPlaylistId:
            s.selectedPlaylistId === playlistId ? null : s.selectedPlaylistId,
        })),

      addTrackToPlaylist: (playlistId, track) =>
        set((s) => {
          const hasTrack = s.tracks.some((t) => t.id === track.id);
          return {
            tracks: hasTrack ? s.tracks : [track, ...s.tracks],
            playlists: s.playlists.map((p) =>
              p.id === playlistId && !p.trackIds.includes(track.id)
                ? { ...p, trackIds: [...p.trackIds, track.id] }
                : p
            ),
          };
        }),

      removeTrackFromPlaylist: (playlistId, trackId) =>
        set((s) => ({
          playlists: s.playlists.map((p) =>
            p.id === playlistId
              ? { ...p, trackIds: p.trackIds.filter((id) => id !== trackId) }
              : p
          ),
        })),

      enqueueTrack: (track) =>
        set((s) => {
          if (track.id === "empty-idle") return s;
          if (s.queue.some((t) => t.id === track.id)) return s;
          const hasTrack = s.tracks.some((t) => t.id === track.id);
          return {
            tracks: hasTrack ? s.tracks : [track, ...s.tracks],
            queue: [...s.queue, track],
          };
        }),

      removeFromQueue: (trackId) =>
        set((s) => ({
          queue: s.queue.filter((t) => t.id !== trackId),
        })),

      moveQueueItem: (fromIndex, toIndex) =>
        set((s) => {
          if (
            fromIndex === toIndex ||
            fromIndex < 0 ||
            toIndex < 0 ||
            fromIndex >= s.queue.length ||
            toIndex >= s.queue.length
          ) {
            return s;
          }
          const nextQueue = [...s.queue];
          const [moved] = nextQueue.splice(fromIndex, 1);
          if (!moved) return s;
          nextQueue.splice(toIndex, 0, moved);
          return { queue: nextQueue };
        }),

      clearQueue: () => set({ queue: [] }),

      saveQueueAsPlaylist: (name) => {
        const s = get();
        if (s.queue.length === 0) return null;
        const clean = (name ?? "").trim() || `Queue Mix (${s.playlists.length + 1})`;
        const id = `pl-queue-${Date.now()}-${++playlistSeq}`;
        const firstCover = s.queue.find(
          (t) => t.coverUrl && t.coverUrl !== "/layam-logo.svg"
        )?.coverUrl;
        const coverUrl =
          firstCover ??
          "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=400&q=80";
        const existingIds = new Set(s.tracks.map((t) => t.id));
        const missingTracks = s.queue.filter((t) => !existingIds.has(t.id));
        set({
          tracks: missingTracks.length > 0 ? [...missingTracks, ...s.tracks] : s.tracks,
          playlists: [
            {
              id,
              name: clean,
              description: `Saved from queue (${s.queue.length} tracks)`,
              coverUrl,
              source: "mixed",
              trackIds: s.queue.map((t) => t.id),
            },
            ...s.playlists,
          ],
        });
        return id;
      },

      restoreLibrarySnapshot: (snapshot) =>
        set({
          tracks: snapshot.tracks,
          playlists: snapshot.playlists,
          queue: snapshot.queue,
          selectedPlaylistId: snapshot.selectedPlaylistId,
        }),

      playTrack: (track) =>
        set((s) => {
          const exists = s.tracks.some((t) => t.id === track.id);
          let nextHistory = s.playHistory;
          let nextWeights = s.artistWeights;

          if (s.currentTrack.id !== "empty-idle" && s.currentTrack.id !== track.id) {
            const dur = s.streamDurationSec || s.currentTrack.durationSec || 0;
            const ratio = dur > 0 ? Math.min(1, s.positionSec / dur) : 0.8;
            const skippedEarly = ratio < 0.25 && s.positionSec >= 1;
            const artistKey =
              s.currentTrack.artist.split(",")[0]?.trim().toLowerCase() || "unknown";
            const delta = skippedEarly ? -1.5 : ratio >= 0.7 ? 2 : 0.5;
            nextWeights = {
              ...s.artistWeights,
              [artistKey]: Math.max(-10, Math.min(20, (s.artistWeights[artistKey] ?? 0) + delta)),
            };
            nextHistory = [
              {
                trackId: s.currentTrack.id,
                title: s.currentTrack.title,
                artist: s.currentTrack.artist,
                playedAt: Date.now(),
                completionRatio: ratio,
                skippedEarly,
              },
              ...s.playHistory.filter((h) => h.trackId !== s.currentTrack.id),
            ].slice(0, 50);
          }

          return {
            tracks: exists ? s.tracks : [track, ...s.tracks],
            queue: s.queue.some((t) => t.id === track.id)
              ? s.queue
              : [...s.queue, track],
            currentTrack: track,
            isPlaying: true,
            positionSec: 0,
            audioPositionSec: null,
            videoPositionSec: null,
            resolvedStreamUrl: null,
            resolvedVideoId: null,
            streamDurationSec: null,
            audioDurationSec: null,
            videoDurationSec: null,
            routingStatus: "idle",
            queueMode: "recommended",
            mediaMode: track.mediaKind === "video" ? "video" : "audio",
            activeView: track.mediaKind === "video" ? "videos" : s.activeView,
            playHistory: nextHistory,
            artistWeights: nextWeights,
            totalPlaysCount: s.totalPlaysCount + 1,
          };
        }),

      togglePlay: () =>
        set((s) => {
          if (s.currentTrack.id === "empty-idle" || !s.currentTrack.sourceUri) {
            return { isPlaying: false };
          }
          return { isPlaying: !s.isPlaying };
        }),

      nextTrack: (opts) => {
        const s = get();
        const {
          queue,
          currentTrack,
          shuffle,
          repeatMode,
          autoplayEnabled,
          recommendedTracks,
          recommendationCandidates,
          queueMode,
        } = s;
        if (queue.length === 0 && recommendedTracks.length === 0 && s.tracks.length === 0) return;
        if (opts?.autoAdvance && repeatMode === "one") {
          set((state) => ({
            positionSec: 0,
            audioPositionSec: state.mediaMode === "audio" ? 0 : state.audioPositionSec,
            videoPositionSec: state.mediaMode === "video" ? 0 : state.videoPositionSec,
            isPlaying: true,
            lastSeekAt: Math.max(Date.now(), state.lastSeekAt + 1),
          }));
          return;
        }

        // Record completion / skip telemetry for the track we're leaving
        let nextHistory = s.playHistory;
        let nextWeights = s.artistWeights;
        if (currentTrack.id !== "empty-idle") {
          const dur = s.streamDurationSec || currentTrack.durationSec || 0;
          const ratio = dur > 0 ? Math.min(1, s.positionSec / dur) : 0.8;
          const skippedEarly = ratio < 0.25 && s.positionSec >= 1;
          const artistKey =
            currentTrack.artist.split(",")[0]?.trim().toLowerCase() || "unknown";
          const delta = skippedEarly ? -1.5 : ratio >= 0.7 ? 2 : 0.5;
          nextWeights = {
            ...s.artistWeights,
            [artistKey]: Math.max(-10, Math.min(20, (s.artistWeights[artistKey] ?? 0) + delta)),
          };
          nextHistory = [
            {
              trackId: currentTrack.id,
              title: currentTrack.title,
              artist: currentTrack.artist,
              playedAt: Date.now(),
              completionRatio: ratio,
              skippedEarly,
            },
            ...s.playHistory.filter((h) => h.trackId !== currentTrack.id),
          ].slice(0, 50);
        }

        const idx = queue.findIndex((t) => t.id === currentTrack.id);
        const recentIds = new Set(nextHistory.slice(0, 12).map((h) => h.trackId));
        recentIds.add(currentTrack.id);

        let chosenTrack: Track | undefined;
        let nextQueueMode = queueMode;

        // If in Song Radio and there are still upcoming radio tracks, advance through them first
        if (queueMode === "radio" && !shuffle && idx !== -1 && idx + 1 < queue.length) {
          chosenTrack = queue[idx + 1];
        } else if (autoplayEnabled && !shuffle && recommendedTracks.length > 0) {
          const recPick = recommendedTracks.find(
            (r) => !recentIds.has(r.track.id)
          );
          if (recPick) {
            chosenTrack = recPick.track;
            nextQueueMode = "recommended";
          }
        }

        if (!chosenTrack && queue.length > 0) {
          if (shuffle && queue.length > 1) {
            const pool = queue
              .map((_, i) => i)
              .filter((i) => i !== idx);
            chosenTrack = queue[pool[Math.floor(Math.random() * pool.length)]];
          } else {
            const nextIdx = (idx + 1) % queue.length;
            chosenTrack = queue[nextIdx];
          }
        }

        // Prevent manual skip from restarting the exact same song if other tracks exist
        if (!chosenTrack || chosenTrack.id === currentTrack.id) {
          const fallbackRec = recommendedTracks.find(
            (r) => r.track.id !== currentTrack.id && r.track.id !== "empty-idle"
          )?.track;
          const fallbackLib = s.tracks.find(
            (t) => t.id !== currentTrack.id && t.id !== "empty-idle"
          );
          const fallbackCand = recommendationCandidates.find(
            (t) => t.id !== currentTrack.id && t.id !== "empty-idle"
          );
          chosenTrack = fallbackRec ?? fallbackLib ?? fallbackCand ?? chosenTrack;
        }
        if (!chosenTrack) return;

        const likedIds = new Set(s.tracks.filter((t) => t.liked).map((t) => t.id));
        const reRanked =
          recommendationCandidates.length > 0
            ? rankRecommendations(recommendationCandidates, {
                selectedGenres: s.selectedGenres,
                artistWeights: nextWeights,
                playHistory: nextHistory,
                likedTrackIds: likedIds,
              })
            : recommendedTracks;

        set({
          tracks: s.tracks.some((t) => t.id === chosenTrack!.id)
            ? s.tracks
            : [chosenTrack, ...s.tracks],
          queue: queue.some((t) => t.id === chosenTrack!.id)
            ? queue
            : [...queue, chosenTrack],
          currentTrack: chosenTrack,
          positionSec: 0,
          audioPositionSec: null,
          videoPositionSec: null,
          isPlaying: true,
          resolvedStreamUrl: null,
          resolvedVideoId: null,
          streamDurationSec: null,
          audioDurationSec: null,
          videoDurationSec: null,
          routingStatus: "idle",
          queueMode: nextQueueMode,
          playHistory: nextHistory,
          artistWeights: nextWeights,
          recommendedTracks: reRanked,
        });
      },

      prevTrack: () => {
        const { queue, currentTrack, positionSec } = get();
        if (queue.length === 0) return;
        if (positionSec > 4) {
          set((state) => ({
            positionSec: 0,
            audioPositionSec: state.mediaMode === "audio" ? 0 : state.audioPositionSec,
            videoPositionSec: state.mediaMode === "video" ? 0 : state.videoPositionSec,
            lastSeekAt: Math.max(Date.now(), state.lastSeekAt + 1),
          }));
          return;
        }
        const idx = queue.findIndex((t) => t.id === currentTrack.id);
        const prevIdx = (idx - 1 + queue.length) % queue.length;
        set({
          currentTrack: queue[prevIdx],
          positionSec: 0,
          audioPositionSec: null,
          videoPositionSec: null,
          isPlaying: true,
          resolvedStreamUrl: null,
          resolvedVideoId: null,
          streamDurationSec: null,
          audioDurationSec: null,
          videoDurationSec: null,
          routingStatus: "idle",
        });
      },

      seek: (sec) => set((s) => {
        const positionSec = Math.max(
          0,
          Math.min(sec, s.streamDurationSec || s.currentTrack.durationSec || 0)
        );
        return {
          positionSec,
          audioPositionSec: s.mediaMode === "audio" ? positionSec : s.audioPositionSec,
          videoPositionSec: s.mediaMode === "video" ? positionSec : s.videoPositionSec,
          lastSeekAt: Math.max(Date.now(), s.lastSeekAt + 1),
        };
      }),

      setVolume: (vol) =>
        set({ volume: Math.max(0, Math.min(1, vol)), muted: false }),
      toggleMute: () => set((s) => ({ muted: !s.muted })),
      toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),
      cycleRepeat: () =>
        set((s) => ({
          repeatMode:
            s.repeatMode === "off"
              ? "all"
              : s.repeatMode === "all"
              ? "one"
              : "off",
        })),

      toggleLike: (trackId) =>
        set((s) => {
          const updatedTracks = s.tracks.map((t) =>
            t.id === trackId ? { ...t, liked: !t.liked } : t
          );
          const likedIds = updatedTracks.filter((t) => t.liked).map((t) => t.id);
          const hasLikedPl = s.playlists.some((p) => p.id === "pl-liked");
          const updatedPlaylists = hasLikedPl
            ? s.playlists.map((p) =>
                p.id === "pl-liked" ? { ...p, trackIds: likedIds } : p
              )
            : [
                {
                  id: "pl-liked",
                  name: "Liked Songs",
                  description: "Your liked songs across all sources",
                  coverUrl: s.currentTrack.coverUrl,
                  source: "mixed" as const,
                  trackIds: likedIds,
                },
                ...s.playlists,
              ];

          return {
            tracks: updatedTracks,
            playlists: updatedPlaylists,
            currentTrack:
              s.currentTrack.id === trackId
                ? { ...s.currentTrack, liked: !s.currentTrack.liked }
                : s.currentTrack,
          };
        }),

      setWasapiExclusive: (enabled) => set({ wasapiExclusive: enabled }),
      setActiveDevice: (deviceId) => set({ activeDeviceId: deviceId }),
      setDevices: (devices) =>
        set((s) => {
          const stillValid = devices.some((d) => d.id === s.activeDeviceId);
          const nextActive = stillValid
            ? s.activeDeviceId
            : devices.find((d) => d.isDefault)?.id ??
              devices[0]?.id ??
              s.activeDeviceId;
          return { devices, activeDeviceId: nextActive };
        }),
      setEqEnabled: (enabled) => set({ eqEnabled: enabled }),

      setEqBandGain: (index, gainDb) =>
        set((s) => ({
          eqPresetName: "Custom",
          eqBands: s.eqBands.map((b, i) =>
            i === index
              ? { ...b, gainDb: Math.max(-12, Math.min(12, gainDb)) }
              : b
          ),
        })),

      applyEqPreset: (name) => {
        const values = EQ_PRESETS[name];
        if (!values) return;
        set((s) => ({
          eqPresetName: name,
          eqBands: s.eqBands.map((b, i) => ({ ...b, gainDb: values[i] ?? 0 })),
        }));
      },

      setCrossfadeSec: (sec) => set({ crossfadeSec: sec }),
      connectSpotify: (user = "Spotify User") =>
        set({ spotifyConnected: true, spotifyUser: user }),
      disconnectSpotify: () =>
        set({ spotifyConnected: false, spotifyUser: null }),
      setSpotifyClientId: (id) => set({ spotifyClientId: id }),
      setRouteSpotifyViaYoutube: (enabled) =>
        set({ routeSpotifyViaYoutube: enabled }),
      setRoutingState: (
        routingStatus,
        resolvedStreamUrl = null,
        resolvedVideoId
      ) => set((s) => ({
        routingStatus,
        resolvedStreamUrl,
        resolvedVideoId: resolvedVideoId === undefined ? s.resolvedVideoId : resolvedVideoId,
      })),
      setStreamDurationSec: (duration, mode = "audio") => set((s) => ({
        streamDurationSec: s.mediaMode === mode ? duration : s.streamDurationSec,
        audioDurationSec: mode === "audio" ? duration : s.audioDurationSec,
        videoDurationSec: mode === "video" ? duration : s.videoDurationSec,
      })),
      setVideoQuality: (videoQuality) => set({ videoQuality }),
      switchToVideoMode: () =>
        set((s) => ({
          mediaMode: "video",
          activeView: "videos",
          videoPipOpen: false,
          audioPositionSec: s.mediaMode === "audio" ? s.positionSec : s.audioPositionSec,
          positionSec: s.mediaMode === "audio" ? (s.videoPositionSec ?? s.positionSec) : s.positionSec,
          videoPositionSec: s.videoPositionSec ?? s.positionSec,
          streamDurationSec: s.videoDurationSec,
          lastSeekAt: Math.max(Date.now(), s.lastSeekAt + 1),
        })),
      switchToAudioMode: () =>
        set((s) => ({
          mediaMode: "audio",
          activeView: "immersive",
          videoPipOpen: false,
          videoPositionSec: s.mediaMode === "video" ? s.positionSec : s.videoPositionSec,
          positionSec: s.mediaMode === "video" ? (s.audioPositionSec ?? s.positionSec) : s.positionSec,
          audioPositionSec: s.audioPositionSec ?? s.positionSec,
          streamDurationSec: s.audioDurationSec,
          lastSeekAt: Math.max(Date.now(), s.lastSeekAt + 1),
        })),

      mergeSpotifyLibrary: (user, newTracks, newPlaylists) =>
        set((s) => {
          const existingIds = new Set(s.tracks.map((t) => t.id));
          const dedupedTracks = [
            ...newTracks.filter((t) => !existingIds.has(t.id)),
            ...s.tracks,
          ];
          const existingPlIds = new Set(s.playlists.map((p) => p.id));
          const dedupedPls = [
            ...newPlaylists.filter((p) => !existingPlIds.has(p.id)),
            ...s.playlists,
          ];
          return {
            spotifyConnected: true,
            spotifyUser: user,
            tracks: dedupedTracks,
            queue: dedupedTracks,
            playlists: dedupedPls,
            currentTrack:
              s.currentTrack.id === "empty-idle" && dedupedTracks[0]
                ? dedupedTracks[0]
                : s.currentTrack,
          };
        }),

      addTracks: (newTracks) =>
        set((s) => {
          const existing = new Set(s.tracks.map((t) => t.id));
          const unique = newTracks.filter((t) => !existing.has(t.id));
          const merged = [...unique, ...s.tracks];
          return {
            tracks: merged,
            queue: merged,
            currentTrack:
              s.currentTrack.id === "empty-idle" && merged[0]
                ? merged[0]
                : s.currentTrack,
          };
        }),

      hydrateHomeFeed: (liveTracks) =>
        set((s) => {
          if (liveTracks.length === 0) return s;
          const existing = new Set(s.tracks.map((t) => t.id));
          const fresh = liveTracks.filter((t) => !existing.has(t.id));
          const merged = [...s.tracks, ...fresh];
          return {
            tracks: merged,
            queue: s.queue.length > 0 ? s.queue : merged,
            currentTrack:
              s.currentTrack.id === "empty-idle" ? merged[0] : s.currentTrack,
          };
        }),

      toggleGenre: (genreId) =>
        set((s) => {
          const exists = s.selectedGenres.includes(genreId);
          const nextGenres = exists
            ? s.selectedGenres.filter((g) => g !== genreId)
            : [...s.selectedGenres, genreId];
          const likedIds = new Set(
            s.tracks.filter((t) => t.liked).map((t) => t.id)
          );
          const ranked = rankRecommendations(s.recommendationCandidates, {
            selectedGenres: nextGenres,
            artistWeights: s.artistWeights,
            playHistory: s.playHistory,
            likedTrackIds: likedIds,
          });
          return {
            selectedGenres: nextGenres,
            recommendedTracks: ranked,
          };
        }),

      setAutoplayEnabled: (enabled) => set({ autoplayEnabled: enabled }),
      setDiscordRpcEnabled: (enabled) => set({ discordRpcEnabled: enabled }),
      setDiscordClientId: (id) => set({ discordClientId: id }),
      addListeningSeconds: (sec) =>
        set((s) => ({
          totalListeningSec: s.totalListeningSec + Math.max(0, sec),
        })),

      setRecommendationCandidates: (candidates) =>
        set((s) => {
          const likedIds = new Set(
            s.tracks.filter((t) => t.liked).map((t) => t.id)
          );
          const ranked = rankRecommendations(candidates, {
            selectedGenres: s.selectedGenres,
            artistWeights: s.artistWeights,
            playHistory: s.playHistory,
            likedTrackIds: likedIds,
          });
          return {
            recommendationCandidates: candidates,
            recommendedTracks: ranked,
          };
        }),

      startSongRadio: (seedTrack, radioTracks) =>
        set((s) => {
          const seen = new Set<string>([seedTrack.id]);
          const cleanRadio = radioTracks.filter((t) => {
            if (seen.has(t.id)) return false;
            seen.add(t.id);
            return true;
          });
          const nextQueue = [seedTrack, ...cleanRadio];
          const existingIds = new Set(s.tracks.map((t) => t.id));
          const newToLibrary = nextQueue.filter((t) => !existingIds.has(t.id));
          return {
            tracks: [...s.tracks, ...newToLibrary],
            queue: nextQueue,
            currentTrack: seedTrack,
            isPlaying: true,
            positionSec: 0,
            audioPositionSec: null,
            videoPositionSec: null,
            resolvedStreamUrl: null,
            resolvedVideoId: null,
            streamDurationSec: null,
            audioDurationSec: null,
            videoDurationSec: null,
            routingStatus: "idle",
            rightPanelOpen: true,
            rightPanelTab: "queue",
            queueMode: "radio",
          };
        }),

      appendAutoplayTracks: (relatedTracks) =>
        set((s) => {
          if (!s.autoplayEnabled || relatedTracks.length === 0) return s;
          const queueIds = new Set(s.queue.map((t) => t.id));
          const recentIds = new Set(s.playHistory.slice(0, 20).map((h) => h.trackId));
          const additions = relatedTracks.filter(
            (t) => !queueIds.has(t.id) && !recentIds.has(t.id)
          );
          if (additions.length === 0) return s;
          return {
            queue: [...s.queue, ...additions.slice(0, 6)],
          };
        }),

      tickSimulation: () => {
        const { isPlaying, positionSec, currentTrack, nextTrack, resolvedStreamUrl } =
          get();
        if (!isPlaying) return;
        if (currentTrack.id === "empty-idle" || !currentTrack.sourceUri) {
          set({ isPlaying: false });
          return;
        }
        const t = Date.now() * 0.004;
        const fftBins = Array.from({ length: 32 }, (_, i) => {
          const wave =
            Math.sin(t + i * 0.45) * 0.25 +
            Math.cos(t * 1.7 - i * 0.22) * 0.2 +
            0.48;
          return Math.max(0.06, Math.min(1, wave * (1 - i / 48)));
        });
        if (resolvedStreamUrl || get().mediaMode === "video") {
          set({ fftBins });
          return;
        }
        if (currentTrack.durationSec > 0 && positionSec + 0.25 >= currentTrack.durationSec) {
          nextTrack();
          set({ fftBins });
        } else {
          set({ positionSec: positionSec + 0.25, fftBins });
        }
      },
    }),
    {
      name: "layam-player-storage",
      storage: createPlayerStorage(),
      version: 1,
      migrate: (saved) => {
        const value = { ...(saved as Record<string, unknown>) };
        delete value.authUser;
        delete value.authToken;
        return value;
      },
      partialize: (s) => ({
        tracks: s.tracks,
        playlists: s.playlists,
        volume: s.volume,
        eqEnabled: s.eqEnabled,
        eqPresetName: s.eqPresetName,
        eqBands: s.eqBands,
        crossfadeSec: s.crossfadeSec,
        wasapiExclusive: s.wasapiExclusive,
        videoQuality: s.videoQuality,
        spotifyConnected: s.spotifyConnected,
        spotifyUser: s.spotifyUser,
        spotifyClientId: s.spotifyClientId,
        routeSpotifyViaYoutube: s.routeSpotifyViaYoutube,
        selectedGenres: s.selectedGenres,
        artistWeights: s.artistWeights,
        playHistory: s.playHistory,
        autoplayEnabled: s.autoplayEnabled,
        discordRpcEnabled: s.discordRpcEnabled,
        discordClientId: s.discordClientId,
        totalListeningSec: s.totalListeningSec,
        totalPlaysCount: s.totalPlaysCount,
      }),
    }
  )
);
