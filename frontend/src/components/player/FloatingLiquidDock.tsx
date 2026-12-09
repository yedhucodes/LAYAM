import {
  Film,
  Heart,
  ListOrdered,
  Maximize2,
  Mic2,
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
import { CSSProperties } from "react";
import { usePlayerStore } from "../../store/playerStore";
import { LiquidGlassButton } from "../glass/LiquidGlassButton";
import { DockSpectrumBar } from "./DockSpectrumBar";

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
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
    wasapiExclusive,
    activeView,
    rightPanelOpen,
    rightPanelTab,
    mediaMode,
    ambientSettings,
    ambientEdgeColors,
    extractedPalette,
    routeSpotifyViaYoutube,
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
    setActiveView,
    setRightPanelOpen,
    setRightPanelTab,
    switchToVideoMode,
    switchToAudioMode,
  } = usePlayerStore();

  const { quality, source } = currentTrack;
  const hasTrack = currentTrack.id !== "empty-idle" && Boolean(currentTrack.sourceUri);
  const qualityLabel = quality.lossless
    ? `${quality.codec} ${quality.bitDepth ?? 16}b/${(quality.sampleRateHz / 1000).toFixed(0)}k${
        wasapiExclusive ? " • WASAPI" : ""
      }`
    : source === "spotify" && routeSpotifyViaYoutube
    ? routingStatus === "resolving"
      ? "SPOTIFY → RESOLVING YT..."
      : "SPOTIFY → YT AD-FREE"
    : `${quality.codec} ${quality.bitrateKbps ?? 320}k • ${
        source === "youtube" ? "AD-FREE" : "SPOTIFY"
      }`;

  const [dockC1, dockC2, dockC3] =
    mediaMode === "video" && ambientSettings.enabled
      ? [ambientEdgeColors[0], ambientEdgeColors[1], ambientEdgeColors[2]]
      : extractedPalette;

  const effectiveDuration =
    streamDurationSec && streamDurationSec > 0
      ? streamDurationSec
      : currentTrack.durationSec;

  const seekStyle = {
    "--attr-min": 0,
    "--attr-max": effectiveDuration,
    "--control-value": Math.min(positionSec, effectiveDuration),
    "--slider-fill-color": dockC1,
  } as CSSProperties;

  const volStyle = {
    "--attr-min": 0,
    "--attr-max": 100,
    "--control-value": Math.round((muted ? 0 : volume) * 100),
    "--slider-fill-color": dockC2,
  } as CSSProperties;

  return (
    <motion.footer
      initial={{ opacity: 0, y: 22 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
      className="relative z-30 shrink-0 px-3 pb-2.5 pt-1"
    >
      {/* Adaptive Ambient Lighting Halo behind Player Bar */}
      <div
        aria-hidden="true"
        style={{
          background: `linear-gradient(90deg, ${dockC1}55, ${dockC2}44, ${dockC3}55)`,
        }}
        className="pointer-events-none absolute inset-x-8 bottom-1 top-2 rounded-full blur-2xl opacity-75 transition-all duration-700"
      />
      {/* Spectrum Visualizer on top of the Music Player Bar */}
      <DockSpectrumBar colors={[dockC1, dockC2, dockC3]} isPlaying={isPlaying} />

      <div
        style={{
          borderColor: `${dockC1}30`,
          boxShadow: `0 16px 42px rgba(0, 0, 0, 0.65), 0 0 28px ${dockC1}1f, inset 0 1px 0 rgba(255, 255, 255, 0.22)`,
        }}
        className="relative liquid-glass-pill rounded-2xl px-3 sm:px-3.5 py-2 flex items-center justify-between gap-2 sm:gap-4 transition-[border-color,box-shadow] duration-700"
      >

        {/* Left: Cover Art + Title/Artist + Liked + Quality Badge */}
        <div className="relative z-10 flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 md:flex-none md:w-72">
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
              transition={{ type: "spring", stiffness: 340, damping: 28 }}
              className="h-12 w-12 object-cover transition-transform duration-500 group-hover:scale-110"
            />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-[13px] font-semibold text-white">
                {currentTrack.title}
              </p>
              <motion.button
                type="button"
                whileHover={{ scale: 1.2 }}
                whileTap={{ scale: 0.78 }}
                transition={{ type: "spring", stiffness: 500, damping: 18 }}
                onClick={() => toggleLike(currentTrack.id)}
                aria-label={currentTrack.liked ? "Remove from Liked Songs" : "Add to Liked Songs"}
                title={currentTrack.liked ? "In Liked Songs" : "Add to Liked Songs"}
                className="shrink-0 text-white/50 hover:text-pink-400 transition-colors cursor-pointer"
              >
                <Heart
                  className={`h-4 w-4 transition-all duration-300 ${
                    currentTrack.liked
                      ? "fill-pink-500 text-pink-400 drop-shadow-[0_0_10px_rgba(236,72,153,0.85)]"
                      : ""
                  }`}
                />
              </motion.button>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <p className="truncate text-[11px] text-white/55">{currentTrack.artist}</p>
              <span
                className={`shrink-0 rounded-full px-1.5 py-px text-[9px] font-semibold ${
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

        {/* Center: Transport + Seekbar */}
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
              className="!p-1.5"
            >
              <SkipBack className="h-4 w-4 fill-current" />
            </LiquidGlassButton>
            <LiquidGlassButton
              variant="primary"
              onClick={togglePlay}
              disabled={!hasTrack}
              aria-label={isPlaying && hasTrack ? "Pause" : "Play"}
              className="!p-3"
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
              onClick={nextTrack}
              aria-label="Next track"
              className="!p-1.5"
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
              {repeatMode === "one" ? (
                <Repeat1 className="h-3.5 w-3.5" />
              ) : (
                <Repeat className="h-3.5 w-3.5" />
              )}
            </LiquidGlassButton>
          </div>

          <div className="hidden md:flex w-full items-center gap-2 text-[10px] font-mono text-white/45">
            <span className="w-8 text-right">{formatTime(positionSec)}</span>
            <input
              type="range"
              min={0}
              max={effectiveDuration}
              value={Math.min(positionSec, effectiveDuration)}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="Track seek position"
              aria-valuetext={`${formatTime(positionSec)} of ${formatTime(
                effectiveDuration
              )}`}
              style={seekStyle}
              className="liquid-slider flex-1 !h-4"
            />
            <span className="w-8">{formatTime(effectiveDuration)}</span>
          </div>
        </div>

        {/* Right: Video Switch, Lyrics, Queue, EQ, Connect, Volume, Fullscreen */}
        <div className="relative z-10 hidden md:flex items-center gap-1.5 xl:gap-2 w-auto lg:w-[22rem] xl:w-[25rem] justify-end">
          <LiquidGlassButton
            variant="pill"
            active={mediaMode === "video"}
            onClick={() =>
              mediaMode === "video" ? switchToAudioMode() : switchToVideoMode()
            }
            aria-label={mediaMode === "video" ? "Switch to Audio" : "Switch to Video"}
            title={mediaMode === "video" ? "Switch to Audio" : "Switch to Video"}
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

          <span className="h-4 w-px bg-white/10 mx-0.5 shrink-0" aria-hidden="true" />

          <LiquidGlassButton
            variant="ghost"
            onClick={toggleMute}
            aria-label={muted ? "Unmute" : "Mute"}
            className="!p-2"
          >
            {muted || volume === 0 ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </LiquidGlassButton>

          <input
            type="range"
            min={0}
            max={100}
            value={Math.round((muted ? 0 : volume) * 100)}
            onChange={(e) => setVolume(Number(e.target.value) / 100)}
            aria-label="Volume"
            style={volStyle}
            className="liquid-slider !w-16 xl:!w-20 !h-4"
          />

          <LiquidGlassButton
            variant="ghost"
            onClick={() => {
              if (document.fullscreenElement) {
                void document.exitFullscreen().catch(() => {});
              } else {
                void document.documentElement.requestFullscreen().catch(() => {
                  setActiveView(activeView === "immersive" ? "home" : "immersive");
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
    </motion.footer>
  );
}
