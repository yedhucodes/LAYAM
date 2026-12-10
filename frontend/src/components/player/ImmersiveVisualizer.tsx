import { useShallow } from "zustand/react/shallow";
import { AnimatePresence, motion, useMotionValue, useSpring } from "motion/react";
import { ArrowLeft, Disc3, Film, Heart, Pause, Play, Radio } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getLiveBassEnergy } from "../../services/webAudioDsp";
import { getLargeCoverArtUrl } from "../../services/coverArt";
import { usePlayerStore } from "../../store/playerStore";
import { LiquidGlassButton } from "../glass/LiquidGlassButton";

export function ImmersiveVisualizer() {
  const {
    currentTrack,
    isPlaying,
    lyrics,
    positionSec,
    wasapiExclusive,
    extractedPalette,
    queue,
    recommendedTracks,
    selectedGenres,
    setActiveView,
    seek,
    togglePlay,
    toggleLike,
    playTrack,
    switchToVideoMode,
  } = usePlayerStore(useShallow((s) => ({
    currentTrack: s.currentTrack,
    isPlaying: s.isPlaying,
    lyrics: s.lyrics,
    positionSec: s.positionSec,
    wasapiExclusive: s.wasapiExclusive,
    extractedPalette: s.extractedPalette,
    queue: s.queue,
    recommendedTracks: s.recommendedTracks,
    selectedGenres: s.selectedGenres,
    setActiveView: s.setActiveView,
    seek: s.seek,
    togglePlay: s.togglePlay,
    toggleLike: s.toggleLike,
    playTrack: s.playTrack,
    switchToVideoMode: s.switchToVideoMode,
  })));

  const hasSyncedLyrics =
    lyrics.length > 1 ||
    (lyrics.length === 1 &&
      !/^(?:loading synced lyrics|no synced lyrics)/i.test(lyrics[0].text));

  const upNextItems = (
    recommendedTracks.length > 0
      ? recommendedTracks.map((r) => r.track)
      : queue
  )
    .filter((t) => t.id !== currentTrack.id)
    .slice(0, 5);

  const auraRef = useRef<HTMLDivElement | null>(null);
  const lyricsContainerRef = useRef<HTMLDivElement | null>(null);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const [glare, setGlare] = useState({ x: 50, y: 50, active: false });
  const rawTiltX = useMotionValue(0);
  const rawTiltY = useMotionValue(0);
  const tiltX = useSpring(rawTiltX, { stiffness: 220, damping: 24 });
  const tiltY = useSpring(rawTiltY, { stiffness: 220, damping: 24 });

  isPlayingRef.current = isPlaying;

  const activeLyricIdx = lyrics.reduce(
    (acc, line, idx) => (positionSec >= line.timeSec ? idx : acc),
    0
  );

  // Smoothly center the active lyric inside the lyrics container without jumping the outer page
  useEffect(() => {
    const container = lyricsContainerRef.current;
    const activeEl = activeLyricRef.current;
    if (!container || !activeEl) return;
    const targetTop =
      activeEl.offsetTop - (container.clientHeight - activeEl.offsetHeight) / 2;
    container.scrollTo({
      top: Math.max(0, Math.min(targetTop, container.scrollHeight - container.clientHeight)),
      behavior: "smooth",
    });
  }, [activeLyricIdx, lyrics.length]);

  // Breathing album aura synced directly to live Web Audio DSP bass energy
  useEffect(() => {
    let raf = 0;
    const drawAura = (now: number) => {
      if (!document.hidden && auraRef.current) {
        const playing = isPlayingRef.current;
        const liveBass = playing ? getLiveBassEnergy() : 0;
        const bass =
          liveBass > 0
            ? liveBass
            : playing
            ? 0.22 + Math.sin(now * 0.003) * 0.06
            : 0.12;
        const scale = playing ? 1 + bass * 0.14 : 0.96;
        auraRef.current.style.transform = `scale(${scale.toFixed(3)})`;
        auraRef.current.style.opacity = playing
          ? (0.45 + bass * 0.35).toFixed(2)
          : "0.25";
      }
      raf = requestAnimationFrame(drawAura);
    };
    raf = requestAnimationFrame(drawAura);
    return () => cancelAnimationFrame(raf);
  }, []);

  const hasTrack = currentTrack.id !== "empty-idle" && Boolean(currentTrack.sourceUri);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="h-full flex flex-col justify-between pb-8"
    >
      <div className="flex items-center justify-between">
        <LiquidGlassButton variant="pill" onClick={() => setActiveView("home")}>
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Library
        </LiquidGlassButton>
        <div className="flex items-center gap-2">
          {currentTrack.quality.lossless && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-cyan-200 bg-cyan-400/15 border border-cyan-400/30 px-3 py-1 rounded-full">
              <Disc3
                className={`h-3.5 w-3.5 ${isPlaying ? "animate-spin" : ""}`}
                style={{ animationDuration: "6s" }}
              />
              {currentTrack.quality.bitDepth}-bit /{" "}
              {(currentTrack.quality.sampleRateHz / 1000).toFixed(1)}kHz{" "}
              {wasapiExclusive ? "WASAPI" : ""}
            </span>
          )}
          <LiquidGlassButton
            variant="pill"
            onClick={switchToVideoMode}
            title="Switch to Ambilight Video"
          >
            <Film className="h-3.5 w-3.5 text-cyan-300" />
            Switch to Video
          </LiquidGlassButton>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center my-auto py-4">
        {/* Left: Breathing aura and album art */}
        <div className="flex flex-col items-center gap-6">
          <div className="relative flex items-center justify-center">
            <div
              ref={auraRef}
              aria-hidden="true"
              style={{
                background: `radial-gradient(circle, ${extractedPalette[0]}88 0%, ${extractedPalette[1]}44 45%, transparent 72%)`,
              }}
              className="pointer-events-none absolute -inset-10 rounded-full blur-2xl will-change-transform"
            />
            <motion.div
              onPointerMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const px = (e.clientX - rect.left) / rect.width;
                const py = (e.clientY - rect.top) / rect.height;
                rawTiltX.set((0.5 - py) * 14);
                rawTiltY.set((px - 0.5) * 14);
                setGlare({ x: px * 100, y: py * 100, active: true });
              }}
              onPointerLeave={() => {
                rawTiltX.set(0);
                rawTiltY.set(0);
                setGlare((g) => ({ ...g, active: false }));
              }}
              animate={
                isPlaying
                  ? { y: [0, -6, 0], scale: 1 }
                  : { y: 0, scale: 0.98 }
              }
              transition={
                isPlaying
                  ? {
                      y: { duration: 4.4, repeat: Infinity, ease: "easeInOut" },
                      scale: { type: "spring", stiffness: 260, damping: 26 },
                    }
                  : { type: "spring", stiffness: 260, damping: 26 }
              }
              style={{
                rotateX: tiltX,
                rotateY: tiltY,
                transformPerspective: 900,
                boxShadow: `0 30px 80px rgba(0,0,0,0.72), 0 0 36px ${extractedPalette[0]}33`,
              }}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              className="relative liquid-glass p-3 rounded-[2rem] w-68 h-68 sm:w-76 sm:h-76 overflow-hidden cursor-pointer"
            >
              {/* Animated ambient rim shimmer while playing */}
              {isPlaying && (
                <motion.span
                  aria-hidden="true"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 12, repeat: Infinity, ease: "linear" }}
                  style={{
                    background: `conic-gradient(from 0deg, transparent 0%, ${extractedPalette[0]}55 25%, transparent 50%, ${extractedPalette[1]}55 75%, transparent 100%)`,
                  }}
                  className="pointer-events-none absolute -inset-6 opacity-60 blur-md"
                />
              )}

              {/* Specular cursor glare */}
              <span
                aria-hidden="true"
                style={{
                  opacity: glare.active ? 1 : 0,
                  background: `radial-gradient(240px circle at ${glare.x}% ${glare.y}%, rgba(255,255,255,0.22), transparent 65%)`,
                }}
                className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
              />

              <AnimatePresence mode="wait">
                <motion.img
                  key={currentTrack.id}
                  layoutId="active-cover-art"
                  src={getLargeCoverArtUrl(currentTrack.coverUrl)}
                  onError={(event) => {
                    if (
                      getLargeCoverArtUrl(currentTrack.coverUrl) !== currentTrack.coverUrl &&
                      event.currentTarget.src !== currentTrack.coverUrl
                    ) {
                      event.currentTarget.src = currentTrack.coverUrl;
                    }
                  }}
                  alt={currentTrack.album}
                  initial={{ opacity: 0, scale: 0.94, filter: "blur(6px)" }}
                  animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                  exit={{ opacity: 0, scale: 1.04, filter: "blur(6px)" }}
                  transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  className="relative z-[1] w-full h-full object-cover rounded-[1.45rem]"
                />
              </AnimatePresence>
            </motion.div>
          </div>

          {/* Quick Track Controls & Audio Telemetry */}
          <div className="flex items-center gap-2.5 flex-wrap justify-center">
            <LiquidGlassButton
              variant="primary"
              onClick={togglePlay}
              disabled={!hasTrack}
              className="!px-4 !py-1.5 !text-xs min-h-[40px]"
            >
              <AnimatePresence mode="wait" initial={false}>
                {isPlaying && hasTrack ? (
                  <motion.span
                    key="pause"
                    initial={{ scale: 0.7, rotate: -25, opacity: 0 }}
                    animate={{ scale: 1, rotate: 0, opacity: 1 }}
                    exit={{ scale: 0.7, rotate: 25, opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <Pause className="h-3.5 w-3.5" />
                    Pause
                  </motion.span>
                ) : (
                  <motion.span
                    key="play"
                    initial={{ scale: 0.7, rotate: 25, opacity: 0 }}
                    animate={{ scale: 1, rotate: 0, opacity: 1 }}
                    exit={{ scale: 0.7, rotate: -25, opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Play
                  </motion.span>
                )}
              </AnimatePresence>
            </LiquidGlassButton>
            <LiquidGlassButton
              variant="pill"
              active={currentTrack.liked}
              disabled={!hasTrack}
              onClick={() => toggleLike(currentTrack.id)}
              className="!px-3.5 !py-1.5 !text-xs"
            >
              <Heart
                className={`h-3.5 w-3.5 ${
                  currentTrack.liked ? "fill-pink-500 text-pink-400" : ""
                }`}
              />
              {currentTrack.liked ? "Liked" : "Like"}
            </LiquidGlassButton>
            <LiquidGlassButton
              variant="pill"
              onClick={switchToVideoMode}
              className="!px-3.5 !py-1.5 !text-xs"
            >
              <Film className="h-3.5 w-3.5 text-cyan-300" />
              Watch Video
            </LiquidGlassButton>
          </div>
        </div>

        {/* Right: Track Info + Interactive Synced Lyrics */}
        <div className="space-y-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentTrack.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.28 }}
            >
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                {currentTrack.title}
              </h2>
              <p className="text-base sm:text-lg text-white/60 mt-1">
                {currentTrack.artist} — {currentTrack.album}
              </p>
            </motion.div>
          </AnimatePresence>

          {hasSyncedLyrics ? (
            <div
              ref={lyricsContainerRef}
              className="relative liquid-glass rounded-3xl px-6 pt-28 pb-32 space-y-5 h-72 overflow-y-auto glass-scroll"
            >
              {lyrics.map((line, idx) => {
                const isCurrent = idx === activeLyricIdx;
                const distance = Math.abs(idx - activeLyricIdx);
                const [c1] = extractedPalette;
                return (
                  <motion.button
                    key={`${line.timeSec}-${idx}`}
                    ref={isCurrent ? activeLyricRef : undefined}
                    type="button"
                    onClick={() => seek(line.timeSec)}
                    animate={{
                      opacity: isCurrent ? 1 : Math.max(0.55, 0.78 - distance * 0.08),
                      scale: isCurrent ? 1.04 : 0.97,
                      x: isCurrent ? 6 : 0,
                    }}
                    whileHover={{ opacity: 0.95, scale: 1.02 }}
                    transition={{ type: "spring", stiffness: 280, damping: 24 }}
                    style={{
                      textShadow: isCurrent
                        ? `0 0 12px ${c1}88, 0 1px 4px rgba(0,0,0,0.4)`
                        : "none",
                    }}
                    className={`block w-full text-left leading-snug origin-left cursor-pointer transition-colors duration-300 ${
                      isCurrent
                        ? "text-2xl sm:text-[26px] font-extrabold text-white tracking-tight"
                        : "text-lg sm:text-xl font-semibold text-white/75 hover:text-white"
                    }`}
                  >
                    {line.text}
                  </motion.button>
                );
              })}
            </div>
          ) : (
            <div className="liquid-glass rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Stream & Audio Profile
                  </p>
                  <p className="text-xs text-zinc-300 mt-0.5 font-mono">
                    {currentTrack.quality.codec} •{" "}
                    {(currentTrack.quality.sampleRateHz / 1000).toFixed(1)} kHz •{" "}
                    {currentTrack.source.toUpperCase()}
                    {selectedGenres.length > 0
                      ? ` • Mix: ${selectedGenres.slice(0, 3).join(", ")}`
                      : ""}
                  </p>
                </div>
                <span className="text-[11px] text-zinc-400 bg-white/[0.06] border border-white/10 px-2.5 py-1 rounded-full">
                  No synced lyrics
                </span>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <Radio className="h-3.5 w-3.5 text-emerald-400" />
                  Up Next & Recommended
                </p>
                {upNextItems.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-2">
                    Play or search songs to build your Up Next recommendations.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {upNextItems.map((item, idx) => (
                      <motion.button
                        key={item.id}
                        type="button"
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{
                          duration: 0.22,
                          delay: Math.min(idx * 0.025, 0.2),
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        whileTap={{ scaleX: 1.02, scaleY: 0.96 }}
                        onClick={() => playTrack(item)}
                        className="glass-interactive w-full flex items-center gap-3 p-2 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.06] text-left cursor-pointer"
                      >
                        <img
                          src={item.coverUrl}
                          alt={item.album}
                          className="h-10 w-10 rounded-xl object-cover shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-white truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            {item.artist}
                          </p>
                        </div>
                        <Play className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                      </motion.button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
