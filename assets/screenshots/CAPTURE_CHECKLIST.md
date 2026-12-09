# LAYAM Screenshot & Demo Capture Checklist

Automated browser capture could not connect (`DevToolsActivePort` inactive in Chrome). Real screenshots of **Now Playing** (`now-playing.jpg`) and **Ambilight Video Player** (`ambilight-video.jpg`) are included from live app sessions.

Use this checklist to capture uniform `1440x900` dark-mode PNG screenshots for the remaining showcase slots:

1. Start the web preview (`cd frontend; npm.cmd run dev`) and open `http://localhost:1420/` at `1440x900`.
2. Capture and save to `assets/screenshots/`:
   - [ ] `desktop-home.png` — Main Home feed with hero card, genre chips, and floating dock.
   - [ ] `music-library.png` — Sidebar playlists/artists and search/library results.
   - [ ] `playlist-queue.png` — Right-hand Queue & Connect panel open during playback.
   - [ ] `audio-settings.png` — 10-Band Equalizer modal or Settings & Connectors view.
3. Optional Demo Recording (`assets/demo/playback-demo.gif`):
   - [ ] Record a 10–15s clip (`1280x720`, <= 10 MB): open LAYAM -> search/select a track -> start playback -> switch to Immersive/Video -> adjust EQ or Ambilight.
4. Update `README.md` showcase table once the remaining PNGs are added.
