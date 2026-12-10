import { importLocalFile, resolveLocalFile } from "./services/localFiles";
import { recordDiagnostic } from "./services/diagnosticLog";
import { startNativePlayback } from "./services/nativePlayback";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Headphones,
  Heart,
  Home,
  Keyboard,
  ListEnd,
  ListPlus,
  Minus,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Radio,
  Search,
  Settings,
  Square,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { ChangeEvent, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LiquidGlassButton } from "./components/glass/LiquidGlassButton";
import { LiquidLogo3D } from "./components/glass/LiquidLogo3D";
import {
  CelebrationBurst,
  DestinationPulse,
  ShortcutsModal,
  UndoToast,
} from "./components/glass/MotionPrimitives";
import { RollingNumber } from "./components/glass/RollingNumber";
import { TrackSkeleton } from "./components/glass/TrackSkeleton";
import { extractPaletteFromImageUrl } from "./components/glass/thumbnailPalette";
import { MobileBottomNav } from "./components/navigation/MobileBottomNav";
import { FloatingLiquidDock } from "./components/player/FloatingLiquidDock";
import { PlaybackBackdrop } from "./components/player/PlaybackBackdrop";
import { NowPlayingPanel } from "./components/player/NowPlayingPanel";
import { MiniPipPlayer } from "./components/video/MiniPipPlayer";
import {
  buildDiscordPresencePayload,
  clearDiscordPresence,
  syncDiscordPresence,
} from "./services/discordRpc";
import {
  resolveGlobalShortcut,
  SHORTCUT_GROUPS,
} from "./services/keyboardShortcuts";
import { fetchSyncedLyrics } from "./services/lyricsService";
import { GENRE_CATALOG } from "./services/recommendationEngine";
import { selectUpcomingTrack } from "./services/playbackQueue";
import { PlaybackTimingProbe } from "./services/playbackMetrics";
import {
  buildSpotifyAuthUrl,
  exchangeSpotifyCode,
  fetchSpotifyLibrary,
} from "./services/spotifyAuth";
import {
  getApiBase,
  isTauriRuntime,
  nativeCloseWindow,
  nativeMinimizeWindow,
  nativePickFolder,
  nativeScanLosslessFolder,
  nativeSetEq,
  nativeToggleMaximizeWindow,
} from "./services/tauriBridge";
import {
  applyWebEq,
  attachAudioDsp,
  AudioDeckId,
  rampCrossfade,
  rampMasterGain,
  resumeAudioDsp,
  setDeckGain,
  setMasterGain,
} from "./services/webAudioDsp";
import { useShallow } from "zustand/react/shallow";
import {
  cancelPendingPrefetch,
  prefetchTrackRoute,
  resolveSpotifyTrackToYoutube,
  resolveTrackVideoRoute,
} from "./services/ytRouteResolver";
import { usePlayerStore } from "./store/playerStore";
import {
  LibraryUndoSnapshot,
  SortByOption,
  Track,
  UiToastState,
} from "./types/music";

const ImmersiveVisualizer = lazy(() =>
  import("./components/player/ImmersiveVisualizer").then((m) => ({
    default: m.ImmersiveVisualizer,
  }))
);
const AmbientVideoPlayer = lazy(() =>
  import("./components/video/AmbientVideoPlayer").then((m) => ({
    default: m.AmbientVideoPlayer,
  }))
);
const EqualizerDialog = lazy(() =>
  import("./components/modals/EqualizerDialog").then((m) => ({
    default: m.EqualizerDialog,
  }))
);
const AudioDeviceDialog = lazy(() =>
  import("./components/modals/AudioDeviceDialog").then((m) => ({
    default: m.AudioDeviceDialog,
  }))
);
const SpotifyConnectDialog = lazy(() =>
  import("./components/modals/SpotifyConnectDialog").then((m) => ({
    default: m.SpotifyConnectDialog,
  }))
);
const AuthDialog = lazy(() =>
  import("./components/modals/AuthDialog").then((m) => ({
    default: m.AuthDialog,
  }))
);
const ProfileView = lazy(() =>
  import("./components/profile/ProfileView").then((m) => ({
    default: m.ProfileView,
  }))
);
const SettingsView = lazy(() =>
  import("./components/settings/SettingsView").then((m) => ({
    default: m.SettingsView,
  }))
);

function formatDurationTotal(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hrs > 0) return `${hrs} hr ${mins} min`;
  return `${mins} min`;
}

