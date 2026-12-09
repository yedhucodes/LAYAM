# LAYAM — Phase 0 Full Repository & Playback Audit

> **Scope**: Complete audit of all interactive frontend controls, local Windows audio playback (`Rust + CPAL + Symphonia`), and online streaming/buffering (`yt-dlp + local media server + WebView2`). No playback behaviour was modified during this audit.

---

## 0.1 Button & Interaction Inventory

| # | Location | Control / Button | Expected Behaviour | Current Handler | Status | Backend / Service | Error Handling | Tested |
|---|---|---|---|---|---|---|---|---|
| 1 | `App.tsx:776` | Brand Logo (`LAYAM`) | Replay splash / return home | `setShowSplash(true)` | **Working** | Frontend state | N/A | Manual |
| 2 | `App.tsx:792` | Import Local Folder (`FolderOpen`) | Pick folder or local audio/video files | `handleLocalScanClick` -> `nativePickFolder` / `<input type="file">` | **Working** | `scan_lossless_folder` / `URL.createObjectURL` | Silent on empty | Unit (partial) |
| 3 | `App.tsx:800` | Back (`ChevronLeft`) | Navigate back in view history | Hardcoded `setActiveView("home")` | **Partial** | `playerStore` | N/A | No |
| 4 | `App.tsx:811` | Forward (`ChevronRight`) | Navigate forward in view history | **Missing `onClick`** | **Broken (No-op)** | None | None | No |
| 5 | `App.tsx:823` | Home (`Home`) | Return to Home feed | `setSelectedPlaylistId(null); setActiveView("home")` | **Working** | `playerStore` | N/A | QA Audit |
| 6 | `App.tsx:841` | Search Input + `Enter` | Debounced & Enter-triggered YouTube search | `setSearchQuery` + `handleYoutubeSearch` | **Working** | `/api/yt/search` | Catches -> `[]` (no error banner) | Manual |
| 7 | `App.tsx:852` | Filter Lossless (`Archive`) | Toggle Lossless filter | `setFeedFilter(...)` | **Working** | `playerStore` | N/A | No |
| 8 | `App.tsx:868` | Spotify Connect (`Radio`) | Open Spotify Connect modal | `setSpotifyOpen(true)` | **Working** | `SpotifyConnectDialog` | N/A | Unit (PKCE) |
| 9 | `App.tsx:877` | Devices Shortcut (`Users`) | Open Connect right panel | `setRightPanelTab("connect")` | **Working** | `playerStore` | N/A | No |
| 10 | `App.tsx:885` | Settings (`Settings`) | Toggle Settings & Connectors view | `setActiveView("settings")` | **Working** | `SettingsView` | N/A | QA Audit |
| 11 | `App.tsx:900` | Profile Avatar (`{userInitial}`) | Toggle Profile view | `setActiveView("profile")` | **Working** | `ProfileView` | N/A | QA Audit |
| 12 | `App.tsx:921,929,937` | Window Controls (`-`, `□`, `×`) | Minimize, Maximize, Close Tauri window | `nativeMinimizeWindow`, `nativeToggleMaximizeWindow`, `nativeCloseWindow` | **Working** (Tauri) | `@tauri-apps/api/window` | N/A | Desktop |
| 13 | `App.tsx:965,974` | Sidebar `+` Playlist / Import | Toggle create playlist form / import | `setShowCreatePl` / `handleLocalScanClick` | **Working** | `playerStore.createPlaylist` | N/A | Unit |
| 14 | `App.tsx:1015-1035` | Sidebar Library Filters (`Playlists`, `Artists`) | Filter sidebar library | `setLibraryFilter` | **Working** | `playerStore` | N/A | No |
| 15 | `App.tsx:1071,1093` | Sidebar Playlist Select / Delete | Open or delete playlist | `setSelectedPlaylistId` / `deletePlaylist` | **Working** | `playerStore` | N/A | Unit |
| 16 | `App.tsx:1352,1359` | Hero `Listen now` / `MoreHorizontal` | Play featured track / open Immersive | `handleSelectTrack` / `setActiveView("immersive")` | **Working** | `App.tsx` | N/A | No |
| 17 | `App.tsx:1387` | Home Filter Pills (`All`, `Liked`, `Spotify`, `YT`, `Lossless`, `Video`) | Filter Home feed or open Video view | `setFeedFilter` / `setActiveView("videos")` | **Working** | `playerStore` | N/A | No |
| 18 | `App.tsx:1433` | Genre Chips (`GENRE_CATALOG`) | Toggle genre & re-rank recommendations | `toggleGenre(genre.id)` | **Working** | `recommendationEngine` | N/A | Unit + QA |
| 19 | `App.tsx:1458,1485,1638,1664` | Track Play & Start Song Radio | Play track / start radio queue | `handleSelectTrack` / `handleStartSongRadio` | **Working** | `/api/yt/related` + `ytRouteResolver` | Fallback to single play | Unit |
| 20 | `App.tsx:1587` | Add to Playlist (`ListPlus`) | Add search result to first playlist | `addTrackToPlaylist(playlists[0].id, track)` | **Broken when `playlists.length === 0`** (button hidden) | `playerStore` | None | Unit |
| 21 | `App.tsx:1703,1714,1726` | Right Panel Tabs (`Connect`, `Queue`, `X`) | Switch panel tab or close | `setRightPanelTab` / `setRightPanelOpen(false)` | **Working** | `playerStore` | N/A | No |
| 22 | `App.tsx:1817,1888` | Discord RPC Toggle & Autoplay Toggle | Enable/disable RPC & Autoplay | `setDiscordRpcEnabled` / `setAutoplayEnabled` | **Working** | `discordRpc` / `playerStore` | Status msg | Unit |
| 23 | `FloatingLiquidDock.tsx:144` | Cover Art Thumbnail | Toggle Immersive Music view | `setActiveView("immersive" / "home")` | **Working** | `playerStore` | N/A | Manual |
| 24 | `FloatingLiquidDock.tsx:167` | Like Heart (`Heart`) | Like/unlike current track | `toggleLike(currentTrack.id)` | **Working** | `playerStore` | N/A | Unit |
| 25 | `FloatingLiquidDock.tsx:204` | Shuffle (`Shuffle`) | Toggle shuffle mode | `toggleShuffle()` | **Working** | `playerStore` | N/A | No |
| 26 | `FloatingLiquidDock.tsx:212` | Previous (`SkipBack`) | Restart (>4s) or go to previous track | `prevTrack()` | **Working** (HTML5); **Broken for local Rust** | `playerStore` | N/A | No |
| 27 | `FloatingLiquidDock.tsx:220` | Play / Pause (`Play` / `Pause`) | Play/pause active track | `togglePlay()` | **Working** (HTML5); **Broken for local Rust** (missing `nativeTogglePause` call) | `<audio>` only | Guarded when empty | Unit |
| 28 | `FloatingLiquidDock.tsx:233` | Next (`SkipForward`) | Advance to recommended/next track | `nextTrack()` | **Working** | `playerStore` | N/A | Unit |
| 29 | `FloatingLiquidDock.tsx:242` | Repeat (`Repeat` / `Repeat1`) | Cycle `off` -> `all` -> `one` | `cycleRepeat()` | **Working** | `playerStore` | N/A | No |
| 30 | `FloatingLiquidDock.tsx:261` | Seek Slider (`input[type=range]`) | Seek playback position | `seek(sec)` | **Working** (HTML5); **Broken for local Rust** (no Rust seek) | `<audio>` / `<video>` | Clamped | Unit |
| 31 | `FloatingLiquidDock.tsx:278` | Video/Audio Switch (`Film` / `Music2`) | Switch between Audio and Ambilight Video | `switchToVideoMode` / `switchToAudioMode` | **Working** | `playerStore` | N/A | No |
| 32 | `FloatingLiquidDock.tsx:301` | Lyrics (`Mic2`) | Toggle Immersive Lyrics view | `setActiveView("immersive" / "home")` | **Working** | `playerStore` | N/A | No |
| 33 | `FloatingLiquidDock.tsx:314` | Queue (`ListOrdered`) | Toggle right Queue panel | `setRightPanelTab("queue")` / close | **Working** | `playerStore` | N/A | No |
| 34 | `FloatingLiquidDock.tsx:328` | Equalizer (`SlidersHorizontal`) | Open 10-Band EQ dialog | `onOpenEq()` | **Working** | `EqualizerDialog` | N/A | Unit |
| 35 | `FloatingLiquidDock.tsx:340` | Connect/Devices (`Speaker`) | Open Connect panel or Devices modal | `setRightPanelTab("connect")` / `onOpenDevices()` | **Working** | `AudioDeviceDialog` | N/A | No |
| 36 | `FloatingLiquidDock.tsx:355,371` | Mute & Volume Slider | Mute/unmute & adjust volume | `toggleMute()` / `setVolume()` | **Working** (HTML5); **Broken for local Rust** (never invokes `set_volume`) | `<audio>` only | N/A | No |
| 37 | `FloatingLiquidDock.tsx:380` | Fullscreen (`Maximize2`) | Toggle fullscreen | Calls `setActiveView("immersive")` (same as Lyrics!) | **Partial / Mislabelled** | `playerStore` | N/A | No |
| 38 | `AudioDeviceDialog.tsx:72,89` | WASAPI Exclusive & Device List | Select real Windows audio output device | `setWasapiExclusive` / `setActiveDevice` | **Partial (Mocked device list)** | Store only; no Rust CPAL device enumeration | None | No |
| 39 | `EqualizerDialog.tsx:54,76,106,133` | EQ Toggle, Presets, 10 Sliders, Crossfade | Update Web Audio & Rust DSP | `setEqEnabled`, `applyEqPreset`, `setEqBandGain`, `setCrossfadeSec` | **Working** (Web Audio EQ + Rust `set_eq_bands`; crossfade UI-only) | `webAudioDsp` + `nativeSetEq` | Clamped ±12 dB | Unit |
| 40 | `AuthDialog.tsx` | Sign In, Register, Guest, Spotify | Authenticate user | `handleSubmit` -> `setAuthSession` | **Partial** (local mock session when no Laravel server) | `playerStore` | Inline error | Unit |
| 41 | `SpotifyConnectDialog.tsx` | OAuth PKCE Connect, Disconnect, Playlist URL Import | Link Spotify & import playlist | `handleOAuthConnect`, `disconnectSpotify`, `handlePlaylistImport` | **Working** | `spotifyAuth.ts` | Inline status | Unit |
| 42 | `AmbientVideoPlayer.tsx` | Play, Seek, Quality, Theater, PiP, Fullscreen, Ambilight | Video playback & 4-edge Ambilight | Video hooks + `ambilightSampler` | **Working** | `<video>` + `/api/yt/stream` | Buffering spinner | Unit |
| 43 | `MobileBottomNav.tsx` | 5-tab bar (`Home`, `Library`, `Video`, `Profile`, `Settings`) | Mobile view switching | `setActiveView` | **Working** | `playerStore` | N/A | QA Audit |
| 44 | `App.tsx:542-576` | Keyboard Shortcuts (`Space`, `←`, `→`, `↑`, `↓`, `M`) | Transport & volume shortcuts | `window.addEventListener("keydown")` | **Working** | `playerStore` | Ignores inputs | Unit (video) |

