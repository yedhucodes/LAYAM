# LAYAM — Repository Audit for README & Documentation

> **Audit Scope**: Full repository inspection prior to constructing `README.md` and supporting documentation. No application source code was modified during this audit.

---

## 1. Repository Structure & Technology Stack

| Layer | Location | Verified Technologies |
|---|---|---|
| **Frontend UI** | `frontend/` | React 19, TypeScript 5.7, Vite 6.2, Tailwind CSS v4, Zustand 5, Motion 12 (`framer-motion` / `motion`), Three.js, Lucide React |
| **Desktop Shell & Audio Engine** | `backend/rust-desktop/` | Rust (2021), Tauri v2 (`tauri 2`, `tauri-plugin-dialog`, `tauri-plugin-store`), `symphonia 0.5`, `cpal 0.15` (WASAPI), `ringbuf 0.4`, `biquad 0.4`, `rustfft 6.2`, `lofty 0.22`, `rusqlite 0.33`, `tokio 1.43`, `reqwest 0.12`, `discord-rich-presence 0.2` |
| **Online Media & Video Streaming** | `backend/rust-desktop/src/media_server.rs`, `frontend/vite.config.ts` | Local loopback HTTP streaming server, `youtubei.js` (Innertube), `yt-dlp` sidecar, `ffmpeg` fragmented MP4 (`frag_keyframe+empty_moov+default_base_moof`) muxing, bounded disk cache |
| **Mobile Wrapper** | `frontend/capacitor.config.ts`, `frontend/android/` | Capacitor 9 (`@capacitor/core`, `@capacitor/android`) — `appId: com.layam.musicplayer`, `appName: LAYAM` |
| **Cloud Backend (Optional)** | `functions/`, `firebase.json`, `firestore.rules` | Firebase Cloud Functions (Node 22, TypeScript, `firebase-admin`, `firebase-functions`), Cloud Firestore |
| **Legacy / Optional Sync Server** | `backend/laravel-rust/` | Rust (`laravel-rust 0.2`, Tokio, Reqwest) — separate optional sync/lyrics server (`aether-laravel-rust`) |

---

## 2. Feature Verification Matrix

### Implemented and Verified
- **Local Lossless Audio Playback (Windows Desktop)**: `symphonia` + `cpal` WASAPI output + `ringbuf` lock-free ring buffer + `lofty` tag scanning (`play_track`, `set_paused`, `set_volume`, `seek_track`, `scan_lossless_folder`).
- **10-Band Equalizer & DSP**: `biquad` 10-band EQ in Rust (`set_eq_bands`) and Web Audio API DSP (`webAudioDsp.ts`) for online/HTML5 playback.
- **Online Audio & Ad-Free YouTube Routing**: `/api/yt/home`, `/api/yt/search`, `/api/yt/discover`, `/api/yt/related`, `/api/yt/resolve`, `/api/yt/stream` with route caching, request cancellation, and next-track prebuffering (`ytRouteResolver.ts`).
- **Ambilight Video Player**: Real-time 4-edge Ambilight color sampling (`ambilightSampler.ts`), fast-start fragmented MP4 streaming (`AmbientVideoPlayer.tsx`), Theater mode, Picture-in-Picture (`MiniPipPlayer.tsx`), Fullscreen, quality selector (`1080p` / `720p` / `360p`), and keyboard shortcuts (`videoShortcuts.ts`).
- **Library, Playlists & Search**: Search bar, Liked Songs auto-sync, custom playlists, genre-ranked recommendation engine (`recommendationEngine.ts`), Queue management, Shuffle & Repeat (`off` / `all` / `one`), Autoplay.
- **Lyrics & Visualizers**: Synced lyrics integration (`lyricsService.ts`), dock spectrum bar (`DockSpectrumBar.tsx`), and Three.js / canvas immersive visualizer (`ImmersiveVisualizer.tsx`).
- **Profile, Settings & Integrations**: Listening stats (`totalListeningSec`, `totalPlaysCount`), Settings view, Spotify OAuth PKCE connect & playlist import (`spotifyAuth.ts`), Discord Rich Presence (`discord_rpc.rs`, `discordRpc.ts`).
- **Optional Cloud Sync API**: `layamCloudApi.ts` + Firebase Cloud Functions (`/health`, `/config`, `/app/version`, `/feedback`, `/user/preferences`, `/user/playlists`) that degrade cleanly offline.

### Implemented / Partially Verified
- **WASAPI Exclusive Mode & Device Selection (`AudioDeviceDialog.tsx`)**: Store state exists; full multi-device enumeration and exclusive-mode switching in `engine.rs` depend on hardware device capabilities.
- **Crossfade (`EqualizerDialog.tsx`)**: UI control (`crossfadeSec`) is present; gapless/crossfade engine transitions are still being hardened.
- **Cloud Auth & Sync (`AuthDialog.tsx`, `functions/`)**: Local guest/session flows work; production Firebase deployment depends on project credentials/environment setup.

### Planned (Not Yet Implemented)
- **LAYAM Jam / Watch Party**: Collaborative listening and watch-party features are excluded from v1.0.0 and reserved for future releases.
- **macOS & Linux Desktop Bundles**: `tauri.conf.json` currently targets `"nsis"` (Windows); `.dmg`/`.AppImage`/`.deb` packages are not yet built or verified.

---

## 3. Supported Platforms & Build/Release Artifacts

- **Windows (x64)**: Primary desktop target (`backend/rust-desktop/tauri.conf.json`, `targets: ["nsis"]`). Existing build artifact present at `release/LAYAM_1.0.0_x64-setup.exe`.
- **Android**: Capacitor Android project configured in `frontend/android/`. Existing APK present at `release/LAYAM-v1.0.0-android.apk`.
- **Web (Development Preview)**: Vite dev server (`npm.cmd run dev` on `http://localhost:1420`) with full YouTube search, audio/video streaming middleware, and responsive UI.
- **Linux / macOS**: Not currently configured in `tauri.conf.json` bundle targets or verified in CI.

---

## 4. Existing Assets & Missing Information

### Existing Visual Assets
- `frontend/public/layam-logo.png`
- `frontend/public/layam-logo.svg`
- `frontend/public/layam-discord-banner.jpg`
- `frontend/public/layam-discord-icon.png`
- `backend/rust-desktop/icons/` (`32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.ico`, `icon.icns`)

### Missing Information / Gaps Identified
1. **License File (`LICENSE`)**: No `LICENSE` file exists at the repository root, and `frontend/package.json` / `backend/rust-desktop/Cargo.toml` do not declare an SPDX license field. **Do not assume MIT or any other license** — document this explicitly in `README.md` and `README_IMPLEMENTATION_REPORT.md` so the maintainer can add the chosen `LICENSE` file.
2. **GitHub Workflows / CI**: No `.github/` directory exists in the repository (no automated GitHub Actions badges should be invented).
3. **Old Branding Leftovers**: Current `README.md` still references `GLARVA.ly` in its heading and `backend/laravel-rust/Cargo.toml` references `AETHER`; the new `README.md` must unify branding around **LAYAM**.
