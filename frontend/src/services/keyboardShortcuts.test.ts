import { describe, expect, it } from "vitest";
import {
  SHORTCUT_GROUPS,
  ShortcutEventLike,
  ShortcutTargetInfo,
  resolveGlobalShortcut,
} from "./keyboardShortcuts";

const makeEvent = (
  key: string,
  overrides: Partial<ShortcutEventLike> = {}
): ShortcutEventLike => ({
  key,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...overrides,
});

const makeTarget = (
  overrides: Partial<ShortcutTargetInfo> = {}
): ShortcutTargetInfo => ({
  tagName: "DIV",
  isContentEditable: false,
  hasOpenDialog: false,
  hasShortcutsModal: false,
  activeView: "home",
  ...overrides,
});

describe("keyboardShortcuts", () => {
  it("exports non-empty SHORTCUT_GROUPS covering core categories", () => {
    expect(SHORTCUT_GROUPS.length).toBeGreaterThanOrEqual(4);
    const titles = SHORTCUT_GROUPS.map((g) => g.title);
    expect(titles).toContain("General");
    expect(titles).toContain("Playback");
    expect(titles).toContain("Navigation");
    expect(titles).toContain("Video Player");
    for (const group of SHORTCUT_GROUPS) {
      expect(group.items.length).toBeGreaterThan(0);
    }
  });

  it("resolves all global and playback shortcuts in non-video views", () => {
    const target = makeTarget({ activeView: "home" });

    expect(resolveGlobalShortcut(makeEvent(" "), target)).toEqual({
      type: "toggle_play",
    });
    expect(resolveGlobalShortcut(makeEvent("k"), target)).toEqual({
      type: "toggle_play",
    });
    expect(resolveGlobalShortcut(makeEvent("K"), target)).toEqual({
      type: "toggle_play",
    });

    expect(resolveGlobalShortcut(makeEvent("ArrowLeft"), target)).toEqual({
      type: "seek_delta",
      deltaSec: -5,
    });
    expect(resolveGlobalShortcut(makeEvent("ArrowRight"), target)).toEqual({
      type: "seek_delta",
      deltaSec: 5,
    });
    expect(resolveGlobalShortcut(makeEvent("j"), target)).toEqual({
      type: "seek_delta",
      deltaSec: -10,
    });
    expect(resolveGlobalShortcut(makeEvent("L"), target)).toEqual({
      type: "seek_delta",
      deltaSec: 10,
    });

    expect(
      resolveGlobalShortcut(
        makeEvent("ArrowLeft", { shiftKey: true }),
        target
      )
    ).toEqual({ type: "prev_track" });
    expect(
      resolveGlobalShortcut(
        makeEvent("ArrowRight", { shiftKey: true }),
        target
      )
    ).toEqual({ type: "next_track" });
    expect(resolveGlobalShortcut(makeEvent("p"), target)).toEqual({
      type: "prev_track",
    });
    expect(resolveGlobalShortcut(makeEvent("N"), target)).toEqual({
      type: "next_track",
    });

    expect(resolveGlobalShortcut(makeEvent("ArrowUp"), target)).toEqual({
      type: "volume_delta",
      delta: 0.05,
    });
    expect(resolveGlobalShortcut(makeEvent("ArrowDown"), target)).toEqual({
      type: "volume_delta",
      delta: -0.05,
    });
    expect(resolveGlobalShortcut(makeEvent("m"), target)).toEqual({
      type: "toggle_mute",
    });

    for (let digit = 0; digit <= 9; digit++) {
      expect(resolveGlobalShortcut(makeEvent(String(digit)), target)).toEqual({
        type: "seek_percent",
        percent: digit * 10,
      });
    }

    expect(resolveGlobalShortcut(makeEvent("s"), target)).toEqual({
      type: "toggle_shuffle",
    });
    expect(resolveGlobalShortcut(makeEvent("r"), target)).toEqual({
      type: "cycle_repeat",
    });
    expect(resolveGlobalShortcut(makeEvent("h"), target)).toEqual({
      type: "toggle_like",
    });
    expect(resolveGlobalShortcut(makeEvent("/"), target)).toEqual({
      type: "focus_search",
    });
    expect(
      resolveGlobalShortcut(makeEvent("?", { shiftKey: true }), target)
    ).toEqual({
      type: "toggle_shortcuts_modal",
    });
    expect(resolveGlobalShortcut(makeEvent("f"), target)).toEqual({
      type: "toggle_fullscreen",
    });
    expect(resolveGlobalShortcut(makeEvent("Escape"), target)).toEqual({
      type: "escape",
    });
    expect(resolveGlobalShortcut(makeEvent("z"), target)).toBeNull();
  });

  it("enforces focus-safety for INPUT, TEXTAREA, SELECT, and contentEditable while allowing Escape", () => {
    const editableTargets: ShortcutTargetInfo[] = [
      makeTarget({ tagName: "INPUT" }),
      makeTarget({ tagName: "input" }),
      makeTarget({ tagName: "TEXTAREA" }),
      makeTarget({ tagName: "SELECT" }),
      makeTarget({ tagName: "DIV", isContentEditable: true }),
    ];

    for (const target of editableTargets) {
      expect(resolveGlobalShortcut(makeEvent("/"), target)).toBeNull();
      expect(
        resolveGlobalShortcut(makeEvent("?", { shiftKey: true }), target)
      ).toBeNull();
      expect(resolveGlobalShortcut(makeEvent(" "), target)).toBeNull();
      expect(resolveGlobalShortcut(makeEvent("k"), target)).toBeNull();
      expect(resolveGlobalShortcut(makeEvent("ArrowRight"), target)).toBeNull();
      expect(resolveGlobalShortcut(makeEvent("n"), target)).toBeNull();
      expect(resolveGlobalShortcut(makeEvent("Escape"), target)).toEqual({
        type: "escape",
      });
    }
  });

  it("blocks shortcuts when a native dialog is open while allowing Escape", () => {
    const target = makeTarget({ hasOpenDialog: true });
    expect(resolveGlobalShortcut(makeEvent("/"), target)).toBeNull();
    expect(
      resolveGlobalShortcut(makeEvent("?", { shiftKey: true }), target)
    ).toBeNull();
    expect(resolveGlobalShortcut(makeEvent(" "), target)).toBeNull();
    expect(resolveGlobalShortcut(makeEvent("n"), target)).toBeNull();
    expect(resolveGlobalShortcut(makeEvent("Escape"), target)).toEqual({
      type: "escape",
    });
  });

  it("blocks playback and search shortcuts when shortcuts modal is open while allowing ? and Escape", () => {
    const target = makeTarget({ hasShortcutsModal: true });
    expect(resolveGlobalShortcut(makeEvent(" "), target)).toBeNull();
    expect(resolveGlobalShortcut(makeEvent("k"), target)).toBeNull();
    expect(resolveGlobalShortcut(makeEvent("/"), target)).toBeNull();
    expect(resolveGlobalShortcut(makeEvent("ArrowLeft"), target)).toBeNull();
    expect(resolveGlobalShortcut(makeEvent("n"), target)).toBeNull();
    expect(resolveGlobalShortcut(makeEvent("f"), target)).toBeNull();

    expect(
      resolveGlobalShortcut(makeEvent("?", { shiftKey: true }), target)
    ).toEqual({
      type: "toggle_shortcuts_modal",
    });
    expect(resolveGlobalShortcut(makeEvent("Escape"), target)).toEqual({
      type: "escape",
    });
  });

  it("guards against ctrl, meta, and alt modifier keys except Escape", () => {
    const target = makeTarget();
    const modifiers: Array<Partial<ShortcutEventLike>> = [
      { ctrlKey: true },
      { metaKey: true },
      { altKey: true },
    ];

    for (const mod of modifiers) {
      expect(resolveGlobalShortcut(makeEvent("k", mod), target)).toBeNull();
      expect(resolveGlobalShortcut(makeEvent(" ", mod), target)).toBeNull();
      expect(resolveGlobalShortcut(makeEvent("/", mod), target)).toBeNull();
      expect(resolveGlobalShortcut(makeEvent("?", mod), target)).toBeNull();
      expect(resolveGlobalShortcut(makeEvent("f", mod), target)).toBeNull();
      expect(resolveGlobalShortcut(makeEvent("Escape", mod), target)).toEqual({
        type: "escape",
      });
    }
  });

  it("enforces single-owner boundary in videos view (returns null for playback keys, preserves /, ?, Escape)", () => {
    const target = makeTarget({ activeView: "videos" });

    const videoOwnedKeys: Array<ShortcutEventLike> = [
      makeEvent(" "),
      makeEvent("k"),
      makeEvent("ArrowLeft"),
      makeEvent("ArrowRight"),
      makeEvent("j"),
      makeEvent("l"),
      makeEvent("ArrowLeft", { shiftKey: true }),
      makeEvent("ArrowRight", { shiftKey: true }),
      makeEvent("n"),
      makeEvent("p"),
      makeEvent("ArrowUp"),
      makeEvent("ArrowDown"),
      makeEvent("m"),
      makeEvent("0"),
      makeEvent("5"),
      makeEvent("9"),
      makeEvent("s"),
      makeEvent("r"),
      makeEvent("h"),
      makeEvent("f"),
    ];

    for (const evt of videoOwnedKeys) {
      expect(resolveGlobalShortcut(evt, target)).toBeNull();
    }

    expect(resolveGlobalShortcut(makeEvent("/"), target)).toEqual({
      type: "focus_search",
    });
    expect(
      resolveGlobalShortcut(makeEvent("?", { shiftKey: true }), target)
    ).toEqual({
      type: "toggle_shortcuts_modal",
    });
    expect(resolveGlobalShortcut(makeEvent("Escape"), target)).toEqual({
      type: "escape",
    });
  });
});
