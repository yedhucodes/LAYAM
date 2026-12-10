import { afterEach, describe, expect, it, vi } from "vitest";
import { createPlayerStorage } from "./playerStorage";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("player storage", () => {
  it("coalesces library writes and ignores volatile playback updates", () => {
    vi.useFakeTimers();
    const data = new Map<string, string>();
    const setItem = vi.fn((key: string, value: string) => data.set(key, value));
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => data.get(key) ?? null,
      setItem,
      removeItem: (key: string) => data.delete(key),
    });

    const storage = createPlayerStorage<{ tracks: string[]; volume: number }>();
    const tracks = ["song-a"];
    storage.setItem("player", { state: { tracks, volume: 0.8 }, version: 1 });
    storage.setItem("player", { state: { tracks, volume: 0.8 }, version: 1 });
    expect(setItem).not.toHaveBeenCalled();
    vi.advanceTimersByTime(300);
    expect(setItem).toHaveBeenCalledTimes(1);

    storage.setItem("player", { state: { tracks, volume: 0.5 }, version: 1 });
    storage.setItem("player", { state: { tracks, volume: 0.3 }, version: 1 });
    vi.advanceTimersByTime(300);
    expect(setItem).toHaveBeenCalledTimes(2);
    expect(storage.getItem("player")).toEqual({ state: { tracks, volume: 0.3 }, version: 1 });
  });
});
