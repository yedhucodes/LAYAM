# LAYAM Features Overview

## Stable & Verified
- **Local Lossless Playback**: `MP3`, `FLAC`, `WAV`, `OGG`, `AAC` via Rust `symphonia` + `cpal` WASAPI.
- **Online Audio & Video Streaming**: YouTube search, route resolution, bounded disk cache, and fast-start fMP4 muxing (`frag_keyframe+empty_moov`).
- **10-Band Equalizer**: Rust `biquad` filters for local audio and Web Audio API DSP for online streams.
- **Ambilight Video Player**: Real-time 4-edge edge sampling, Theater mode, PiP, Fullscreen, quality toggle (`1080p` / `720p` / `360p`), and 6s stall fallback.
- **Library & Recommendations**: Local folder scanner (`lofty`), Liked Songs, custom playlists, queue management, and genre-ranked autoplay.
- **Connectors**: Spotify PKCE OAuth + playlist import, Discord Rich Presence, and optional Firebase cloud sync.

## Experimental / Partial
- **WASAPI Exclusive & Device Picker (`AudioDeviceDialog.tsx`)**: UI state is wired; full hardware device enumeration and exclusive mode switching remain in progress.
- **Crossfade (`EqualizerDialog.tsx`)**: Slider UI is present; engine-level crossfade transitions are in progress.

## Planned (Not Yet Implemented)
- **LAYAM Jam & Watch Party**: Collaborative listening sessions.
- **macOS & Linux Bundles**: Not yet configured in `tauri.conf.json`.
