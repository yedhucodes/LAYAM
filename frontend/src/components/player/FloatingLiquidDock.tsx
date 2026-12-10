import { useShallow } from "zustand/react/shallow";
import {
  Film,
  Heart,
  ListOrdered,
  Maximize2,
  Mic2,
  Moon,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Speaker,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { CSSProperties, useEffect, useState } from "react";
import { usePlayerStore } from "../../store/playerStore";
import { SleepTimerMode } from "../../types/music";
import { LiquidGlassButton } from "../glass/LiquidGlassButton";
import { RollingNumber } from "../glass/RollingNumber";
import { DockSpectrumBar } from "./DockSpectrumBar";

const DOCK_SPEED_CYCLE = [0.75, 1, 1.25, 1.5, 2] as const;
const SLEEP_TIMER_CYCLE: SleepTimerMode[] = [
  "off",
  "15m",
  "30m",
  "45m",
  "60m",
  "end_of_track",
];

function formatTime(sec: number): string {
  const safe = Number.isFinite(sec) ? Math.max(0, sec) : 0;
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

interface FloatingLiquidDockProps {
  onOpenEq: () => void;
  onOpenDevices: () => void;
}

export function FloatingLiquidDock({
  onOpenEq,
  onOpenDevices,
}: FloatingLiquidDockProps) {
  const {
    currentTrack,
    isPlaying,
    positionSec,
    volume,
    muted,
    shuffle,
    repeatMode,
    playbackRate,
    sleepTimerMode,
    sleepTimerEndsAt,
    wasapiExclusive,
    activeView,
    rightPanelOpen,
    rightPanelTab,
    mediaMode,
    ambientSettings,
    ambientEdgeColors,
    extractedPalette,
    routingStatus,
    streamDurationSec,
    togglePlay,
    nextTrack,
    prevTrack,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    toggleLike,
    setPlaybackRate,
    setSleepTimer,
    clearSleepTimer,
    setActiveView,
    setRightPanelOpen,
    setRightPanelTab,
    switchToVideoMode,
    switchToAudioMode,
  } = usePlayerStore(useShallow((s) => ({
    currentTrack: s.currentTrack,
    isPlaying: s.isPlaying,
    positionSec: s.positionSec,
    volume: s.volume,
    muted: s.muted,
    shuffle: s.shuffle,
    repeatMode: s.repeatMode,
    playbackRate: s.playbackRate,
    sleepTimerMode: s.sleepTimerMode,
    sleepTimerEndsAt: s.sleepTimerEndsAt,
    wasapiExclusive: s.wasapiExclusive,
    activeView: s.activeView,
    rightPanelOpen: s.rightPanelOpen,
    rightPanelTab: s.rightPanelTab,
    mediaMode: s.mediaMode,
    ambientSettings: s.ambientSettings,
    ambientEdgeColors: s.ambientEdgeColors,
    extractedPalette: s.extractedPalette,
    routingStatus: s.routingStatus,
    streamDurationSec: s.streamDurationSec,
    togglePlay: s.togglePlay,
    nextTrack: s.nextTrack,
    prevTrack: s.prevTrack,
    seek: s.seek,
    setVolume: s.setVolume,
    toggleMute: s.toggleMute,
    toggleShuffle: s.toggleShuffle,
    cycleRepeat: s.cycleRepeat,
    toggleLike: s.toggleLike,
    setPlaybackRate: s.setPlaybackRate,
    setSleepTimer: s.setSleepTimer,
    clearSleepTimer: s.clearSleepTimer,
    setActiveView: s.setActiveView,
    setRightPanelOpen: s.setRightPanelOpen,
    setRightPanelTab: s.setRightPanelTab,
    switchToVideoMode: s.switchToVideoMode,
    switchToAudioMode: s.switchToAudioMode,
  })));

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!sleepTimerEndsAt) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimerEndsAt]);

  const { quality, source } = currentTrack;
  const hasTrack =
    currentTrack.id !== "empty-idle" && Boolean(currentTrack.sourceUri);
  const qualityLabel = source === "local" && quality.lossless
    ? `${quality.codec} ${quality.bitDepth ?? 16}b/${(
        quality.sampleRateHz / 1000
      ).toFixed(0)}k${wasapiExclusive ? " • WASAPI" : ""}`
    : source === "local"
    ? `${quality.codec}${quality.bitrateKbps ? ` • ${quality.bitrateKbps} kbps` : ""}`
    : routingStatus === "resolving"
    ? "Loading audio…"
    : "Streaming audio";

  const [dockC1, dockC2, dockC3] =
    mediaMode === "video" && ambientSettings.enabled
      ? [ambientEdgeColors[0], ambientEdgeColors[1], ambientEdgeColors[2]]
      : extractedPalette;

  const effectiveDuration =
    streamDurationSec && streamDurationSec > 0
      ? streamDurationSec
      : currentTrack.durationSec;

  const volPercent = Math.round((muted ? 0 : volume) * 100);

  const sleepRemainingSec =
    sleepTimerEndsAt !== null
      ? Math.max(0, Math.ceil((sleepTimerEndsAt - nowMs) / 1000))
      : null;

  const sleepLabel =
    sleepTimerMode === "off"
      ? "Sleep"
      : sleepTimerMode === "end_of_track"
      ? "End"
      : sleepRemainingSec !== null
      ? formatTime(sleepRemainingSec)
      : sleepTimerMode;

  const cycleSleepTimer = () => {
    const idx = SLEEP_TIMER_CYCLE.indexOf(sleepTimerMode);
    const next = SLEEP_TIMER_CYCLE[(idx + 1) % SLEEP_TIMER_CYCLE.length];
    if (next === "off") {
      clearSleepTimer();
    } else {
      setSleepTimer(next);
    }
  };

  const cycleSpeed = () => {
    const idx = DOCK_SPEED_CYCLE.indexOf(
      playbackRate as (typeof DOCK_SPEED_CYCLE)[number]
    );
    const next = DOCK_SPEED_CYCLE[(idx + 1) % DOCK_SPEED_CYCLE.length];
    setPlaybackRate(next);
  };

  const seekStyle = {
    "--attr-min": 0,
    "--attr-max": Math.max(1, effectiveDuration),
    "--control-value": Math.min(positionSec, Math.max(1, effectiveDuration)),
    "--slider-fill-color": dockC1,
  } as CSSProperties;

  const volStyle = {
    "--attr-min": 0,
    "--attr-max": 100,
    "--control-value": volPercent,
    "--slider-fill-color": dockC2,
  } as CSSProperties;

  return (
    <motion.footer
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
      className="relative z-30 shrink-0 px-2.5 sm:px-3 pb-2 pt-1"
    >
      {/* Adaptive Ambient Lighting Halo behind Player Bar */}
      <div
        aria-hidden="true"
        style={{
          background: `linear-gradient(90deg, ${dockC1}55, ${dockC2}44, ${dockC3}55)`,
        }}
        className="pointer-events-none absolute inset-x-8 bottom-1 top-2 rounded-full blur-2xl opacity-75 transition-all duration-300"
      />
      {/* Spectrum Visualizer on top of the Music Player Bar */}
      <DockSpectrumBar colors={[dockC1, dockC2, dockC3]} isPlaying={isPlaying} />

      <div
        style={{
          borderColor: `${dockC1}30`,
          boxShadow: `0 16px 42px rgba(0, 0, 0, 0.65), 0 0 28px ${dockC1}1f, inset 0 1px 0 rgba(255, 255, 255, 0.22)`,
        }}
        className="relative liquid-glass-pill rounded-2xl px-3 sm:px-3.5 py-2 flex flex-col gap-1.5 transition-[border-color,box-shadow] duration-300"
      >
        <div className="flex items-center justify-between gap-2 sm:gap-4 w-full">
          {/* Left: Cover Art + Title/Artist + Liked + Quality Badge */}
          <div className="relative z-10 flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 md:flex-none md:w-64 lg:w-72">
            <button
              type="button"
              onClick={() =>
                setActiveView(activeView === "immersive" ? "home" : "immersive")
              }
              className="relative group shrink-0 rounded-xl overflow-hidden border border-white/15 shadow-lg cursor-pointer"
              title="Toggle Immersive Canvas"
            >
              <motion.img
                layoutId="active-cover-art"
                src={currentTrack.coverUrl}
                alt={currentTrack.album}
                transition={{ type: "spring", stiffness: 360, damping: 28 }}
                className="h-11 w-11 sm:h-12 sm:w-12 object-cover transition-transform duration-300 group-hover:scale-110"
              />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <p className="truncate text-[13px] font-semibold text-white">
                  {currentTrack.title}
                </p>
                <motion.button
                  type="button"
                  disabled={!hasTrack}
                  animate={
                    hasTrack && currentTrack.liked
                      ? { scale: [1, 1.35, 1] }
                      : { scale: 1 }
                  }
                  whileHover={hasTrack ? { scale: 1.18 } : undefined}
                  whileTap={hasTrack ? { scaleX: 1.08, scaleY: 0.85 } : undefined}
                  transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                  onClick={() => {
                    if (hasTrack) toggleLike(currentTrack.id);
                  }}
                  aria-label={
                    !hasTrack
                      ? "Like unavailable until a track is loaded"
                      : currentTrack.liked
                      ? "Remove from Liked Songs"
                      : "Add to Liked Songs"
                  }
                  title={
                    !hasTrack
                      ? "Select a track to like"
                      : currentTrack.liked
                      ? "In Liked Songs"
                      : "Add to Liked Songs"
                  }
                  className="shrink-0 text-white/50 hover:text-pink-400 transition-colors duration-200 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:text-white/50"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={currentTrack.liked ? "liked" : "unliked"}
                      initial={{ scale: 0.75, opacity: 0.6 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.75, opacity: 0.6 }}
                      transition={{ duration: 0.16 }}
                      className="inline-flex"
                    >
                      <Heart
                        className={`h-4 w-4 transition-colors duration-200 ${
                          currentTrack.liked
                            ? "fill-pink-500 text-pink-400 drop-shadow-[0_0_10px_rgba(236,72,153,0.85)]"
                            : ""
                        }`}
                      />
                    </motion.span>
                  </AnimatePresence>
                </motion.button>
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <p className="truncate text-[11px] text-white/55">
                  {currentTrack.artist}
                </p>
                <span
                  className={`hidden sm:inline-flex shrink-0 rounded-full px-1.5 py-px text-[9px] font-semibold ${
                    quality.lossless
                      ? "bg-cyan-400/15 text-cyan-300 border border-cyan-400/25"
                      : source === "spotify"
                      ? "bg-emerald-400/15 text-emerald-300 border border-emerald-400/25"
                      : "bg-rose-400/15 text-rose-300 border border-rose-400/25"
                  }`}
                >
                  {qualityLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Center: Transport + Desktop Seekbar */}
          <div className="relative z-10 md:flex-1 md:max-w-xl flex flex-col items-center gap-0.5">
            <div className="flex items-center gap-1 sm:gap-2">
              <LiquidGlassButton
                variant="ghost"
                active={shuffle}
                onClick={toggleShuffle}
                aria-label="Toggle shuffle"
                className="!p-1.5 hidden sm:inline-flex"
              >
                <Shuffle className="h-3.5 w-3.5" />
              </LiquidGlassButton>
              <LiquidGlassButton
                variant="ghost"
                onClick={prevTrack}
                aria-label="Previous track"
                className="!p-1.5 min-h-[38px] min-w-[38px]"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </LiquidGlassButton>
              <LiquidGlassButton
                variant="primary"
                onClick={togglePlay}
                disabled={!hasTrack}
                aria-label={isPlaying && hasTrack ? "Pause" : "Play"}
                className="!p-0 min-h-[44px] min-w-[44px]"
              >
                <AnimatePresence mode="wait" initial={false}>
                  {isPlaying && hasTrack ? (
                    <motion.span
                      key="pause"
                      initial={{ scale: 0.65, rotate: -30, opacity: 0 }}
                      animate={{ scale: 1, rotate: 0, opacity: 1 }}
                      exit={{ scale: 0.65, rotate: 30, opacity: 0 }}
                      transition={{ duration: 0.16 }}
                      className="inline-flex"
                    >
                      <Pause className="h-4 w-4 fill-current" />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="play"
                      initial={{ scale: 0.65, rotate: 30, opacity: 0 }}
                      animate={{ scale: 1, rotate: 0, opacity: 1 }}
                      exit={{ scale: 0.65, rotate: -30, opacity: 0 }}
                      transition={{ duration: 0.16 }}
                      className="inline-flex"
                    >
                      <Play className="h-4 w-4 fill-current translate-x-0.5" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </LiquidGlassButton>
              <LiquidGlassButton
                variant="ghost"
                onClick={() => nextTrack()}
                aria-label="Next track"
                className="!p-1.5 min-h-[38px] min-w-[38px]"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </LiquidGlassButton>
              <LiquidGlassButton
                variant="ghost"
                active={repeatMode !== "off"}
                onClick={cycleRepeat}
                aria-label="Cycle repeat mode"
                className="!p-1.5 hidden sm:inline-flex"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={repeatMode}
                    initial={{ scale: 0.7, rotate: -20, opacity: 0 }}
                    animate={{ scale: 1, rotate: 0, opacity: 1 }}
                    exit={{ scale: 0.7, rotate: 20, opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="inline-flex"
                  >
                    {repeatMode === "one" ? (
                      <Repeat1 className="h-3.5 w-3.5" />
                    ) : (
                      <Repeat className="h-3.5 w-3.5" />
                    )}
                  </motion.span>
                </AnimatePresence>
              </LiquidGlassButton>
            </div>

            <div className="hidden md:flex w-full items-center gap-2 text-[10px] font-mono text-white/50">
              <RollingNumber
                value={formatTime(positionSec)}
                className="w-9 justify-end"
              />
              <input
                type="range"
                min={0}
                max={Math.max(1, effectiveDuration)}
                value={Math.min(positionSec, Math.max(1, effectiveDuration))}
                onChange={(e) => seek(Number(e.target.value))}
                aria-label="Track seek position"
                aria-valuetext={`${formatTime(positionSec)} of ${formatTime(
                  effectiveDuration
                )}`}
                style={seekStyle}
                className="liquid-slider flex-1 !h-4"
              />
              <RollingNumber
                value={formatTime(effectiveDuration)}
                className="w-9"
              />
            </div>
          </div>

          {/* Right (Desktop): Video Switch, Speed, Sleep Timer, Lyrics, Queue, EQ, Connect, Volume, Fullscreen */}
          <div className="relative z-10 hidden md:flex items-center gap-1 xl:gap-1.5 w-auto justify-end">
            <LiquidGlassButton
              variant="pill"
              active={mediaMode === "video"}
              onClick={() =>
                mediaMode === "video" ? switchToAudioMode() : switchToVideoMode()
              }
              aria-label={
                mediaMode === "video" ? "Switch to Audio" : "Switch to Video"
              }
              title={
                mediaMode === "video" ? "Switch to Audio" : "Switch to Video"
              }
              className="!px-2.5 !py-1 !text-[11px]"
            >
              {mediaMode === "video" ? (
                <>
                  <Music2 className="h-3 w-3 text-cyan-300" />
                  Audio
                </>
              ) : (
                <>
                  <Film className="h-3 w-3 text-cyan-300" />
                  Video
                </>
              )}
            </LiquidGlassButton>

            <LiquidGlassButton
              variant="pill"
              active={playbackRate !== 1}
              onClick={cycleSpeed}
              aria-label={`Playback speed ${playbackRate}x`}
              title="Cycle playback speed"
              className="!px-2 !py-1 !text-[11px] font-mono hidden lg:inline-flex"
            >
              {playbackRate}x
            </LiquidGlassButton>

            <LiquidGlassButton
              variant="pill"
              active={sleepTimerMode !== "off"}
              onClick={cycleSleepTimer}
              aria-label={`Sleep timer: ${sleepLabel}`}
              title="Cycle sleep timer (15m / 30m / 45m / 60m / End of track)"
              className="!px-2 !py-1 !text-[11px] font-mono hidden xl:inline-flex"
            >
              <Moon className="h-3 w-3 text-cyan-300" />
              <RollingNumber value={sleepLabel} />
            </LiquidGlassButton>

            <LiquidGlassButton
              variant="ghost"
              active={activeView === "immersive"}
              onClick={() =>
                setActiveView(activeView === "immersive" ? "home" : "immersive")
              }
              aria-label="Toggle Lyrics & Immersive Canvas"
              title="Lyrics & Canvas"
              className="!p-2"
            >
              <Mic2 className="h-3.5 w-3.5" />
            </LiquidGlassButton>

            <LiquidGlassButton
              variant="ghost"
              active={rightPanelOpen && rightPanelTab === "queue"}
              onClick={() => {
                if (rightPanelOpen && rightPanelTab === "queue") {
                  setRightPanelOpen(false);
                } else {
                  setRightPanelTab("queue");
                }
              }}
              aria-label="Toggle Queue panel"
              title="Queue"
              className="!p-2"
            >
              <ListOrdered className="h-3.5 w-3.5" />
            </LiquidGlassButton>

            <LiquidGlassButton
              variant="ghost"
              onClick={onOpenEq}
              aria-label="Open 10-band Equalizer"
              title="10-Band EQ"
              className="!p-2"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </LiquidGlassButton>

            <LiquidGlassButton
              variant="ghost"
              active={rightPanelOpen && rightPanelTab === "connect"}
              onClick={() => {
                if (rightPanelOpen && rightPanelTab === "connect") {
                  onOpenDevices();
                } else {
                  setRightPanelTab("connect");
                }
              }}
              aria-label="Connect & Output Devices"
              title="Connect & WASAPI Output"
              className="!p-2"
            >
              <Speaker className="h-3.5 w-3.5" />
            </LiquidGlassButton>

            <span
              className="h-4 w-px bg-white/10 mx-0.5 shrink-0"
              aria-hidden="true"
            />

            <LiquidGlassButton
              variant="ghost"
              onClick={toggleMute}
              aria-label={muted ? "Unmute" : "Mute"}
              className="!p-2"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={muted || volume === 0 ? "muted" : "unmuted"}
                  initial={{ scale: 0.72, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.72, opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className="inline-flex"
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="h-3.5 w-3.5" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                </motion.span>
              </AnimatePresence>
            </LiquidGlassButton>

            <input
              type="range"
              min={0}
              max={100}
              value={volPercent}
              onChange={(e) => setVolume(Number(e.target.value) / 100)}
              aria-label="Volume"
              style={volStyle}
              className="liquid-slider !w-14 xl:!w-20 !h-4"
            />
            <span className="hidden xl:inline-flex text-[10px] font-mono text-white/50 w-7 justify-end">
              <RollingNumber value={`${volPercent}%`} />
            </span>

            <LiquidGlassButton
              variant="ghost"
              onClick={() => {
                if (document.fullscreenElement) {
                  void document.exitFullscreen().catch(() => {});
                } else {
                  void document.documentElement.requestFullscreen().catch(() => {
                    setActiveView(
                      activeView === "immersive" ? "home" : "immersive"
                    );
                  });
                }
              }}
              aria-label="Toggle Fullscreen"
              title="Toggle Fullscreen"
              className="!p-2"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </LiquidGlassButton>
          </div>
        </div>

        {/* Mobile (< md) Seekbar & Quick Action Row */}
        <div className="md:hidden flex flex-col gap-1.5 pt-0.5 border-t border-white/[0.06]">
          <div className="flex w-full items-center gap-2 text-[10px] font-mono text-white/50">
            <RollingNumber
              value={formatTime(positionSec)}
              className="w-8 justify-end"
            />
            <input
              type="range"
              min={0}
              max={Math.max(1, effectiveDuration)}
              value={Math.min(positionSec, Math.max(1, effectiveDuration))}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="Mobile track seek position"
              style={seekStyle}
              className="liquid-slider flex-1 !h-4"
            />
            <RollingNumber
              value={formatTime(effectiveDuration)}
              className="w-8"
            />
          </div>

          <div className="flex items-center justify-between gap-1 overflow-x-auto no-scrollbar">
            <LiquidGlassButton
              variant="pill"
              active={mediaMode === "video"}
              onClick={() =>
                mediaMode === "video" ? switchToAudioMode() : switchToVideoMode()
              }
              aria-label={
                mediaMode === "video" ? "Switch to Audio" : "Switch to Video"
              }
              className="!px-2.5 !py-1 !text-[10px] shrink-0"
            >
              {mediaMode === "video" ? (
                <>
                  <Music2 className="h-3 w-3 text-cyan-300" />
                  Audio
                </>
              ) : (
                <>
                  <Film className="h-3 w-3 text-cyan-300" />
                  Video
                </>
              )}
            </LiquidGlassButton>

            <div className="flex items-center gap-1">
              <LiquidGlassButton
                variant="pill"
                active={playbackRate !== 1}
                onClick={cycleSpeed}
                aria-label={`Playback speed ${playbackRate}x`}
                className="!px-2 !py-1 !text-[10px] font-mono"
              >
                {playbackRate}x
              </LiquidGlassButton>
              <LiquidGlassButton
                variant="pill"
                active={sleepTimerMode !== "off"}
                onClick={cycleSleepTimer}
                aria-label={`Sleep timer: ${sleepLabel}`}
                className="!px-2 !py-1 !text-[10px] font-mono"
              >
                <Moon className="h-3 w-3 text-cyan-300" />
                <RollingNumber value={sleepLabel} />
              </LiquidGlassButton>
              <LiquidGlassButton
                variant="ghost"
                active={rightPanelOpen && rightPanelTab === "queue"}
                onClick={() => {
                  if (rightPanelOpen && rightPanelTab === "queue") {
                    setRightPanelOpen(false);
                  } else {
                    setRightPanelTab("queue");
                  }
                }}
                aria-label="Toggle Queue drawer"
                className="!p-1.5"
              >
                <ListOrdered className="h-3.5 w-3.5" />
              </LiquidGlassButton>
              <LiquidGlassButton
                variant="ghost"
                onClick={onOpenEq}
                aria-label="Open 10-band Equalizer"
                className="!p-1.5"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </LiquidGlassButton>
              <LiquidGlassButton
                variant="ghost"
                onClick={onOpenDevices}
                aria-label="Output devices"
                className="!p-1.5"
              >
                <Speaker className="h-3.5 w-3.5" />
              </LiquidGlassButton>
            </div>
          </div>
        </div>
      </div>
    </motion.footer>
  );
}
