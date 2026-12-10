import { Heart } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { getLargeCoverArtUrl } from "../../services/coverArt";
import { usePlayerStore } from "../../store/playerStore";

export function NowPlayingPanel() {
  const { currentTrack, lyrics, positionSec, extractedPalette, queue, playTrack, seek, toggleLike } =
    usePlayerStore(useShallow((state) => ({
      currentTrack: state.currentTrack,
      lyrics: state.lyrics,
      positionSec: state.positionSec,
      extractedPalette: state.extractedPalette,
      queue: state.queue,
      playTrack: state.playTrack,
      seek: state.seek,
      toggleLike: state.toggleLike,
    })));

  const hasTrack = currentTrack.id !== "empty-idle";
  const activeIndex = lyrics.reduce(
    (index, line, next) => positionSec >= line.timeSec ? next : index,
    0
  );
  const hasLyrics = lyrics.length > 0 &&
    !/^(?:loading synced lyrics|no synced lyrics)/i.test(lyrics[0].text);
  const upcoming = queue.filter((track) => track.id !== currentTrack.id).slice(0, 3);

  return (
    <div className="p-4 flex-1 overflow-y-auto glass-scroll rubber-scroll space-y-5">
      <div
        className="relative overflow-hidden rounded-2xl border border-white/10 p-3"
        style={{
          background: `radial-gradient(circle at 30% 20%, ${extractedPalette[0]}55, transparent 65%), radial-gradient(circle at 80% 90%, ${extractedPalette[1]}44, #11131b 75%)`,
        }}
      >
        <img
          key={currentTrack.id}
          src={getLargeCoverArtUrl(currentTrack.coverUrl)}
          onError={(event) => {
            if (
              getLargeCoverArtUrl(currentTrack.coverUrl) !== currentTrack.coverUrl &&
              event.currentTarget.src !== currentTrack.coverUrl
            ) {
              event.currentTarget.src = currentTrack.coverUrl;
            }
          }}
          alt={hasTrack ? currentTrack.album : "LAYAM"}
          className="aspect-square w-full rounded-xl object-cover shadow-2xl"
        />
      </div>

      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-bold text-white leading-tight break-words">
            {hasTrack ? currentTrack.title : "Nothing playing"}
          </h2>
          {hasTrack && (
            <p className="mt-1 text-sm text-zinc-400 break-words">
              {currentTrack.artist}
              {currentTrack.album ? ` · ${currentTrack.album}` : ""}
            </p>
          )}
        </div>
        {hasTrack && (
          <button
            type="button"
            onClick={() => toggleLike(currentTrack.id)}
            aria-label={currentTrack.liked ? "Remove from liked songs" : "Like song"}
            className={`rounded-full p-2 transition-colors cursor-pointer ${currentTrack.liked ? "text-emerald-300" : "text-zinc-400 hover:text-white"}`}
          >
            <Heart className="h-5 w-5" fill={currentTrack.liked ? "currentColor" : "none"} />
          </button>
        )}
      </div>

      {hasTrack && hasLyrics && (
        <section className="rounded-2xl bg-white/[0.05] border border-white/10 p-4 space-y-3">
          <h3 className="text-xs font-semibold text-zinc-300">Lyrics</h3>
          {lyrics.slice(activeIndex, activeIndex + 2).map((line, index) => (
            <button
              key={`${line.timeSec}-${index}`}
              type="button"
              onClick={() => seek(line.timeSec)}
              className={`block w-full text-left leading-snug cursor-pointer ${index === 0 ? "text-base font-semibold text-white" : "text-sm text-zinc-400"}`}
            >
              {line.text}
            </button>
          ))}
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs font-semibold text-zinc-300">Up next</h3>
          {upcoming.map((track) => (
            <button
              key={track.id}
              type="button"
              onClick={() => playTrack(track)}
              className="flex w-full items-center gap-3 rounded-xl p-1.5 text-left hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <img src={track.coverUrl} alt="" className="h-11 w-11 rounded-lg object-cover shrink-0" />
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-white">{track.title}</span>
                <span className="block truncate text-[11px] text-zinc-400">{track.artist}</span>
              </span>
            </button>
          ))}
        </section>
      )}
    </div>
  );
}
