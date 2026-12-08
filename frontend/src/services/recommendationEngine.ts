import { Track } from "../types/music";

export interface GenreDefinition {
  id: string;
  label: string;
  searchQuery: string;
  keywords: string[];
  related: string[];
  timeBuckets: Array<"morning" | "afternoon" | "evening" | "late-night">;
}

export const GENRE_CATALOG: GenreDefinition[] = [
  {
    id: "pop",
    label: "Pop",
    searchQuery: "Top Global Pop Hits 2026",
    keywords: ["pop", "hits", "dance", "chart", "billboard"],
    related: ["rnb", "electronic"],
    timeBuckets: ["morning", "afternoon"],
  },
  {
    id: "hiphop",
    label: "Hip-Hop & Rap",
    searchQuery: "Hip Hop Rap Trending Songs",
    keywords: ["hip hop", "rap", "trap", "freestyle", "drill"],
    related: ["rnb", "phonk"],
    timeBuckets: ["afternoon", "evening"],
  },
  {
    id: "malayalam",
    label: "Malayalam",
    searchQuery: "Malayalam Hit Songs",
    keywords: ["malayalam", "mollywood", "kerala", "kochi"],
    related: ["desi", "acoustic"],
    timeBuckets: ["morning", "evening", "late-night"],
  },
  {
    id: "desi",
    label: "Desi & Bollywood",
    searchQuery: "Bollywood Hindi Trending Songs",
    keywords: ["hindi", "bollywood", "desi", "punjabi", "tamil", "indian"],
    related: ["malayalam", "pop"],
    timeBuckets: ["afternoon", "evening"],
  },
  {
    id: "lofi",
    label: "Lo-Fi & Chill",
    searchQuery: "Lofi Chill Beats Study",
    keywords: ["lofi", "lo-fi", "chill", "beats", "ambient", "sleep", "study"],
    related: ["acoustic", "rnb"],
    timeBuckets: ["late-night", "morning"],
  },
  {
    id: "electronic",
    label: "Electronic & Synth",
    searchQuery: "Electronic Synthwave House Music",
    keywords: ["edm", "synth", "electronic", "house", "techno", "cyber"],
    related: ["pop", "phonk"],
    timeBuckets: ["evening", "late-night"],
  },
  {
    id: "rnb",
    label: "R&B & Soul",
    searchQuery: "R&B Soul Smooth Vibes",
    keywords: ["r&b", "soul", "smooth", "slow", "neo"],
    related: ["hiphop", "lofi"],
    timeBuckets: ["evening", "late-night"],
  },
  {
    id: "rock",
    label: "Rock & Alt",
    searchQuery: "Alternative Indie Rock Songs",
    keywords: ["rock", "alt", "indie", "punk", "metal", "guitar"],
    related: ["acoustic", "electronic"],
    timeBuckets: ["afternoon", "evening"],
  },
  {
    id: "acoustic",
    label: "Acoustic & Indie",
    searchQuery: "Acoustic Unplugged Indie Songs",
    keywords: ["acoustic", "unplugged", "piano", "folk", "singer"],
    related: ["lofi", "malayalam", "rock"],
    timeBuckets: ["morning", "late-night"],
  },
  {
    id: "phonk",
    label: "Workout & Phonk",
    searchQuery: "Phonk Gym Workout Bass Music",
    keywords: ["phonk", "workout", "gym", "bass", "drift", "hard"],
    related: ["hiphop", "electronic"],
    timeBuckets: ["morning", "afternoon"],
  },
];

export type TimeBucket = "morning" | "afternoon" | "evening" | "late-night";

export interface PlayHistoryEntry {
  trackId: string;
  title: string;
  artist: string;
  genreTag?: string;
  playedAt: number;
  completionRatio: number;
  skippedEarly: boolean;
}

export interface ScoredTrack {
  track: Track & { genreTag?: string };
  matchScore: number;
  reason: string;
}

export interface RecommendationContext {
  selectedGenres: string[];
  artistWeights: Record<string, number>;
  playHistory: PlayHistoryEntry[];
  likedTrackIds: Set<string>;
  currentHour?: number;
}

export function getTimeBucket(hour = new Date().getHours()): TimeBucket {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 22) return "evening";
  return "late-night";
}

function normalizeArtistKey(artist: string): string {
  return artist.split(",")[0]?.trim().toLowerCase() || "unknown";
}

function inferTrackGenres(track: Track & { genreTag?: string }): string[] {
  const found = new Set<string>();
  if (track.genreTag) {
    found.add(track.genreTag.toLowerCase());
  }
  const haystack = `${track.title} ${track.album} ${track.artist}`.toLowerCase();
  for (const genre of GENRE_CATALOG) {
    if (genre.keywords.some((kw) => haystack.includes(kw))) {
      found.add(genre.id);
    }
  }
  return Array.from(found);
}

/**
 * Computes a 0-100 Spotify-style recommendation score using:
 * 1) Genre match & adjacent taste-graph affinity (up to 45 pts)
 * 2) User artist affinity from plays, likes, adds, and early-skip decay (up to 25 pts)
 * 3) Time-of-day energy fit (up to 15 pts)
 * 4) Discovery novelty vs recent repeat penalty (up to 15 pts)
 */
