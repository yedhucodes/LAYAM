# Playback iteration: December 2026

## Implemented

- Next, autoplay, crossfade, and standby preparation share the same queue selection rule. The explicit queue takes priority over recommendations.
- Browser and routed audio prepare the next playable source in the standby audio element. At a natural track end, playback promotes that element without resetting its source.
- Crossfade defaults to off for new installations. Existing saved preferences are preserved. The standby source is reused when crossfade is enabled.
- Cached media and seek requests now validate byte ranges. The Windows stream server returns `416` for invalid ranges and can proxy a seek into an uncached audio source when the upstream supports ranges.
- Playback timings and rebuffer events are stored locally in a bounded log and can be exported from Settings.
- Video palette updates and several player panels use narrower store subscriptions to reduce render work during playback.

## Verification

- `cd frontend && npm test`: 60 tests across 19 files passed.
- `cd frontend && npm run build`: TypeScript and production bundle passed.
- `cd backend/rust-desktop && cargo test --lib`: 10 tests passed.
- `cd frontend && npm run test:e2e`: one browser test passed using two generated WAV files; the second track was loaded before the first ended and began within 100 ms of the end event without a reload. On Windows, start `npm run dev` first; the test uses the existing server on port 1420 and installed Microsoft Edge. Other platforms start a Vite test server on port 1433.

## Release boundaries

- The Windows native local audio engine still starts a new decoder/output stream for each track. The standby audio element improves browser and routed audio, but does not make native local playback gapless.
- First play of an uncached online source still depends on remote lookup and `yt-dlp` startup. Standby preparation improves subsequent tracks only when a route and playable media become available in time.
- A production browser deployment needs a hosted media service for the `/api/yt/*` endpoints; Vite supplies these only in development. Streaming rights and provider terms need review before public deployment.
- The browser test measures `playing` events, which are a useful handoff proxy rather than an acoustic measurement of the first audible sample.
