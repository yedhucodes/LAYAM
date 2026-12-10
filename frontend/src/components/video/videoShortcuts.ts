export interface ShortcutContext {
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  isPlaying: boolean;
  playbackRate: number;
}

export type ShortcutAction =
  | { type: "toggle_play"; hud: string }
  | { type: "seek_to"; time: number; hud: string }
  | { type: "set_volume"; volume: number; hud: string }
  | { type: "toggle_mute"; hud: string }
  | { type: "toggle_fullscreen"; hud: string }
  | { type: "toggle_theater"; hud: string }
  | { type: "toggle_pip"; hud: string }
  | { type: "toggle_ambilight"; hud: string }
  | { type: "set_speed"; rate: number; hud: string }
  | { type: "toggle_help"; hud: string }
  | { type: "next_track"; hud: string }
  | { type: "prev_track"; hud: string }
  | { type: "escape"; hud: string };

export const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export function resolveYouTubeShortcut(
  key: string,
  shiftKey: boolean,
  ctx: ShortcutContext
): ShortcutAction | null {
  const lower = key.toLowerCase();
  const clampTime = (t: number) => Math.max(0, Math.min(ctx.duration || 0, t));

  if (key === " " || lower === "k") {
    return {
      type: "toggle_play",
      hud: ctx.isPlaying ? "Paused" : "Playing",
    };
  }
  if (lower === "j") {
    return { type: "seek_to", time: clampTime(ctx.currentTime - 10), hud: "-10s" };
  }
  if (lower === "l") {
    return { type: "seek_to", time: clampTime(ctx.currentTime + 10), hud: "+10s" };
  }
  if (key === "Escape") {
    return { type: "escape", hud: "Close" };
  }
  if (shiftKey && key === "ArrowLeft") {
    return { type: "prev_track", hud: "Previous Track" };
  }
  if (shiftKey && key === "ArrowRight") {
    return { type: "next_track", hud: "Next Track" };
  }
  if (lower === "p") {
    return { type: "prev_track", hud: "Previous Track" };
  }
  if (lower === "n") {
    return { type: "next_track", hud: "Next Track" };
  }
  if (key === "ArrowLeft") {
    return { type: "seek_to", time: clampTime(ctx.currentTime - 5), hud: "-5s" };
  }
  if (key === "ArrowRight") {
    return { type: "seek_to", time: clampTime(ctx.currentTime + 5), hud: "+5s" };
  }
  if (key === "ArrowUp") {
    const nextVol = Math.min(1, Math.round((ctx.volume + 0.05) * 100) / 100);
    return {
      type: "set_volume",
      volume: nextVol,
      hud: `Volume ${Math.round(nextVol * 100)}%`,
    };
  }
  if (key === "ArrowDown") {
    const nextVol = Math.max(0, Math.round((ctx.volume - 0.05) * 100) / 100);
    return {
      type: "set_volume",
      volume: nextVol,
      hud: `Volume ${Math.round(nextVol * 100)}%`,
    };
  }
  if (lower === "m") {
    return { type: "toggle_mute", hud: ctx.muted ? "Unmuted" : "Muted" };
  }
  if (lower === "f") {
    return { type: "toggle_fullscreen", hud: "Fullscreen" };
  }
  if (lower === "t") {
    return { type: "toggle_theater", hud: "Theater Mode" };
  }
  if (lower === "i") {
    return { type: "toggle_pip", hud: "Mini-PiP" };
  }
  if (lower === "a") {
    return { type: "toggle_ambilight", hud: "Ambilight" };
  }
  if (key === "Home") {
    return { type: "seek_to", time: 0, hud: "0%" };
  }
  if (key === "End") {
    return { type: "seek_to", time: ctx.duration, hud: "End" };
  }
  if (/^[0-9]$/.test(key)) {
    const pct = Number(key) * 10;
    return {
      type: "seek_to",
      time: clampTime((ctx.duration * pct) / 100),
      hud: `${pct}%`,
    };
  }
  if (key === "<" || (shiftKey && key === ",")) {
    const idx = PLAYBACK_SPEEDS.indexOf(ctx.playbackRate);
    const nextIdx = Math.max(0, (idx === -1 ? 2 : idx) - 1);
    const rate = PLAYBACK_SPEEDS[nextIdx];
    return { type: "set_speed", rate, hud: `${rate}x` };
  }
  if (key === ">" || (shiftKey && key === ".")) {
    const idx = PLAYBACK_SPEEDS.indexOf(ctx.playbackRate);
    const nextIdx = Math.min(PLAYBACK_SPEEDS.length - 1, (idx === -1 ? 2 : idx) + 1);
    const rate = PLAYBACK_SPEEDS[nextIdx];
    return { type: "set_speed", rate, hud: `${rate}x` };
  }
  if (key === "," && !ctx.isPlaying) {
    return {
      type: "seek_to",
      time: clampTime(ctx.currentTime - 1 / 30),
      hud: "-1 Frame",
    };
  }
  if (key === "." && !ctx.isPlaying) {
    return {
      type: "seek_to",
      time: clampTime(ctx.currentTime + 1 / 30),
      hud: "+1 Frame",
    };
  }

  return null;
}
