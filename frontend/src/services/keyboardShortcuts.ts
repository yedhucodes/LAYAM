import { ActiveView } from "../types/music";

export interface ShortcutEventLike {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

export interface ShortcutTargetInfo {
  tagName: string;
  isContentEditable: boolean;
  hasOpenDialog: boolean;
  hasShortcutsModal: boolean;
  activeView: ActiveView;
}

export type GlobalShortcutAction =
  | { type: "focus_search" }
  | { type: "toggle_shortcuts_modal" }
  | { type: "escape" }
  | { type: "toggle_play" }
  | { type: "seek_delta"; deltaSec: number }
  | { type: "seek_percent"; percent: number }
  | { type: "volume_delta"; delta: number }
  | { type: "toggle_mute" }
  | { type: "next_track" }
  | { type: "prev_track" }
  | { type: "toggle_shuffle" }
  | { type: "cycle_repeat" }
  | { type: "toggle_like" }
  | { type: "toggle_fullscreen" };

export interface ShortcutGroup {
  title: string;
  items: Array<{ keys: string[]; label: string }>;
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: "General",
    items: [
      { keys: ["/"], label: "Focus search bar" },
      { keys: ["?"], label: "Toggle keyboard shortcuts" },
      { keys: ["Escape"], label: "Close modal, drawer, or blur search" },
    ],
  },
  {
    title: "Playback",
    items: [
      { keys: ["Space", "K"], label: "Play / Pause" },
      { keys: ["←", "→"], label: "Seek -5s / +5s" },
      { keys: ["J", "L"], label: "Seek -10s / +10s" },
      { keys: ["0–9"], label: "Jump to 0%–90% of track" },
      { keys: ["↑", "↓"], label: "Volume +5% / -5%" },
      { keys: ["M"], label: "Mute / Unmute" },
    ],
  },
  {
    title: "Navigation",
    items: [
      { keys: ["Shift+→", "N"], label: "Next track" },
      { keys: ["Shift+←", "P"], label: "Previous track" },
      { keys: ["S"], label: "Toggle shuffle" },
      { keys: ["R"], label: "Cycle repeat mode" },
      { keys: ["H"], label: "Like / Unlike current track" },
      { keys: ["F"], label: "Toggle fullscreen" },
    ],
  },
  {
    title: "Video Player",
    items: [
      { keys: ["T"], label: "Toggle theater mode" },
      { keys: ["I"], label: "Open Mini-PiP player" },
      { keys: ["A"], label: "Toggle Ambilight glow" },
      { keys: ["<", ">"], label: "Decrease / Increase speed" },
      { keys: [",", "."], label: "Step -1 / +1 frame (paused)" },
      { keys: ["Home", "End"], label: "Jump to start / end" },
    ],
  },
];

export function resolveGlobalShortcut(
  event: ShortcutEventLike,
  target: ShortcutTargetInfo
): GlobalShortcutAction | null {
  if (event.key === "Escape") {
    return { type: "escape" };
  }

  if (event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }

  const tag = target.tagName.toUpperCase();
  if (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  ) {
    return null;
  }

  if (target.hasOpenDialog) {
    return null;
  }

  if (event.key === "?") {
    return { type: "toggle_shortcuts_modal" };
  }

  if (target.hasShortcutsModal) {
    return null;
  }

  if (event.key === "/") {
    return { type: "focus_search" };
  }

  if (target.activeView === "videos") {
    return null;
  }

  const lower = event.key.toLowerCase();

  if (event.key === " " || lower === "k") {
    return { type: "toggle_play" };
  }
  if (event.shiftKey && event.key === "ArrowLeft") {
    return { type: "prev_track" };
  }
  if (event.shiftKey && event.key === "ArrowRight") {
    return { type: "next_track" };
  }
  if (lower === "p") {
    return { type: "prev_track" };
  }
  if (lower === "n") {
    return { type: "next_track" };
  }
  if (event.key === "ArrowLeft") {
    return { type: "seek_delta", deltaSec: -5 };
  }
  if (event.key === "ArrowRight") {
    return { type: "seek_delta", deltaSec: 5 };
  }
  if (lower === "j") {
    return { type: "seek_delta", deltaSec: -10 };
  }
  if (lower === "l") {
    return { type: "seek_delta", deltaSec: 10 };
  }
  if (event.key === "ArrowUp") {
    return { type: "volume_delta", delta: 0.05 };
  }
  if (event.key === "ArrowDown") {
    return { type: "volume_delta", delta: -0.05 };
  }
  if (lower === "m") {
    return { type: "toggle_mute" };
  }
  if (/^[0-9]$/.test(event.key)) {
    return { type: "seek_percent", percent: Number(event.key) * 10 };
  }
  if (lower === "s") {
    return { type: "toggle_shuffle" };
  }
  if (lower === "r") {
    return { type: "cycle_repeat" };
  }
  if (lower === "h") {
    return { type: "toggle_like" };
  }
  if (lower === "f") {
    return { type: "toggle_fullscreen" };
  }

  return null;
}
