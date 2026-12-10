import { listen } from "@tauri-apps/api/event";
import { usePlayerStore } from "../store/playerStore";
import {
  isTauriRuntime, nativePlayTrack, nativeSeek, nativeSetVolume,
  nativeStopTrack, nativeTogglePause,
} from "./tauriBridge";

interface NativeEvent { generationId: number; positionSec?: number; bins?: number[]; error?: string }

/** Serializes native starts/stops and ignores events from retired playback sessions. */
export async function startNativePlayback(onError: (message: string) => void): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  let disposed = false;
  let generation = -1;
  let selected = "";
  let transition: Promise<void> = Promise.resolve();
  const fail = (error: unknown) => {
    if (disposed) return;
    usePlayerStore.setState({ isPlaying: false });
    onError(error instanceof Error ? error.message : String(error));
  };
  const unlisten: Array<() => void> = [];
  try {
    for (const name of ["tick", "fft", "ended", "error"]) {
      unlisten.push(await listen<NativeEvent>(`audio:${name}`, ({ payload }) => {
        if (disposed || !selected || payload.generationId !== generation) return;
        const state = usePlayerStore.getState();
        if (name === "tick" && payload.positionSec !== undefined) state.setPositionFromAudio(payload.positionSec);
        if (name === "fft" && payload.bins) state.setFftBins(payload.bins);
        if (name === "error") fail(payload.error || "Native audio failed.");
        if (name === "ended") {
          selected = "";
          if (state.sleepTimerMode === "end_of_track") {
            state.clearSleepTimer();
            usePlayerStore.setState({ isPlaying: false });
          } else {
            state.nextTrack({ autoAdvance: true });
          }
        }
      }));
    }
  } catch (error) {
    unlisten.forEach((fn) => fn());
    throw error;
  }
  const sync = () => {
    const s = usePlayerStore.getState();
    const native = s.currentTrack.source === "local" && s.currentTrack.sourceUri &&
      !s.currentTrack.sourceUri.startsWith("blob:") &&
      !s.currentTrack.sourceUri.startsWith("layam-file:") && s.mediaMode === "audio";
    const key = native ? `${s.currentTrack.id}|${s.currentTrack.sourceUri}|${s.activeDeviceId}|${s.wasapiExclusive}` : "";
    if (selected === key) return;
    selected = key;
    generation = -1;
    transition = transition.then(async () => {
      await nativeStopTrack();
      if (disposed || selected !== key || !key) return;
      generation = await nativePlayTrack(s.currentTrack, s.wasapiExclusive, s.activeDeviceId);
      if (disposed || selected !== key) return;
      const current = usePlayerStore.getState();
      await nativeSetVolume(current.muted ? 0 : current.volume);
      await nativeTogglePause(!current.isPlaying);
      if (current.positionSec > 0) await nativeSeek(current.positionSec);
    }).catch(fail);
  };
  const unsubscribe = usePlayerStore.subscribe((s, previous) => {
    if (s.currentTrack !== previous.currentTrack || s.activeDeviceId !== previous.activeDeviceId ||
      s.wasapiExclusive !== previous.wasapiExclusive || s.mediaMode !== previous.mediaMode) sync();
    if (!selected || generation < 0) return;
    const guarded = (task: Promise<void>) => void task.catch(fail);
    if (s.isPlaying !== previous.isPlaying) guarded(nativeTogglePause(!s.isPlaying));
    if (s.volume !== previous.volume || s.muted !== previous.muted) guarded(nativeSetVolume(s.muted ? 0 : s.volume));
    if (s.lastSeekAt !== previous.lastSeekAt) guarded(nativeSeek(s.positionSec));
  });
  sync();
  return () => {
    disposed = true;
    unsubscribe();
    unlisten.forEach((fn) => fn());
    void transition.then(() => nativeStopTrack()).catch(() => {});
  };
}
