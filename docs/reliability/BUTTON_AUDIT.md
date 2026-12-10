# LAYAM — Phase 1 Button & Control Repair Log

All broken or partial controls identified in [REPOSITORY_AUDIT.md](file:///d:/project/project/mudic%20player/docs/reliability/REPOSITORY_AUDIT.md) were repaired and verified:

| # | Control | Issue Found in Phase 0 | Fix Applied | Regression Test |
|---|---|---|---|---|
| 1 | Top Bar **Forward** (`ChevronRight`) & **Back** (`ChevronLeft`) | Forward had no `onClick`; Back hardcoded `"home"` | Added `viewHistory`, `viewHistoryIndex`, `goBackView()`, and `goForwardView()` in `playerStore.ts`; wired both buttons with disabled bounds | `playerStore.test.ts` (`goBackView` / `goForwardView`) |
| 2 | Dock **Fullscreen** (`Maximize2`) | Duplicated Lyrics/Immersive view toggle | Wired `document.documentElement.requestFullscreen()` / `exitFullscreen()` with Immersive fallback | Manual + Build |
| 3 | Dock **Play/Pause**, **Volume/Mute**, **Seek** on Local Rust Tracks | Only updated `<audio>` and never synced to Rust `AudioEngine` | Added `nativeSetVolume` & `nativeSeek` in `tauriBridge.ts` and reactive `useEffect` sync in `App.tsx` | Build + Rust `seek_track` |
| 4 | Search **Add to Playlist** (`ListPlus`) | Hidden when `playlists.length === 0` | Always visible; auto-creates `"My Mix"` if no playlist exists and displays a toast confirmation (`uiNotice`) | Build + Manual |
| 5 | **Toast Feedback** (`uiNotice`) | Silent state updates on playlist/control actions | Added animated bottom toast pill in `App.tsx` | Build |
| 6 | **Global & Video Keyboard Shortcuts** (`keyboardShortcuts.ts`, `videoShortcuts.ts`) | Missing global shortcuts & focus-leaking on inputs | Implemented focus-safe global shortcuts (`/`, `?`, `Escape`, `Space`/`K`, `←`/`→`, `J`/`L`, `0–9`, `↑`/`↓`, `M`, `N`/`P`, `S`, `R`, `H`, `F`) + video shortcuts + `ShortcutsModal` (`?`) | `keyboardShortcuts.test.ts` (7 tests), `videoShortcuts.test.ts` (5 tests) |
| 7 | **Queue Controls, Sleep Timer & Library Sort** (`playerStore.ts`) | Missing queue reorder/clear/save-as-playlist, sleep timer, and sort controls | Added `moveQueueItem`, `clearQueue`, `saveQueueAsPlaylist`, `sleepTimerMode`, `librarySortBy`, and `restoreLibrarySnapshot` with `UndoToast` | `playerStore.test.ts` (10 tests) |
| 8 | **UI/UX Motion Primitives** (`MotionPrimitives.tsx`, `index.css`) | Missing animations across buttons, lists, popovers, and feedback toasts | Added tactile squash-and-stretch (`scaleX/scaleY`), origin-aware `ShortcutsModal`, fling-to-dismiss `UndoToast`, `RollingNumber`, `TrackSkeleton`, and sub-240ms glass transitions | Build + `vitest run` |
