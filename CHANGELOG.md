# Changelog

All notable verified changes to **LAYAM** are documented in this file.

## [1.0.0] — Pre-Release / Active Hardening
### Added
- Native Rust lossless audio engine (`symphonia`, `ringbuf`, `cpal`, `biquad` 10-band EQ, `rustfft`) in `backend/rust-desktop/`.
- Liquid-glass React 19 + Three.js frontend with Immersive Now Playing, Dock Spectrum Bar, and synced lyrics.
- Ambilight Video Player with 4-edge color sampling, Theater mode, Picture-in-Picture, Fullscreen, and fast-start fragmented MP4 streaming.
- Online YouTube audio/video routing with bounded disk caching and next-track prebuffering.
- Profile statistics, Settings, Spotify OAuth PKCE connect, and Discord Rich Presence.
- Optional Firebase Cloud Functions and Firestore sync layer (`firebase.json`, `firestore.rules`, `functions/`).
- Windows NSIS installer (`release/LAYAM_1.0.0_x64-setup.exe`) and Capacitor Android APK (`release/LAYAM-v1.0.0-android.apk`).
