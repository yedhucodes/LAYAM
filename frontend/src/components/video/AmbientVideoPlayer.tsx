import {
  Keyboard,
  Maximize,
  Minimize2,
  Music2,
  Pause,
  PictureInPicture2,
  Play,
  Sparkles,
  Tv,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { getApiBase, isTauriRuntime } from "../../services/tauriBridge";
import { usePlayerStore } from "../../store/playerStore";
import { VideoQualityOption } from "../../types/music";
import { LiquidGlassButton } from "../glass/LiquidGlassButton";
import { LiquidLogo3D } from "../glass/LiquidLogo3D";
import {
  EdgePalette,
  extractEdgeColorsFromRgba,
  lerpHexColor,
} from "./ambilightSampler";
import { PLAYBACK_SPEEDS, resolveYouTubeShortcut } from "./videoShortcuts";

const QUALITY_OPTIONS: VideoQualityOption[] = [
  "360p",
  "480p",
  "720p",
  "1080p",
  "1440p",
  "2160p",
];

export function AmbientVideoPlayer() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const samplerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothedRef = useRef<EdgePalette>([
    "#06b6d4",
    "#3b82f6",
    "#a855f7",
    "#ec4899",
  ]);

  const {
    currentTrack,
    isPlaying,
    volume,
    muted,
    playbackRate,
    videoTheaterMode,
    ambientSettings,
    ambientEdgeColors,
    resolvedVideoId,
    videoQuality,
    lastSeekAt,
    togglePlay,
    seek,
    setPositionFromAudio,
    setVolume,
    toggleMute,
    setPlaybackRate,
    setVideoTheaterMode,
    setVideoPipOpen,
    setActiveView,
    setAmbientSettings,
    setAmbientEdgeColors,
    setVideoQuality,
    switchToAudioMode,
  } = usePlayerStore();

  const [controlsVisible, setControlsVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [videoBuffering, setVideoBuffering] = useState(true);
  const [musicVideoId, setMusicVideoId] = useState<string | null>(null);
  const [apiBase, setApiBase] = useState("");

  useEffect(() => {
    void getApiBase().then(setApiBase);
  }, []);
  const [hudText, setHudText] = useState<string | null>(null);
  const hudTimerRef = useRef<number | null>(null);
  const [localTime, setLocalTime] = useState(0);
  const [localDuration, setLocalDuration] = useState(currentTrack.durationSec);
  const pendingResumeRef = useRef<number | null>(null);
  const didApplyResumeRef = useRef(false);

  // Resolve actual Music Video (not static Topic audio cover) when switching a song to Video
  useEffect(() => {
    if (currentTrack.video?.streamUrl) {
      setMusicVideoId(null);
      return;
    }
    let cancelled = false;
    setVideoBuffering(true);
    setMusicVideoId(null);
    setLocalDuration(currentTrack.durationSec);
    const params = new URLSearchParams({
      artist: currentTrack.artist,
      title: currentTrack.title,
      duration: String(currentTrack.durationSec),
      quality: String(parseInt(videoQuality, 10) || 720),
    });
    getApiBase()
      .then((base) => fetch(`${base}/api/yt/resolve-video?${params.toString()}`))
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { videoId?: string; durationSec?: number } | null) => {
        if (!cancelled) {
          setMusicVideoId(data?.videoId ?? resolvedVideoId);
          if (data?.durationSec && data.durationSec > 10) {
            setLocalDuration(data.durationSec);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setMusicVideoId(resolvedVideoId);
      });
    return () => {
      cancelled = true;
    };
  }, [currentTrack.id, currentTrack.artist, currentTrack.title, currentTrack.video?.streamUrl, resolvedVideoId]);

  const flashHud = useCallback((text: string) => {
    setHudText(text);
    if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    hudTimerRef.current = window.setTimeout(() => setHudText(null), 750);
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const qualityHeight = parseInt(videoQuality, 10) || 1080;
  const activeYtVid = musicVideoId ?? resolvedVideoId;
  const streamUrl =
    currentTrack.video?.streamUrl ??
    (activeYtVid && (!isTauriRuntime() || apiBase)
      ? `${apiBase}/api/yt/stream?id=${encodeURIComponent(activeYtVid)}&quality=${qualityHeight}`
      : undefined);

  // Sync manual seeks (e.g. bottom dock scrubber or lyrics tap) into <video>
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !lastSeekAt) return;
    const target = usePlayerStore.getState().positionSec;
    if (Number.isFinite(v.duration) && v.duration > 0) {
      v.currentTime = Math.max(0, Math.min(target, Math.max(0, v.duration - 0.25)));
    } else {
      v.currentTime = Math.max(0, target);
    }
  }, [lastSeekAt]);

  // Sync play/pause, volume, and playbackRate with <video>
  useEffect(() => {
    pendingResumeRef.current = null;
    didApplyResumeRef.current = false;
  }, [streamUrl]);

  // Automatic 6s stall fallback from 1080p -> 720p fast-start
  useEffect(() => {
    if (!videoBuffering || qualityHeight <= 720 || !streamUrl || currentTrack.video?.streamUrl) {
      return;
    }
    const timer = window.setTimeout(() => {
      setVideoQuality("720p");
      flashHud("Switched to 720p for faster playback");
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [videoBuffering, qualityHeight, streamUrl, currentTrack.video?.streamUrl, setVideoQuality, flashHud]);

  // Sync play/pause, volume, and playbackRate with <video>
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = muted ? 0 : volume;
    v.playbackRate = playbackRate;
    if (isPlaying) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [isPlaying, volume, muted, playbackRate, streamUrl]);

  // Smooth 60fps seekbar time sync while video is playing
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !isPlaying) return;
    let raf = 0;
    const syncTime = () => {
      if (v && !v.paused) {
        setLocalTime(v.currentTime);
      }
      raf = requestAnimationFrame(syncTime);
    };
    raf = requestAnimationFrame(syncTime);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);

  // Real-time 4-edge Ambilight sampler (paused automatically in fullscreen)
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !ambientSettings.enabled || isFullscreen) return;

    if (!samplerCanvasRef.current) {
      const c = document.createElement("canvas");
      c.width = 32;
      c.height = 18;
      samplerCanvasRef.current = c;
    }
    const ctx = samplerCanvasRef.current.getContext("2d", {
      willReadFrequently: true,
    });
    if (!ctx) return;

    let active = true;
    let rafId = 0;
    let vfcId = 0;
    let lastSampleMs = 0;

    const sampleFrame = () => {
      if (!active) return;
      const now = performance.now();
      if (now - lastSampleMs >= 33 && v.readyState >= 2 && !v.paused) {
        lastSampleMs = now;
        try {
          ctx.drawImage(v, 0, 0, 32, 18);
          const img = ctx.getImageData(0, 0, 32, 18);
          const raw = extractEdgeColorsFromRgba(img.data, 32, 18);
          const prev = smoothedRef.current;
          const next: EdgePalette = [
            lerpHexColor(prev[0], raw[0], 0.16),
            lerpHexColor(prev[1], raw[1], 0.16),
            lerpHexColor(prev[2], raw[2], 0.16),
            lerpHexColor(prev[3], raw[3], 0.16),
          ];
          smoothedRef.current = next;
          setAmbientEdgeColors(next);
        } catch {
          // Cross-origin fallback: gently pulse track accent colors
          const [c1, c2, c3] = currentTrack.accentColors;
          setAmbientEdgeColors([c1, c2, c3, c1]);
        }
      }

      if ("requestVideoFrameCallback" in v) {
        vfcId = (
          v as HTMLVideoElement & {
            requestVideoFrameCallback: (cb: () => void) => number;
          }
        ).requestVideoFrameCallback(sampleFrame);
      } else {
        rafId = requestAnimationFrame(sampleFrame);
      }
    };

    if ("requestVideoFrameCallback" in v) {
      vfcId = (
        v as HTMLVideoElement & {
          requestVideoFrameCallback: (cb: () => void) => number;
        }
      ).requestVideoFrameCallback(sampleFrame);
    } else {
      rafId = requestAnimationFrame(sampleFrame);
    }

    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      if (vfcId && "cancelVideoFrameCallback" in v) {
        (
          v as HTMLVideoElement & {
            cancelVideoFrameCallback: (id: number) => void;
          }
        ).cancelVideoFrameCallback(vfcId);
      }
    };
  }, [ambientSettings.enabled, isFullscreen, currentTrack.accentColors, setAmbientEdgeColors]);

  const [topCol, rightCol, bottomCol, leftCol] = ambientEdgeColors;
  const glowOpacity =
    ambientSettings.enabled && !isFullscreen ? ambientSettings.intensity : 0;

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      await el.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  }, []);

  // YouTube-style keyboard shortcuts
  useEffect(() => {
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

      const v = videoRef.current;
      const dur =
        v && Number.isFinite(v.duration) && v.duration > 0
          ? v.duration
          : localDuration;
      const cur = v ? v.currentTime : localTime;

      const action = resolveYouTubeShortcut(e.key, e.shiftKey, {
        currentTime: cur,
        duration: dur,
        volume,
        muted,
        isPlaying,
        playbackRate,
      });

      if (!action) return;
      e.preventDefault();
      setControlsVisible(true);

      switch (action.type) {
        case "toggle_play":
          togglePlay();
          flashHud(action.hud);
          break;
        case "seek_to":
          if (v) v.currentTime = action.time;
          setLocalTime(action.time);
          seek(Math.floor(action.time));
          flashHud(action.hud);
          break;
        case "set_volume":
          setVolume(action.volume);
          flashHud(action.hud);
          break;
        case "toggle_mute":
          toggleMute();
          flashHud(action.hud);
          break;
        case "toggle_fullscreen":
          void toggleFullscreen();
          break;
        case "toggle_theater":
          setVideoTheaterMode(!videoTheaterMode);
          flashHud(!videoTheaterMode ? "Theater Mode" : "Default View");
          break;
        case "toggle_pip":
          setVideoPipOpen(true);
          setActiveView("home");
          break;
        case "toggle_ambilight":
          if (!isFullscreen) {
            setAmbientSettings({ enabled: !ambientSettings.enabled });
            flashHud(!ambientSettings.enabled ? "Ambilight ON" : "Ambilight OFF");
          }
          break;
        case "set_speed":
          setPlaybackRate(action.rate);
          flashHud(action.hud);
          break;
        case "toggle_help":
          setShowHelp((s) => !s);
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    localDuration,
    localTime,
    volume,
    muted,
    isPlaying,
    playbackRate,
    videoTheaterMode,
    isFullscreen,
    ambientSettings.enabled,
    togglePlay,
    seek,
    setVolume,
    toggleMute,
    toggleFullscreen,
    setVideoTheaterMode,
    setVideoPipOpen,
    setActiveView,
    setAmbientSettings,
    setPlaybackRate,
    flashHud,
  ]);

  return (
    <motion.div
      ref={containerRef}
      layout
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      onMouseMove={() => setControlsVisible(true)}
      onMouseLeave={() => setControlsVisible(false)}
      className={`relative w-full flex flex-col items-center justify-center overflow-hidden ${
        isFullscreen
          ? "h-screen w-screen bg-black p-0 rounded-none"
          : videoTheaterMode
          ? "h-full flex-1 min-h-0 w-full rounded-2xl p-1 sm:p-2"
          : "min-h-[360px] rounded-3xl p-4 sm:p-6"
      }`}
    >
      {/* 4-Edge Real-Time Ambilight Halo (hidden in fullscreen) */}
      {!isFullscreen && (
        <div
          aria-hidden="true"
          style={{
            opacity: glowOpacity,
            filter: `blur(${ambientSettings.blurPx}px) saturate(165%)`,
          }}
          className="pointer-events-none absolute inset-0 -z-0 transition-opacity duration-500"
        >
          <div
            style={{ background: topCol }}
            className="absolute inset-x-6 -top-4 h-36 rounded-full opacity-85 transition-colors duration-200"
          />
          <div
            style={{ background: rightCol }}
            className="absolute inset-y-6 -right-4 w-36 rounded-full opacity-85 transition-colors duration-200"
          />
          <div
            style={{ background: bottomCol }}
            className="absolute inset-x-6 -bottom-4 h-36 rounded-full opacity-85 transition-colors duration-200"
          />
          <div
            style={{ background: leftCol }}
            className="absolute inset-y-6 -left-4 w-36 rounded-full opacity-85 transition-colors duration-200"
          />
        </div>
      )}

      {/* Liquid Glass Video Frame (fits screen in Theater Mode; pure black in Fullscreen) */}
      <motion.div
        layout
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        style={
          !isFullscreen && ambientSettings.enabled
            ? {
                borderColor: `${topCol}66`,
                boxShadow: `0 24px 80px rgba(0,0,0,0.85), 0 0 48px ${bottomCol}33`,
              }
            : undefined
        }
        className={`relative z-10 overflow-hidden ${
          isFullscreen
            ? "w-full h-full bg-black rounded-none border-0 shadow-none"
            : videoTheaterMode
            ? "w-full h-full rounded-2xl border border-white/25 bg-black/90"
            : "w-full max-w-4xl aspect-video rounded-2xl border border-white/20 bg-black/80"
        }`}
      >
        <video
          ref={videoRef}
          src={streamUrl}
          crossOrigin="anonymous"
          playsInline
          onClick={togglePlay}
          onLoadStart={() => setVideoBuffering(true)}
          onWaiting={() => setVideoBuffering(true)}
          onLoadedData={() => setVideoBuffering(false)}
          onCanPlay={(e) => {
            setVideoBuffering(false);
            const v = e.currentTarget;
            const pending = pendingResumeRef.current;
            if (
              pending !== null &&
              !didApplyResumeRef.current &&
              v.seekable.length > 0 &&
              v.seekable.end(0) >= pending
            ) {
              v.currentTime = pending;
              didApplyResumeRef.current = true;
              pendingResumeRef.current = null;
            }
          }}
          onProgress={(e) => {
            const v = e.currentTarget;
            const pending = pendingResumeRef.current;
            if (
              pending !== null &&
              !didApplyResumeRef.current &&
              v.seekable.length > 0 &&
              v.seekable.end(0) >= pending
            ) {
              v.currentTime = pending;
              didApplyResumeRef.current = true;
              pendingResumeRef.current = null;
            }
          }}
          onCanPlayThrough={() => setVideoBuffering(false)}
          onPlaying={() => setVideoBuffering(false)}
          onSeeked={() => setVideoBuffering(false)}
          onError={() => setVideoBuffering(false)}
          onDurationChange={(e) => {
            const v = e.currentTarget;
            if (
              Number.isFinite(v.duration) &&
              v.duration >= Math.max(15, currentTrack.durationSec * 0.5)
            ) {
              setLocalDuration(v.duration);
            }
          }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (!v.paused && !v.seeking) {
              setLocalTime(v.currentTime);
              if (v.currentTime > localDuration) {
                setLocalDuration(v.currentTime);
              }
              setPositionFromAudio(v.currentTime);
            }
          }}
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (
              Number.isFinite(v.duration) &&
              v.duration >= Math.max(15, currentTrack.durationSec * 0.5)
            ) {
              setLocalDuration(v.duration);
            }
            const resumeAt = usePlayerStore.getState().positionSec;
            if (resumeAt > 0 && resumeAt < (v.duration || Infinity)) {
              if (v.seekable.length > 0 && v.seekable.end(0) >= resumeAt) {
                v.currentTime = resumeAt;
                didApplyResumeRef.current = true;
              } else {
                pendingResumeRef.current = resumeAt;
              }
            }
          }}
          className="w-full h-full object-contain cursor-pointer"
        />

        {/* Chromatic Liquid Glass Video Loader */}
        <AnimatePresence>
          {videoBuffering && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.28 }}
              className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/55 backdrop-blur-md"
            >
              <div className="relative flex items-center justify-center">
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 2.2, ease: "linear" }}
                  className="absolute -inset-3 rounded-full border-2 border-transparent border-t-cyan-400 border-r-purple-400 border-b-pink-400"
                />
                <LiquidLogo3D size={46} accentHex={topCol} bassEnergy={0.65} isPlaying />
              </div>
              <div className="text-center space-y-1">
                <p className="text-xs font-semibold tracking-wider text-white">
                  {activeYtVid ? `Buffering ${videoQuality} Stream` : "Finding Official Video"}
                </p>
                <div className="h-1 w-36 overflow-hidden rounded-full bg-white/15 mx-auto">
                  <motion.div
                    initial={{ x: "-100%" }}
                    animate={{ x: "100%" }}
                    transition={{ repeat: Infinity, duration: 1.2, ease: "easeInOut" }}
                    className="h-full w-1/2 rounded-full bg-gradient-to-r from-cyan-400 via-purple-400 to-pink-400"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Center Shortcut HUD Feedback */}
        <AnimatePresence>
          {hudText && (
            <motion.div
              key={hudText}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <div className="rounded-2xl bg-black/65 backdrop-blur-xl border border-white/20 px-5 py-2.5 text-sm font-semibold text-white shadow-2xl">
                {hudText}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* YouTube-Style Shortcuts Cheat Sheet Overlay */}
        <AnimatePresence>
          {showHelp && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setShowHelp(false)}
              className="absolute inset-0 z-30 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 8 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                onClick={(e) => e.stopPropagation()}
                className="liquid-glass rounded-2xl p-5 max-w-md w-full text-xs text-white space-y-3"
              >
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="font-bold text-sm">YouTube-Style Keyboard Shortcuts</span>
                <button
                  type="button"
                  onClick={() => setShowHelp(false)}
                  className="text-white/60 hover:text-white cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-white/80">
                <span><kbd className="px-1.5 py-0.5 rounded bg-white/15">Space</kbd> / <kbd className="px-1.5 py-0.5 rounded bg-white/15">K</kbd></span><span>Play / Pause</span>
                <span><kbd className="px-1.5 py-0.5 rounded bg-white/15">J</kbd> / <kbd className="px-1.5 py-0.5 rounded bg-white/15">L</kbd></span><span>Seek ±10s</span>
                <span><kbd className="px-1.5 py-0.5 rounded bg-white/15">←</kbd> / <kbd className="px-1.5 py-0.5 rounded bg-white/15">→</kbd></span><span>Seek ±5s</span>
                <span><kbd className="px-1.5 py-0.5 rounded bg-white/15">↑</kbd> / <kbd className="px-1.5 py-0.5 rounded bg-white/15">↓</kbd></span><span>Volume ±5%</span>
                <span><kbd className="px-1.5 py-0.5 rounded bg-white/15">M</kbd></span><span>Mute / Unmute</span>
                <span><kbd className="px-1.5 py-0.5 rounded bg-white/15">F</kbd> / <kbd className="px-1.5 py-0.5 rounded bg-white/15">T</kbd></span><span>Fullscreen / Theater</span>
                <span><kbd className="px-1.5 py-0.5 rounded bg-white/15">I</kbd> / <kbd className="px-1.5 py-0.5 rounded bg-white/15">A</kbd></span><span>Mini-PiP / Ambilight</span>
                <span><kbd className="px-1.5 py-0.5 rounded bg-white/15">0</kbd>–<kbd className="px-1.5 py-0.5 rounded bg-white/15">9</kbd></span><span>Jump 0%–90%</span>
                <span><kbd className="px-1.5 py-0.5 rounded bg-white/15">&lt;</kbd> / <kbd className="px-1.5 py-0.5 rounded bg-white/15">&gt;</kbd></span><span>Speed 0.5x–2x</span>
                <span><kbd className="px-1.5 py-0.5 rounded bg-white/15">,</kbd> / <kbd className="px-1.5 py-0.5 rounded bg-white/15">.</kbd></span><span>Frame step (paused)</span>
              </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Top Info Overlay */}
        <div
          className={`absolute inset-x-0 top-0 p-3.5 bg-gradient-to-b from-black/75 via-black/30 to-transparent flex items-center justify-between transition-opacity duration-300 ${
            controlsVisible ? "opacity-100" : "opacity-0"
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-cyan-400/20 border border-cyan-400/35 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                {videoQuality} • {currentTrack.video?.fps ?? 60}fps
              </span>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/80">
                {currentTrack.source === "youtube" || resolvedVideoId ? "YT AD-FREE" : "LOCAL VIDEO"}
              </span>
            </div>
            <h3 className="text-sm font-semibold text-white truncate mt-1">
              {currentTrack.title} — {currentTrack.artist}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <LiquidGlassButton
              variant="pill"
              onClick={switchToAudioMode}
              title="Switch back to Audio-Only"
            >
              <Music2 className="h-3.5 w-3.5 text-cyan-300" />
              Audio Only
            </LiquidGlassButton>
            {!isFullscreen && (
              <LiquidGlassButton
                variant="pill"
                active={ambientSettings.enabled}
                onClick={() =>
                  setAmbientSettings({ enabled: !ambientSettings.enabled })
                }
              >
                <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                Ambilight {ambientSettings.enabled ? "ON" : "OFF"}
              </LiquidGlassButton>
            )}
          </div>
        </div>

        {/* Bottom Glass Video Controls with Adaptive Ambient Lighting */}
        <div
          style={
            !isFullscreen && ambientSettings.enabled
              ? {
                  background: `linear-gradient(to top, rgba(0,0,0,0.88), ${bottomCol}22 55%, transparent)`,
                }
              : undefined
          }
          className={`absolute inset-x-0 bottom-0 p-3.5 bg-gradient-to-t from-black/85 via-black/45 to-transparent space-y-2 transition-all duration-300 ${
            controlsVisible ? "opacity-100" : "opacity-0"
          }`}
        >
          <input
            type="range"
            min={0}
            max={Math.max(1, localDuration)}
            value={localTime}
            onChange={(e) => {
              const val = Number(e.target.value);
              if (videoRef.current) videoRef.current.currentTime = val;
              setLocalTime(val);
              seek(val);
            }}
            aria-label="Video seek position"
            style={
              {
                "--attr-min": 0,
                "--attr-max": Math.max(1, localDuration),
                "--control-value": localTime,
                "--slider-fill-color": !isFullscreen && ambientSettings.enabled ? topCol : "#38bdf8",
              } as CSSProperties
            }
            className="liquid-slider !h-4"
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <LiquidGlassButton
                variant="primary"
                onClick={togglePlay}
                aria-label={isPlaying ? "Pause video" : "Play video"}
                className="!p-2"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current translate-x-px" />
                )}
              </LiquidGlassButton>

              <span className="text-xs font-mono text-white/75">
                {Math.floor(localTime / 60)}:
                {Math.floor(localTime % 60)
                  .toString()
                  .padStart(2, "0")}{" "}
                / {Math.floor(localDuration / 60)}:
                {Math.floor(localDuration % 60)
                  .toString()
                  .padStart(2, "0")}
              </span>

              {muted || volume === 0 ? (
                <VolumeX className="h-4 w-4 text-white/60 ml-2" />
              ) : (
                <Volume2 className="h-4 w-4 text-white/60 ml-2" />
              )}
            </div>

            <div className="flex items-center gap-2">
              {/* Ambilight Intensity */}
              <div className="hidden sm:flex items-center gap-1.5 bg-white/10 rounded-full px-2.5 py-1 border border-white/15">
                <Sparkles className="h-3 w-3 text-cyan-300" />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(ambientSettings.intensity * 100)}
                  onChange={(e) =>
                    setAmbientSettings({ intensity: Number(e.target.value) / 100 })
                  }
                  aria-label="Ambient lighting intensity"
                  style={
                    {
                      "--attr-min": 0,
                      "--attr-max": 100,
                      "--control-value": Math.round(ambientSettings.intensity * 100),
                    } as CSSProperties
                  }
                  className="liquid-slider !w-16 !h-3"
                />
              </div>

              {/* Video Quality Selector */}
              <select
                value={videoQuality}
                onChange={(e) => {
                  const nextQ = e.target.value as VideoQualityOption;
                  setVideoQuality(nextQ);
                  flashHud(`Quality: ${nextQ}`);
                }}
                aria-label="Video quality"
                className="rounded-full bg-white/12 hover:bg-white/20 border border-white/20 px-2.5 py-1 text-xs font-medium text-white focus:outline-none focus:border-cyan-400 cursor-pointer"
              >
                {QUALITY_OPTIONS.map((q) => (
                  <option key={q} value={q} className="bg-[#0b0e16] text-white">
                    {q === "2160p" ? "4K (2160p)" : q}
                  </option>
                ))}
              </select>

              {/* Speed Cycle */}
              <LiquidGlassButton
                variant="pill"
                onClick={() => {
                  const idx = PLAYBACK_SPEEDS.indexOf(playbackRate);
                  setPlaybackRate(
                    PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length]
                  );
                }}
              >
                {playbackRate}x
              </LiquidGlassButton>

              {/* Shortcuts Cheat Sheet */}
              <LiquidGlassButton
                variant="ghost"
                active={showHelp}
                onClick={() => setShowHelp((s) => !s)}
                title="Keyboard Shortcuts (?)"
                className="!p-1.5"
              >
                <Keyboard className="h-4 w-4" />
              </LiquidGlassButton>

              {/* Mini-PiP */}
              <LiquidGlassButton
                variant="ghost"
                onClick={() => {
                  setVideoPipOpen(true);
                  setActiveView("home");
                }}
                title="Mini Picture-in-Picture"
                className="!p-1.5"
              >
                <PictureInPicture2 className="h-4 w-4" />
              </LiquidGlassButton>

              {/* Theater Mode */}
              <LiquidGlassButton
                variant="ghost"
                active={videoTheaterMode}
                onClick={() => setVideoTheaterMode(!videoTheaterMode)}
                title="Theater Mode"
                className="!p-1.5"
              >
                {videoTheaterMode ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Tv className="h-4 w-4" />
                )}
              </LiquidGlassButton>

              {/* Fullscreen */}
              <LiquidGlassButton
                variant="ghost"
                onClick={toggleFullscreen}
                title="Fullscreen"
                className="!p-1.5"
              >
                <Maximize className="h-4 w-4" />
              </LiquidGlassButton>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