---

## 0.2 Playback Pipeline Investigation

### A. Local Windows Playback Pipeline
`React (App.tsx) → invoke("play_track") → Rust AudioEngine → Symphonia Decoder → EqBank → HeapRb → CPAL WASAPI Output`

**Identified Root Causes & Failure Points in `backend/rust-desktop/src/audio/engine.rs`:**
1. **Sample-Rate & Channel Incompatibility (Critical Windows Blocker)**:
   - `engine.rs:217-221` constructs `cpal::StreamConfig` directly from the decoded track's `sample_rate` (e.g., `44100 Hz`) and `channels` (e.g., `1` mono) without querying `device.supported_output_configs()`.
   - On Windows WASAPI, devices configured at `48000 Hz` stereo fail `device.build_output_stream(...)` with `StreamConfig not supported`, causing silent playback failure.
2. **Thread Lifecycle Race Condition (`engine.rs:134-137`)**:
   - `play_file()` sets a shared `stop_signal = true`, sleeps `20ms`, and resets `stop_signal = false`. If the previous decode thread is blocked in `producer.try_push()` or `File::open()` for >20ms, it resumes with `stop_signal == false` and plays concurrently with the new track.
3. **No Ring-Buffer Prefill (`engine.rs:242`)**:
   - `stream.play()?` is called immediately before any decoded samples are pushed into `HeapRb`, producing immediate startup underruns (`0.0` silence) on the first CPAL callbacks.
