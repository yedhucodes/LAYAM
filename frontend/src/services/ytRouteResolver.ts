import { Track } from "../types/music";
import { recordDiagnostic } from "./diagnosticLog";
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
const MAX_ROUTE_CACHE_ENTRIES = 100;
const routeCache = new Map<string, CachedRouteEntry>();
const inFlightRoutes = new Map<string, Promise<ResolvedYtRoute | null>>();
let activePrefetchController: AbortController | null = null;

export interface ResolvedVideoRoute {
  videoId: string;
  durationSec?: number;
}

const videoRouteCache = new Map<
  string,
  { route: ResolvedVideoRoute; expiresAtMs: number }
>();
const inFlightVideoRoutes = new Map<string, Promise<ResolvedVideoRoute | null>>();

export function getCachedVideoRoute(trackId: string): ResolvedVideoRoute | null {
  const cached = videoRouteCache.get(trackId);
  if (!cached) return null;
  if (cached.expiresAtMs <= Date.now()) {
    videoRouteCache.delete(trackId);
    return null;
  }
  return cached.route;
}

function setCachedVideoRoute(trackId: string, route: ResolvedVideoRoute): void {
  if (videoRouteCache.has(trackId)) {
    videoRouteCache.delete(trackId);
  }
  videoRouteCache.set(trackId, {
    route,
    expiresAtMs: Date.now() + ROUTE_TTL_MS,
  });
  while (videoRouteCache.size > MAX_ROUTE_CACHE_ENTRIES) {
    const oldestKey = videoRouteCache.keys().next().value;
    if (oldestKey === undefined) break;
    videoRouteCache.delete(oldestKey);
  }
}

function getCachedRoute(trackId: string): ResolvedYtRoute | null {
  const cached = routeCache.get(trackId);
  if (!cached) return null;
  if (cached.expiresAtMs <= Date.now()) {
    routeCache.delete(trackId);
    return null;
  }
  // Refresh LRU order on hit
  routeCache.delete(trackId);
  routeCache.set(trackId, cached);
  return cached.route;
}

function setCachedRoute(trackId: string, route: ResolvedYtRoute): void {
  if (routeCache.has(trackId)) {
    routeCache.delete(trackId);
  }
  routeCache.set(trackId, {
    route,
    expiresAtMs: Date.now() + ROUTE_TTL_MS,
  });
  while (routeCache.size > MAX_ROUTE_CACHE_ENTRIES) {
    const oldestKey = routeCache.keys().next().value;
    if (oldestKey === undefined) break;
    routeCache.delete(oldestKey);
  }
}

function raceWithAbortSignal<T>(
  promise: Promise<T | null>,
  signal?: AbortSignal
): Promise<T | null> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.resolve(null);
  return new Promise<T | null>((resolve) => {
    const onAbort = () => {
      resolve(null);
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (result) => {
        signal.removeEventListener("abort", onAbort);
        resolve(result);
      },
      () => {
        signal.removeEventListener("abort", onAbort);
        resolve(null);
      }
    );
  });
}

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

