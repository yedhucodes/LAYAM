import { Maximize2, Pause, Play, X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef } from "react";
import { usePlayerStore } from "../../store/playerStore";

export function MiniPipPlayer() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const {
    currentTrack,
    isPlaying,
    volume,
    muted,
    videoPipOpen,
    ambientEdgeColors,
    togglePlay,
    setVideoPipOpen,
    setActiveView,
  } = usePlayerStore();

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !videoPipOpen) return;
    v.volume = muted ? 0 : volume;
    if (isPlaying) v.play().catch(() => {});
    else v.pause();
  }, [isPlaying, volume, muted, videoPipOpen]);

  if (!videoPipOpen || currentTrack.mediaKind !== "video") return null;

  const streamUrl = currentTrack.video?.streamUrl ?? currentTrack.sourceUri;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 20, scale: 0.94 }}
      style={{
        boxShadow: `0 16px 45px rgba(0,0,0,0.75), 0 0 36px ${ambientEdgeColors[0]}55`,
      }}
      className="fixed bottom-24 right-6 z-40 w-72 rounded-2xl overflow-hidden liquid-glass border border-white/25"
    >
      <div className="relative aspect-video bg-black">
        <video
          ref={videoRef}
          src={streamUrl}
          playsInline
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
                onClick={() => {
                  setVideoPipOpen(false);
                  setActiveView("videos");
                }}
                aria-label="Expand video"
                className="p-1 rounded-full bg-black/50 text-white/80 hover:text-white cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setVideoPipOpen(false)}
                aria-label="Close PiP"
                className="p-1 rounded-full bg-black/50 text-white/80 hover:text-white cursor-pointer"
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
              className="p-1.5 rounded-full bg-white/20 text-white hover:bg-white/30 cursor-pointer shrink-0"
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
  );
}