export default function App() {
  const {
    activeView,
    viewHistory,
    viewHistoryIndex,
    tracks,
    playlists,
    queue,
    currentTrack,
    isPlaying,
    searchQuery,
    authUser,
    spotifyUser,
    wasapiExclusive,
    rightPanelOpen,
    rightPanelTab,
    libraryFilter,
    librarySortBy,
    feedFilter,
    selectedPlaylistId,
    mediaMode,
    videoTheaterMode,
    extractedPalette,
    spotifyClientId,
    resolvedStreamUrl,
    volume,
    muted,
    playbackRate,
    sleepTimerEndsAt,
    lastSeekAt,
    eqEnabled,
    eqBands,
    selectedGenres,
    artistWeights,
    autoplayEnabled,
    recommendedTracks,
    discordRpcEnabled,
    discordClientId,
    streamDurationSec,
    setActiveView,
    goBackView,
    goForwardView,
    setSearchQuery,
    setRightPanelOpen,
    setRightPanelTab,
    setLibraryFilter,
    setLibrarySortBy,
    setFeedFilter,
    setSelectedPlaylistId,
    setExtractedPalette,
    setLyrics,
    setPositionFromAudio,
    setStreamDurationSec,
    setRoutingState,
    mergeSpotifyLibrary,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    enqueueTrack,
    removeFromQueue,
    moveQueueItem,
    clearQueue,
    saveQueueAsPlaylist,
    restoreLibrarySnapshot,
    playTrack,
    togglePlay,
    nextTrack,
    prevTrack,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    toggleLike,
    clearSleepTimer,
    addTracks,
    hydrateHomeFeed,
    toggleGenre,
    setAutoplayEnabled,
    addListeningSeconds,
    setRecommendationCandidates,
    startSongRadio,
    appendAutoplayTracks,
  } = usePlayerStore(
    useShallow((s) => ({
      activeView: s.activeView,
      viewHistory: s.viewHistory,
      viewHistoryIndex: s.viewHistoryIndex,
      tracks: s.tracks,
      playlists: s.playlists,
      queue: s.queue,
      currentTrack: s.currentTrack,
      isPlaying: s.isPlaying,
      searchQuery: s.searchQuery,
      authUser: s.authUser,
      spotifyUser: s.spotifyUser,
      wasapiExclusive: s.wasapiExclusive,
      activeDeviceId: s.activeDeviceId,
      rightPanelOpen: s.rightPanelOpen,
      rightPanelTab: s.rightPanelTab,
      libraryFilter: s.libraryFilter,
      librarySortBy: s.librarySortBy,
      feedFilter: s.feedFilter,
      selectedPlaylistId: s.selectedPlaylistId,
      mediaMode: s.mediaMode,
      videoTheaterMode: s.videoTheaterMode,
      extractedPalette: s.extractedPalette,
      spotifyClientId: s.spotifyClientId,
      resolvedStreamUrl: s.resolvedStreamUrl,
      volume: s.volume,
      muted: s.muted,
      playbackRate: s.playbackRate,
      sleepTimerEndsAt: s.sleepTimerEndsAt,
      lastSeekAt: s.lastSeekAt,
      eqEnabled: s.eqEnabled,
      eqBands: s.eqBands,
      selectedGenres: s.selectedGenres,
      artistWeights: s.artistWeights,
      autoplayEnabled: s.autoplayEnabled,
      recommendedTracks: s.recommendedTracks,
      discordRpcEnabled: s.discordRpcEnabled,
      discordClientId: s.discordClientId,
      streamDurationSec: s.streamDurationSec,
      setActiveView: s.setActiveView,
      goBackView: s.goBackView,
      goForwardView: s.goForwardView,
      setSearchQuery: s.setSearchQuery,
      setRightPanelOpen: s.setRightPanelOpen,
      setRightPanelTab: s.setRightPanelTab,
      setLibraryFilter: s.setLibraryFilter,
      setLibrarySortBy: s.setLibrarySortBy,
      setFeedFilter: s.setFeedFilter,
      setSelectedPlaylistId: s.setSelectedPlaylistId,
      setExtractedPalette: s.setExtractedPalette,
      setLyrics: s.setLyrics,
      setPositionFromAudio: s.setPositionFromAudio,
      setStreamDurationSec: s.setStreamDurationSec,
      setRoutingState: s.setRoutingState,
      mergeSpotifyLibrary: s.mergeSpotifyLibrary,
      createPlaylist: s.createPlaylist,
      renamePlaylist: s.renamePlaylist,
      deletePlaylist: s.deletePlaylist,
      addTrackToPlaylist: s.addTrackToPlaylist,
      removeTrackFromPlaylist: s.removeTrackFromPlaylist,
      enqueueTrack: s.enqueueTrack,
      removeFromQueue: s.removeFromQueue,
      moveQueueItem: s.moveQueueItem,
      clearQueue: s.clearQueue,
      saveQueueAsPlaylist: s.saveQueueAsPlaylist,
      restoreLibrarySnapshot: s.restoreLibrarySnapshot,
      playTrack: s.playTrack,
      togglePlay: s.togglePlay,
      nextTrack: s.nextTrack,
      prevTrack: s.prevTrack,
      seek: s.seek,
      setVolume: s.setVolume,
      toggleMute: s.toggleMute,
      toggleShuffle: s.toggleShuffle,
      cycleRepeat: s.cycleRepeat,
      toggleLike: s.toggleLike,
      clearSleepTimer: s.clearSleepTimer,
      addTracks: s.addTracks,
      hydrateHomeFeed: s.hydrateHomeFeed,
      toggleGenre: s.toggleGenre,
      setAutoplayEnabled: s.setAutoplayEnabled,
      addListeningSeconds: s.addListeningSeconds,
      setRecommendationCandidates: s.setRecommendationCandidates,
      startSongRadio: s.startSongRadio,
      appendAutoplayTracks: s.appendAutoplayTracks,
    }))
  );

  const [eqOpen, setEqOpen] = useState(false);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [spotifyOpen, setSpotifyOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [loadingHome, setLoadingHome] = useState(() => tracks.length === 0);
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchingOnline, setSearchingOnline] = useState(false);
  const [searchShake, setSearchShake] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [showCreatePl, setShowCreatePl] = useState(false);
  const [playlistFormShake, setPlaylistFormShake] = useState(false);
  const [editingPlaylistId, setEditingPlaylistId] = useState<string | null>(null);
  const [editingPlaylistName, setEditingPlaylistName] = useState("");
  const [loadingDiscover, setLoadingDiscover] = useState(false);
  const [uiToast, setUiToast] = useState<UiToastState | null>(null);
  const [queuePulse, setQueuePulse] = useState(false);
  const [libraryPulse, setLibraryPulse] = useState(false);
  const [celebrationLabel, setCelebrationLabel] = useState<string | null>(null);

  const primaryAudioRef = useRef<HTMLAudioElement | null>(null);
  const secondaryAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeDeckRef = useRef<AudioDeckId>("primary");
  const loadedStreamsRef = useRef<Record<AudioDeckId, string | null>>({
    primary: null,
    secondary: null,
  });
  const crossfadeInProgressRef = useRef(false);
  const crossfadeCleanupTimerRef = useRef<number | null>(null);
  const crossfadedStreamRef = useRef<{
    trackId: string;
    streamUrl: string;
    videoId: string | null;
  } | null>(null);
  const retryingRouteRef = useRef<string | null>(null);
  const failedRouteRef = useRef<{ trackId: string; attempted: boolean } | null>(null);
  const preparedNextRef = useRef<{
    currentId: string;
    nextId: string;
    deck: AudioDeckId;
    streamUrl: string;
    videoId: string | null;
  } | null>(null);
  const playbackTimingRef = useRef(new PlaybackTimingProbe());
  const sleepFadeTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const getDeckEl = useCallback((deck: AudioDeckId): HTMLAudioElement | null => {
    return deck === "primary" ? primaryAudioRef.current : secondaryAudioRef.current;
  }, []);

  useEffect(() => {
    retryingRouteRef.current = null;
    failedRouteRef.current = null;
  }, [currentTrack]);

  useEffect(() => {
    if (isPlaying && currentTrack.id !== "empty-idle") {
      playbackTimingRef.current.begin(currentTrack.id, currentTrack.source);
    }
  }, [currentTrack.id, currentTrack.source, isPlaying]);

  const showToast = useCallback(
    (
      message: string,
      opts?: {
        tone?: "info" | "success" | "error";
        actionLabel?: string;
        undoSnapshot?: LibraryUndoSnapshot;
        durationMs?: number;
      }
    ) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setUiToast({
        id,
        message,
        tone: opts?.tone ?? "info",
        actionLabel: opts?.actionLabel,
        undoSnapshot: opts?.undoSnapshot,
      });
      toastTimerRef.current = window.setTimeout(() => {
        setUiToast((prev) => (prev?.id === id ? null : prev));
      }, opts?.durationMs ?? 5000);
    },
    []
  );

  const captureSnapshot = useCallback((): LibraryUndoSnapshot => {
    const s = usePlayerStore.getState();
    return {
      tracks: s.tracks,
      playlists: s.playlists,
      queue: s.queue,
      selectedPlaylistId: s.selectedPlaylistId,
    };
  }, []);

  const triggerQueuePulse = useCallback(() => {
    setQueuePulse(true);
    window.setTimeout(() => setQueuePulse(false), 380);
  }, []);

  const triggerLibraryPulse = useCallback(() => {
    setLibraryPulse(true);
    window.setTimeout(() => setLibraryPulse(false), 380);
  }, []);

  const triggerCelebration = useCallback((label: string) => {
    setCelebrationLabel(label);
    window.setTimeout(() => {
      setCelebrationLabel((cur) => (cur === label ? null : cur));
    }, 2400);
  }, []);

  // Hydrate live trending music on fresh start (zero demo data)
  useEffect(() => {
    if (tracks.length > 0) {
      setLoadingHome(false);
      return;
    }
    let cancelled = false;
    setLoadingHome(true);
    getApiBase()
      .then((base) => fetch(`${base}/api/yt/home`))
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { tracks?: Track[] } | null) => {
        if (!cancelled && data?.tracks?.length) {
          hydrateHomeFeed(data.tracks);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          recordDiagnostic("home feed", error instanceof Error ? error.message : "Home feed unavailable");
          showToast(error instanceof Error ? error.message : "Home feed unavailable", { tone: "error" });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingHome(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tracks.length, hydrateHomeFeed, showToast]);

  // Fetch & score genre-based Spotify-style recommendations
  const genresKey = selectedGenres.join(",");
  useEffect(() => {
    let cancelled = false;
    setLoadingDiscover(true);
    const topArtists = Object.entries(artistWeights)
      .filter(([, w]) => w > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([name]) => name);

    const params = new URLSearchParams();
    if (genresKey) params.set("genres", genresKey);
    if (topArtists.length > 0) params.set("artists", topArtists.join(","));

    getApiBase()
      .then((base) => fetch(`${base}/api/yt/discover?${params.toString()}`))
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { tracks?: Array<Track & { genreTag?: string }> } | null) => {
        if (!cancelled && data?.tracks?.length) {
          setRecommendationCandidates(data.tracks);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingDiscover(false);
      });

    return () => {
      cancelled = true;
    };
  }, [genresKey, setRecommendationCandidates]);

  // Endless Radio Autoplay: refill queue when reaching the final track
  useEffect(() => {
    if (
      !autoplayEnabled ||
      currentTrack.id === "empty-idle" ||
      queue.length === 0
    ) {
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    if (idx === -1 || idx < queue.length - 1) return;

    let cancelled = false;
    const ytId = currentTrack.sourceUri.startsWith("yt://")
      ? currentTrack.sourceUri.replace("yt://", "")
      : "";
    const params = new URLSearchParams({
      videoId: ytId,
      title: currentTrack.title,
      artist: currentTrack.artist,
    });
    getApiBase()
      .then((base) => fetch(`${base}/api/yt/related?${params.toString()}`))
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { tracks?: Track[] } | null) => {
        if (!cancelled && data?.tracks?.length) {
          appendAutoplayTracks(data.tracks);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [autoplayEnabled, currentTrack.id, queue.length, appendAutoplayTracks]);

  const handleStartSongRadio = async (seed: Track) => {
    try {
      const base = await getApiBase();
      const ytId = seed.sourceUri.startsWith("yt://")
        ? seed.sourceUri.replace("yt://", "")
        : "";
      const params = new URLSearchParams({
        videoId: ytId,
        title: seed.title,
        artist: seed.artist,
      });
      const resp = await fetch(`${base}/api/yt/related?${params.toString()}`);
      const data = resp.ok ? ((await resp.json()) as { tracks?: Track[] }) : null;
      const radioTracks = data?.tracks ?? [];
      startSongRadio(seed, radioTracks);
      const resolved = await resolveSpotifyTrackToYoutube(seed);
      if (resolved?.streamUrl) {
        setRoutingState("routed", resolved.streamUrl, resolved.videoId);
      }
    } catch {
      void handleSelectTrack(seed);
    }
  };

  // Live debounced online song search (YouTube Music Ad-Free)
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchingOnline(false);
      return;
    }
    let cancelled = false;
    setSearchingOnline(true);
    const timer = window.setTimeout(async () => {
      try {
        const base = await getApiBase();
        const resp = await fetch(`${base}/api/yt/search?q=${encodeURIComponent(q)}`);
        const data = (await resp.json()) as { tracks?: Track[] };
        if (!cancelled) setSearchResults(data.tracks ?? []);
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearchingOnline(false);
      }
    }, 380);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  // Handle Spotify OAuth 2.0 PKCE handoff & /callback?code=...
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connectCid = params.get("spotify_connect_cid");
    if (connectCid) {
      const redirectUri = `${window.location.origin}/callback`;
      usePlayerStore.getState().setSpotifyClientId(connectCid);
      window.history.replaceState({}, document.title, "/");
      buildSpotifyAuthUrl(connectCid, redirectUri).then(({ url, verifier }) => {
        sessionStorage.setItem("glarva_pkce_verifier", verifier);
        sessionStorage.setItem("glarva_pkce_redirect", redirectUri);
        window.location.assign(url);
      }).catch((error) => {
        recordDiagnostic("spotify login", error instanceof Error ? error.message : "Authorization could not start");
        showToast("Spotify sign-in could not start. Check the Client ID.", { tone: "error" });
      });
      return;
    }

    const code = params.get("code");
    const verifier = sessionStorage.getItem("glarva_pkce_verifier");
    const redirect = sessionStorage.getItem("glarva_pkce_redirect");
    if (!code || !verifier || !redirect || !spotifyClientId) return;

    sessionStorage.removeItem("glarva_pkce_verifier");
    sessionStorage.removeItem("glarva_pkce_redirect");
    window.history.replaceState({}, document.title, "/");
    exchangeSpotifyCode(spotifyClientId, code, verifier, redirect)
      .then((bundle) => fetchSpotifyLibrary(bundle.accessToken))
      .then((lib) => mergeSpotifyLibrary(lib.displayName, lib.tracks, lib.playlists))
      .catch((error) => {
        recordDiagnostic("spotify login", error instanceof Error ? error.message : "Library import failed");
        showToast("Spotify sign-in or library import failed. Check Settings for the diagnostic log.", { tone: "error" });
      });
  }, [spotifyClientId, mergeSpotifyLibrary, showToast]);

  const cancelOngoingCrossfade = useCallback(() => {
    if (crossfadeCleanupTimerRef.current) {
      window.clearTimeout(crossfadeCleanupTimerRef.current);
      crossfadeCleanupTimerRef.current = null;
    }
    if (crossfadeInProgressRef.current) {
      const activeDeck = activeDeckRef.current;
      const otherDeck: AudioDeckId = activeDeck === "primary" ? "secondary" : "primary";
      const otherEl = getDeckEl(otherDeck);
      if (otherEl) {
        otherEl.pause();
        otherEl.removeAttribute("src");
        otherEl.load();
      }
      loadedStreamsRef.current[otherDeck] = null;
      setDeckGain(activeDeck, 1);
      setDeckGain(otherDeck, 0);
      crossfadeInProgressRef.current = false;
    }
  }, [getDeckEl]);

  // Auto-resolve audio stream when playing an audio track (guarded against rapid skips & crossfade handoff)
  useEffect(() => {
    if (!isPlaying || mediaMode === "video" || resolvedStreamUrl || !currentTrack.sourceUri ||
      retryingRouteRef.current === currentTrack.id) {
      return;
    }
    if (currentTrack.source === "local" && !currentTrack.sourceUri.startsWith("blob:") && !currentTrack.sourceUri.startsWith("layam-file:")) return;
    const handoff = crossfadedStreamRef.current;
    if (handoff && handoff.trackId === currentTrack.id) {
      playbackTimingRef.current.routeReady(currentTrack.id);
      setRoutingState("routed", handoff.streamUrl, handoff.videoId);
      return;
    }
    if (currentTrack.sourceUri.startsWith("blob:") || currentTrack.sourceUri.startsWith("layam-file:")) {
      let active = true;
      void resolveLocalFile(currentTrack.sourceUri).then((url) => {
        if (active) {
          playbackTimingRef.current.routeReady(currentTrack.id);
          setRoutingState("routed", url, null);
        }
      }).catch((error) => {
        if (active) {
          recordDiagnostic("local playback", String(error), { source: currentTrack.source });
          setRoutingState("fallback", null, null);
          showToast(String(error), { tone: "error" });
        }
      });
      return () => { active = false; };
    }
    let cancelled = false;
    const targetTrackId = currentTrack.id;
    setRoutingState("resolving", null, null);
    resolveSpotifyTrackToYoutube(currentTrack).then((resolved) => {
      if (cancelled || usePlayerStore.getState().currentTrack.id !== targetTrackId) {
        return;
      }
      if (resolved?.streamUrl) {
        playbackTimingRef.current.routeReady(targetTrackId);
        setRoutingState("routed", resolved.streamUrl, resolved.videoId);
      } else {
        recordDiagnostic("audio route", "No playable stream was found", { source: currentTrack.source });
        setRoutingState("fallback", null, null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isPlaying, mediaMode, resolvedStreamUrl, currentTrack, setRoutingState]);

  // Warm the selected song while idle so the first Play press has a ready route.
  useEffect(() => {
    if (isPlaying || currentTrack.id === "empty-idle" || currentTrack.mediaKind === "video") return;
    const timer = window.setTimeout(() => prefetchTrackRoute(currentTrack), 450);
    return () => window.clearTimeout(timer);
  }, [isPlaying, currentTrack.id, currentTrack.mediaKind, currentTrack.sourceUri]);

  // Background pre-resolve music video 1.5s after audio starts so switching to Video is instant
  const preResolvedVideoTracksRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (
      !isPlaying ||
      mediaMode !== "audio" ||
      !resolvedStreamUrl ||
      currentTrack.id === "empty-idle" ||
      currentTrack.video?.streamUrl ||
      preResolvedVideoTracksRef.current.has(currentTrack.id)
    ) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      preResolvedVideoTracksRef.current.add(currentTrack.id);
      const qHeight = parseInt(usePlayerStore.getState().videoQuality, 10) || 720;
      void resolveTrackVideoRoute(currentTrack, qHeight, controller.signal);
    }, 1500);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    isPlaying,
    mediaMode,
    resolvedStreamUrl,
    currentTrack.id,
    currentTrack.artist,
    currentTrack.title,
    currentTrack.durationSec,
    currentTrack.video?.streamUrl,
  ]);

  // Sync Web Audio 10-band EQ & Native Rust EQ
  useEffect(() => {
    const gains = eqBands.map((b) => b.gainDb);
    applyWebEq(eqEnabled, gains);
    void nativeSetEq(eqEnabled, gains);
  }, [eqEnabled, eqBands]);

  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | undefined;
    void startNativePlayback((message) => {
      recordDiagnostic("native playback", message);
      showToast(message, { tone: "error" });
    }).then((fn) => {
      if (disposed) fn(); else cleanup = fn;
    }).catch((error) => {
      recordDiagnostic("native playback", String(error));
      showToast(String(error), { tone: "error" });
    });
    return () => { disposed = true; cleanup?.(); };
  }, [showToast]);

  // Restore Web Audio master gain whenever playback starts or resumes (e.g. after sleep fade)
  useEffect(() => {
    if (isPlaying) {
      if (sleepFadeTimerRef.current) {
        window.clearTimeout(sleepFadeTimerRef.current);
        sleepFadeTimerRef.current = null;
      }
      setMasterGain(1);
    }
  }, [isPlaying]);

  // Sleep Timer countdown (15m-60m): smoothly ramp masterGain to 0 then pause without mutating volume
  useEffect(() => {
    if (!sleepTimerEndsAt) return;
    const checkExpiry = () => {
      if (Date.now() < sleepTimerEndsAt) return;
      window.clearInterval(id);
      rampMasterGain(0, 0.8);
      clearSleepTimer();
      sleepFadeTimerRef.current = window.setTimeout(() => {
        usePlayerStore.setState({ isPlaying: false });
        sleepFadeTimerRef.current = null;
      }, 820);
      showToast("Sleep timer faded out and paused playback.", { tone: "info" });
    };
    const id = window.setInterval(checkExpiry, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimerEndsAt, clearSleepTimer, showToast]);

  // Sync resolved audio stream with dual-deck <audio> playback bridge + Web Audio DSP + playbackRate
  useEffect(() => {
    const activeDeck = activeDeckRef.current;
    const el = getDeckEl(activeDeck);
    if (!el) return;

    if (mediaMode === "video") {
      el.pause();
      cancelOngoingCrossfade();
      return;
    }

    el.volume = muted ? 0 : volume;
    el.playbackRate = playbackRate;

    const handoffPending =
      !resolvedStreamUrl &&
      crossfadedStreamRef.current?.trackId === currentTrack.id;
    if (handoffPending) {
      return;
    }
    if (resolvedStreamUrl && crossfadedStreamRef.current?.trackId === currentTrack.id &&
        crossfadedStreamRef.current.streamUrl === resolvedStreamUrl) {
      crossfadedStreamRef.current = null;
    }

    if (!resolvedStreamUrl) {
      cancelOngoingCrossfade();
      el.pause();
      if (loadedStreamsRef.current[activeDeck] !== null) {
        loadedStreamsRef.current[activeDeck] = null;
        el.removeAttribute("src");
        el.load();
      }
      return;
    }

    if (loadedStreamsRef.current[activeDeck] !== resolvedStreamUrl) {
      cancelOngoingCrossfade();
      loadedStreamsRef.current[activeDeck] = resolvedStreamUrl;
      el.src = resolvedStreamUrl;
      el.load();
      el.playbackRate = playbackRate;
      attachAudioDsp(el, activeDeck);
      setDeckGain(activeDeck, 1);
      applyWebEq(eqEnabled, eqBands.map((b) => b.gainDb));
    }

    if (isPlaying) {
      resumeAudioDsp();
      setMasterGain(1);
      if (el.paused) {
        void el.play().catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
          recordDiagnostic("audio playback", error instanceof Error ? error.message : "Play request failed", {
            source: currentTrack.source,
          });
          if (error instanceof DOMException && error.name === "NotAllowedError") {
            usePlayerStore.setState({ isPlaying: false });
            showToast("Press Play to start audio in this browser.", { tone: "error" });
          }
        });
      }
    } else {
      el.pause();
    }
  }, [
    resolvedStreamUrl,
    isPlaying,
    volume,
    muted,
    playbackRate,
    mediaMode,
    eqEnabled,
    eqBands,
    currentTrack.id,
    getDeckEl,
    cancelOngoingCrossfade,
    showToast,
  ]);

  // Apply manual seeks directly to active <audio> deck
  useEffect(() => {
    const activeDeck = activeDeckRef.current;
    const el = getDeckEl(activeDeck);
    if (!el || !lastSeekAt || mediaMode === "video" || !resolvedStreamUrl) return;
    const target = usePlayerStore.getState().positionSec;
    if (Number.isFinite(el.duration) && el.duration > 0) {
      el.currentTime = Math.max(0, Math.min(target, Math.max(0, el.duration - 0.25)));
    } else {
      el.currentTime = Math.max(0, target);
    }
    if (usePlayerStore.getState().isPlaying && el.paused) {
      el.play().catch(() => {});
    }
  }, [lastSeekAt, mediaMode, resolvedStreamUrl, getDeckEl]);

  // Fetch real synced lyrics from LRCLIB
  useEffect(() => {
    if (!currentTrack.title || currentTrack.id === "empty-idle") return;
    let cancelled = false;
    setLyrics([{ timeSec: 0, text: "Loading synced lyrics…" }]);
    fetchSyncedLyrics(currentTrack.artist, currentTrack.title).then((lines) => {
      if (!cancelled) setLyrics(lines);
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrack.id, currentTrack.artist, currentTrack.title, setLyrics]);

  // Accumulate active listening seconds for Profile analytics
  useEffect(() => {
    if (!isPlaying || currentTrack.id === "empty-idle") return;
    const id = window.setInterval(() => {
      addListeningSeconds(1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, currentTrack.id, addListeningSeconds]);

  // Sync Discord Rich Presence on track/playback/mode/seek changes
  useEffect(() => {
    if (!discordRpcEnabled || !discordClientId.trim() || currentTrack.id === "empty-idle") {
      if (discordClientId.trim()) {
        void clearDiscordPresence(discordClientId);
      }
      return;
    }
    const timer = window.setTimeout(() => {
      const state = usePlayerStore.getState();
      const payload = buildDiscordPresencePayload({
        clientId: discordClientId,
        track: currentTrack,
        isPlaying,
        positionSec: state.positionSec,
        durationSec: streamDurationSec || currentTrack.durationSec,
        mediaMode,
      });
      void syncDiscordPresence(payload);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    discordRpcEnabled,
    discordClientId,
    currentTrack,
    isPlaying,
    mediaMode,
    lastSeekAt,
    streamDurationSec,
  ]);

  // Extract adaptive ambient palette from current song's thumbnail
  useEffect(() => {
    if (!currentTrack.coverUrl || currentTrack.coverUrl === "/layam-logo.svg") return;
    let cancelled = false;
    extractPaletteFromImageUrl(
      currentTrack.coverUrl,
      currentTrack.accentColors
    ).then((palette) => {
      if (!cancelled) setExtractedPalette(palette);
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrack.id, currentTrack.coverUrl, currentTrack.accentColors, setExtractedPalette]);

  // Unified focus-safe global keyboard shortcuts (single-owner with AmbientVideoPlayer)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const action = resolveGlobalShortcut(
        {
          key: e.key,
          shiftKey: e.shiftKey,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          altKey: e.altKey,
        },
        {
          tagName: target?.tagName ?? "",
          isContentEditable: Boolean(target?.isContentEditable),
          hasOpenDialog: Boolean(document.querySelector("dialog[open]")),
          hasShortcutsModal: shortcutsOpen,
          activeView,
        }
      );
      if (!action) return;

      const state = usePlayerStore.getState();
      switch (action.type) {
        case "focus_search":
          e.preventDefault();
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
          break;
        case "toggle_shortcuts_modal":
          e.preventDefault();
          setShortcutsOpen((prev) => !prev);
          break;
        case "escape":
          if (shortcutsOpen) {
            e.preventDefault();
            setShortcutsOpen(false);
          } else if (editingPlaylistId) {
            e.preventDefault();
            setEditingPlaylistId(null);
          } else if (showCreatePl) {
            e.preventDefault();
            setShowCreatePl(false);
          } else if (rightPanelOpen && window.innerWidth < 1024) {
            e.preventDefault();
            setRightPanelOpen(false);
          } else if (document.activeElement === searchInputRef.current) {
            searchInputRef.current?.blur();
          }
          break;
        case "toggle_play":
          e.preventDefault();
          togglePlay();
          break;
        case "seek_delta":
          e.preventDefault();
          seek(state.positionSec + action.deltaSec);
          break;
        case "seek_percent": {
          e.preventDefault();
          const dur = state.streamDurationSec || state.currentTrack.durationSec || 0;
          if (dur > 0) {
            seek((dur * action.percent) / 100);
          }
          break;
        }
        case "volume_delta":
          e.preventDefault();
          setVolume(state.volume + action.delta);
          break;
        case "toggle_mute":
          e.preventDefault();
          toggleMute();
          break;
        case "next_track":
          e.preventDefault();
          cancelOngoingCrossfade();
          nextTrack();
          break;
        case "prev_track":
          e.preventDefault();
          cancelOngoingCrossfade();
          prevTrack();
          break;
        case "toggle_shuffle":
          e.preventDefault();
          toggleShuffle();
          showToast(
            !state.shuffle ? "Shuffle enabled" : "Shuffle off",
            { durationMs: 2200 }
          );
          break;
        case "cycle_repeat": {
          e.preventDefault();
          cycleRepeat();
          const nextMode =
            state.repeatMode === "off"
              ? "All"
              : state.repeatMode === "all"
              ? "One"
              : "Off";
          showToast(`Repeat: ${nextMode}`, { durationMs: 2200 });
          break;
        }
        case "toggle_like":
          e.preventDefault();
          if (state.currentTrack.id !== "empty-idle") {
            toggleLike(state.currentTrack.id);
          }
          break;
        case "toggle_fullscreen":
          e.preventDefault();
          if (document.fullscreenElement) {
            void document.exitFullscreen().catch(() => {});
          } else {
            void document.documentElement.requestFullscreen().catch(() => {
              setActiveView(state.activeView === "immersive" ? "home" : "immersive");
            });
          }
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeView,
    shortcutsOpen,
    editingPlaylistId,
    showCreatePl,
    rightPanelOpen,
    setRightPanelOpen,
    setActiveView,
    togglePlay,
    seek,
    setVolume,
    toggleMute,
    nextTrack,
    prevTrack,
    toggleShuffle,
    cycleRepeat,
    toggleLike,
    cancelOngoingCrossfade,
    showToast,
  ]);

  const likedCount = useMemo(
    () => tracks.filter((t) => t.liked).length,
    [tracks]
  );

  const uniqueArtists = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of tracks) {
      const primary = t.artist.split(",")[0].trim();
      if (primary && !map.has(primary)) map.set(primary, t);
    }
    return Array.from(map.entries()).slice(0, 12);
  }, [tracks]);

  const selectedPlaylist = useMemo(
    () =>
      selectedPlaylistId
        ? playlists.find((p) => p.id === selectedPlaylistId) ?? null
        : null,
    [playlists, selectedPlaylistId]
  );

  const filteredTracks = useMemo(() => {
    let list = tracks;
    if (selectedPlaylistId) {
      const pl = playlists.find((p) => p.id === selectedPlaylistId);
      if (pl) {
        const setIds = new Set(pl.trackIds);
        list = list.filter((t) => setIds.has(t.id));
      }
    } else {
      if (feedFilter === "liked") list = list.filter((t) => t.liked);
      if (feedFilter === "spotify") list = list.filter((t) => t.source === "spotify");
      if (feedFilter === "youtube") list = list.filter((t) => t.source === "youtube");
      if (feedFilter === "lossless") list = list.filter((t) => t.quality.lossless);
      if (feedFilter === "videos" || activeView === "videos") {
        list = list.filter((t) => t.mediaKind === "video");
      }
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q)
      );
    }
    if (librarySortBy !== "default") {
      const sorted = [...list];
      if (librarySortBy === "title") {
        sorted.sort((a, b) => a.title.localeCompare(b.title));
      } else if (librarySortBy === "artist") {
        sorted.sort((a, b) => a.artist.localeCompare(b.artist));
      } else if (librarySortBy === "duration") {
        sorted.sort((a, b) => b.durationSec - a.durationSec);
      } else if (librarySortBy === "lossless") {
        sorted.sort((a, b) => Number(b.quality.lossless) - Number(a.quality.lossless));
      }
      return sorted;
    }
    return list;
  }, [
    tracks,
    playlists,
    selectedPlaylistId,
    feedFilter,
    activeView,
    searchQuery,
    librarySortBy,
  ]);

  const upcomingQueue = useMemo(
    () => queue.filter((t) => t.id !== currentTrack.id),
    [queue, currentTrack.id]
  );

  const pickCrossfadeCandidate = useCallback((): Track | null => {
    const s = usePlayerStore.getState();
    if (s.shuffle || s.repeatMode === "one") return null;
    const chosen = selectUpcomingTrack({
      queue: s.queue,
      currentTrack: s.currentTrack,
      shuffle: s.shuffle,
      autoplayEnabled: s.autoplayEnabled,
      recommendedTracks: s.recommendedTracks,
      queueMode: s.queueMode,
      repeatMode: s.repeatMode,
      autoAdvance: true,
      recentTrackIds: s.playHistory.slice(0, 12).map((entry) => entry.trackId),
    });
    if (!chosen || chosen.mediaKind === "video") {
      return null;
    }
    return chosen;
  }, []);

  // The standby element, rather than a separate fetch, holds the next track's buffer.
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (connection?.saveData || connection?.effectiveType === "2g" || connection?.effectiveType === "slow-2g") {
      preparedNextRef.current = null;
      return;
    }
    if (!isPlaying || mediaMode !== "audio" || !resolvedStreamUrl) {
      preparedNextRef.current = null;
      return;
    }
    const candidate = pickCrossfadeCandidate();
    if (!candidate) {
      preparedNextRef.current = null;
      return;
    }
    const standbyDeck: AudioDeckId = activeDeckRef.current === "primary" ? "secondary" : "primary";
    const standbyEl = getDeckEl(standbyDeck);
    if (!standbyEl) return;
    const prepared = preparedNextRef.current;
    if (prepared?.currentId === currentTrack.id && prepared.nextId === candidate.id &&
        prepared.deck === standbyDeck && standbyEl.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    preparedNextRef.current = null;
    standbyEl.pause();
    standbyEl.removeAttribute("src");
    standbyEl.load();
    loadedStreamsRef.current[standbyDeck] = null;
    void (async () => {
      const local = candidate.sourceUri.startsWith("blob:") || candidate.sourceUri.startsWith("layam-file:");
      const resolved = local
        ? { streamUrl: await resolveLocalFile(candidate.sourceUri), videoId: null }
        : await resolveSpotifyTrackToYoutube(candidate, controller.signal);
      if (!resolved?.streamUrl || cancelled || usePlayerStore.getState().currentTrack.id !== currentTrack.id ||
          activeDeckRef.current === standbyDeck) return;
      standbyEl.preload = "auto";
      standbyEl.src = resolved.streamUrl;
      standbyEl.load();
      standbyEl.volume = usePlayerStore.getState().muted ? 0 : usePlayerStore.getState().volume;
      attachAudioDsp(standbyEl, standbyDeck);
      setDeckGain(standbyDeck, 0);
      loadedStreamsRef.current[standbyDeck] = resolved.streamUrl;
      preparedNextRef.current = {
        currentId: currentTrack.id,
        nextId: candidate.id,
        deck: standbyDeck,
        streamUrl: resolved.streamUrl,
        videoId: resolved.videoId ?? null,
      };
    })().catch((error) => {
      if (!cancelled) recordDiagnostic("next track preparation", String(error), { source: candidate.source });
    });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [isPlaying, mediaMode, resolvedStreamUrl, currentTrack.id, queue, recommendedTracks,
    autoplayEnabled, pickCrossfadeCandidate, getDeckEl]);

  const triggerDeckCrossfade = useCallback(
    async (outgoingDeck: AudioDeckId, candidate: Track) => {
      if (crossfadeInProgressRef.current) return;
      crossfadeInProgressRef.current = true;
      const outgoingTrackId = usePlayerStore.getState().currentTrack.id;
      const incomingDeck: AudioDeckId =
        outgoingDeck === "primary" ? "secondary" : "primary";
      const standbyEl = getDeckEl(incomingDeck);
      const outgoingEl = getDeckEl(outgoingDeck);
      if (!standbyEl || !outgoingEl) {
        crossfadeInProgressRef.current = false;
        return;
      }

      try {
        const prepared = preparedNextRef.current;
        const alreadyPrepared = prepared?.currentId === usePlayerStore.getState().currentTrack.id &&
          prepared.nextId === candidate.id && prepared.deck === incomingDeck &&
          standbyEl.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
        const resolved = alreadyPrepared
          ? { streamUrl: prepared.streamUrl, videoId: prepared.videoId }
          : candidate.sourceUri.startsWith("blob:") || candidate.sourceUri.startsWith("layam-file:")
          ? { streamUrl: await resolveLocalFile(candidate.sourceUri), videoId: null }
          : await resolveSpotifyTrackToYoutube(candidate);

        const stateNow = usePlayerStore.getState();
        if (
          !resolved?.streamUrl ||
          !stateNow.isPlaying ||
          stateNow.mediaMode !== "audio" ||
          stateNow.currentTrack.id !== outgoingTrackId ||
          activeDeckRef.current !== outgoingDeck ||
          stateNow.currentTrack.id === candidate.id
        ) {
          crossfadeInProgressRef.current = false;
          return;
        }

        loadedStreamsRef.current[incomingDeck] = resolved.streamUrl;
        if (!alreadyPrepared) {
          standbyEl.src = resolved.streamUrl;
          standbyEl.load();
        }
        standbyEl.volume = stateNow.muted ? 0 : stateNow.volume;
        standbyEl.playbackRate = stateNow.playbackRate;
        attachAudioDsp(standbyEl, incomingDeck);
        setDeckGain(incomingDeck, 0);
        resumeAudioDsp();
        setMasterGain(1);

        await standbyEl.play();
        playbackTimingRef.current.begin(candidate.id, candidate.source);
        playbackTimingRef.current.playing(candidate.id);

        const fadeSec = Math.max(0.5, stateNow.crossfadeSec);
        rampCrossfade(outgoingDeck, incomingDeck, fadeSec);
        crossfadedStreamRef.current = {
          trackId: candidate.id,
          streamUrl: resolved.streamUrl,
          videoId: resolved.videoId ?? null,
        };
        preparedNextRef.current = null;
        activeDeckRef.current = incomingDeck;

        if (stateNow.shuffle) {
          stateNow.playTrack(candidate);
        } else {
          stateNow.nextTrack({ autoAdvance: true });
        }

        if (crossfadeCleanupTimerRef.current) {
          window.clearTimeout(crossfadeCleanupTimerRef.current);
        }
        crossfadeCleanupTimerRef.current = window.setTimeout(() => {
          outgoingEl.pause();
          outgoingEl.removeAttribute("src");
          outgoingEl.load();
          loadedStreamsRef.current[outgoingDeck] = null;
          setDeckGain(outgoingDeck, 0);
          crossfadeInProgressRef.current = false;
          crossfadeCleanupTimerRef.current = null;
        }, fadeSec * 1000 + 250);
      } catch (error) {
        recordDiagnostic("crossfade", error instanceof Error ? error.message : String(error), {
          source: candidate.source,
        });
        crossfadeInProgressRef.current = false;
      }
    },
    [getDeckEl]
  );

  const handleSelectTrack = async (track: Track) => {
    cancelPendingPrefetch();
    cancelOngoingCrossfade();
    crossfadedStreamRef.current = null;
    preparedNextRef.current = null;
    playbackTimingRef.current.begin(track.id, track.source);
    playTrack(track);
    if (track.mediaKind === "video") return;

  };

  const handleYoutubeSearch = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setActiveView("home");
    setSearchingOnline(true);
    try {
      const base = await getApiBase();
      const resp = await fetch(`${base}/api/yt/search?q=${encodeURIComponent(q)}`);
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const data = (await resp.json()) as { tracks?: Track[] };
      setSearchResults(data.tracks ?? []);
    } catch (error) {
      recordDiagnostic("search", error instanceof Error ? error.message : "Search request failed");
      setSearchResults([]);
      setSearchShake(true);
      window.setTimeout(() => setSearchShake(false), 350);
      showToast("Online search failed — check connection and retry.", {
        tone: "error",
      });
    } finally {
      setSearchingOnline(false);
    }
  };

  const handleLocalScanClick = async () => {
    if (isTauriRuntime()) {
      const folder = await nativePickFolder();
      if (folder) {
        const scanned = await nativeScanLosslessFolder(folder);
        if (scanned.length > 0) addTracks(scanned);
      }
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleLocalFilesSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    void Promise.allSettled(files.map(importLocalFile)).then((results) => {
      const imported = results.filter((r): r is PromiseFulfilledResult<Track> => r.status === "fulfilled").map((r) => r.value);
      if (imported.length) { addTracks(imported); void handleSelectTrack(imported[0]); }
      const failures = results.length - imported.length;
      if (failures) {
        recordDiagnostic("local import", "Files could not be saved", { failedFiles: failures });
        showToast(failures + " file(s) could not be saved. Check device storage and retry.", { tone: "error" });
      }
    });
  };

  const quickTiles = useMemo(() => {
    const items = [
      ...tracks.slice(0, 6),
      ...playlists.slice(0, 2).map((p, idx) => ({
        id: p.id,
        title: p.name,
        coverUrl: p.coverUrl,
        track: tracks.find((t) => p.trackIds.includes(t.id)) ?? tracks[idx],
      })),
    ];
    return items.slice(0, 8);
  }, [tracks, playlists]);

  const userInitial =
    authUser?.name?.slice(0, 1).toUpperCase() ??
    spotifyUser?.slice(0, 1).toUpperCase() ??
    "L";

  const createAudioDeckHandlers = (deck: AudioDeckId) => ({
    onLoadStart: () => {
      if (activeDeckRef.current !== deck) return;
      const state = usePlayerStore.getState();
      playbackTimingRef.current.mediaLoad(state.currentTrack.id);
      if (state.resolvedStreamUrl) setRoutingState("resolving", state.resolvedStreamUrl);
    },
    onCanPlay: () => {
      if (activeDeckRef.current !== deck) return;
      const state = usePlayerStore.getState();
      if (state.resolvedStreamUrl) setRoutingState("routed", state.resolvedStreamUrl);
    },
    onPlaying: () => {
      if (activeDeckRef.current !== deck) return;
      const state = usePlayerStore.getState();
      playbackTimingRef.current.playing(state.currentTrack.id);
      if (state.resolvedStreamUrl) setRoutingState("routed", state.resolvedStreamUrl);
    },
    onWaiting: () => {
      if (activeDeckRef.current !== deck) return;
      const state = usePlayerStore.getState();
      playbackTimingRef.current.waiting(state.currentTrack.id);
      if (state.resolvedStreamUrl) setRoutingState("resolving", state.resolvedStreamUrl);
    },
    onStalled: () => {
      if (activeDeckRef.current !== deck) return;
      showToast("Audio stream buffering slowly…", { durationMs: 2500 });
    },
    onError: (event: React.SyntheticEvent<HTMLAudioElement>) => {
      if (activeDeckRef.current !== deck) {
        if (preparedNextRef.current?.deck === deck) {
          recordDiagnostic("next track preparation", "Standby audio could not load", {
            mediaErrorCode: event.currentTarget.error?.code ?? null,
          });
          preparedNextRef.current = null;
        }
        return;
      }
      if (resolvedStreamUrl && loadedStreamsRef.current[deck] === resolvedStreamUrl) {
        const audio = event.currentTarget;
        recordDiagnostic("audio playback", "Audio element could not load the stream", {
          mediaErrorCode: audio.error?.code ?? null,
          networkState: audio.networkState,
          readyState: audio.readyState,
          online: navigator.onLine,
          source: currentTrack.source,
        });
        const failedId = usePlayerStore.getState().resolvedVideoId;
        if (currentTrack.source === "spotify" && failedId &&
          failedRouteRef.current?.trackId !== currentTrack.id) {
          failedRouteRef.current = { trackId: currentTrack.id, attempted: true };
          retryingRouteRef.current = currentTrack.id;
          setRoutingState("resolving", null, null);
          void resolveSpotifyTrackToYoutube(currentTrack, undefined, failedId)
            .then((alternate) => {
              if (usePlayerStore.getState().currentTrack.id !== currentTrack.id) return;
              if (alternate?.streamUrl) {
                setRoutingState("routed", alternate.streamUrl, alternate.videoId);
              } else {
                usePlayerStore.setState({ isPlaying: false });
                setRoutingState("fallback", null, null);
                showToast("No playable source found for this track.", { tone: "error" });
              }
            })
            .catch((error) => {
              recordDiagnostic("audio route", String(error), { source: "spotify" });
              usePlayerStore.setState({ isPlaying: false });
              setRoutingState("fallback", null, null);
              showToast("Could not load this Spotify track.", { tone: "error" });
            })
            .finally(() => { retryingRouteRef.current = null; });
          return;
        }
        usePlayerStore.setState({ isPlaying: false });
        setRoutingState("fallback", null, null);
        showToast("Audio stream failed. Try another track or check your connection.", {
          tone: "error",
          durationMs: 3200,
        });
      }
    },
    onLoadedMetadata: (e: React.SyntheticEvent<HTMLAudioElement>) => {
      if (activeDeckRef.current !== deck) return;
      if (!resolvedStreamUrl || loadedStreamsRef.current[deck] !== resolvedStreamUrl) return;
      if (e.currentTarget.currentSrc && e.currentTarget.currentSrc !== e.currentTarget.src) return;
      const d = e.currentTarget.duration;
      if (Number.isFinite(d) && d > 0) {
        setStreamDurationSec(Math.round(d));
      }
    },
    onTimeUpdate: (e: React.SyntheticEvent<HTMLAudioElement>) => {
      if (activeDeckRef.current !== deck) return;
      const el = e.currentTarget;
      if (
        !el.paused &&
        !el.seeking &&
        usePlayerStore.getState().mediaMode === "audio" &&
        (!el.currentSrc || el.currentSrc === el.src) &&
        resolvedStreamUrl &&
        loadedStreamsRef.current[deck] === resolvedStreamUrl
      ) {
        const st = usePlayerStore.getState();
        if (Date.now() - st.lastSeekAt < 1000 && Math.abs(el.currentTime - st.positionSec) > 1) {
          return;
        }
        setPositionFromAudio(el.currentTime);
        if (
          st.crossfadeSec > 0 &&
          st.mediaMode === "audio" &&
          st.repeatMode !== "one" &&
          st.isPlaying &&
          !crossfadeInProgressRef.current
        ) {
          const effDur =
            Number.isFinite(el.duration) && el.duration > 0
              ? el.duration
              : st.streamDurationSec || st.currentTrack.durationSec;
          if (
            effDur > st.crossfadeSec + 2 &&
            el.currentTime >= effDur - st.crossfadeSec
          ) {
            const candidate = pickCrossfadeCandidate();
            if (candidate) {
              void triggerDeckCrossfade(deck, candidate);
            }
          }
        }
      }
    },
    onEnded: (e: React.SyntheticEvent<HTMLAudioElement>) => {
      if (activeDeckRef.current !== deck) return;
      const el = e.currentTarget;
      const st = usePlayerStore.getState();
      const justSeeked = Date.now() - st.lastSeekAt < 450;
      if (
        !el.seeking &&
        !justSeeked &&
        resolvedStreamUrl &&
        loadedStreamsRef.current[deck] === resolvedStreamUrl
      ) {
        if (st.sleepTimerMode === "end_of_track") {
          rampMasterGain(0, 0.4);
          usePlayerStore.setState({ isPlaying: false });
          clearSleepTimer();
          showToast("Sleep timer ended playback.", { tone: "info" });
          return;
        }
        const prepared = preparedNextRef.current;
        const candidate = st.repeatMode === "one" ? null : pickCrossfadeCandidate();
        const standby = prepared ? getDeckEl(prepared.deck) : null;
        if (prepared && candidate?.id === prepared.nextId && prepared.currentId === st.currentTrack.id &&
            standby && standby.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          setDeckGain(deck, 0);
          setDeckGain(prepared.deck, 1);
          activeDeckRef.current = prepared.deck;
          crossfadedStreamRef.current = {
            trackId: candidate.id,
            streamUrl: prepared.streamUrl,
            videoId: prepared.videoId,
          };
          preparedNextRef.current = null;
          playbackTimingRef.current.begin(candidate.id, candidate.source);
          if (standby.currentTime > 0.01) standby.currentTime = 0;
          nextTrack({ autoAdvance: true });
          void standby.play().catch((error: unknown) => {
            recordDiagnostic("gapless playback", error instanceof Error ? error.message : String(error));
          });
          el.pause();
          el.removeAttribute("src");
          el.load();
          loadedStreamsRef.current[deck] = null;
          return;
        }
        nextTrack({ autoAdvance: true });
      }
    },
  });

  const rightPanelInner = (
    <>
      <div className="px-4 py-3.5 flex items-center justify-between border-b border-white/[0.06]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setRightPanelTab("now")}
            className={`font-display text-sm font-bold transition cursor-pointer ${
              rightPanelTab === "now"
                ? "text-white"
                : "text-zinc-500 hover:text-white"
            }`}
          >
            Playing
          </button>
          <button
            type="button"
            onClick={() => setRightPanelTab("connect")}
            className={`font-display text-sm font-bold transition cursor-pointer ${
              rightPanelTab === "connect"
                ? "text-white"
                : "text-zinc-500 hover:text-white"
            }`}
          >
            Output
          </button>
          <DestinationPulse active={queuePulse}>
            <button
              type="button"
              onClick={() => setRightPanelTab("queue")}
              className={`font-display text-sm font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                rightPanelTab === "queue"
                  ? "text-white"
                  : "text-zinc-500 hover:text-white"
              }`}
            >
              <span>Queue</span>
              <span className="rounded-full bg-white/10 px-1.5 py-px text-[10px] font-mono text-cyan-200">
                <RollingNumber value={upcomingQueue.length} />
              </span>
            </button>
          </DestinationPulse>
        </div>
        <button
          type="button"
          onClick={() => setRightPanelOpen(false)}
          aria-label="Close right panel"
          className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {rightPanelTab === "now" ? (
        <NowPlayingPanel />
      ) : rightPanelTab === "connect" ? (
        <div className="p-3.5 flex-1 overflow-y-auto glass-scroll rubber-scroll">
          <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-full bg-emerald-400/15 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
                <Headphones className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-emerald-300 truncate">This device</p>
                <p className="text-[11px] text-zinc-400">
                  {wasapiExclusive ? "WASAPI exclusive output" : "Shared audio output"}
                </p>
              </div>
              <LiquidGlassButton
                variant="pill"
                onClick={() => setDevicesOpen(true)}
                className="shrink-0"
              >
                Devices
              </LiquidGlassButton>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-3 flex-1 overflow-y-auto glass-scroll rubber-scroll space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 px-1">
            Now Playing
          </p>
          <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white/[0.08] border border-white/10">
            <img
              src={currentTrack.coverUrl}
              alt={currentTrack.album}
              className="h-10 w-10 rounded-lg object-cover"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {currentTrack.title}
              </p>
              <p className="text-[11px] text-zinc-400 truncate">
                {currentTrack.artist}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between px-1 pt-1 gap-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Next in Queue (<RollingNumber value={upcomingQueue.length} />)
            </p>
            <button
              type="button"
              onClick={() => setAutoplayEnabled(!autoplayEnabled)}
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border transition cursor-pointer ${
                autoplayEnabled
                  ? "bg-emerald-400/15 border-emerald-400/40 text-emerald-300"
                  : "bg-white/[0.05] border-white/10 text-zinc-400"
              }`}
            >
              Autoplay {autoplayEnabled ? "On" : "Off"}
            </button>
          </div>

          {queue.length > 0 && (
            <div className="flex items-center gap-1.5 px-1">
              <button
                type="button"
                onClick={() => {
                  const createdId = saveQueueAsPlaylist();
                  if (createdId) {
                    triggerLibraryPulse();
                    triggerCelebration("Saved Queue as Playlist!");
                    showToast("Saved queue as new playlist!", { tone: "success" });
                  }
                }}
                className="glass-interactive flex-1 rounded-full bg-emerald-400/15 border border-emerald-400/35 px-2.5 py-1 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-400/25 cursor-pointer"
              >
                Save as Playlist
              </button>
              <button
                type="button"
                onClick={() => {
                  const snap = captureSnapshot();
                  clearQueue();
                  showToast("Cleared playback queue", {
                    undoSnapshot: snap,
                    actionLabel: "Undo",
                  });
                }}
                className="glass-interactive rounded-full bg-white/[0.06] border border-white/12 px-2.5 py-1 text-[10px] font-semibold text-zinc-300 hover:text-rose-300 hover:border-rose-400/35 cursor-pointer"
              >
                Clear Queue
              </button>
            </div>
          )}

          {upcomingQueue.length === 0 ? (
            <p className="text-[11px] text-zinc-500 px-1 py-4 text-center">
              Queue is empty. Add tracks with the queue button on any song.
            </p>
          ) : (
            <div className="space-y-1">
              {upcomingQueue.map((t, uIdx) => (
                <motion.div
                  key={t.id}
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    duration: 0.2,
                    delay: Math.min(uIdx * 0.02, 0.18),
                  }}
                  className="group flex items-center gap-2 p-1.5 rounded-xl hover:bg-white/[0.07] transition"
                >
                  <button
                    type="button"
                    onClick={() => void handleSelectTrack(t)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <img
                      src={t.coverUrl}
                      alt={t.album}
                      className="h-9 w-9 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">
                        {t.title}
                      </p>
                      <p className="text-[10px] text-zinc-400 truncate">
                        {t.artist}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={uIdx === 0}
                      onClick={() => {
                        const fromIdx = queue.findIndex((q) => q.id === t.id);
                        const prevItem = upcomingQueue[uIdx - 1];
                        const toIdx = prevItem
                          ? queue.findIndex((q) => q.id === prevItem.id)
                          : -1;
                        if (fromIdx !== -1 && toIdx !== -1) {
                          moveQueueItem(fromIdx, toIdx);
                        }
                      }}
                      aria-label={`Move ${t.title} up`}
                      title="Move Up"
                      className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={uIdx === upcomingQueue.length - 1}
                      onClick={() => {
                        const fromIdx = queue.findIndex((q) => q.id === t.id);
                        const nextItem = upcomingQueue[uIdx + 1];
                        const toIdx = nextItem
                          ? queue.findIndex((q) => q.id === nextItem.id)
                          : -1;
                        if (fromIdx !== -1 && toIdx !== -1) {
                          moveQueueItem(fromIdx, toIdx);
                        }
                      }}
                      aria-label={`Move ${t.title} down`}
                      title="Move Down"
                      className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const snap = captureSnapshot();
                        removeFromQueue(t.id);
                        showToast(`Removed "${t.title}" from Queue`, {
                          undoSnapshot: snap,
                          actionLabel: "Undo",
                        });
                      }}
                      aria-label={`Remove ${t.title} from queue`}
                      title="Remove from Queue"
                      className="p-1 rounded-full text-zinc-400 hover:text-rose-400 hover:bg-white/10 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );

  return (
    <MotionConfig reducedMotion="user">
    <div className="relative h-screen w-screen overflow-hidden flex flex-col select-none">
      {/* Hidden local file input for browser/mobile audio & video import */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,video/*"
        onChange={handleLocalFilesSelected}
        className="hidden"
      />

      <PlaybackBackdrop />

      {/* Top Global Bar */}
      <motion.header
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        data-tauri-drag-region
        className="relative z-20 flex items-center justify-between gap-2 sm:gap-4 px-3.5 py-2"
      >
        <div className="flex items-center gap-2.5" data-tauri-no-drag>
          <button
            type="button"
            onClick={() => setActiveView("home")}
            className="flex items-center gap-2.5 cursor-pointer"
            title="Home"
          >
            <LiquidLogo3D
              size={36}
              accentHex={extractedPalette[0]}
              bassEnergy={isPlaying ? 0.45 : 0.15}
              isPlaying={isPlaying}
            />
            <span className="font-display hidden sm:inline text-sm font-extrabold tracking-[0.16em] text-white pr-1">
              LAYAM
            </span>
          </button>
          <button
            type="button"
            onClick={handleLocalScanClick}
            title="Import local audio/video files"
            aria-label="Import local files"
            className="hidden sm:inline-flex p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <FolderOpen className="h-4 w-4" />
          </button>
          <div className="hidden md:flex items-center gap-1">
            <button
              type="button"
              onClick={goBackView}
              disabled={viewHistoryIndex <= 0}
              aria-label="Back"
              className="p-1.5 rounded-full bg-white/[0.05] text-zinc-300 hover:text-white hover:bg-white/12 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={goForwardView}
              disabled={viewHistoryIndex >= viewHistory.length - 1}
              aria-label="Forward"
              className="p-1.5 rounded-full bg-white/[0.05] text-zinc-300 hover:text-white hover:bg-white/12 disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Center: Home + Search Pill */}
        <div className="flex items-center gap-2 flex-1 max-w-lg" data-tauri-no-drag>
          <button
            type="button"
            onClick={() => {
              setSelectedPlaylistId(null);
              setActiveView("home");
            }}
            aria-label="Home"
            className={`hidden sm:inline-flex p-2.5 rounded-full border transition cursor-pointer ${
              activeView === "home"
                ? "bg-white/15 border-white/25 text-white"
                : "bg-white/[0.06] border-white/10 text-zinc-400 hover:text-white hover:bg-white/12"
            }`}
          >
            <Home className="h-4 w-4" />
          </button>

          <div
            className={`relative flex-1 flex items-center ${
              searchShake ? "animate-shake" : ""
            }`}
          >
            <Search className="absolute left-3.5 h-4 w-4 text-zinc-400 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleYoutubeSearch();
              }}
              placeholder="Search songs, artists, or playlists… (/)"
              aria-label="What do you want to play?"
              className="w-full rounded-full bg-white/[0.07] hover:bg-white/[0.1] border border-white/12 pl-10 pr-10 py-2 text-[13px] text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/40 focus:bg-white/[0.11] backdrop-blur-xl transition"
            />
            <button
              type="button"
              onClick={() =>
                setFeedFilter(feedFilter === "lossless" ? "all" : "lossless")
              }
              title="Filter Lossless"
              aria-label="Filter Lossless"
              className="hidden sm:inline-flex absolute right-3 p-1 text-zinc-400 hover:text-white border-l border-white/15 pl-2.5 cursor-pointer"
            >
              <Archive className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Right: Account, Spotify Connect, Shortcuts, Window Controls */}
        <div className="flex items-center gap-1" data-tauri-no-drag>
          <button
            type="button"
            onClick={() => setSpotifyOpen(true)}
            aria-label="Spotify Connect"
            title="Spotify & YouTube Routing"
            className="hidden sm:inline-flex p-2 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <Radio className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (rightPanelOpen && rightPanelTab === "connect") {
                setRightPanelOpen(false);
              } else {
                setRightPanelTab("connect");
                setRightPanelOpen(true);
              }
            }}
            aria-label="Devices"
            title="Connect & Devices"
            className={`hidden md:inline-flex p-2 rounded-full transition cursor-pointer ${
              rightPanelOpen && rightPanelTab === "connect"
                ? "bg-white/12 text-white"
                : "text-zinc-400 hover:text-white hover:bg-white/10"
            }`}
          >
            <Users className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setShortcutsOpen((o) => !o)}
            aria-label="Keyboard shortcuts"
            title="Keyboard Shortcuts (?)"
            className={`p-2 rounded-full border transition cursor-pointer ${
              shortcutsOpen
                ? "bg-white/15 border-white/25 text-white"
                : "bg-white/[0.06] border-white/10 text-zinc-400 hover:text-white hover:bg-white/12"
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              setActiveView(activeView === "settings" ? "home" : "settings")
            }
            aria-label="Settings & Connectors"
            title="Settings, Connectors & Logins"
            className={`p-2 rounded-full border transition cursor-pointer ${
              activeView === "settings"
                ? "bg-white/15 border-white/25 text-white"
                : "bg-white/[0.06] border-white/10 text-zinc-400 hover:text-white hover:bg-white/12"
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              setActiveView(activeView === "profile" ? "home" : "profile")
            }
            title={
              authUser
                ? `${authUser.name} — Open Profile`
                : "Open Profile & Listening Stats"
            }
            aria-label="Open Profile"
            className={`mx-1 h-7 w-7 rounded-full font-display text-xs font-extrabold flex items-center justify-center shadow-[0_2px_12px_rgba(255,255,255,0.22)] cursor-pointer hover:scale-105 transition ${
              activeView === "profile"
                ? "bg-emerald-300 text-zinc-950 ring-2 ring-emerald-300/50"
                : "bg-zinc-100 text-zinc-950"
            }`}
          >
            {userInitial}
          </button>
          <button
            type="button"
            onClick={() => void nativeMinimizeWindow()}
            aria-label="Minimize"
            className="hidden md:inline-flex p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void nativeToggleMaximizeWindow()}
            aria-label="Maximize"
            className="hidden md:inline-flex p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <Square className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => void nativeCloseWindow()}
            aria-label="Close"
            className="hidden md:inline-flex p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-rose-500/75 transition cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </motion.header>

      {/* 3-Column Workspace */}
      <div className="relative z-10 flex-1 flex gap-2.5 px-2.5 sm:px-3 overflow-hidden min-h-0">
        {/* LEFT COLUMN: Your Library */}
        {!(activeView === "videos" && videoTheaterMode) && (
          <motion.aside
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
            className="w-64 xl:w-72 shrink-0 hidden md:flex flex-col liquid-glass rounded-2xl overflow-hidden"
          >
            <div className="px-4 pt-3.5 pb-2 flex items-center justify-between">
              <DestinationPulse active={libraryPulse}>
                <h2 className="font-display text-sm font-bold text-white tracking-tight">
                  Your Library
                </h2>
              </DestinationPulse>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Create playlist"
                  title="Create Playlist"
                  onClick={() => setShowCreatePl((s) => !s)}
                  className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Import local audio"
                  title="Import Local FLAC/MP3/MP4"
                  onClick={handleLocalScanClick}
                  className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {celebrationLabel && (
              <div className="px-3 pb-2 flex justify-center">
                <CelebrationBurst active={Boolean(celebrationLabel)} label={celebrationLabel} />
              </div>
            )}

            {showCreatePl && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = newPlaylistName.trim();
                  if (!clean) {
                    setPlaylistFormShake(true);
                    window.setTimeout(() => setPlaylistFormShake(false), 350);
                    showToast("Enter a playlist name first.", { tone: "error" });
                    return;
                  }
                  createPlaylist(clean);
                  setNewPlaylistName("");
                  setShowCreatePl(false);
                  triggerLibraryPulse();
                  triggerCelebration(`Created "${clean}"!`);
                }}
                className={`px-3 pb-2 flex items-center gap-1.5 ${
                  playlistFormShake ? "animate-shake" : ""
                }`}
              >
                <input
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="New playlist name…"
                  autoFocus
                  className="flex-1 rounded-lg bg-white/[0.07] border border-white/15 px-2.5 py-1 text-xs text-white focus:outline-none focus:border-white/40"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-zinc-100 text-zinc-950 px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                >
                  Add
                </button>
              </form>
            )}

            {/* Filter Chips */}
            <div className="px-3 pb-2.5 flex items-center gap-1.5 overflow-x-auto">
              {(["all", "playlists", "artists"] as const).map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() =>
                    setLibraryFilter(libraryFilter === chip ? "all" : chip)
                  }
                  className={`px-3 py-1 rounded-full text-[11px] font-medium capitalize transition cursor-pointer shrink-0 ${
                    libraryFilter === chip && chip !== "all"
                      ? "bg-zinc-100 text-zinc-950 font-semibold"
                      : "bg-white/[0.07] text-zinc-300 hover:bg-white/[0.14]"
                  }`}
                >
                  {chip === "all" ? "All" : chip}
                </button>
              ))}
            </div>

            {/* Dynamic Library List */}
            <div className="flex-1 overflow-y-auto glass-scroll rubber-scroll px-2 pb-3 space-y-0.5">
              {/* Pinned Liked Songs */}
              {libraryFilter !== "artists" && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlaylistId(null);
                    setFeedFilter("liked");
                    setActiveView("home");
                  }}
                  className={`w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.08] text-left transition cursor-pointer ${
                    feedFilter === "liked" ? "bg-white/[0.1]" : ""
                  }`}
                >
                  <div className="h-11 w-11 rounded-lg bg-zinc-100/15 border border-white/15 flex items-center justify-center shrink-0">
                    <Heart className="h-4 w-4 text-rose-400 fill-rose-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium text-white truncate">
                      Liked Songs
                    </p>
                    <p className="text-[11px] text-zinc-400 truncate">
                      Playlist • {likedCount} {likedCount === 1 ? "track" : "tracks"}
                    </p>
                  </div>
                </button>
              )}

              {/* User & Spotify Playlists */}
              {libraryFilter !== "artists" &&
                playlists
                  .filter((p) => p.id !== "pl-liked")
                  .map((pl) => (
                    <div
                      key={pl.id}
                      className={`group flex items-center gap-2 p-2 rounded-xl hover:bg-white/[0.08] transition ${
                        selectedPlaylistId === pl.id ? "bg-white/[0.1]" : ""
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPlaylistId(pl.id);
                          setActiveView("home");
                        }}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <img
                          src={pl.coverUrl}
                          alt={pl.name}
                          className="h-11 w-11 rounded-lg object-cover shrink-0 border border-white/10"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-medium text-white truncate">
                            {pl.name}
                          </p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            Playlist • {pl.trackIds.length} tracks
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const snap = captureSnapshot();
                          deletePlaylist(pl.id);
                          showToast(`Deleted playlist "${pl.name}"`, {
                            undoSnapshot: snap,
                            actionLabel: "Undo",
                          });
                        }}
                        aria-label={`Delete ${pl.name}`}
                        className="opacity-0 group-hover:opacity-100 p-1 text-zinc-500 hover:text-rose-400 transition cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}

              {/* Dynamic Artists from Tracks */}
              {(libraryFilter === "all" || libraryFilter === "artists") &&
                uniqueArtists.map(([artistName, sampleTrack]) => (
                  <button
                    key={artistName}
                    type="button"
                    onClick={() => {
                      setSearchQuery(artistName);
                      setActiveView("home");
                    }}
                    className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.08] text-left transition cursor-pointer"
                  >
                    <img
                      src={sampleTrack.coverUrl}
                      alt={artistName}
                      className="h-11 w-11 rounded-full object-cover shrink-0 border border-white/10"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-white truncate">
                        {artistName}
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate">Artist</p>
                    </div>
                  </button>
                ))}
            </div>
          </motion.aside>
        )}

        {/* CENTER COLUMN */}
        <motion.main
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
          className={`flex-1 liquid-glass rounded-2xl glass-scroll rubber-scroll min-w-0 ${
            activeView === "videos" ? "!bg-black/30" : ""
          } ${
            activeView === "videos" && videoTheaterMode
              ? "p-2 sm:p-2.5 overflow-hidden flex flex-col min-h-0"
              : "p-3.5 sm:p-5 overflow-y-auto"
          }`}
        >
          <Suspense
            fallback={
              <div className="h-64 flex items-center justify-center text-xs text-zinc-400">
                Loading view…
              </div>
            }
          >
            <AnimatePresence mode="wait">
              {activeView === "profile" ? (
                <ProfileView
                  key="profile"
                  onSelectTrack={(t) => void handleSelectTrack(t)}
                  onStartRadio={(t) => void handleStartSongRadio(t)}
                  onOpenAuth={() => setAuthOpen(true)}
                />
              ) : activeView === "settings" ? (
                <SettingsView
                  key="settings"
                  onOpenAuth={() => setAuthOpen(true)}
                  onOpenSpotify={() => setSpotifyOpen(true)}
                  onOpenEq={() => setEqOpen(true)}
                  onOpenDevices={() => setDevicesOpen(true)}
                  onOpenShortcuts={() => setShortcutsOpen(true)}
                />
              ) : activeView === "immersive" ? (
                <ImmersiveVisualizer key="immersive" />
              ) : activeView === "videos" ? (
                <motion.div
                  key="videos"
                  initial={{ opacity: 0, y: 14, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -12, scale: 0.99 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className={
                    videoTheaterMode
                      ? "h-full flex-1 min-h-0 flex flex-col"
                      : "space-y-5"
                  }
                >
                  {!videoTheaterMode && (
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="font-display text-lg font-bold text-white">
                          Ambilight Video Player
                        </h2>
                        <p className="text-xs text-zinc-400">
                          Real-time 4-edge Ambilight • Local & Ad-Free YouTube Video
                        </p>
                      </div>
                      <LiquidGlassButton
                        variant="pill"
                        onClick={() => setActiveView("home")}
                      >
                        Back to Feed
                      </LiquidGlassButton>
                    </div>
                  )}

                  <AmbientVideoPlayer />

                  {!videoTheaterMode && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        Video Queue ({filteredTracks.length})
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {filteredTracks.map((vid, idx) => (
                          <motion.button
                            key={vid.id}
                            type="button"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              delay: Math.min(idx * 0.025, 0.22),
                              duration: 0.24,
                            }}
                            whileHover={{ scale: 1.02, y: -2 }}
                            whileTap={{ scale: 0.97 }}
                            onClick={() => handleSelectTrack(vid)}
                            className={`flex items-center gap-3 p-2.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                              vid.id === currentTrack.id
                                ? "bg-white/12 border-white/30"
                                : "bg-white/[0.04] border-white/10 hover:bg-white/[0.08]"
                            }`}
                          >
                            <img
                              src={vid.coverUrl}
                              alt={vid.title}
                              className="h-14 w-24 rounded-xl object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-white truncate">
                                {vid.title}
                              </p>
                              <p className="text-[11px] text-zinc-400 truncate">
                                {vid.artist}
                              </p>
                            </div>
                          </motion.button>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              ) : activeView === "playlists" ? (
                <motion.div
                  key="mobile-library"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.24 }}
                  className="space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl font-bold">Your Library</h2>
                    <div className="flex items-center gap-2">
                      <LiquidGlassButton
                        variant="pill"
                        onClick={handleLocalScanClick}
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        Import Local
                      </LiquidGlassButton>
                      <LiquidGlassButton
                        variant="pill"
                        onClick={() => setShowCreatePl((s) => !s)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        New Playlist
                      </LiquidGlassButton>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {playlists.map((pl) => (
                      <div
                        key={pl.id}
                        onClick={() => {
                          setSelectedPlaylistId(pl.id);
                          setActiveView("home");
                        }}
                        className="flex items-center gap-3 p-3 rounded-2xl bg-white/[0.04] border border-white/10 hover:bg-white/[0.08] cursor-pointer"
                      >
                        <img
                          src={pl.coverUrl}
                          alt={pl.name}
                          className="h-14 w-14 rounded-xl object-cover"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-sm truncate">{pl.name}</p>
                          <p className="text-xs text-zinc-400">
                            {pl.trackIds.length} tracks
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key={`feed-${feedFilter}-${selectedPlaylistId ?? "all"}`}
                  initial={{ opacity: 0, y: 12, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.99 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-6"
                >
                  {/* Featured Hero Card */}
                  <section className="rounded-2xl bg-white/[0.04] border border-white/[0.09] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
                    <div className="lg:col-span-6 relative min-h-[164px] flex items-center justify-center p-5 bg-zinc-950/60 overflow-hidden">
                      <img
                        src={currentTrack.coverUrl}
                        alt={currentTrack.album}
                        className="absolute inset-0 w-full h-full object-cover opacity-35 blur-sm scale-105"
                      />
                      <div className="relative z-10 text-center">
                        <span className="font-mono text-[10px] font-semibold tracking-[0.26em] uppercase text-zinc-300">
                          {currentTrack.source === "local"
                            ? currentTrack.quality.lossless ? "LOCAL LOSSLESS" : "LOCAL LIBRARY"
                            : "NOW PLAYING"}
                        </span>
                        <h2 className="font-display mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-white drop-shadow">
                          {currentTrack.artist}
                        </h2>
                        <p className="text-xs text-zinc-300">{currentTrack.title}</p>
                      </div>
                    </div>

                    <div className="lg:col-span-6 p-5 flex flex-col justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={currentTrack.coverUrl}
                          alt={currentTrack.album}
                          className="h-11 w-11 rounded-lg object-cover border border-white/15"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">
                            {currentTrack.artist}
                          </p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            {currentTrack.album}
                          </p>
                        </div>
                      </div>

                      <h3 className="font-display text-lg font-bold text-white leading-snug">
                        {currentTrack.title}
                      </h3>

                      <div className="flex items-center gap-3">
                        <LiquidGlassButton
                          variant="primary"
                          onClick={() => void handleSelectTrack(currentTrack)}
                          className="!py-1.5 !px-4 !text-xs"
                        >
                          Listen now
                        </LiquidGlassButton>
                        <button
                          type="button"
                          onClick={() => setActiveView("immersive")}
                          className="text-zinc-400 hover:text-white p-1.5 cursor-pointer"
                          title="Open Lyrics & Canvas"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* Filter Pills */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {(
                      [
                        { id: "all", label: "All" },
                        { id: "liked", label: `Liked (${likedCount})` },
                        { id: "spotify", label: "Spotify" },
                        { id: "youtube", label: "YT Ad-Free" },
                        { id: "lossless", label: "Lossless" },
                        { id: "videos", label: "Ambilight Video" },
                      ] as const
                    ).map((pill) => (
                      <motion.button
                        key={pill.id}
                        type="button"
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scaleX: 1.05, scaleY: 0.92 }}
                        transition={{ type: "spring", stiffness: 400, damping: 24 }}
                        onClick={() => {
                          if (pill.id === "videos") {
                            setActiveView("videos");
                          } else {
                            setFeedFilter(pill.id);
                          }
                        }}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                          feedFilter === pill.id && !selectedPlaylistId
                            ? "bg-zinc-100 text-zinc-950 font-semibold"
                            : "bg-white/[0.07] text-zinc-300 hover:bg-white/[0.14]"
                        }`}
                      >
                        {pill.id === "liked" ? (
                          <>
                            Liked (<RollingNumber value={likedCount} />)
                          </>
                        ) : (
                          pill.label
                        )}
                      </motion.button>
                    ))}
                  </div>

                  {/* Genre Selector & Made For You Recommendations */}
                  <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <h3 className="font-display text-sm font-bold text-white flex items-center gap-1.5">
                          Your genres
                        </h3>
                        <p className="text-[11px] text-zinc-200">
                          Choose genres to shape your recommendations
                        </p>
                      </div>
                      {loadingDiscover && (
                        <span className="text-[11px] text-zinc-200">
                          Loading…
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {GENRE_CATALOG.map((genre) => {
                        const selected = selectedGenres.includes(genre.id);
                        return (
                          <button
                            key={genre.id}
                            type="button"
                            onClick={() => toggleGenre(genre.id)}
                            className={`px-3 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                              selected
                                ? "bg-emerald-950/95 border-emerald-300/70 text-emerald-100 font-semibold"
                                : "bg-[#11141d]/90 border-white/25 text-zinc-100 hover:text-white hover:bg-[#252a36]"
                            }`}
                          >
                            {genre.label}
                          </button>
                        );
                      })}
                    </div>

                    {loadingDiscover && recommendedTracks.length === 0 ? (
                      <TrackSkeleton count={3} label="Loading recommendations…" />
                    ) : (
                      recommendedTracks.length > 0 && (
                        <div className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 pb-1 sm:grid sm:grid-cols-2 xl:grid-cols-3 sm:overflow-visible sm:pb-0">
                          {recommendedTracks.slice(0, 6).map(({ track, reason }, idx) => (
                            <div
                              key={track.id}
                              className={`snap-center shrink-0 w-[82%] sm:w-auto group flex items-center justify-between gap-2.5 p-2.5 rounded-2xl transition ${
                                idx === 0
                                  ? "bg-emerald-400/[0.08] hover:bg-emerald-400/[0.13] border border-emerald-400/35"
                                  : "bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08]"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  addTracks([track]);
                                  void handleSelectTrack(track);
                                }}
                                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <img
                                  src={track.coverUrl}
                                  alt={track.album}
                                  className="h-12 w-12 rounded-xl object-cover shrink-0 border border-white/10"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <p className="text-xs font-semibold text-white truncate">
                                      {track.title}
                                    </p>
                                    {idx === 0 && (
                                      <span className="shrink-0 rounded-full bg-emerald-400/20 px-1.5 py-px text-[9px] font-bold uppercase tracking-wider text-emerald-200">
                                        Top
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-zinc-400 truncate">
                                    {track.artist}
                                  </p>
                                  <p className="text-[10px] font-medium text-emerald-300/90 truncate mt-0.5">
                                    {reason}
                                  </p>
                                </div>
                              </button>
                              <button
                                type="button"
                                title="Start Song Radio"
                                aria-label={`Start Song Radio for ${track.title}`}
                                onClick={() => void handleStartSongRadio(track)}
                                className="opacity-70 group-hover:opacity-100 p-1.5 rounded-full text-zinc-300 hover:text-emerald-300 hover:bg-white/10 transition cursor-pointer shrink-0"
                              >
                                <Radio className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )
                    )}
                  </section>

                  {/* Quick-Access Tiles */}
                  {quickTiles.length > 0 && (
                    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                      {quickTiles.map((item, idx) => {
                        const targetTrack = "track" in item ? item.track : item;
                        if (!targetTrack) return null;
                        return (
                          <motion.button
                            key={`${item.id}-${idx}`}
                            type="button"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.28,
                              delay: Math.min(idx * 0.03, 0.24),
                            }}
                            whileHover={{ y: -2, scale: 1.02 }}
                            whileTap={{ scale: 0.97 }}
                            onClick={() => void handleSelectTrack(targetTrack)}
                            className="group flex items-center justify-between gap-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.08] overflow-hidden pr-2.5 text-left transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={item.coverUrl}
                                alt={item.title}
                                className="h-12 w-12 object-cover shrink-0"
                              />
                              <span className="text-xs font-semibold text-white truncate">
                                {item.title}
                              </span>
                            </div>
                            <span className="opacity-0 group-hover:opacity-100 h-7 w-7 rounded-full bg-zinc-100 text-zinc-950 flex items-center justify-center shrink-0 shadow-md transition">
                              <Play className="h-3.5 w-3.5 fill-current translate-x-px" />
                            </span>
                          </motion.button>
                        );
                      })}
                    </section>
                  )}

                  {/* Online Search Results */}
                  {searchQuery.trim().length >= 2 && (
                    <section className="space-y-2.5">
                      <h3 className="font-display text-sm font-bold text-white">
                        Online Song Results{" "}
                        {searchingOnline ? "• Searching…" : `(${searchResults.length})`}
                      </h3>
                      <div className="rounded-2xl bg-white/[0.03] border border-white/10 divide-y divide-white/[0.06] overflow-hidden">
                        {searchingOnline && searchResults.length === 0 ? (
                          <div className="p-2">
                            <TrackSkeleton
                              count={4}
                              label={`Scanning YouTube Music for "${searchQuery.trim()}"…`}
                            />
                          </div>
                        ) : (
                          searchResults.map((track, idx) => {
                            const active = track.id === currentTrack.id;
                            return (
                              <motion.div
                                key={track.id}
                                initial={{ opacity: 0, x: -8 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{
                                  duration: 0.2,
                                  delay: Math.min(idx * 0.025, 0.22),
                                }}
                                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-white/[0.07] transition-colors ${
                                  active ? "bg-white/[0.1]" : ""
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    addTracks([track]);
                                    void handleSelectTrack(track);
                                  }}
                                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <img
                                    src={track.coverUrl}
                                    alt={track.album}
                                    className="h-10 w-10 rounded-lg object-cover shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <p className="text-[13px] font-semibold text-white truncate">
                                      {track.title}
                                    </p>
                                    <p className="text-[11px] text-zinc-400 truncate">
                                      {track.artist} • {track.album}
                                    </p>
                                  </div>
                                </button>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    title="Add to Queue"
                                    aria-label={`Add ${track.title} to Queue`}
                                    onClick={() => {
                                      enqueueTrack(track);
                                      triggerQueuePulse();
                                      showToast(`Added "${track.title}" to Queue`, {
                                        tone: "success",
                                      });
                                    }}
                                    className="p-1.5 rounded-full text-zinc-400 hover:text-cyan-300 hover:bg-white/10 transition cursor-pointer"
                                  >
                                    <ListEnd className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    title={
                                      playlists.length > 0
                                        ? `Add to ${playlists[0].name}`
                                        : "Create My Mix & Add"
                                    }
                                    aria-label={`Add ${track.title} to playlist`}
                                    onClick={() => {
                                      if (playlists.length > 0) {
                                        addTrackToPlaylist(playlists[0].id, track);
                                        triggerLibraryPulse();
                                        showToast(
                                          `Added "${track.title}" to ${playlists[0].name}`,
                                          { tone: "success" }
                                        );
                                      } else {
                                        createPlaylist("My Mix");
                                        const created =
                                          usePlayerStore.getState().playlists[0];
                                        if (created) {
                                          addTrackToPlaylist(created.id, track);
                                        }
                                        triggerLibraryPulse();
                                        triggerCelebration('Created "My Mix"!');
                                        showToast(
                                          `Created "My Mix" and added "${track.title}"`,
                                          { tone: "success" }
                                        );
                                      }
                                    }}
                                    className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                                  >
                                    <ListPlus className="h-4 w-4" />
                                  </button>
                                </div>
                              </motion.div>
                            );
                          })
                        )}
                      </div>
                    </section>
                  )}

                  {/* Tracks List */}
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 min-w-0">
                        {selectedPlaylist ? (
                          editingPlaylistId === selectedPlaylist.id ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (editingPlaylistName.trim()) {
                                  renamePlaylist(
                                    selectedPlaylist.id,
                                    editingPlaylistName
                                  );
                                  showToast(
                                    `Renamed playlist to "${editingPlaylistName.trim()}"`,
                                    { tone: "success" }
                                  );
                                }
                                setEditingPlaylistId(null);
                              }}
                              className="flex items-center gap-1.5"
                            >
                              <input
                                type="text"
                                value={editingPlaylistName}
                                onChange={(e) =>
                                  setEditingPlaylistName(e.target.value)
                                }
                                aria-label="Rename playlist"
                                autoFocus
                                className="rounded-lg bg-white/[0.08] border border-white/20 px-2.5 py-1 text-xs text-white focus:outline-none focus:border-cyan-400/50"
                              />
                              <button
                                type="submit"
                                aria-label="Save playlist name"
                                className="p-1 rounded-lg bg-emerald-400/20 text-emerald-200 hover:bg-emerald-400/30 cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingPlaylistId(null)}
                                aria-label="Cancel rename"
                                className="p-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </form>
                          ) : (
                            <div className="flex items-center gap-2 min-w-0">
                              <h3 className="font-display text-sm font-bold text-zinc-100 truncate">
                                {selectedPlaylist.name}
                              </h3>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPlaylistId(selectedPlaylist.id);
                                  setEditingPlaylistName(selectedPlaylist.name);
                                }}
                                aria-label="Rename playlist"
                                title="Rename Playlist"
                                className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <span className="text-[11px] text-zinc-400 font-mono">
                                (<RollingNumber value={filteredTracks.length} /> •{" "}
                                {formatDurationTotal(
                                  filteredTracks.reduce(
                                    (sum, t) => sum + (t.durationSec || 0),
                                    0
                                  )
                                )}
                                )
                              </span>
                            </div>
                          )
                        ) : (
                          <h3 className="font-display text-sm font-bold text-zinc-200 inline-flex items-center gap-1">
                            <span>Tracks</span>
                            <span>
                              (<RollingNumber value={filteredTracks.length} />)
                            </span>
                          </h3>
                        )}
                      </div>

                      <select
                        value={librarySortBy}
                        onChange={(e) =>
                          setLibrarySortBy(e.target.value as SortByOption)
                        }
                        aria-label="Sort tracks"
                        className="rounded-full bg-white/[0.06] border border-white/12 px-2.5 py-1 text-[11px] text-zinc-200 focus:outline-none focus:border-cyan-400/50 cursor-pointer"
                      >
                        <option value="default" className="bg-zinc-900">
                          Sort: Default
                        </option>
                        <option value="title" className="bg-zinc-900">
                          Sort: Title
                        </option>
                        <option value="artist" className="bg-zinc-900">
                          Sort: Artist
                        </option>
                        <option value="duration" className="bg-zinc-900">
                          Sort: Duration
                        </option>
                        <option value="lossless" className="bg-zinc-900">
                          Sort: Lossless First
                        </option>
                      </select>
                    </div>

                    {loadingHome && filteredTracks.length === 0 ? (
                      <TrackSkeleton
                        count={6}
                        label="Loading tracks…"
                      />
                    ) : filteredTracks.length === 0 ? (
                      <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-6 text-center space-y-2">
                        <p className="text-sm text-zinc-300">
                          No tracks here yet.
                        </p>
                        <p className="text-xs text-zinc-500">
                          Search any song above, connect Spotify, or import local FLAC/MP3 files.
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] divide-y divide-white/[0.06] overflow-hidden">
                        {filteredTracks.map((track, idx) => {
                          const active = track.id === currentTrack.id;
                          return (
                            <motion.div
                              key={track.id}
                              initial={{ opacity: 0, x: -8 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{
                                duration: 0.24,
                                delay: Math.min(idx * 0.025, 0.22),
                              }}
                              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-white/[0.07] transition-colors ${
                                active ? "bg-white/[0.1]" : ""
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => void handleSelectTrack(track)}
                                className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <img
                                  src={track.coverUrl}
                                  alt={track.album}
                                  className="h-10 w-10 rounded-lg object-cover shrink-0"
                                />
                                <div className="min-w-0">
                                  <p
                                    className={`text-[13px] font-semibold truncate ${
                                      active ? "text-white" : "text-zinc-200"
                                    }`}
                                  >
                                    {track.title}
                                  </p>
                                  <p className="text-[11px] text-zinc-400 truncate">
                                    {track.artist} • {track.album}
                                  </p>
                                </div>
                              </button>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  title="Add to Queue"
                                  aria-label={`Add ${track.title} to Queue`}
                                  onClick={() => {
                                    enqueueTrack(track);
                                    triggerQueuePulse();
                                    showToast(`Added "${track.title}" to Queue`, {
                                      tone: "success",
                                    });
                                  }}
                                  className="p-1.5 rounded-full text-zinc-400 hover:text-cyan-300 hover:bg-white/10 transition cursor-pointer"
                                >
                                  <ListEnd className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Start Song Radio"
                                  aria-label={`Start Song Radio for ${track.title}`}
                                  onClick={() => void handleStartSongRadio(track)}
                                  className="p-1.5 rounded-full text-zinc-400 hover:text-emerald-300 hover:bg-white/10 transition cursor-pointer"
                                >
                                  <Radio className="h-3.5 w-3.5" />
                                </button>
                                {selectedPlaylist && (
                                  <button
                                    type="button"
                                    title={`Remove from ${selectedPlaylist.name}`}
                                    aria-label={`Remove ${track.title} from ${selectedPlaylist.name}`}
                                    onClick={() => {
                                      const snap = captureSnapshot();
                                      removeTrackFromPlaylist(
                                        selectedPlaylist.id,
                                        track.id
                                      );
                                      showToast(
                                        `Removed "${track.title}" from ${selectedPlaylist.name}`,
                                        { undoSnapshot: snap, actionLabel: "Undo" }
                                      );
                                    }}
                                    className="p-1.5 rounded-full text-zinc-400 hover:text-rose-400 hover:bg-white/10 transition cursor-pointer"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <span className="font-mono rounded-full px-2 py-0.5 text-[10px] font-medium bg-white/[0.07] text-zinc-300 border border-white/10">
                                  {track.source === "local" && track.quality.lossless
                                    ? `${track.quality.codec} ${track.quality.bitDepth}b/${(
                                        track.quality.sampleRateHz / 1000
                                      ).toFixed(0)}k`
                                    : track.source.toUpperCase()}
                                </span>
                              </div>
                            </motion.div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </motion.div>
              )}
            </AnimatePresence>
          </Suspense>
        </motion.main>

        {/* RIGHT COLUMN (Desktop >= lg): Connect / Queue */}
        <AnimatePresence>
          {rightPanelOpen && !(activeView === "videos" && videoTheaterMode) && (
            <motion.aside
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="w-72 xl:w-80 2xl:w-96 shrink-0 hidden lg:flex flex-col liquid-glass rounded-2xl overflow-hidden"
            >
              {rightPanelInner}
            </motion.aside>
          )}
        </AnimatePresence>

        {/* RIGHT DRAWER (Mobile/Tablet < lg): Slide-over Connect / Queue */}
        <AnimatePresence>
          {rightPanelOpen && !(activeView === "videos" && videoTheaterMode) && (
            <div className="fixed inset-0 z-40 lg:hidden flex justify-end">
              <motion.button
                type="button"
                aria-label="Close right drawer"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={() => setRightPanelOpen(false)}
                className="fixed inset-0 bg-black/60 backdrop-blur-sm cursor-pointer"
              />
              <motion.aside
                initial={{ opacity: 0, x: 36 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 36 }}
                transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-10 w-80 max-w-[90vw] h-full flex flex-col liquid-glass rounded-l-2xl overflow-hidden shadow-2xl"
              >
                {rightPanelInner}
              </motion.aside>
            </div>
          )}
        </AnimatePresence>
      </div>

      {/* Floating Mini-PiP Window */}
      <MiniPipPlayer />

      {/* Bottom Player Bar */}
      <FloatingLiquidDock
        onOpenEq={() => setEqOpen(true)}
        onOpenDevices={() => setDevicesOpen(true)}
      />

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav onOpenAuth={() => setAuthOpen(true)} />

      {/* Dual-Deck Audio Playback Bridge (Primary + Secondary for Web Audio Crossfade) */}
      <audio
        ref={primaryAudioRef}
        {...createAudioDeckHandlers("primary")}
        className="hidden"
      />
      <audio
        ref={secondaryAudioRef}
        {...createAudioDeckHandlers("secondary")}
        className="hidden"
      />

      {/* Reversible Action Undo Toast */}
      <UndoToast
        toast={uiToast}
        onUndo={restoreLibrarySnapshot}
        onDismiss={() => setUiToast(null)}
      />

      {/* Global Keyboard Shortcuts Modal */}
      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        groups={SHORTCUT_GROUPS}
      />

      {/* Lazy-loaded Modals */}
      <Suspense fallback={null}>
        <EqualizerDialog open={eqOpen} onClose={() => setEqOpen(false)} />
        <AudioDeviceDialog open={devicesOpen} onClose={() => setDevicesOpen(false)} />
        <SpotifyConnectDialog open={spotifyOpen} onClose={() => setSpotifyOpen(false)} />
        <AuthDialog
          open={authOpen}
          onClose={() => setAuthOpen(false)}
          onOpenSpotify={() => setSpotifyOpen(true)}
        />
      </Suspense>
    </div>
    </MotionConfig>
  );
}
