export interface PlaybackMetric {
  at: string;
  source: string;
  playEventMs: number;
  routeMs: number | null;
  mediaLoadMs: number | null;
  rebufferMs: number | null;
}

const KEY = "layam-playback-metrics-v1";
const MAX_METRICS = 80;
const UPDATE_EVENT = "layam:playback-metrics-updated";
let metrics: PlaybackMetric[] | null = null;

function readMetrics(): PlaybackMetric[] {
  if (metrics) return metrics;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "[]") as unknown;
    metrics = Array.isArray(saved) ? saved.slice(-MAX_METRICS) as PlaybackMetric[] : [];
  } catch {
    metrics = [];
  }
  return metrics;
}

export function getPlaybackMetrics(): PlaybackMetric[] {
  return [...readMetrics()];
}

export function clearPlaybackMetrics(): void {
  metrics = [];
  try { localStorage.removeItem(KEY); } catch { /* Keep the in-memory reset. */ }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(UPDATE_EVENT));
}

export function subscribePlaybackMetrics(listener: () => void): () => void {
  window.addEventListener(UPDATE_EVENT, listener);
  return () => window.removeEventListener(UPDATE_EVENT, listener);
}

export class PlaybackTimingProbe {
  private active: {
    trackId: string;
    source: string;
    start: number;
    routeAt: number | null;
    loadAt: number | null;
    waitingAt: number | null;
  } | null = null;

  begin(trackId: string, source: string, now = performance.now()): void {
    if (this.active?.trackId === trackId) return;
    this.active = { trackId, source, start: now, routeAt: null, loadAt: null, waitingAt: null };
  }

  routeReady(trackId: string, now = performance.now()): void {
    if (this.active?.trackId === trackId && this.active.routeAt === null) this.active.routeAt = now;
  }

  mediaLoad(trackId: string, now = performance.now()): void {
    if (this.active?.trackId === trackId && this.active.loadAt === null) this.active.loadAt = now;
  }

  waiting(trackId: string, now = performance.now()): void {
    if (this.active?.trackId === trackId) this.active.waitingAt = now;
  }

  playing(trackId: string, now = performance.now()): PlaybackMetric | null {
    const active = this.active;
    if (!active || active.trackId !== trackId) return null;
    const metric: PlaybackMetric = {
      at: new Date().toISOString(),
      source: active.source,
      playEventMs: Math.max(0, Math.round(now - active.start)),
      routeMs: active.routeAt === null ? null : Math.max(0, Math.round(active.routeAt - active.start)),
      mediaLoadMs: active.loadAt === null ? null : Math.max(0, Math.round(active.loadAt - active.start)),
      rebufferMs: active.waitingAt === null ? null : Math.max(0, Math.round(now - active.waitingAt)),
    };
    active.waitingAt = null;
    if (metric.rebufferMs !== null || active.loadAt !== null) {
      const list = readMetrics();
      list.push(metric);
      if (list.length > MAX_METRICS) list.splice(0, list.length - MAX_METRICS);
      try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* Keep metrics in memory. */ }
      if (typeof window !== "undefined") window.dispatchEvent(new Event(UPDATE_EVENT));
      active.loadAt = null;
    }
    return metric;
  }
}
