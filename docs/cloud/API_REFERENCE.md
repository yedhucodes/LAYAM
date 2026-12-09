# LAYAM — Cloud API Reference

Base URL: `https://<region>-<project-id>.cloudfunctions.net/api` (or `http://127.0.0.1:5001/<project-id>/us-central1/api` in Firebase Emulator).

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | Public | Returns `{ ok: true, service, timestamp }` |
| `GET` | `/config` | Public | Returns feature flags (`cloudSync`, `remoteRecommendations`, `feedbackEnabled`) and `minSupportedVersion` |
| `GET` | `/app/version` | Public | Returns latest `1.0.0` release info & supported platforms |
| `POST` | `/feedback` | Optional Bearer | Accepts `{ message (5..1000 chars), version }` and stores in `feedback` |
| `GET` | `/user/preferences` | **Bearer ID Token** | Reads `users/{uid}/preferences/default` |
| `PUT` | `/user/preferences` | **Bearer ID Token** | Updates `{ selectedGenres, autoplayEnabled }` (max 20 genres) |
| `GET` | `/user/playlists` | **Bearer ID Token** | Lists up to 50 synced playlists for `uid` |
| `POST` | `/user/playlists` | **Bearer ID Token** | Creates/updates `{ id?, name, trackIds }` (max 500 tracks) |