export function scoreTrackRecommendation(
  track: Track & { genreTag?: string },
  ctx: RecommendationContext
): ScoredTrack {
  const timeBucket = getTimeBucket(ctx.currentHour);
  const selected = new Set(ctx.selectedGenres.map((g) => g.toLowerCase()));
  const trackGenres = inferTrackGenres(track);

  // 1. Genre & Taste-Graph Score (0 - 45)
  let genreScore = selected.size === 0 ? 18 : 6;
  let matchedGenreLabel: string | null = null;

  if (selected.size > 0) {
    for (const gid of trackGenres) {
      const def = GENRE_CATALOG.find((g) => g.id === gid);
      if (selected.has(gid)) {
        genreScore = 45;
        matchedGenreLabel = def?.label ?? gid;
        break;
      }
      if (def && def.related.some((rel) => selected.has(rel))) {
        genreScore = Math.max(genreScore, 26);
        if (!matchedGenreLabel) matchedGenreLabel = def.label;
      }
    }
  } else if (trackGenres.length > 0) {
    const def = GENRE_CATALOG.find((g) => g.id === trackGenres[0]);
    matchedGenreLabel = def?.label ?? null;
  }

  // 2. Artist Affinity Score (-15 to +25)
  const primaryArtist = normalizeArtistKey(track.artist);
  const rawWeight = ctx.artistWeights[primaryArtist] ?? 0;
  const artistAffinityScore = Math.max(-15, Math.min(25, rawWeight * 3.5));

  // 3. Time-of-Day Context Fit (0 - 15)
  let timeScore = 5;
  for (const gid of trackGenres) {
    const def = GENRE_CATALOG.find((g) => g.id === gid);
    if (def?.timeBuckets.includes(timeBucket)) {
      timeScore = 15;
      break;
    }
  }

  // 4. Discovery Novelty & Recent Repeat Penalty (-22 to +15)
  const recentIndex = ctx.playHistory.findIndex((h) => h.trackId === track.id);
  let noveltyScore = 15;
  if (recentIndex !== -1) {
    // Played very recently -> strong repeat suppression; older -> milder
    noveltyScore = recentIndex < 8 ? -22 : -8;
    if (ctx.playHistory[recentIndex]?.skippedEarly) {
      noveltyScore -= 12;
    }
  } else if (ctx.likedTrackIds.has(track.id)) {
    noveltyScore = 10;
  }

  const rawTotal = genreScore + artistAffinityScore + timeScore + noveltyScore;
  const matchScore = Math.max(12, Math.min(99, Math.round(rawTotal)));

  // Build concise Spotify-style reason tag
  let reason = `${matchScore}% Match`;
  if (matchedGenreLabel) {
    reason = `${matchScore}% Match • ${matchedGenreLabel}`;
  } else if (artistAffinityScore >= 10) {
    reason = `${matchScore}% Match • ${track.artist.split(",")[0]}`;
  } else if (timeScore >= 15) {
    const labelMap: Record<TimeBucket, string> = {
      morning: "Morning Boost",
      afternoon: "Afternoon Flow",
      evening: "Evening Mix",
      "late-night": "Late Night",
    };
    reason = `${matchScore}% Match • ${labelMap[timeBucket]}`;
  }

  return {
    track,
    matchScore,
    reason,
  };
}

/**
 * Deduplicates candidates, scores them, and applies Spotify-style
 * artist-spread diversity re-ranking so the same artist never dominates consecutively.
 */
export function rankRecommendations(
  candidates: Array<Track & { genreTag?: string }>,
  ctx: RecommendationContext,
  limit = 18
): ScoredTrack[] {
  const seenKeys = new Set<string>();
  const scored: ScoredTrack[] = [];

  for (const track of candidates) {
    if (!track.id || !track.title) continue;
    const dedupeKey = `${track.title.toLowerCase().trim()}::${normalizeArtistKey(track.artist)}`;
    if (seenKeys.has(track.id) || seenKeys.has(dedupeKey)) continue;
    seenKeys.add(track.id);
    seenKeys.add(dedupeKey);
    scored.push(scoreTrackRecommendation(track, ctx));
  }

  // Sort descending by score
  scored.sort((a, b) => b.matchScore - a.matchScore);

  // Diversity pass: prevent >1 consecutive track from the same primary artist when alternatives exist
  const diversified: ScoredTrack[] = [];
  const pool = [...scored];
  let lastArtist = "";

  while (pool.length > 0 && diversified.length < limit) {
    const pickIdx = pool.findIndex(
      (item) => normalizeArtistKey(item.track.artist) !== lastArtist
    );
    const chosenIdx = pickIdx === -1 ? 0 : pickIdx;
    const [chosen] = pool.splice(chosenIdx, 1);
    diversified.push(chosen);
    lastArtist = normalizeArtistKey(chosen.track.artist);
  }

  return diversified;
}
