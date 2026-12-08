import { invoke } from "@tauri-apps/api/core";
import { Track } from "../types/music";
import { isTauriRuntime } from "./tauriBridge";

export interface YtCandidate {
  id: string;
  title: string;
  channel: string;
  durationSec: number;
  streamUrl: string;
}

export interface ResolvedYtRoute {
  videoId: string;
  streamUrl: string;
  title: string;
  score: number;
}

const routeCache = new Map<string, ResolvedYtRoute>();

/**
 * Scores a YouTube candidate against a Spotify track by duration proximity and
 * official-audio signals, penalizing covers/live/slowed/remixes unless requested.
 */
export function scoreYoutubeCandidate(
  track: Pick<Track, "title" | "artist" | "durationSec">,
  candidate: YtCandidate
): number {
  let score = 100;
  const diff = Math.abs(candidate.durationSec - track.durationSec);
  score -= Math.min(60, diff * 3);

  const candTitle = candidate.title.toLowerCase();
  const trackTitle = track.title.toLowerCase();
  const chan = candidate.channel.toLowerCase();

  if (candTitle.includes("official audio") || chan.endsWith("- topic")) {
    score += 25;
  }
  if (candTitle.includes(trackTitle)) {
    score += 15;
  }

  for (const penalty of ["live", "cover", "remix", "slowed", "reverb", "10 hour"]) {
    if (candTitle.includes(penalty) && !trackTitle.includes(penalty)) {
      score -= 35;
    }
  }

  return score;
}

export function prefetchTrackRoute(track: Track | undefined): void {
  if (!track || track.mediaKind === "video" || routeCache.has(track.id)) return;
  void resolveSpotifyTrackToYoutube(track);
}

export async function resolveSpotifyTrackToYoutube(
  track: Track
): Promise<ResolvedYtRoute | null> {
  const cached = routeCache.get(track.id);
  if (cached) return cached;

  // If the track already carries a direct YouTube video ID (from live search), use it immediately
  if (track.sourceUri.startsWith("yt://")) {
    const vid = track.sourceUri.slice(5);
    if (vid) {
      const direct: ResolvedYtRoute = {
        videoId: vid,
        streamUrl: `/api/yt/stream?id=${encodeURIComponent(vid)}`,
        title: track.title,
        score: 150,
      };
      routeCache.set(track.id, direct);
      return direct;
    }
  }

  if (isTauriRuntime()) {
    try {
      const res = await invoke<ResolvedYtRoute>("resolve_spotify_to_yt", {
        artist: track.artist,
        title: track.title,
        durationSec: track.durationSec,
      });
      routeCache.set(track.id, res);
      return res;
    } catch {
      return null;
    }
  }

  // Browser preview: query Vite / Laravel-for-Rust /api/yt/resolve
  try {
    const params = new URLSearchParams({
      artist: track.artist,
      title: track.title,
      duration: String(track.durationSec),
    });
    const resp = await fetch(`/api/yt/resolve?${params.toString()}`);
    if (!resp.ok) return null;
    const data = (await resp.json()) as ResolvedYtRoute;
    if (data?.streamUrl) {
      routeCache.set(track.id, data);
      return data;
    }
  } catch {
    return null;
  }

  return null;
}
