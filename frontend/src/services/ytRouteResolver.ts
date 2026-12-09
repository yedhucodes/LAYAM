import { Track } from "../types/music";
import { getApiBase } from "./tauriBridge";

export type ResolverLifecycleState =
  | "unresolved"
  | "resolving"
  | "resolved"
  | "buffering"
  | "ready"
  | "playing"
  | "error";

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

interface CachedRouteEntry {
  route: ResolvedYtRoute;
  expiresAtMs: number;
}

const ROUTE_TTL_MS = 20 * 60 * 1000;
const routeCache = new Map<string, CachedRouteEntry>();
const inFlightRoutes = new Map<string, Promise<ResolvedYtRoute | null>>();
let activePrefetchController: AbortController | null = null;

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

export function cancelPendingPrefetch(): void {
  if (activePrefetchController) {
    activePrefetchController.abort();
    activePrefetchController = null;
  }
}

/**
 * Resolves the next track's route and triggers a bounded 64 KB background prebuffer
 * so track transitions start immediately without downloading whole playlists.
 */
export function prefetchTrackRoute(track: Track | undefined): void {
  if (!track || track.mediaKind === "video" || track.sourceUri.startsWith("blob:")) {
    return;
  }
  cancelPendingPrefetch();
  const ctrl = new AbortController();
  activePrefetchController = ctrl;

  void resolveSpotifyTrackToYoutube(track, ctrl.signal).then((resolved) => {
    if (!resolved?.streamUrl || ctrl.signal.aborted) return;
    // Bounded 64 KB prebuffer warm-up at low priority
    fetch(resolved.streamUrl, {
      headers: { Range: "bytes=0-65535" },
      signal: ctrl.signal,
    }).catch(() => {});
  });
}

export async function resolveSpotifyTrackToYoutube(
  track: Track,
  signal?: AbortSignal
): Promise<ResolvedYtRoute | null> {
  const cached = routeCache.get(track.id);
  if (cached && cached.expiresAtMs > Date.now()) {
    return cached.route;
  }
  if (cached) {
    routeCache.delete(track.id);
  }

  const existing = inFlightRoutes.get(track.id);
  if (existing) {
    return existing;
  }

  const task = (async (): Promise<ResolvedYtRoute | null> => {
    const apiBase = await getApiBase();

    // Direct YouTube track URI
    if (track.sourceUri.startsWith("yt://")) {
      const vid = track.sourceUri.slice(5);
      if (vid) {
        const direct: ResolvedYtRoute = {
          videoId: vid,
          streamUrl: `${apiBase}/api/yt/stream?id=${encodeURIComponent(vid)}`,
          title: track.title,
          score: 150,
        };
        routeCache.set(track.id, { route: direct, expiresAtMs: Date.now() + ROUTE_TTL_MS });
        return direct;
      }
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10_000);
    if (signal) {
      signal.addEventListener("abort", () => controller.abort(), { once: true });
    }

    try {
      const params = new URLSearchParams({
        artist: track.artist,
        title: track.title,
        duration: String(track.durationSec),
      });
      const resp = await fetch(`${apiBase}/api/yt/resolve?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as ResolvedYtRoute;
      if (data?.streamUrl) {
        const fullRoute: ResolvedYtRoute = {
          ...data,
          streamUrl: data.streamUrl.startsWith("http")
            ? data.streamUrl
            : `${apiBase}${data.streamUrl}`,
        };
        routeCache.set(track.id, {
          route: fullRoute,
          expiresAtMs: Date.now() + ROUTE_TTL_MS,
        });
        return fullRoute;
      }
    } catch {
      return null;
    } finally {
      window.clearTimeout(timeout);
      inFlightRoutes.delete(track.id);
    }
    return null;
  })();

  inFlightRoutes.set(track.id, task);
  return task;
}