4. **Per-Sample Mutex Contention (`engine.rs:279-283`)**:
   - `eq_bank.lock()` is acquired on **every single stereo frame** (~48,000 locks/sec) in the decode loop.
5. **Per-Packet Heap Allocation (`engine.rs:266`)**:
   - `SampleBuffer::<f32>::new(...)` is reallocated on every packet inside the hot decode loop.
6. **Missing Frontend-to-Rust Playback Controls**:
   - `togglePlay()`, `setVolume()`, and `seek()` in `FloatingLiquidDock.tsx` only drive `<audio>` and never call `nativeTogglePause`, `set_volume`, or a Rust `seek` command for `source === "local"` tracks.

### B. Online Playback Pipeline
`React → ytRouteResolver / AmbientVideoPlayer → Rust media_server.rs (127.0.0.1:<port>) / Vite middleware → yt-dlp → HTTP 200/206 → <audio>/<video>`

**Identified Root Causes & Bottlenecks:**
1. **Cold `yt-dlp` Startup Latency**:
   - Spawning PyInstaller `yt-dlp.exe` + Node JS runtime per request adds ~2–4s startup overhead before the first audio/video byte arrives.
2. **Missing Request Cancellation on Track Skip**:
   - Rapidly skipping tracks leaves earlier `/api/yt/resolve`, `/api/yt/related`, and `download_to_disk` tasks running to completion.
3. **Non-Atomic Cache Writes & Unbounded Cache**:
   - `download_to_disk` writes directly to the final `.webm`/`.mp4` path without a `.part` temp file + atomic rename; partial files on interrupted downloads can be treated as valid cache hits.
4. **No Timing / Error Observability**:
   - Playback latency, underruns, and `yt-dlp` / HTTP errors are logged only via `eprintln!` or swallowed in `.catch(() => {})`.