export async function resolveTrackVideoRoute(
  track: Track,
  qualityHeight = 720,
  signal?: AbortSignal
): Promise<ResolvedVideoRoute | null> {
  if (signal?.aborted) return null;
  const cached = getCachedVideoRoute(track.id);
  if (cached) return cached;

  const existing = inFlightVideoRoutes.get(track.id);
  if (existing) return raceWithAbortSignal(existing, signal);

  const task = (async (): Promise<ResolvedVideoRoute | null> => {
    const controller = new AbortController();
    const timeout = globalThis.setTimeout(() => controller.abort(), 10_000);
    try {
      const apiBase = await getApiBase();
      const params = new URLSearchParams({
        artist: track.artist,
        title: track.title,
        duration: String(track.durationSec),
        quality: String(qualityHeight),
      });
      const resp = await fetch(`${apiBase}/api/yt/resolve-video?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!resp.ok) {
        recordDiagnostic("video route", "Route endpoint rejected request", { httpStatus: resp.status, source: track.source });
        return null;
      }
      const data = (await resp.json()) as { videoId?: string; durationSec?: number };
      if (!data?.videoId) return null;
      const route: ResolvedVideoRoute = {
        videoId: data.videoId,
        durationSec: data.durationSec,
      };
      setCachedVideoRoute(track.id, route);
      return route;
    } catch (error) {
      if (!controller.signal.aborted) recordDiagnostic("video route", error instanceof Error ? error.message : "Route request failed", {
        source: track.source,
      });
      return null;
    } finally {
      globalThis.clearTimeout(timeout);
      inFlightVideoRoutes.delete(track.id);
    }
  })();

  inFlightVideoRoutes.set(track.id, task);
  return raceWithAbortSignal(task, signal);
}

/**
 * Returns up to `limit` unique upcoming tracks after `currentTrack` in the queue.
 */
export function getUpcomingQueueTracks(
  queue: Track[],
  currentTrack: Track | undefined,
  limit = 3
): Track[] {
  if (!queue.length || limit <= 0) return [];
  const curIdx = currentTrack ? queue.findIndex((t) => t.id === currentTrack.id) : -1;
  const start = curIdx >= 0 ? curIdx + 1 : 0;
  const seen = new Set<string>(currentTrack ? [currentTrack.id] : []);
  const upcoming: Track[] = [];
  for (let offset = 0; offset < queue.length && upcoming.length < limit; offset++) {
    const candidate = queue[(start + offset) % queue.length];
    if (!candidate || seen.has(candidate.id) || candidate.sourceUri.startsWith("blob:")) {
      continue;
    }
    seen.add(candidate.id);
    upcoming.push(candidate);
  }
  return upcoming;
}

/** Warm only the next audio track so prefetch cannot starve current playback. */
export function prefetchQueueMedia(tracks: Track[]): void {
  const valid = tracks
    .filter((t) => Boolean(t) && t.source !== "local" &&
      !t.sourceUri.startsWith("blob:") && !t.sourceUri.startsWith("layam-file:"))
    .slice(0, 1);
  if (valid.length === 0) return;

  const nav =
    typeof navigator !== "undefined"
      ? (navigator as { connection?: { saveData?: boolean } })
      : undefined;
  if (nav?.connection?.saveData) {
    return;
  }

  cancelPendingPrefetch();
  const ctrl = new AbortController();
  activePrefetchController = ctrl;

  void (async () => {
    for (let i = 0; i < valid.length; i++) {
      if (ctrl.signal.aborted) break;
      const track = valid[i];

      // 1. Warm audio route & initial 64 KB audio buffer
      if (track.mediaKind !== "video") {
        const resolvedAudio = await resolveSpotifyTrackToYoutube(track, ctrl.signal);
        if (ctrl.signal.aborted) break;
        if (resolvedAudio?.streamUrl) {
          await fetch(resolvedAudio.streamUrl, {
            headers: { Range: "bytes=0-65535" },
            signal: ctrl.signal,
          }).catch(() => {});
        }
      }

      if (ctrl.signal.aborted) break;

    }
  })();
}

/**
 * Resolves the next track's route and triggers a bounded 64 KB background prebuffer
 * so track transitions start immediately without downloading whole playlists.
 */
export function prefetchTrackRoute(track: Track | undefined): void {
  if (!track || track.mediaKind === "video" || track.source === "local" ||
      track.sourceUri.startsWith("blob:") || track.sourceUri.startsWith("layam-file:")) {
    return;
  }
  prefetchQueueMedia([track]);
}

export async function resolveSpotifyTrackToYoutube(
  track: Track,
  signal?: AbortSignal,
  excludeVideoId?: string,
): Promise<ResolvedYtRoute | null> {
  if (signal?.aborted) {
    return null;
  }

  const cached = excludeVideoId ? null : getCachedRoute(track.id);
  if (cached) {
    return cached;
  }

  const requestKey = excludeVideoId ? `${track.id}:exclude:${excludeVideoId}` : track.id;
  const existing = inFlightRoutes.get(requestKey);
  if (existing) {
    return raceWithAbortSignal(existing, signal);
  }

  const task = (async (): Promise<ResolvedYtRoute | null> => {
    const apiBase = await getApiBase();

    // Direct YouTube track URI
    if (track.sourceUri.startsWith("yt://")) {
      const vid = track.sourceUri.slice(5);
      if (vid && vid !== excludeVideoId) {
        const direct: ResolvedYtRoute = {
          videoId: vid,
          streamUrl: `${apiBase}/api/yt/stream?id=${encodeURIComponent(vid)}`,
          title: track.title,
          score: 150,
        };
        setCachedRoute(track.id, direct);
        return direct;
      }
    }

    const controller = new AbortController();
    const timeout = globalThis.setTimeout(() => controller.abort(), 10_000);

    try {
      const params = new URLSearchParams({
        artist: track.artist,
        title: track.title,
        duration: String(track.durationSec),
      });
      if (excludeVideoId) params.set("exclude", excludeVideoId);
      const resp = await fetch(`${apiBase}/api/yt/resolve?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!resp.ok) {
        recordDiagnostic("audio route", "Route endpoint rejected request", { httpStatus: resp.status, source: track.source });
        return null;
      }
      const data = (await resp.json()) as ResolvedYtRoute;
      if (data?.streamUrl) {
        const fullRoute: ResolvedYtRoute = {
          ...data,
          streamUrl: data.streamUrl.startsWith("http")
            ? data.streamUrl
            : `${apiBase}${data.streamUrl}`,
        };
        setCachedRoute(track.id, fullRoute);
        return fullRoute;
      }
    } catch (error) {
      if (!signal?.aborted) recordDiagnostic("audio route", error instanceof Error ? error.message : "Route request failed", {
        timedOut: controller.signal.aborted,
        source: track.source,
      });
      return null;
    } finally {
      globalThis.clearTimeout(timeout);
      inFlightRoutes.delete(requestKey);
    }
    return null;
  })();

  inFlightRoutes.set(requestKey, task);
  return raceWithAbortSignal(task, signal);
}
