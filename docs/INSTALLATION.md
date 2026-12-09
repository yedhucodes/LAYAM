# Installation Guide

## 1. Windows Desktop
- **Prebuilt Installer**: Run `release/LAYAM_1.0.0_x64-setup.exe`.
- **Prerequisites for Building from Source**:
  - Node.js & npm
  - Rustup & Cargo
  - Microsoft Visual Studio C++ Build Tools (MSVC)
  - Optional: `ffmpeg` and `yt-dlp` for local media streaming
- **Build Command**:
  ```powershell
  cd frontend
  npm.cmd install
  cd ..\backend\rust-desktop
  cargo tauri build
  ```
  Outputs are written to `backend/rust-desktop/target/release/bundle/`.

## 2. Android (Capacitor)
- **Prebuilt APK**: Install `release/LAYAM-v1.0.0-android.apk`.
- **Source Project**: Located in `frontend/android/` (configured via `frontend/capacitor.config.ts`).

## 3. Web Development Preview
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```
The Vite dev server runs at `http://localhost:1420/` and includes local `/api/yt/*` streaming endpoints.

## 4. Linux & macOS
Desktop bundle targets for Linux and macOS are not yet configured in `backend/rust-desktop/tauri.conf.json`.
