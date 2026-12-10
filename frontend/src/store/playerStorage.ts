import type { PersistStorage, StorageValue } from "zustand/middleware";

/** Avoid serializing the entire library for playback and visualizer updates. */
export function createPlayerStorage<T extends object>(): PersistStorage<T> {
  let lastState: T | undefined;
  let lastVersion: number | undefined;
  let pending: StorageValue<T> | undefined;
  let pendingName = "";
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    if (!pending || typeof localStorage === "undefined") return;
    const value = pending;
    const name = pendingName;
    pending = undefined;
    timer = undefined;
    try {
      localStorage.setItem(name, JSON.stringify(value));
    } catch {
      // Let the next state change retry when storage becomes available.
      lastState = undefined;
      lastVersion = undefined;
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (timer) clearTimeout(timer);
        flush();
      }
    });
  }

  return {
    getItem(name) {
      if (typeof localStorage === "undefined") return null;
      const raw = localStorage.getItem(name);
      if (!raw) return null;
      try {
        const value = JSON.parse(raw) as StorageValue<T>;
        lastState = value.state;
        lastVersion = value.version;
        return value;
      } catch {
        return null;
      }
    },
    setItem(name, value) {
      const next = value.state as Record<string, unknown>;
      const previous = lastState as Record<string, unknown> | undefined;
      if (previous && lastVersion === value.version && Object.keys(next).length === Object.keys(previous).length &&
        Object.keys(next).every((key) => Object.is(next[key], previous[key]))) return;
      lastState = value.state;
      lastVersion = value.version;
      pending = value;
      pendingName = name;
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, 300);
    },
    removeItem(name) {
      if (timer) clearTimeout(timer);
      timer = undefined;
      pending = undefined;
      lastState = undefined;
      lastVersion = undefined;
      if (typeof localStorage !== "undefined") localStorage.removeItem(name);
    },
  };
}
