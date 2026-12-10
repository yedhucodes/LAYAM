import { useShallow } from "zustand/react/shallow";
import {
  Clock,
  Disc3,
  Heart,
  History,
  ListMusic,
  LogIn,
  Music2,
  Play,
  Radio,
  Settings,
  Sparkles,
  User,
} from "lucide-react";
import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { GENRE_CATALOG } from "../../services/recommendationEngine";
import { usePlayerStore } from "../../store/playerStore";
import { Track } from "../../types/music";
import { LiquidGlassButton } from "../glass/LiquidGlassButton";
import { RollingNumber } from "../glass/RollingNumber";

interface ProfileViewProps {
  onSelectTrack: (track: Track) => void;
  onStartRadio: (track: Track) => void;
  onOpenAuth: () => void;
}

function formatListeningDuration(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${remSec}s`;
  return `${remSec}s`;
}

export function ProfileView({
  onSelectTrack,
  onStartRadio,
  onOpenAuth,
}: ProfileViewProps) {
  const {
    authUser,
    tracks,
    playlists,
    playHistory,
    selectedGenres,
    artistWeights,
    totalListeningSec,
    totalPlaysCount,
    spotifyConnected,
    spotifyUser,
    toggleLike,
    toggleGenre,
    setActiveView,
    setSelectedPlaylistId,
    setSearchQuery,
    createPlaylist,
  } = usePlayerStore(useShallow((s) => ({
    authUser: s.authUser,
    tracks: s.tracks,
    playlists: s.playlists,
    playHistory: s.playHistory,
    selectedGenres: s.selectedGenres,
    artistWeights: s.artistWeights,
    totalListeningSec: s.totalListeningSec,
    totalPlaysCount: s.totalPlaysCount,
    spotifyConnected: s.spotifyConnected,
    spotifyUser: s.spotifyUser,
    toggleLike: s.toggleLike,
    toggleGenre: s.toggleGenre,
    setActiveView: s.setActiveView,
    setSelectedPlaylistId: s.setSelectedPlaylistId,
    setSearchQuery: s.setSearchQuery,
    createPlaylist: s.createPlaylist,
  })));

  const [activeTab, setActiveTab] = useState<"liked" | "history" | "playlists">("liked");
  const [newPlName, setNewPlName] = useState("");

  const likedTracks = useMemo(() => tracks.filter((t) => t.liked), [tracks]);

  const topArtists = useMemo(
    () =>
      Object.entries(artistWeights)
        .filter(([, w]) => w > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6),
    [artistWeights]
  );

  const selectedGenreLabels = useMemo(
    () =>
      selectedGenres.map(
        (id) => GENRE_CATALOG.find((g) => g.id === id)?.label ?? id
      ),
    [selectedGenres]
  );

  const userInitial =
    authUser?.name?.slice(0, 1).toUpperCase() ??
    spotifyUser?.slice(0, 1).toUpperCase() ??
    "L";

  return (
    <motion.div
      key="profile-view"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6 pb-8"
    >
      {/* Profile Identity Header */}
      <section className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl bg-gradient-to-br from-emerald-400/25 via-cyan-400/20 to-violet-400/25 border border-white/20 flex items-center justify-center text-2xl font-extrabold text-white shrink-0 shadow-lg">
            {userInitial}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white truncate">
                {authUser?.name ?? spotifyUser ?? "LAYAM Listener"}
              </h2>
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/[0.08] border border-white/15 text-zinc-300">
                {authUser?.isGuest
                  ? "Guest"
                  : authUser
                    ? "LAYAM Account"
                    : spotifyConnected
                      ? "Spotify Linked"
                      : "Local Profile"}
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-1 truncate">
              {authUser?.email ||
                (spotifyConnected
                  ? `Spotify connected as ${spotifyUser}`
                  : "Sign in to sync your profile across devices")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <LiquidGlassButton variant="pill" onClick={onOpenAuth}>
            {authUser ? <User className="h-3.5 w-3.5" /> : <LogIn className="h-3.5 w-3.5" />}
            {authUser ? "Account" : "Sign In"}
          </LiquidGlassButton>
          <LiquidGlassButton
            variant="primary"
            onClick={() => setActiveView("settings")}
            className="!px-4 !py-1.5 !text-xs"
          >
            <Settings className="h-3.5 w-3.5" />
            Settings & Connectors
          </LiquidGlassButton>
        </div>
      </section>

      {/* Listening Analytics Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-1">
          <div className="flex items-center justify-between text-zinc-400 text-xs">
            <span>Total Time Spent</span>
            <Clock className="h-3.5 w-3.5 text-cyan-300" />
          </div>
          <p className="font-mono text-xl sm:text-2xl font-bold text-white">
            <RollingNumber value={formatListeningDuration(totalListeningSec)} />
          </p>
          <p className="text-[11px] text-zinc-500">Active playback time</p>
        </div>

        <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-1">
          <div className="flex items-center justify-between text-zinc-400 text-xs">
            <span>Music Listened</span>
            <Music2 className="h-3.5 w-3.5 text-emerald-300" />
          </div>
          <p className="font-mono text-xl sm:text-2xl font-bold text-white">
            <RollingNumber value={Math.max(totalPlaysCount, playHistory.length)} />
          </p>
          <p className="text-[11px] text-zinc-500">
            <RollingNumber value={playHistory.length} /> recent unique tracks
          </p>
        </div>

        <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-1">
          <div className="flex items-center justify-between text-zinc-400 text-xs">
            <span>Liked Songs</span>
            <Heart className="h-3.5 w-3.5 text-pink-400" />
          </div>
          <p className="font-mono text-xl sm:text-2xl font-bold text-white">
            <RollingNumber value={likedTracks.length} />
          </p>
          <p className="text-[11px] text-zinc-500">Saved favorites</p>
        </div>

        <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-1">
          <div className="flex items-center justify-between text-zinc-400 text-xs">
            <span>Favorite Genre</span>
            <Sparkles className="h-3.5 w-3.5 text-violet-300" />
          </div>
          <p className="font-display text-lg sm:text-xl font-bold text-white truncate">
            {selectedGenreLabels[0] ?? "Not selected"}
          </p>
          <p className="text-[11px] text-zinc-500 truncate">
            {selectedGenreLabels.length > 1
              ? `+${selectedGenreLabels.length - 1} more genres`
              : "Tunes recommendations"}
          </p>
        </div>
      </section>

      {/* Favorite Genres & Top Artists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-white">
              Favorite Genres
            </h3>
            <span className="text-[11px] text-zinc-500">Tap to toggle</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {GENRE_CATALOG.map((g) => {
              const active = selectedGenres.includes(g.id);
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => toggleGenre(g.id)}
                  className={`glass-interactive px-3 py-1 rounded-full text-[11px] font-medium border cursor-pointer ${
                    active
                      ? "bg-emerald-400/20 border-emerald-400/50 text-emerald-200 font-semibold"
                      : "bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white"
                  }`}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 space-y-3">
          <h3 className="font-display text-sm font-bold text-white">
            Top Artists
          </h3>
          {topArtists.length === 0 ? (
            <p className="text-xs text-zinc-500 py-2">
              Play or like songs to build your Top Artists profile.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {topArtists.map(([artist, weight], idx) => (
                <motion.button
                  key={artist}
                  type="button"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.2,
                    delay: Math.min(idx * 0.025, 0.15),
                  }}
                  onClick={() => {
                    setSearchQuery(artist);
                    setActiveView("home");
                  }}
                  className="glass-interactive flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] text-left cursor-pointer"
                >
                  <span className="text-xs font-medium text-white capitalize truncate">
                    {artist}
                  </span>
                  <span className="font-mono text-[10px] text-emerald-300 shrink-0">
                    +{weight.toFixed(1)}
                  </span>
                </motion.button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* All-in-One Library Tabs: Liked Songs / History / Playlists */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 border-b border-white/10 pb-2.5 flex-wrap">
          {(
            [
              { id: "liked", label: "Liked Songs", count: likedTracks.length, icon: Heart },
              { id: "history", label: "Listening History", count: playHistory.length, icon: History },
              { id: "playlists", label: "Playlists", count: playlists.length, icon: ListMusic },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors duration-200 cursor-pointer ${
                  isActive
                    ? "text-zinc-950 font-semibold"
                    : "bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="profile-tab-pill"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    className="absolute inset-0 rounded-full bg-zinc-100"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                  <span>
                    (<RollingNumber value={tab.count} />)
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {activeTab === "liked" && (
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 divide-y divide-white/[0.06] overflow-hidden">
            {likedTracks.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-400">
                No liked songs yet. Tap the heart icon on any track to save it here.
              </div>
            ) : (
              likedTracks.map((track, idx) => (
                <motion.div
                  key={track.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    duration: 0.2,
                    delay: Math.min(idx * 0.025, 0.22),
                  }}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-white/[0.06] transition-colors duration-200"
                >
                  <button
                    type="button"
                    onClick={() => onSelectTrack(track)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <img
                      src={track.coverUrl}
                      alt={track.album}
                      className="h-10 w-10 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">
                        {track.title}
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {track.artist}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onStartRadio(track)}
                      title="Start Song Radio"
                      className="glass-interactive p-1.5 rounded-full text-zinc-400 hover:text-emerald-300 hover:bg-white/10 cursor-pointer"
                    >
                      <Radio className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleLike(track.id)}
                      title="Remove from Liked"
                      className="glass-interactive p-1.5 rounded-full text-pink-400 hover:bg-white/10 cursor-pointer"
                    >
                      <Heart className="h-3.5 w-3.5 fill-current" />
                    </button>
                  </div>
                </motion.div>
              ))
            )}
          </div>
        )}

        {activeTab === "history" && (
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 divide-y divide-white/[0.06] overflow-hidden">
            {playHistory.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-400">
                Your listening history will appear here after you play songs.
              </div>
            ) : (
              playHistory.map((item, idx) => {
                const matchedTrack = tracks.find((t) => t.id === item.trackId);
                return (
                  <motion.div
                    key={`${item.trackId}-${item.playedAt}`}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: 0.2,
                      delay: Math.min(idx * 0.025, 0.22),
                    }}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-white/[0.06] transition-colors duration-200"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {item.artist} • {Math.round(item.completionRatio * 100)}% played
                      </p>
                    </div>
                    {matchedTrack && (
                      <button
                        type="button"
                        onClick={() => onSelectTrack(matchedTrack)}
                        className="glass-interactive p-1.5 rounded-full bg-white/[0.08] text-white hover:bg-white/20 cursor-pointer shrink-0"
                        title="Play again"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </button>
                    )}
                  </motion.div>
                );
              })
            )}
          </div>
        )}

        {activeTab === "playlists" && (
          <div className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newPlName.trim()) {
                  createPlaylist(newPlName.trim());
                  setNewPlName("");
                }
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={newPlName}
                onChange={(e) => setNewPlName(e.target.value)}
                placeholder="Create a new playlist..."
                className="flex-1 rounded-xl bg-white/[0.06] border border-white/10 px-3.5 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
              />
              <LiquidGlassButton type="submit" variant="pill">
                Create
              </LiquidGlassButton>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {playlists.map((pl, idx) => (
                <motion.button
                  key={pl.id}
                  type="button"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.2,
                    delay: Math.min(idx * 0.025, 0.22),
                  }}
                  onClick={() => {
                    setSelectedPlaylistId(pl.id);
                    setActiveView("home");
                  }}
                  className="glass-interactive flex items-center gap-3 p-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-left cursor-pointer"
                >
                  <div className="h-11 w-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                    <Disc3 className="h-5 w-5 text-zinc-200" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      {pl.name}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      <RollingNumber value={pl.trackIds.length} /> tracks
                    </p>
                  </div>
                </motion.button>
              ))}
            </div>
          </div>
        )}
      </section>
    </motion.div>
  );
}
