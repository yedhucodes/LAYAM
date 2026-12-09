# Contributing to LAYAM

Thank you for your interest in contributing to **LAYAM**.

## Development Setup

1. **Fork & Clone**
   ```powershell
   git clone https://github.com/yedhucodes/LAYAM.git
   cd LAYAM
   ```
2. **Frontend Development**
   ```powershell
   cd frontend
   npm.cmd install
   npm.cmd run dev
   ```
3. **Verification Commands**
   ```powershell
   cd frontend
   npm.cmd run build
   npm.cmd test
   ```
   If you modify Rust code in `backend/rust-desktop/`:
   ```powershell
   cd backend\rust-desktop
   cargo check --tests
   cargo test
   ```

## Pull Request Guidelines
- Create a dedicated branch from `main` (e.g., `feat/short-description` or `fix/short-description`).
- Keep changes focused and preserve existing offline-first local playback behavior.
- Never commit private credentials, API keys, or Firebase service-account JSON files.
- Ensure `npm.cmd run build` and `npm.cmd test` pass before submitting your pull request.
