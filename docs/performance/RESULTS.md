# LAYAM — Playback Performance Engineering Results

## 1. Automated Verification Summary
- **Rust Unit Tests (`cargo test`)**: **2 passed, 0 failed** (`audio::engine::tests::audio_engine_generation_increments_on_seek_and_eq`, `audio::engine::tests::eq_bank_clamps_and_processes_stereo_without_panicking`).
- **Frontend Tests (`vitest run`)**: **10 test files / 26 tests passed** (`833 ms`).
- **TypeScript & Vite Production Bundle (`tsc -b && vite build`)**: Passed in **3.20 s** (`index` `361.28 kB` / `111.80 kB` gzip).

## 2. Phase-by-Phase Improvements Applied
- **Phase 0**: Documented lifecycle maps, engine routing, and measured live endpoint baseline (`/api/yt/home` `779 ms`, `/api/yt/search` `383 ms`, `/api/yt/resolve` `468 ms`, warm cached stream `14 ms`) in [BASELINE.md](file:///d:/project/project/mudic%20player/docs/performance/BASELINE.md).
- **Phase 1 ([engine.rs](file:///d:/project/project/mudic%20player/backend/rust-desktop/src/audio/engine.rs))**: Replaced per-sample ring-buffer sleep with `producer.push_slice()` batch pushing, reused `fft_scratch` without cloning, defined frame-explicit ring-buffer capacity, and added `generation_id`, `ring_ready_ms`, `first_non_silent_cb_ms`, `overruns`, and `actual_mode` to `AudioDiagnostics`.
- **Phase 2 ([ytRouteResolver.ts](file:///d:/project/project/mudic%20player/frontend/src/services/ytRouteResolver.ts), [media_server.rs](file:///d:/project/project/mudic%20player/backend/rust-desktop/src/media_server.rs), [lib.rs](file:///d:/project/project/mudic%20player/backend/rust-desktop/src/lib.rs))**: Added resolver lifecycle states, 10s timeouts, `AbortController` cancellation, 20-min route TTL, bounded 64 KB next-track prebuffering in `prefetchTrackRoute()`, persistent `%LOCALAPPDATA%\layam-media-cache` (preserved across restarts), in-flight download deduplication, and `/api/yt/cache/stats`.
- **Phase 3–4 ([App.tsx](file:///d:/project/project/mudic%20player/frontend/src/App.tsx))**: Replaced full-store subscription with `useShallow` targeted selectors (isolating `fftBins` and `positionSec`), cancelled pending prefetch on track switch, and added observable `<audio>` lifecycle handlers (`loadstart`, `canplay`, `playing`, `waiting`, `stalled`, `error`).
- **Latest Verification Run (Teamwork + Web Hardening)**:
  - **Rust Tests (`cargo test`)**: **8 passed, 0 failed** (including atomic lock-free EQ/seek, generation resets, TTL cache, download coalescer, `.part` cleanup, and device listing).
  - **Frontend Tests (`vitest run`)**: **12 test files / 43 tests passed** (`keyboardShortcuts.test.ts`, `videoShortcuts.test.ts`, `webAudioDsp.test.ts`, `playerStore.test.ts`, etc.).
  - **Production Web Bundle (`tsc -b && vite build`)**: Passed in **2.90 s**.
  - **Live Dev Server (`http://127.0.0.1:1420/`)**: `/api/yt/home` (`200 OK`, 10 tracks), `/api/yt/resolve-video` (`674 ms` cold / `1 ms` warm), `/api/yt/stream?id=4NRXx6U8ABQ&quality=1080` (`206 Partial Content`, `3 ms` warm TTFB, `hasFtyp: true`).
