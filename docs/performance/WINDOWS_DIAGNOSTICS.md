# LAYAM — Phase 2 Windows Audio & Online Buffering Diagnostics

## 1. Local Windows Audio Pipeline Repairs (`backend/rust-desktop/src/audio/engine.rs`)

| Area | Root Cause Found | Fix Applied |
|---|---|---|
| **Sample Rate & Channels** | Forced track's raw `44.1 kHz` or mono config onto Windows WASAPI CPAL stream | Added `select_output_config()` querying `device.supported_output_configs()` + linear resampler & mono-to-stereo upmixer on decode thread |
| **Thread Interference** | Shared `stop_signal` + `sleep(20ms)` allowed old decode threads to overlap new tracks | Replaced with lock-free atomic `generation: Arc<AtomicU64>` session IDs |
| **Startup Underruns** | `stream.play()` started before `HeapRb` had any decoded samples | Added `~125 ms` ring-buffer prefill (`prefill_target`) prior to `stream.play()` |
| **Per-Sample Lock Contention** | `eq_bank.lock()` called 48,000×/sec in hot decode loop | Moved `EqBank` to thread-local ownership; refreshed only when `eq_version` atomically increments |
| **Per-Packet Allocations** | `SampleBuffer::new()` reallocated every packet | Reused a single `Option<SampleBuffer<f32>>` across packets |
| **Seeking** | No Rust seek command | Added `seek_seconds()` + `seek_track` Tauri command using Symphonia `SeekMode::Accurate` |
| **Observability** | No timing or underrun telemetry | Emits `audio:diagnostics` (`openMs`, `decoderMs`, `deviceMs`, `firstFrameMs`, `firstAudibleMs`, `underruns`, `inputRateHz`, `outputRateHz`) |

---

## 2. Online Buffering & Cache Integrity (`backend/rust-desktop/src/media_server.rs`)

- **JS Runtime Extraction**: Passes `--js-runtimes node` across search, stream, and cache downloads so YouTube SABR/EJS progressive formats never fail with `Requested format is not available`.
- **Progressive First-Frame + Range Seeking**: Streams `yt-dlp -o -` immediately on `bytes=0-` while concurrently downloading to disk for instant `206 Partial Content` seeks.
- **Atomic Cache Promotion**: Downloads to `<file>.part` and atomically renames to final `.webm`/`.mp4` only on `exit 0 && size > 0` so incomplete files are never treated as valid audio.
- **Bounded Cache**: `prune_cache_if_needed()` caps cache at `<= 24` files / `500 MB`, evicting oldest files down to `350 MB`.
