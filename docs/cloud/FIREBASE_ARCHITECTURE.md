# LAYAM — Firebase Cloud Architecture

## 1. Design Principles
- **Offline-First Playback Guarantee**: Local file playback, seeking, pausing, EQ, and cached audio playback have **zero** runtime dependency on Firebase. If `VITE_LAYAM_CLOUD_API_URL` / `VITE_FIREBASE_PROJECT_ID` are unset or unreachable, `layamCloudApi.ts` degrades cleanly to local persisted storage (`layam-player-storage`).
- **Environment Separation**:
  - **Development**: Firebase Local Emulator Suite (`firebase.json` — Auth `9099`, Functions `5001`, Firestore `8080`, UI `4000`).
  - **Production**: Environment-injected `VITE_FIREBASE_*` public config only. No service-account JSON keys or private secrets are bundled in desktop or mobile builds.

## 2. Architecture
`Frontend (layamCloudApi.ts) → HTTPS Cloud Functions API (functions/src/index.ts) → Firebase Auth / Cloud Firestore`

### Services Used
- **Firebase Authentication**: Verifies user ID tokens (`Bearer <idToken>`) for private preference/playlist sync.
- **Cloud Firestore**: Stores user preferences (`users/{uid}/preferences/default`), optional synced playlists (`users/{uid}/playlists/{id}`), feedback (`feedback/{id}`), and read-only config (`app_config/{id}`).
- **Cloud Functions v2**: Handles `/health`, `/config`, `/app/version`, `/feedback`, `/user/preferences`, and `/user/playlists` with per-IP rate limiting and strict payload validation.
- **Firebase App Check (Desktop Strategy)**: Because standard browser reCAPTCHA v3 attestation is unavailable inside Tauri WebView2 (`tauri://localhost`), desktop clients rely on Firebase Auth ID tokens for private writes and Cloud Functions rate-limiting for public routes, or custom-token exchange if App Check enforcement is enabled later.
