# LAYAM — Phase 0 Playback Performance Baseline

> **Scope**: Baseline audit of local audio (`Rust + CPAL + Symphonia`), online audio/video (`yt-dlp + media_server.rs / Vite + <audio>/<video>`), Zustand state subscriptions, and instrumentation before applying Phase 1–4 optimisations.

---

## 1. Playback Lifecycle Maps

### A. Local Audio Playback (Desktop Tauri `.exe`)
1. User clicks track → `handleSelectTrack(track)` in `App.tsx` calls `playerStore.playTrack(track)` (`isPlaying: true`, `positionSec: 0`) and `nativePlayTrack(track, wasapiExclusive)`.
2. `tauriBridge.ts` invokes `play_track(source, uri, wasapiExclusive)` in `backend/rust-desktop/src/lib.rs`.
3. `AudioEngine::play_file` increments atomic `generation` (`session_gen`), spawns a decode thread, opens `File`, probes container via `symphonia::default::get_probe()`, and initializes `decoder`.
4. `select_output_config` queries `device.supported_output_configs()`, builds CPAL output stream (`HeapRb` 2s ring buffer), pre-fills `~125 ms` (`prefill_target`), then calls `stream.play()`.
5. Decode thread resamples/upmixes samples, runs thread-local `EqBank`, pushes into `HeapRb`, and emits `audio:fft`, `audio:tick`, `audio:diagnostics`, and `audio:error`.

### B. Online Audio / Video Playback (Web & Tauri `.exe`)
1. User clicks track (or `nextTrack()` advances) → `playTrack(track)` sets `currentTrack`, `isPlaying: true`, `resolvedStreamUrl: null`.
2. `App.tsx` `useEffect` calls `resolveSpotifyTrackToYoutube(currentTrack)` (`ytRouteResolver.ts`):
   - `yt://` tracks map directly to `${apiBase}/api/yt/stream?id=<vid>`.
   - `spotify` tracks query `${apiBase}/api/yt/resolve?artist=...&title=...&duration=...`.
3. `setRoutingState("routed", streamUrl, videoId)` triggers `<audio>` `useEffect` in `App.tsx`:
   - Calls `attachAudioDsp(el)` (`webAudioDsp.ts`: `MediaElementAudioSourceNode` → 10 `BiquadFilterNode`s → `AnalyserNode` → `destination`).
   - Calls `el.play()` and `prefetchTrackRoute(nextInQueue)`.
4. `media_server.rs` (Tauri) or `vite.config.ts` (Web) serves `/api/yt/stream`:
   - Cache hit → `serve_file_with_range` (`206 Partial Content`).
   - Cold `bytes=0-` → spawns `yt-dlp --js-runtimes node -o -` + background `.part` → atomic cache promotion.

---

## 2. Engine Routing & Duplicated / Unused Commands

| Source | Runtime | Active Engine | Notes / Duplication |
|---|---|---|---|
| `local` (`C:\...`) | Tauri `.exe` | Rust `AudioEngine` (CPAL + Symphonia) | Handled via `play_track`, `set_paused`, `set_volume`, `seek_track`, `set_eq_bands` |
| `local` (`blob:`) | Browser / Mobile | HTML5 `<audio>` + `webAudioDsp.ts` | Handled by `<audio>` element |
| `youtube` (`yt://`) | Tauri `.exe` & Browser | Rust `media_server.rs` / Vite → HTML5 `<audio>` | **Duplicated legacy Rust commands**: `search_youtube_adfree`, `search_youtube_video_adfree`, `resolve_spotify_to_yt` in `lib.rs` are unused by frontend since `getApiBase()` unified routing |
| `spotify` | Tauri `.exe` & Browser | `ytRouteResolver` → `media_server.rs` / Vite → `<audio>` | Routed ad-free to YouTube |
| `video` | Tauri `.exe` & Browser | `AmbientVideoPlayer` `<video>` + `ambilightSampler` | `media_server.rs` / Vite `/api/yt/resolve-video` & `/api/yt/stream?quality=` |

---

## 3. Measured Baseline Metrics (Live Localhost & Build)

### Live Media Endpoint Timings (`http://127.0.0.1:1420/`, measured via `Invoke-RestMethod` & `curl.exe`)
| Endpoint / Operation | Measured Latency | Payload / Result |
|---|---|---|
| `GET /api/yt/home` | **779 ms** | 9 tracks |
| `GET /api/yt/search?q=Eeranmegham` | **383 ms** | 12 tracks |
| `GET /api/yt/resolve` | **468 ms** | `BF2_ipR1OI0` |
| `GET /api/yt/stream` (Cold audio, `Range: bytes=0-65535`) | **12,368 ms** | `200 OK` (`3,502,749` bytes — ignores range end & streams entire file) |
| `GET /api/yt/stream` (Warm cached audio, `Range: bytes=0-65535`) | **14 ms** | `206 Partial Content` (`65,536` bytes) |
| `yt-dlp` cold stdout TTFB (earlier benchmark) | **9,477 ms** | First `65,536` bytes |

### Build & Test Baseline
- **Frontend Tests (`vitest run`)**: `10` test files, `26` tests passed in **747 ms**.
- **Frontend Production Build (`tsc -b && vite build`)**: **3.07 s** (`index` `357.08 kB` / `110.61 kB` gzip).

---

## 4. Instrumentation Coverage & Identified Bottlenecks

### Current Instrumentation Gaps
1. **Missing Generation & Timestamp Tracing**: `AudioDiagnostics` in `engine.rs` records `openMs`, `decoderMs`, `deviceMs`, `firstFrameMs`, `firstAudibleMs`, and `underruns`, but lacks `trackId`, `generationId`, `playCommandTs`, `ringReadyTs`, and `firstNonSilentCbTs` (when the CPAL callback actually outputs its first non-zero frame).
2. **Online `<audio>` Event Gaps**: `App.tsx` attaches `onLoadedMetadata`, `onTimeUpdate`, `onEnded`, and `onError`, but does not track `loadstart`, `loadeddata`, `canplay`, `playing`, `waiting`, `stalled`, or `seeking`/`seeked` timestamps.
3. **Broad Zustand Store Subscription**: `App.tsx` destructures 40+ fields from `usePlayerStore()` at the root component level, causing full-tree re-renders on `positionSec` ticks (`4–10×/sec`) and `fftBins` updates (`~8×/sec`).
4. **Cold Online Stream & Prefetch Gap**: `prefetchTrackRoute()` only resolves metadata (`/api/yt/resolve`) and does not prebuffer the initial media bytes; cold `yt-dlp` startup (`~3.8–9.5s`) is incurred on first play; `stream-audio-cold` ignores `Range` end bytes and serves `200` for the full stream.
5. **CPAL Callback & Engine Details**: `engine.rs` recreates the CPAL output stream per track and lacks explicit WASAPI exclusive vs shared mode reporting and device-disconnection recovery.
