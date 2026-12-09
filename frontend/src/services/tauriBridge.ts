import { invoke } from "@tauri-apps/api/core";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import { Track } from "../types/music";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

let cachedApiBase: string | null = null;
export async function getApiBase(): Promise<string> {
  if (!isTauriRuntime()) return "";
  if (cachedApiBase !== null) return cachedApiBase;
  try {
    cachedApiBase = await invoke<string>("get_local_stream_base");
    return cachedApiBase;
  } catch {
    return "";
  }
}

export async function nativeMinimizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().minimize();
}

export async function nativeToggleMaximizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().toggleMaximize();
}

export async function nativeCloseWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().close();
}

export async function nativePickFolder(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({ directory: true, multiple: false });
  return typeof selected === "string" ? selected : null;
}

export async function nativePlayTrack(track: Track, wasapiExclusive: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("play_track", {
    source: track.source,
    uri: track.sourceUri,
    wasapiExclusive,
  });
}

export async function nativeTogglePause(paused: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("set_paused", { paused });
}

export async function nativeSetVolume(volume: number): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("set_volume", { volume });
}

export async function nativeSeek(positionSec: number): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("seek_track", { positionSec }).catch(() => {});
}

export async function nativeSetEq(enabled: boolean, gainsDb: number[]): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("set_eq_bands", { enabled, gainsDb });
}

export async function nativeScanLosslessFolder(folderPath: string): Promise<Track[]> {
  if (!isTauriRuntime()) return [];
  return invoke<Track[]>("scan_lossless_folder", { folderPath });
}

export async function nativeSearchYoutube(query: string): Promise<Track[]> {
  if (!isTauriRuntime()) return [];
  return invoke<Track[]>("search_youtube_adfree", { query });
}

export async function subscribeAudioEvents(
  onTick: (posSec: number) => void,
  onFft: (bins: number[]) => void
): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  const unlistenTick: UnlistenFn = await listen<number>("audio:tick", (e) => onTick(e.payload));
  const unlistenFft: UnlistenFn = await listen<number[]>("audio:fft", (e) => onFft(e.payload));
  return () => {
    unlistenTick();
    unlistenFft();
  };
}
