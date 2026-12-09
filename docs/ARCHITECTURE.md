# LAYAM Architecture

## High-Level Overview
LAYAM uses a decoupled three-plane architecture so local audio playback never depends on cloud connectivity:

1. **Frontend (`frontend/src/`)**: React 19 + TypeScript + Zustand (`playerStore.ts`) + Tailwind CSS v4 + Three.js (`FluidShaderCanvas.tsx`, `ImmersiveVisualizer.tsx`).
2. **Desktop Audio & Media Sidecar (`backend/rust-desktop/src/`)**:
   - `audio/engine.rs`: Symphonia decoder -> `EqBank` (`biquad`) -> lock-free `HeapRb` -> `cpal` WASAPI output + `rustfft` spectrum bins.
   - `library/mod.rs`: `lofty` metadata tag scanner for local folders.
   - `media_server.rs`: Loopback HTTP range server (`127.0.0.1:<port>`) for `/api/yt/resolve`, `/api/yt/resolve-video`, `/api/yt/stream`, and bounded disk caching.
   - `discord_rpc.rs`: Discord Rich Presence IPC integration.
3. **Optional Cloud Layer (`functions/`, `frontend/src/services/cloud/`)**:
   - Firebase Cloud Functions + Firestore for `/health`, `/config`, `/app/version`, `/feedback`, `/user/preferences`, and `/user/playlists`.
   - See [`docs/cloud/FIREBASE_ARCHITECTURE.md`](cloud/FIREBASE_ARCHITECTURE.md) and [`docs/cloud/API_REFERENCE.md`](cloud/API_REFERENCE.md) for API details.
