import { useShallow } from "zustand/react/shallow";
import { AnimatePresence, motion } from "motion/react";
import { Maximize2, Pause, Play, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getApiBase, isTauriRuntime } from "../../services/tauriBridge";
import { usePlayerStore } from "../../store/playerStore";

export function MiniPipPlayer() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const didSyncPositionRef = useRef(false);
  const lastPositionPushMsRef = useRef(0);
  const [apiBase, setApiBase] = useState("");

  const {
    currentTrack,
    isPlaying,
    volume,
    muted,
    playbackRate,
    videoPipOpen,
    videoQuality,
    resolvedVideoId,
    lastSeekAt,
    ambientEdgeColors,
    togglePlay,
    toggleMute,
    setPositionFromAudio,
    setVideoPipOpen,
    setActiveView,
  } = usePlayerStore(useShallow((s) => ({
    currentTrack: s.currentTrack,
    isPlaying: s.isPlaying,
    volume: s.volume,
    muted: s.muted,
    playbackRate: s.playbackRate,
    videoPipOpen: s.videoPipOpen,
    videoQuality: s.videoQuality,
    resolvedVideoId: s.resolvedVideoId,
    lastSeekAt: s.lastSeekAt,
    ambientEdgeColors: s.ambientEdgeColors,
    togglePlay: s.togglePlay,
    toggleMute: s.toggleMute,
    setPositionFromAudio: s.setPositionFromAudio,
    setVideoPipOpen: s.setVideoPipOpen,
    setActiveView: s.setActiveView,
  })));

  useEffect(() => {
    void getApiBase().then(setApiBase);
  }, []);

  const qualityHeight = parseInt(videoQuality, 10) || 720;
  const ytId = currentTrack.sourceUri.startsWith("yt://")
    ? currentTrack.sourceUri.slice(5)
    : resolvedVideoId;

  const streamUrl =
    currentTrack.video?.streamUrl ??
    (ytId && (!isTauriRuntime() || apiBase)
      ? `${apiBase}/api/yt/stream?id=${encodeURIComponent(
          ytId
        )}&quality=${qualityHeight}`
      : currentTrack.sourceUri.startsWith("yt://")
      ? undefined
      : currentTrack.sourceUri);

  useEffect(() => {
    didSyncPositionRef.current = false;
  }, [streamUrl, videoPipOpen]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !videoPipOpen) return;
    v.volume = muted ? 0 : volume;
    v.playbackRate = playbackRate;
    if (isPlaying) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [isPlaying, volume, muted, playbackRate, videoPipOpen, streamUrl]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !videoPipOpen || !lastSeekAt) return;
    const target = usePlayerStore.getState().positionSec;
    if (Number.isFinite(v.duration) && v.duration > 0) {
      v.currentTime = Math.max(0, Math.min(target, Math.max(0, v.duration - 0.25)));
    } else {
      v.currentTime = Math.max(0, target);
    }
  }, [lastSeekAt, videoPipOpen]);

  const shouldRender = videoPipOpen && currentTrack.mediaKind === "video";

  return (
    <AnimatePresence>
      {shouldRender && (
        <motion.div
          key="mini-pip"
          drag
          dragConstraints={{ left: -320, right: 40, top: -320, bottom: 80 }}
          dragElastic={0.35}
          dragSnapToOrigin
          onDragEnd={(_e, info) => {
            if (
              Math.abs(info.velocity.x) > 300 ||
              Math.abs(info.velocity.y) > 300 ||
              Math.abs(info.offset.x) > 120 ||
              Math.abs(info.offset.y) > 90
            ) {
              setVideoPipOpen(false);
            }
          }}
          initial={{ opacity: 0, y: 20, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.94 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          style={{
            boxShadow: `0 16px 45px rgba(0,0,0,0.75), 0 0 36px ${ambientEdgeColors[0]}55`,
          }}
          className="fixed bottom-24 right-4 sm:right-6 z-40 w-72 rounded-2xl overflow-hidden liquid-glass border border-white/25 cursor-grab active:cursor-grabbing"
        >
          <div className="relative aspect-video bg-black">
            <video
              ref={videoRef}
              src={streamUrl}
              crossOrigin="anonymous"
              playsInline
              onLoadedMetadata={(e) => {
                if (didSyncPositionRef.current) return;
                const v = e.currentTarget;
                const pos = usePlayerStore.getState().positionSec;
                if (pos > 0 && (!Number.isFinite(v.duration) || pos < v.duration)) {
                  v.currentTime = pos;
                  didSyncPositionRef.current = true;
                }
              }}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                const now = performance.now();
                if (!v.paused && !v.seeking && now - lastPositionPushMsRef.current >= 250) {
                  lastPositionPushMsRef.current = now;
                  setPositionFromAudio(v.currentTime, "video");
                }
              }}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/40 flex flex-col justify-between p-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold text-cyan-200 bg-black/50 px-2 py-0.5 rounded-full">
                  Mini Ambilight PiP
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted || volume === 0 ? "Unmute PiP" : "Mute PiP"}
                    className="glass-interactive p-1 rounded-full bg-black/50 text-white/80 hover:text-white cursor-pointer"
                  >
                    {muted || volume === 0 ? (
                      <VolumeX className="h-3.5 w-3.5" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVideoPipOpen(false);
                      setActiveView("videos");
                    }}
                    aria-label="Expand video"
                    className="glass-interactive p-1 rounded-full bg-black/50 text-white/80 hover:text-white cursor-pointer"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setVideoPipOpen(false)}
                    aria-label="Close PiP"
                    className="glass-interactive p-1 rounded-full bg-black/50 text-white/80 hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-white truncate">
                  {currentTrack.title}
                </p>
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? "Pause" : "Play"}
                  className="glass-interactive p-1.5 rounded-full bg-white/20 text-white hover:bg-white/30 cursor-pointer shrink-0"
                >
                  {isPlaying ? (
                    <Pause className="h-3.5 w-3.5 fill-current" />
                  ) : (
                    <Play className="h-3.5 w-3.5 fill-current translate-x-px" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
