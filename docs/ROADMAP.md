# LAYAM Roadmap

## Completed
- Local Rust lossless audio engine (`symphonia`, `ringbuf`, `cpal`) with generation-safe playback sessions and 10-band `biquad` EQ.
- Online YouTube audio/video resolver, route cache, next-track prebuffering, and fast-start fragmented MP4 Ambilight video playback.
- Profile stats, Settings, Spotify PKCE connect, Discord Rich Presence, and offline-first Firebase Cloud Functions + Firestore API.
- Automated regression tests (`vitest run`: 10 files / 26 tests; `cargo test`: 2 Rust engine tests).

## In Progress
- Hardware multi-device WASAPI enumeration and exclusive-mode output verification.
- Gapless playback and crossfade transitions.
- Remaining desktop screenshot captures (`assets/screenshots/CAPTURE_CHECKLIST.md`).

## Planned
- **LAYAM Jam & Watch Party** (collaborative listening).
- Linux (`.AppImage` / `.deb`) and macOS (`.dmg`) Tauri bundle targets.
- GitHub Actions CI/CD release automation.

See [`docs/performance/RESULTS.md`](performance/RESULTS.md) and [`docs/reliability/RELEASE_CHECKLIST.md`](reliability/RELEASE_CHECKLIST.md) for engineering verification logs.
