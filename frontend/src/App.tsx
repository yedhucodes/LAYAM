import {
  Archive,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Headphones,
  Heart,
  Home,
  Laptop,
  ListPlus,
  Minus,
  MoreHorizontal,
  Play,
  Plus,
  Radio,
  Search,
  Settings,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  Users,
  Wifi,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { ChangeEvent, lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { FluidShaderCanvas } from "./components/glass/FluidShaderCanvas";
import { LiquidGlassButton } from "./components/glass/LiquidGlassButton";
import { LiquidLogo3D } from "./components/glass/LiquidLogo3D";
import { RollingNumber } from "./components/glass/RollingNumber";
import { SplashIntro } from "./components/glass/SplashIntro";
import { TrackSkeleton } from "./components/glass/TrackSkeleton";
import { extractPaletteFromImageUrl } from "./components/glass/thumbnailPalette";
import { MobileBottomNav } from "./components/navigation/MobileBottomNav";
import { FloatingLiquidDock } from "./components/player/FloatingLiquidDock";
import { MiniPipPlayer } from "./components/video/MiniPipPlayer";
import {
  buildDiscordPresencePayload,
  clearDiscordPresence,
  syncDiscordPresence,
} from "./services/discordRpc";
import { fetchSyncedLyrics } from "./services/lyricsService";
import { GENRE_CATALOG } from "./services/recommendationEngine";
import {
  exchangeSpotifyCode,
  fetchSpotifyLibrary,
} from "./services/spotifyAuth";
import {
  getApiBase,
  isTauriRuntime,
  nativeCloseWindow,
  nativeMinimizeWindow,
  nativePickFolder,
  nativePlayTrack,
  nativeScanLosslessFolder,
  nativeSeek,
  nativeSetEq,
  nativeSetVolume,
  nativeToggleMaximizeWindow,
  nativeTogglePause,
} from "./services/tauriBridge";
import {
  applyWebEq,
  attachAudioDsp,
  readLiveFftBins,
  resumeAudioDsp,
} from "./services/webAudioDsp";
import { useShallow } from "zustand/react/shallow";
import {
  cancelPendingPrefetch,
  prefetchTrackRoute,
  resolveSpotifyTrackToYoutube,
} from "./services/ytRouteResolver";
import { usePlayerStore } from "./store/playerStore";
import { Track } from "./types/music";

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

export default function App() {
  const bassEnergy = usePlayerStore(
    (s) => ((s.fftBins[0] ?? 0.2) + (s.fftBins[1] ?? 0.2) + (s.fftBins[2] ?? 0.2)) / 3
  );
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
    spotifyConnected,
    spotifyUser,
    spotifyDevices,
    wasapiExclusive,
    rightPanelOpen,
    rightPanelTab,
    libraryFilter,
    feedFilter,
    selectedPlaylistId,
    mediaMode,
    videoTheaterMode,
    ambientSettings,
    ambientEdgeColors,
    extractedPalette,
    spotifyClientId,
    resolvedStreamUrl,
    volume,
    muted,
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
    setFeedFilter,
    setSelectedPlaylistId,
    setExtractedPalette,
    setLyrics,
    setPositionFromAudio,
    setStreamDurationSec,
    setFftBins,
    setRoutingState,
    mergeSpotifyLibrary,
    createPlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    playTrack,
    togglePlay,
    nextTrack,
    seek,
    setVolume,
    toggleMute,
    addTracks,
    hydrateHomeFeed,
    toggleGenre,
    setAutoplayEnabled,
    setDiscordRpcEnabled,
    setDiscordClientId,
    addListeningSeconds,
    setRecommendationCandidates,
    startSongRadio,
    appendAutoplayTracks,
    tickSimulation,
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
      spotifyConnected: s.spotifyConnected,
      spotifyUser: s.spotifyUser,
      spotifyDevices: s.spotifyDevices,
      wasapiExclusive: s.wasapiExclusive,
      rightPanelOpen: s.rightPanelOpen,
      rightPanelTab: s.rightPanelTab,
      libraryFilter: s.libraryFilter,
      feedFilter: s.feedFilter,
      selectedPlaylistId: s.selectedPlaylistId,
      mediaMode: s.mediaMode,
      videoTheaterMode: s.videoTheaterMode,
      ambientSettings: s.ambientSettings,
      ambientEdgeColors: s.ambientEdgeColors,
      extractedPalette: s.extractedPalette,
      spotifyClientId: s.spotifyClientId,
      resolvedStreamUrl: s.resolvedStreamUrl,
      volume: s.volume,
      muted: s.muted,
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
      setFeedFilter: s.setFeedFilter,
      setSelectedPlaylistId: s.setSelectedPlaylistId,
      setExtractedPalette: s.setExtractedPalette,
      setLyrics: s.setLyrics,
      setPositionFromAudio: s.setPositionFromAudio,
      setStreamDurationSec: s.setStreamDurationSec,
      setFftBins: s.setFftBins,
      setRoutingState: s.setRoutingState,
      mergeSpotifyLibrary: s.mergeSpotifyLibrary,
      createPlaylist: s.createPlaylist,
      deletePlaylist: s.deletePlaylist,
      addTrackToPlaylist: s.addTrackToPlaylist,
      playTrack: s.playTrack,
      togglePlay: s.togglePlay,
      nextTrack: s.nextTrack,
      seek: s.seek,
      setVolume: s.setVolume,
      toggleMute: s.toggleMute,
      addTracks: s.addTracks,
      hydrateHomeFeed: s.hydrateHomeFeed,
      toggleGenre: s.toggleGenre,
      setAutoplayEnabled: s.setAutoplayEnabled,
      setDiscordRpcEnabled: s.setDiscordRpcEnabled,
      setDiscordClientId: s.setDiscordClientId,
      addListeningSeconds: s.addListeningSeconds,
      setRecommendationCandidates: s.setRecommendationCandidates,
      startSongRadio: s.startSongRadio,
      appendAutoplayTracks: s.appendAutoplayTracks,
      tickSimulation: s.tickSimulation,
    }))
  );

  const [eqOpen, setEqOpen] = useState(false);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [spotifyOpen, setSpotifyOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchingOnline, setSearchingOnline] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [showCreatePl, setShowCreatePl] = useState(false);
  const [loadingDiscover, setLoadingDiscover] = useState(false);
  const [uiNotice, setUiNotice] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadedStreamRef = useRef<string | null>(null);

  // Hydrate live trending music on fresh start (zero demo data)
  useEffect(() => {
    if (tracks.length > 0) return;
    let cancelled = false;
    getApiBase()
      .then((base) => fetch(`${base}/api/yt/home`))
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { tracks?: Track[] } | null) => {
        if (!cancelled && data?.tracks?.length) {
          hydrateHomeFeed(data.tracks);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [tracks.length, hydrateHomeFeed]);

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
      import("./services/spotifyAuth").then(({ buildSpotifyAuthUrl }) =>
        buildSpotifyAuthUrl(connectCid, redirectUri).then(({ url, verifier }) => {
          sessionStorage.setItem("glarva_pkce_verifier", verifier);
          sessionStorage.setItem("glarva_pkce_redirect", redirectUri);
          window.location.assign(url);
        })
      );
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
      .catch(() => {});
  }, [spotifyClientId, mergeSpotifyLibrary]);

  // Auto-resolve audio stream when playing an audio track (guarded against rapid skips)
  useEffect(() => {
    if (!isPlaying || mediaMode === "video" || resolvedStreamUrl || !currentTrack.sourceUri) {
      return;
    }
    if (currentTrack.sourceUri.startsWith("blob:")) {
      setRoutingState("routed", currentTrack.sourceUri, null);
      return;
    }
    let cancelled = false;
    const targetTrackId = currentTrack.id;
    setRoutingState("resolving", null, null);
    resolveSpotifyTrackToYoutube(currentTrack).then((resolved) => {
      if (cancelled || usePlayerStore.getState().currentTrack.id !== targetTrackId) {
        return;
      }
      if (resolved?.streamUrl) {
        setRoutingState("routed", resolved.streamUrl, resolved.videoId);
      } else {
        setRoutingState("fallback", null, null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isPlaying, mediaMode, resolvedStreamUrl, currentTrack, setRoutingState]);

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
      const params = new URLSearchParams({
        artist: currentTrack.artist,
        title: currentTrack.title,
        duration: String(currentTrack.durationSec),
        quality: String(qHeight),
      });
      void getApiBase()
        .then((base) =>
          fetch(`${base}/api/yt/resolve-video?${params.toString()}`, {
            signal: controller.signal,
            priority: "low",
          } as RequestInit)
        )
        .catch(() => {
          // Non-fatal background pre-resolve
        });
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

  // Sync play/pause, volume, and seek to Rust AudioEngine when playing local files in Tauri
  useEffect(() => {
    if (
      !isTauriRuntime() ||
      currentTrack.source !== "local" ||
      currentTrack.sourceUri.startsWith("blob:")
    ) {
      return;
    }
    void nativeTogglePause(!isPlaying);
    void nativeSetVolume(muted ? 0 : volume);
  }, [isPlaying, volume, muted, currentTrack.source, currentTrack.sourceUri]);

  useEffect(() => {
    if (
      !lastSeekAt ||
      !isTauriRuntime() ||
      currentTrack.source !== "local" ||
      currentTrack.sourceUri.startsWith("blob:")
    ) {
      return;
    }
    void nativeSeek(usePlayerStore.getState().positionSec);
  }, [lastSeekAt, currentTrack.source, currentTrack.sourceUri]);

  // Sync resolved audio stream with <audio> playback bridge + Web Audio DSP
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (mediaMode === "video") {
      el.pause();
      return;
    }
    el.volume = muted ? 0 : volume;
    if (!resolvedStreamUrl) {
      el.pause();
      if (loadedStreamRef.current !== null) {
        loadedStreamRef.current = null;
        el.removeAttribute("src");
        el.load();
      }
      return;
    }
    if (loadedStreamRef.current !== resolvedStreamUrl) {
      loadedStreamRef.current = resolvedStreamUrl;
      el.src = resolvedStreamUrl;
      el.load();
      attachAudioDsp(el);
      applyWebEq(eqEnabled, eqBands.map((b) => b.gainDb));
    }
    if (isPlaying) {
      resumeAudioDsp();
      el.play().catch(() => {});
      const { queue: q, currentTrack: cur } = usePlayerStore.getState();
      const idx = q.findIndex((t) => t.id === cur.id);
      if (idx !== -1 && q.length > 1) {
        prefetchTrackRoute(q[(idx + 1) % q.length]);
      }
    } else {
      el.pause();
    }
  }, [resolvedStreamUrl, isPlaying, volume, muted, mediaMode, eqEnabled, eqBands]);

  // Apply manual seeks directly to <audio>
  useEffect(() => {
    const el = audioRef.current;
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
  }, [lastSeekAt, mediaMode, resolvedStreamUrl]);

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

  // Simulation + real Web Audio AnalyserNode FFT reader
  useEffect(() => {
    const id = setInterval(() => {
      const liveBins = readLiveFftBins(32);
      if (liveBins && isPlaying && mediaMode === "audio") {
        setFftBins(liveBins);
      } else {
        tickSimulation();
      }
    }, 120);
    return () => clearInterval(id);
  }, [isPlaying, mediaMode, setFftBins, tickSimulation]);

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

  // Global audio keyboard shortcuts
  useEffect(() => {
    if (activeView === "videos") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const state = usePlayerStore.getState();
      if (e.key === " ") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        seek(state.positionSec - 5);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        seek(state.positionSec + 5);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setVolume(state.volume + 0.05);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setVolume(state.volume - 0.05);
      } else if (e.key.toLowerCase() === "m") {
        e.preventDefault();
        toggleMute();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeView, togglePlay, seek, setVolume, toggleMute]);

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
    return list;
  }, [tracks, playlists, selectedPlaylistId, feedFilter, activeView, searchQuery]);

  const handleSelectTrack = async (track: Track) => {
    cancelPendingPrefetch();
    playTrack(track);
    if (track.mediaKind === "video") return;
    if (isTauriRuntime() && track.source === "local") {
      await nativePlayTrack(track, wasapiExclusive);
    }
  };

  const handleYoutubeSearch = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setActiveView("home");
    setSearchingOnline(true);
    try {
      const base = await getApiBase();
      const resp = await fetch(`${base}/api/yt/search?q=${encodeURIComponent(q)}`);
      const data = (await resp.json()) as { tracks?: Track[] };
      setSearchResults(data.tracks ?? []);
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
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const imported: Track[] = [];
    for (const file of Array.from(files)) {
      const isVid = file.type.startsWith("video/");
      const ext = file.name.split(".").pop()?.toUpperCase() || "AUDIO";
      const blobUrl = URL.createObjectURL(file);
      const lossless = ["FLAC", "WAV", "ALAC", "AIFF"].includes(ext);
      imported.push({
        id: `loc-${file.name}-${file.size}`,
        title: file.name.replace(/\.[^.]+$/, ""),
        artist: "Local Library",
        album: isVid ? "Local Video" : "Local Lossless",
        durationSec: 240,
        coverUrl: "/layam-logo.svg",
        accentColors: ["#f4f4f5", "#a1a1aa", "#52525b"],
        source: "local",
        sourceUri: blobUrl,
        mediaKind: isVid ? "video" : "audio",
        video: isVid
          ? { resolution: "HD", fps: 60, videoCodec: ext, streamUrl: blobUrl }
          : undefined,
        quality: {
          codec: (lossless ? ext : "AAC") as Track["quality"]["codec"],
          bitDepth: lossless ? 24 : 16,
          sampleRateHz: lossless ? 96000 : 48000,
          lossless,
        },
        liked: false,
      });
    }
    if (imported.length > 0) {
      addTracks(imported);
      void handleSelectTrack(imported[0]);
    }
    e.target.value = "";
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

  const shaderColors: [string, string, string] =
    mediaMode === "video" && ambientSettings.enabled
      ? [ambientEdgeColors[0], ambientEdgeColors[1], ambientEdgeColors[2]]
      : extractedPalette;

  const userInitial =
    authUser?.name?.slice(0, 1).toUpperCase() ??
    spotifyUser?.slice(0, 1).toUpperCase() ??
    "L";

  return (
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

      {/* Ambient WebGL2 Liquid Caustic Backdrop */}
      <FluidShaderCanvas
        colors={shaderColors}
        bassEnergy={bassEnergy}
        isPlaying={isPlaying}
        intensity={
          mediaMode === "video" && ambientSettings.enabled
            ? Math.max(1.15, ambientSettings.intensity * 1.45)
            : 0.9
        }
      />

      {/* Full-Viewport Video Ambilight Edge Wash */}
      {mediaMode === "video" && ambientSettings.enabled && (
        <div
          aria-hidden="true"
          style={{
            opacity: Math.min(0.85, ambientSettings.intensity * 0.72),
            background: [
              `radial-gradient(ellipse 80% 45% at 50% 0%, ${ambientEdgeColors[0]}99 0%, transparent 72%)`,
              `radial-gradient(ellipse 45% 80% at 100% 50%, ${ambientEdgeColors[1]}88 0%, transparent 72%)`,
              `radial-gradient(ellipse 80% 45% at 50% 100%, ${ambientEdgeColors[2]}99 0%, transparent 72%)`,
              `radial-gradient(ellipse 45% 80% at 0% 50%, ${ambientEdgeColors[3]}88 0%, transparent 72%)`,
            ].join(", "),
          }}
          className="pointer-events-none fixed inset-0 z-0 transition-all duration-500"
        />
      )}

      {/* Top Global Bar */}
      <motion.header
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        data-tauri-drag-region
        className="relative z-20 flex items-center justify-between gap-2 sm:gap-4 px-3.5 py-2"
      >
        <div className="flex items-center gap-2.5" data-tauri-no-drag>
          <button
            type="button"
            onClick={() => setShowSplash(true)}
            className="flex items-center gap-2.5 cursor-pointer"
            title="Replay Intro"
          >
            <LiquidLogo3D
              size={36}
              accentHex={extractedPalette[0]}
              bassEnergy={bassEnergy}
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

          <div className="relative flex-1 flex items-center">
            <Search className="absolute left-3.5 h-4 w-4 text-zinc-400 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleYoutubeSearch();
              }}
              placeholder="Search songs, artists, or playlists…"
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

        {/* Right: Account, Spotify Connect, Window Controls */}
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
            onClick={() => setRightPanelTab("connect")}
            aria-label="Devices"
            className="hidden md:inline-flex p-2 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <Users className="h-4 w-4" />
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
            transition={{ duration: 0.5, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            className="w-64 xl:w-72 shrink-0 hidden md:flex flex-col liquid-glass rounded-2xl overflow-hidden"
          >
            <div className="px-4 pt-3.5 pb-2 flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-white tracking-tight">
                Your Library
              </h2>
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

            {showCreatePl && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createPlaylist(newPlaylistName);
                  setNewPlaylistName("");
                  setShowCreatePl(false);
                }}
                className="px-3 pb-2 flex items-center gap-1.5"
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
            <div className="flex-1 overflow-y-auto glass-scroll px-2 pb-3 space-y-0.5">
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
                        onClick={() => deletePlaylist(pl.id)}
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
          transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className={`flex-1 liquid-glass rounded-2xl glass-scroll min-w-0 ${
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
                />
              ) : activeView === "immersive" ? (
                <ImmersiveVisualizer key="immersive" />
              ) : activeView === "videos" ? (
                <motion.div
                  key="videos"
                  initial={{ opacity: 0, y: 14, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -12, scale: 0.99 }}
                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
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
                            transition={{ delay: idx * 0.04, duration: 0.25 }}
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
                          {currentTrack.quality.lossless
                            ? "24-BIT LOSSLESS"
                            : currentTrack.source === "youtube"
                            ? "AD-FREE STREAM"
                            : "SPOTIFY → YT AD-FREE"}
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
                          <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                          Made For Your Genres
                        </h3>
                        <p className="text-[11px] text-zinc-400">
                          Choose genres to tune your Spotify-style recommendation mix
                        </p>
                      </div>
                      {loadingDiscover && (
                        <span className="text-[11px] text-zinc-400 animate-pulse">
                          Tuning mix…
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {GENRE_CATALOG.map((genre) => {
                        const selected = selectedGenres.includes(genre.id);
                        return (
                          <motion.button
                            key={genre.id}
                            type="button"
                            whileHover={{ scale: 1.04 }}
                            whileTap={{ scale: 0.94 }}
                            onClick={() => toggleGenre(genre.id)}
                            className={`px-3 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                              selected
                                ? "bg-emerald-400/20 border-emerald-400/50 text-emerald-200 font-semibold"
                                : "bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white hover:bg-white/[0.09]"
                            }`}
                          >
                            {genre.label}
                          </motion.button>
                        );
                      })}
                    </div>

                    {loadingDiscover && recommendedTracks.length === 0 ? (
                      <TrackSkeleton count={3} label="Tuning your genre affinity mix…" />
                    ) : (
                      recommendedTracks.length > 0 && (
                        <div className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 pb-1 sm:grid sm:grid-cols-2 xl:grid-cols-3 sm:overflow-visible sm:pb-0">
                          {recommendedTracks.slice(0, 6).map(({ track, reason }, idx) => (
                            <motion.div
                              key={track.id}
                              initial={{ opacity: 0, y: 8 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.24, delay: idx * 0.03 }}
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
                            </motion.div>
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
                                transition={{ duration: 0.2, delay: idx * 0.025 }}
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
                                <button
                                  type="button"
                                  title={
                                    playlists.length > 0
                                      ? `Add to ${playlists[0].name}`
                                      : "Create My Mix & Add"
                                  }
                                  onClick={() => {
                                    if (playlists.length > 0) {
                                      addTrackToPlaylist(playlists[0].id, track);
                                      setUiNotice(`Added "${track.title}" to ${playlists[0].name}`);
                                    } else {
                                      createPlaylist("My Mix");
                                      const created = usePlayerStore.getState().playlists[0];
                                      if (created) addTrackToPlaylist(created.id, track);
                                      setUiNotice(`Created "My Mix" and added "${track.title}"`);
                                    }
                                    window.setTimeout(() => setUiNotice(null), 2200);
                                  }}
                                  className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                                >
                                  <ListPlus className="h-4 w-4" />
                                </button>
                              </motion.div>
                            );
                          })
                        )}
                      </div>
                    </section>
                  )}

                  {/* Tracks List */}
                  <section className="space-y-2.5">
                    <h3 className="font-display text-sm font-bold text-zinc-200">
                      {selectedPlaylistId
                        ? playlists.find((p) => p.id === selectedPlaylistId)?.name ??
                          "Playlist"
                        : "Tracks"}{" "}
                      ({filteredTracks.length})
                    </h3>
                    {filteredTracks.length === 0 ? (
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
                                delay: Math.min(idx * 0.025, 0.25),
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
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  title="Start Song Radio"
                                  aria-label={`Start Song Radio for ${track.title}`}
                                  onClick={() => void handleStartSongRadio(track)}
                                  className="p-1.5 rounded-full text-zinc-400 hover:text-emerald-300 hover:bg-white/10 transition cursor-pointer"
                                >
                                  <Radio className="h-3.5 w-3.5" />
                                </button>
                                <span className="font-mono rounded-full px-2 py-0.5 text-[10px] font-medium bg-white/[0.07] text-zinc-300 border border-white/10">
                                  {track.quality.lossless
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

        {/* RIGHT COLUMN: Connect / Queue */}
        <AnimatePresence>
          {rightPanelOpen && !(activeView === "videos" && videoTheaterMode) && (
            <motion.aside
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="w-64 xl:w-72 shrink-0 hidden lg:flex flex-col liquid-glass rounded-2xl overflow-hidden"
            >
              <div className="px-4 py-3.5 flex items-center justify-between border-b border-white/[0.06]">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setRightPanelTab("connect")}
                    className={`font-display text-sm font-bold transition cursor-pointer ${
                      rightPanelTab === "connect"
                        ? "text-white"
                        : "text-zinc-500 hover:text-white"
                    }`}
                  >
                    Connect
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightPanelTab("queue")}
                    className={`font-display text-sm font-bold transition cursor-pointer ${
                      rightPanelTab === "queue"
                        ? "text-white"
                        : "text-zinc-500 hover:text-white"
                    }`}
                  >
                    Queue
                  </button>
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

              {rightPanelTab === "connect" ? (
                <div className="p-3.5 flex-1 overflow-y-auto glass-scroll space-y-5">
                  <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-full bg-emerald-400/15 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
                        <Headphones className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-emerald-300 truncate">
                          LAYAM ({wasapiExclusive ? "WASAPI" : "Shared"})
                        </p>
                        <p className="text-[11px] text-zinc-400">This device</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
                      <span className="text-[11px] text-zinc-400 leading-tight">
                        Audio output & Spotify
                      </span>
                      <LiquidGlassButton
                        variant="pill"
                        onClick={() => setDevicesOpen(true)}
                        className="shrink-0"
                      >
                        Devices
                      </LiquidGlassButton>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-bold text-zinc-300">Available devices</p>
                    {spotifyDevices.map((dev) => (
                      <div
                        key={dev.id}
                        className="flex items-center gap-3 rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2.5"
                      >
                        {dev.type === "Smartphone" ? (
                          <Smartphone className="h-4 w-4 text-zinc-400 shrink-0" />
                        ) : (
                          <Laptop className="h-4 w-4 text-zinc-200 shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-white truncate">
                            {dev.name}
                          </p>
                          <p className="text-[10px] text-zinc-500">
                            {dev.isActive ? "Active output" : "Spotify Connect"}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-3.5 pt-2">
                    <div className="flex items-start gap-3 text-zinc-400">
                      <Wifi className="h-4 w-4 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-semibold text-zinc-200">
                          Spotify + YT Routing
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {spotifyConnected
                            ? `Connected as ${spotifyUser}`
                            : "Sign in via Spotify Connect"}
                        </p>
                      </div>
                    </div>

                    {/* Discord Rich Presence + Custom Obsidian-Glass Banner Preview */}
                    <div className="rounded-2xl bg-white/[0.03] border border-white/10 overflow-hidden">
                      <div className="relative h-20 w-full overflow-hidden border-b border-white/10">
                        <img
                          src="/layam-discord-banner.jpg"
                          alt="LAYAM Discord Rich Presence Banner"
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#07090f] via-transparent to-transparent" />
                        <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-200">
                            Discord RPC
                          </span>
                          <button
                            type="button"
                            onClick={() => setDiscordRpcEnabled(!discordRpcEnabled)}
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border transition cursor-pointer ${
                              discordRpcEnabled
                                ? "bg-indigo-400/20 border-indigo-400/40 text-indigo-200"
                                : "bg-white/[0.06] border-white/10 text-zinc-400"
                            }`}
                          >
                            {discordRpcEnabled ? "Active" : "Off"}
                          </button>
                        </div>
                      </div>

                      <div className="p-3 space-y-2.5">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={currentTrack.coverUrl}
                            alt={currentTrack.album}
                            className="h-9 w-9 rounded-lg object-cover shrink-0 border border-white/10"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-semibold text-white truncate">
                              {currentTrack.id === "empty-idle"
                                ? "Idle on LAYAM"
                                : currentTrack.title}
                            </p>
                            <p className="text-[10px] text-zinc-400 truncate">
                              {mediaMode === "video" ? "Watching" : "Listening"} •{" "}
                              {currentTrack.artist}
                            </p>
                          </div>
                        </div>

                        <input
                          type="text"
                          value={discordClientId}
                          onChange={(e) => setDiscordClientId(e.target.value)}
                          placeholder="Discord App Client ID"
                          aria-label="Discord Application Client ID"
                          className="w-full rounded-lg bg-white/[0.05] border border-white/10 px-2.5 py-1.5 text-[11px] text-white placeholder:text-zinc-500 focus:outline-none focus:border-indigo-400/50"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3 flex-1 overflow-y-auto glass-scroll space-y-2">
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

                  <div className="flex items-center justify-between px-1 pt-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Next in Queue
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
                  {queue
                    .filter((t) => t.id !== currentTrack.id)
                    .map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => void handleSelectTrack(t)}
                        className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-white/[0.07] text-left transition cursor-pointer"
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
                    ))}
                </div>
              )}
            </motion.aside>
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

      {/* Audio Playback Bridge */}
      <audio
        ref={audioRef}
        onLoadStart={() => {
          if (resolvedStreamUrl) setRoutingState("resolving", resolvedStreamUrl);
        }}
        onCanPlay={() => {
          if (resolvedStreamUrl) setRoutingState("routed", resolvedStreamUrl);
        }}
        onPlaying={() => {
          if (resolvedStreamUrl) setRoutingState("routed", resolvedStreamUrl);
        }}
        onWaiting={() => {
          if (resolvedStreamUrl) setRoutingState("resolving", resolvedStreamUrl);
        }}
        onStalled={() => {
          setUiNotice("Audio stream buffering slowly…");
          window.setTimeout(() => setUiNotice(null), 2500);
        }}
        onError={() => {
          if (resolvedStreamUrl) {
            setRoutingState("fallback", null, null);
            setUiNotice("Audio stream failed to load — try skipping or re-selecting.");
            window.setTimeout(() => setUiNotice(null), 3000);
          }
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setStreamDurationSec(Math.round(d));
          }
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (
            !el.paused &&
            !el.seeking &&
            resolvedStreamUrl &&
            loadedStreamRef.current === resolvedStreamUrl
          ) {
            setPositionFromAudio(el.currentTime);
          }
        }}
        onEnded={(e) => {
          const el = e.currentTarget;
          const justSeeked =
            Date.now() - usePlayerStore.getState().lastSeekAt < 450;
          if (
            !el.seeking &&
            !justSeeked &&
            resolvedStreamUrl &&
            loadedStreamRef.current === resolvedStreamUrl
          ) {
            nextTrack();
          }
        }}
        className="hidden"
      />

      {/* Toast Notification Pill */}
      <AnimatePresence>
        {uiNotice && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 rounded-full bg-zinc-900/95 border border-white/15 px-4 py-1.5 text-xs font-medium text-white shadow-xl backdrop-blur-xl pointer-events-none"
          >
            {uiNotice}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Startup Splash */}
      <AnimatePresence>
        {showSplash && <SplashIntro onDone={() => setShowSplash(false)} />}
      </AnimatePresence>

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
  );
}
