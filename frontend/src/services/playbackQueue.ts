import type { Track } from "../types/music";

export interface NextTrackSnapshot {
  queue: Track[];
  currentTrack: Track;
  shuffle: boolean;
  autoplayEnabled: boolean;
  queueMode: "recommended" | "radio";
  repeatMode?: "off" | "all" | "one";
  autoAdvance?: boolean;
  recommendedTracks: Array<{ track: Track }>;
  recentTrackIds: string[];
}

/** One selection rule for Next, crossfade and standby preparation. */
export function selectUpcomingTrack(
  state: NextTrackSnapshot,
  random: () => number = Math.random
): Track | undefined {
  const { queue, currentTrack, shuffle, autoplayEnabled, queueMode, recommendedTracks } = state;
  const index = queue.findIndex((track) => track.id === currentTrack.id);
  const recent = new Set([...state.recentTrackIds, currentTrack.id]);

  if (shuffle && queue.length > 1) {
    const pool = queue.filter((track) => track.id !== currentTrack.id);
    return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
  }
  if (index >= 0 && index + 1 < queue.length) return queue[index + 1];
  if (queueMode === "radio") return undefined;
  if (autoplayEnabled) {
    const recommended = recommendedTracks.find((item) => !recent.has(item.track.id));
    if (recommended) return recommended.track;
  }
  return queue.length > 1 && (!state.autoAdvance || state.repeatMode === "all")
    ? queue[0]
    : undefined;
}
