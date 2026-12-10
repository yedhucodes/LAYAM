export interface DiagnosticEntry {
  time: string;
  area: string;
  message: string;
  details: Record<string, string | number | boolean | null>;
}

import { getPlaybackMetrics } from "./playbackMetrics";

const STORAGE_KEY = "layam-diagnostic-log-v1";
const MAX_ENTRIES = 100;
const UPDATE_EVENT = "layam:diagnostics-updated";
let entries: DiagnosticEntry[] | null = null;

function clean(value: string): string {
  return value
    .replace(/\b(?:https?|file|blob):\/\/[^\s"'<>]+/gi, "[url]")
    .replace(/\bBearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/\b((?:access|refresh|id)[_-]?token|token|api[_-]?key|password|secret|authorization|code)\s*[:=]\s*[^\s,;]+/gi, "$1=[redacted]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[token]")
    .replace(/\bAIza[\w-]{20,}\b/g, "[key]")
    .replace(/\b[A-Z]:\\[^\s"'<>]+/gi, "[path]")
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[email]")
    .slice(0, 400);
}

function load(): DiagnosticEntry[] {
  if (entries) return entries;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    entries = Array.isArray(parsed)
      ? parsed.filter((item): item is DiagnosticEntry =>
          Boolean(item && typeof item === "object" && typeof item.time === "string" &&
            typeof item.area === "string" && typeof item.message === "string" &&
            item.details && typeof item.details === "object"))
          .slice(-MAX_ENTRIES)
      : [];
  } catch {
    entries = [];
  }
  return entries;
}

function publish(): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(load())); } catch { /* Keep the in-memory log. */ }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(UPDATE_EVENT));
}

export function recordDiagnostic(
  area: string,
  message: string,
  details: Record<string, string | number | boolean | null> = {},
): void {
  const safeDetails = Object.fromEntries(
    Object.entries(details).slice(0, 10).map(([key, value]) =>
      [clean(key), typeof value === "string" ? clean(value) : value]),
  );
  load().push({ time: new Date().toISOString(), area: clean(area), message: clean(message), details: safeDetails });
  if (entries!.length > MAX_ENTRIES) entries!.splice(0, entries!.length - MAX_ENTRIES);
  publish();
}

export function getDiagnosticLog(): DiagnosticEntry[] {
  return [...load()].reverse();
}

export function clearDiagnosticLog(): void {
  entries = [];
  publish();
}

export function subscribeDiagnosticLog(listener: () => void): () => void {
  window.addEventListener(UPDATE_EVENT, listener);
  return () => window.removeEventListener(UPDATE_EVENT, listener);
}

export function downloadDiagnosticLog(): void {
  const blob = new Blob([JSON.stringify({ format: 2, entries: getDiagnosticLog(), playbackMetrics: getPlaybackMetrics() }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `layam-diagnostics-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function installGlobalDiagnostics(): () => void {
  const onError = (event: ErrorEvent) =>
    recordDiagnostic("app", event.message || "Unhandled error", { kind: event.error?.name || "Error" });
  const onRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    recordDiagnostic("app", reason instanceof Error ? reason.message : String(reason), { kind: "Unhandled promise" });
  };
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
