import { invoke } from "@tauri-apps/api/core";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import { AudioDevice, Track } from "../types/music";

export interface AudioDiagnostics {
  generationId: number;
  openMs: number;
  decoderMs: number;
  deviceMs: number;
  firstFrameMs: number;
  ringReadyMs: number;
  firstNonSilentCbMs: number;
  underruns: number;
  overruns: number;
  inputRateHz: number;
  outputRateHz: number;
  outputChannels: number;
  actualMode: string;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

let cachedApiBase: string | null = null;
export async function getApiBase(): Promise<string> {
  if (!isTauriRuntime()) {
    const url = String(import.meta.env.VITE_MEDIA_API_URL || "").trim().replace(/\/+$/, "");
    if (!url && !import.meta.env.DEV) {
      throw new Error("Online playback is unavailable: the media service is not configured.");
    }
    if (url && !url.startsWith("https://") && !import.meta.env.DEV) {
      throw new Error("The media service must use HTTPS.");
    }
    return url;
  }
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

export async function nativePlayTrack(
  track: Track,
  wasapiExclusive: boolean,
  deviceId?: string
): Promise<number> {
  if (!isTauriRuntime()) return 0;
  return invoke<number>("play_track", {
    source: track.source,
    uri: track.sourceUri,
    wasapiExclusive,
    deviceId: deviceId ?? null,
  });
}

export async function nativeStopTrack(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("stop_track");
}

export async function nativeListAudioDevices(): Promise<AudioDevice[]> {
  if (!isTauriRuntime()) return [];
  return invoke<AudioDevice[]>("list_audio_devices");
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
  await invoke("seek_track", { positionSec });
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

export async function subscribeAudioEnded(cb: () => void): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  const unlisten: UnlistenFn = await listen("audio:ended", () => cb());
  return () => {
    unlisten();
  };
}

export async function subscribeAudioDiagnostics(
  cb: (diagnostics: AudioDiagnostics) => void
): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  const unlisten: UnlistenFn = await listen<AudioDiagnostics>("audio:diagnostics", (e) =>
    cb(e.payload)
  );
  return () => {
    unlisten();
  };
}
