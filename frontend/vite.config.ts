import { defineConfig, Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { Innertube } from "youtubei.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import net from "node:net";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

function resolveYtDlpBin(): string {
  const localApp = process.env.LOCALAPPDATA || "";
  const candidates = [
    path.join(localApp, "Microsoft", "WinGet", "Links", "yt-dlp.exe"),
    path.join(
      localApp,
      "Microsoft",
      "WinGet",
      "Packages",
      "yt-dlp.yt-dlp_Microsoft.Winget.Source_8wekyb3d8bbwe",
      "yt-dlp.exe"
    ),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return "yt-dlp";
}

const AUDIO_CACHE_DIR = path.join(os.tmpdir(), "glarva-audio-cache");

function ensureCacheDir(): void {
  fs.mkdirSync(AUDIO_CACHE_DIR, { recursive: true });
}

function clearAudioCache(): void {
  try {
    if (fs.existsSync(AUDIO_CACHE_DIR)) {
      fs.rmSync(AUDIO_CACHE_DIR, { recursive: true, force: true });
    }
  } catch {
    // Best-effort cleanup on exit
  }
}

let cleanupRegistered = false;
function registerExitCleanup(): void {
  if (cleanupRegistered) return;
  cleanupRegistered = true;
  ensureCacheDir();
  for (const sig of ["exit", "SIGINT", "SIGTERM", "SIGHUP"] as const) {
    process.on(sig, () => {
      clearAudioCache();
      if (sig !== "exit") process.exit(0);
    });
  }
}

let innertubePromise: Promise<Innertube> | null = null;
function getInnertube(): Promise<Innertube> {
  if (!innertubePromise) {
    innertubePromise = Innertube.create();
  }
  return innertubePromise;
}

const CLIENT_CHAIN: Array<{
  client: "IOS" | "ANDROID_VR" | "TV_EMBEDDED";
  ua: string;
}> = [
  {
    client: "IOS",
    ua: "com.google.ios.youtube/19.29.1 (iPhone16,2; U; CPU iOS 17_5_1 like Mac OS X)",
  },
  {
    client: "ANDROID_VR",
    ua: "com.google.android.apps.youtube.vr.oculus/1.57.29 (Linux; U; Android 12L; Quest 3 Build/SQ3A.220605.009.A1) gzip",
  },
  {
    client: "TV_EMBEDDED",
    ua: "Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/76.0.3809.109 TV Safari/537.36",
  },
];

const audioUrlCache = new Map<
  string,
  { url: string; mimeType: string; contentLength: number; ua: string; expiresAt: number }
>();

const inFlightDownloads = new Map<string, Promise<string | null>>();

async function getDirectAudioUrl(
  videoId: string,
  forceRefresh = false
): Promise<{ url: string; mimeType: string; contentLength: number; ua: string } | null> {
  const cached = audioUrlCache.get(videoId);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const yt = await getInnertube();

  for (const { client, ua } of CLIENT_CHAIN) {
    try {
      const info = await yt.getBasicInfo(videoId, { client });
      const formats = info.streaming_data?.adaptive_formats ?? [];
      const audioFormats = formats
        .filter((f) => f.mime_type?.startsWith("audio/") && Boolean(f.url))
        .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));

      const best =
        audioFormats.find((f) => f.mime_type?.includes("audio/mp4")) ??
        audioFormats[0];

      if (best?.url) {
        const entry = {
          url: best.url,
          mimeType: best.mime_type?.split(";")[0] || "audio/mp4",
          contentLength: Number(best.content_length ?? 0),
          ua,
          expiresAt: Date.now() + 10 * 60 * 1000,
        };
        audioUrlCache.set(videoId, entry);
        return entry;
      }
    } catch {
      // Fall through to next client in BitChord-style chain
    }
  }

  return null;
}

function mimeFromExt(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".webm") return "audio/webm";
  if (ext === ".opus" || ext === ".ogg") return "audio/ogg";
  if (ext === ".mp3") return "audio/mpeg";
  if (ext === ".mp4") return "video/mp4";
  return "audio/mp4";
}

function findCachedAudioFile(safeId: string): string | null {
  if (!fs.existsSync(AUDIO_CACHE_DIR)) return null;
  const match = fs
    .readdirSync(AUDIO_CACHE_DIR)
    .find((f) => f.startsWith(`${safeId}.`) && !f.endsWith(".part") && !f.includes("_vid_"));
  if (!match) return null;
  const full = path.join(AUDIO_CACHE_DIR, match);
  return fs.statSync(full).size > 0 ? full : null;
}

/**
 * Downloads the full track into the temporary disk cache using `yt-dlp`
 * preserving its real container/MIME type so seeking works reliably.
 */
async function downloadToCache(videoId: string): Promise<string | null> {
  ensureCacheDir();
  const safeId = videoId.replace(/[^a-zA-Z0-9_-]/g, "");
  const existingFile = findCachedAudioFile(safeId);
  if (existingFile) return existingFile;

  const existing = inFlightDownloads.get(safeId);
  if (existing) return existing;

  const task = (async () => {
    try {
      const bin = resolveYtDlpBin();
      const tmpTemplate = path.join(AUDIO_CACHE_DIR, `${safeId}.%(ext)s`);
      await execFileAsync(
        bin,
        [
          "--js-runtimes",
          "node",
          "-N",
          "8",
          "-f",
          "bestaudio[ext=webm]/bestaudio[ext=m4a]/bestaudio",
          "--no-playlist",
          "--no-part",
          "-o",
          tmpTemplate,
          `https://www.youtube.com/watch?v=${safeId}`,
        ],
        { timeout: 60000 }
      );

      return findCachedAudioFile(safeId);
    } catch (err) {
      console.error("[glarva-cache] yt-dlp download error:", err);
      return null;
    } finally {
      inFlightDownloads.delete(safeId);
    }
  })();

  inFlightDownloads.set(safeId, task);
  return task;
}

function parseViewCount(viewText: string | undefined): number {
  if (!viewText) return 0;
  const clean = viewText.toLowerCase().replace(/,/g, "").trim();
  const m = clean.match(/([\d.]+)\s*([kmb])?/);
  if (!m) return 0;
  const num = parseFloat(m[1]);
  if (Number.isNaN(num)) return 0;
  if (m[2] === "b") return num * 1_000_000_000;
  if (m[2] === "m") return num * 1_000_000;
  if (m[2] === "k") return num * 1_000;
  return num;
}

function cleanTrackTitle(title: string): string {
  return title
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/\s*-\s*(version.*|duet|acoustic|remastered.*|from\s+.*)$/i, "")
    .trim();
}
function resolveFfmpegDir(): string | null {
  const localApp = process.env.LOCALAPPDATA || "";
  const wingetPkg = path.join(localApp, "Microsoft", "WinGet", "Packages");
  if (!fs.existsSync(wingetPkg)) return null;
  for (const dir of fs.readdirSync(wingetPkg)) {
    if (dir.toLowerCase().includes("ffmpeg")) {
      const binDir = path.join(wingetPkg, dir);
      const stack = [binDir];
      while (stack.length > 0) {
        const cur = stack.pop()!;
        for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
          if (entry.isFile() && entry.name.toLowerCase() === "ffmpeg.exe") {
            return cur;
          }
          if (entry.isDirectory()) stack.push(path.join(cur, entry.name));
        }
      }
    }
  }
  return null;
}

async function downloadVideoToCache(
  videoId: string,
  maxHeight: number
): Promise<string | null> {
  ensureCacheDir();
  const safeId = videoId.replace(/[^a-zA-Z0-9_-]/g, "");
  const key = `${safeId}_vid_${maxHeight}`;
  const outPath = path.join(AUDIO_CACHE_DIR, `${key}.mp4`);
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 0) {
    return outPath;
  }

  const existing = inFlightDownloads.get(key);
  if (existing) return existing;

  const task = (async () => {
    try {
      const bin = resolveYtDlpBin();
      const ffDir = resolveFfmpegDir();
      const needsMux = maxHeight > 720 && Boolean(ffDir);
      const args = [
        "--js-runtimes",
        "node",
        "-N",
        "8",
        "-f",
        needsMux
          ? `bestvideo[height<=${maxHeight}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<=${maxHeight}]+bestaudio/best[height<=${maxHeight}]/18`
          : `best[height<=${maxHeight}][ext=mp4][acodec!=none][vcodec!=none]/best[ext=mp4][acodec!=none][vcodec!=none]/18`,
        "--no-playlist",
        "--no-part",
        ...(needsMux && ffDir ? ["--ffmpeg-location", ffDir, "--merge-output-format", "mp4"] : []),
        "-o",
        outPath,
        `https://www.youtube.com/watch?v=${safeId}`,
      ];
      await execFileAsync(bin, args, { timeout: 120000 });
      return fs.existsSync(outPath) && fs.statSync(outPath).size > 0 ? outPath : null;
    } catch (err) {
      console.error("[glarva-video] yt-dlp download error:", err);
      return null;
    } finally {
      inFlightDownloads.delete(key);
    }
  })();

  inFlightDownloads.set(key, task);
  return task;
}

function ytAudioResolverPlugin(): Plugin {
  return {
    name: "glarva-audio-resolver",
    configureServer(server) {
      clearAudioCache();
      registerExitCleanup();
      server.httpServer?.on("close", () => clearAudioCache());

      server.middlewares.use("/api/yt/resolve", async (req, res) => {
        try {
          const url = new URL(req.url || "/", "http://localhost");
          const artist = url.searchParams.get("artist") || "";
          const title = url.searchParams.get("title") || "";
          const targetDuration = Number(url.searchParams.get("duration") || "0");
          const primaryArtist = artist.split(",")[0]?.trim() || "";
          const query = `${title} ${primaryArtist}`.trim();

          const yt = await getInnertube();

          let candidates: Array<{
            id: string;
            title: string;
            channel: string;
            durationSec: number;
            isMusicSong: boolean;
          }> = [];

          try {
            const musicSearch = await yt.music.search(query, { type: "song" });
            const shelf = musicSearch.songs?.contents ?? [];
            candidates = shelf
              .map((item) => {
                const rec = item as unknown as {
                  id?: string;
                  title?: string;
                  artists?: Array<{ name?: string }>;
                  duration?: { seconds?: number };
                };
                return {
                  id: rec.id ?? "",
                  title: rec.title ?? "",
                  channel: rec.artists?.map((a) => a.name).join(", ") ?? "",
                  durationSec: rec.duration?.seconds ?? 0,
                  isMusicSong: true,
                };
              })
              .filter((c) => Boolean(c.id) && c.durationSec > 45);
          } catch {
            // Fallback to standard video search
          }

          if (candidates.length === 0) {
            const search = await yt.search(`${query} official audio`, {
              type: "video",
            });
            candidates = (search.videos ?? [])
              .map((v) => {
                const rec = v as unknown as {
                  id?: string;
                  title?: { text?: string };
                  author?: { name?: string };
                  duration?: { seconds?: number };
                };
                return {
                  id: rec.id ?? "",
                  title: rec.title?.text ?? "",
                  channel: rec.author?.name ?? "",
                  durationSec: rec.duration?.seconds ?? 0,
                  isMusicSong: false,
                };
              })
              .filter(
                (v) =>
                  Boolean(v.id) &&
                  v.durationSec > 60 &&
                  !v.title.toLowerCase().includes("#shorts")
              );
          }

          let best = candidates[0];
          let bestScore = -9999;
          const lowerTitle = title.toLowerCase();

          for (const c of candidates.slice(0, 8)) {
            let score = c.isMusicSong ? 120 : 100;
            if (targetDuration > 0 && c.durationSec > 0) {
              score -= Math.min(60, Math.abs(c.durationSec - targetDuration) * 2);
            }
            const lt = c.title.toLowerCase();
            const lc = c.channel.toLowerCase();
            if (lt.includes("official audio") || lc.endsWith("- topic")) {
              score += 25;
            }
            if (lt.includes(lowerTitle)) score += 15;
            for (const p of ["live", "cover", "remix", "slowed", "10 hour"]) {
              if (lt.includes(p) && !lowerTitle.includes(p)) score -= 35;
            }
            if (score > bestScore) {
              bestScore = score;
              best = c;
            }
          }

          res.setHeader("Content-Type", "application/json");
          if (best) {
            // Kick off background download into temp cache immediately
            void downloadToCache(best.id);
            res.end(
              JSON.stringify({
                videoId: best.id,
                streamUrl: `/api/yt/stream?id=${encodeURIComponent(best.id)}`,
                title: best.title,
                score: bestScore,
              })
            );
            return;
          }

          res.statusCode = 404;
          res.end(JSON.stringify({ error: "No full-length YouTube audio found" }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: String(err) }));
        }
      });

      server.middlewares.use("/api/yt/search", async (req, res) => {
        try {
          const url = new URL(req.url || "/", "http://localhost");
          const q = (url.searchParams.get("q") || "").trim();
          res.setHeader("Content-Type", "application/json");
          if (!q) {
            res.end(JSON.stringify({ tracks: [] }));
            return;
          }

          const yt = await getInnertube();
          const tracks: Array<Record<string, unknown>> = [];

          try {
            const musicRes = await yt.music.search(q, { type: "song" });
            for (const item of (musicRes.songs?.contents ?? []).slice(0, 12)) {
              const rec = item as unknown as {
                id?: string;
                title?: string;
                artists?: Array<{ name?: string }>;
                album?: { name?: string };
                duration?: { seconds?: number };
                thumbnail?: { contents?: Array<{ url?: string }> };
                thumbnails?: Array<{ url?: string }>;
              };
              if (!rec.id) continue;
            const dur = rec.duration?.seconds ?? 200;
            if (dur < 45 || dur > 600) continue;
              const thumb =
                rec.thumbnail?.contents?.[0]?.url ??
                rec.thumbnails?.at(-1)?.url ??
                `https://i.ytimg.com/vi/${rec.id}/hqdefault.jpg`;
              tracks.push({
                id: `yt-${rec.id}`,
                title: rec.title ?? q,
                artist: rec.artists?.map((a) => a.name).join(", ") || "YouTube Music",
                album: rec.album?.name || "YouTube Music • Ad-Free",
                durationSec: rec.duration?.seconds ?? 210,
                coverUrl: thumb,
                accentColors: ["#38bdf8", "#8b5cf6", "#ec4899"],
                source: "youtube",
                sourceUri: `yt://${rec.id}`,
                quality: {
                  codec: "OPUS",
                  sampleRateHz: 48000,
                  bitrateKbps: 160,
                  lossless: false,
                },
                liked: false,
              });
            }
          } catch {
            // Fallback to video search
          }

          if (tracks.length === 0) {
            const vidRes = await yt.search(`${q} official audio`, { type: "video" });
            for (const v of (vidRes.videos ?? []).slice(0, 10)) {
              const rec = v as unknown as {
                id?: string;
                title?: { text?: string };
                author?: { name?: string };
                duration?: { seconds?: number };
                thumbnails?: Array<{ url?: string }>;
              };
              if (!rec.id || (rec.duration?.seconds ?? 0) <= 45) continue;
              tracks.push({
                id: `yt-${rec.id}`,
                title: rec.title?.text ?? q,
                artist: rec.author?.name ?? "YouTube Music",
                album: "YouTube • Ad-Free",
                durationSec: rec.duration?.seconds ?? 210,
                coverUrl:
                  rec.thumbnails?.at(-1)?.url ??
                  `https://i.ytimg.com/vi/${rec.id}/hqdefault.jpg`,
                accentColors: ["#38bdf8", "#8b5cf6", "#ec4899"],
                source: "youtube",
                sourceUri: `yt://${rec.id}`,
                quality: {
                  codec: "OPUS",
                  sampleRateHz: 48000,
                  bitrateKbps: 160,
                  lossless: false,
                },
                liked: false,
              });
            }
          }

          res.end(JSON.stringify({ tracks }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ tracks: [], error: String(err) }));
        }
      });

      server.middlewares.use("/api/yt/home", async (_req, res) => {
        try {
          res.setHeader("Content-Type", "application/json");
          const yt = await getInnertube();
          const musicRes = await yt.music.search("Top Global Hits 2026", {
            type: "song",
          });
          const tracks: Array<Record<string, unknown>> = [];
          for (const item of (musicRes.songs?.contents ?? []).slice(0, 12)) {
            const rec = item as unknown as {
              id?: string;
              title?: string;
              artists?: Array<{ name?: string }>;
              album?: { name?: string };
              duration?: { seconds?: number };
              thumbnail?: { contents?: Array<{ url?: string }> };
              thumbnails?: Array<{ url?: string }>;
            };
            if (!rec.id) continue;
            const dur = rec.duration?.seconds ?? 200;
            if (dur < 45 || dur > 600) continue;
            const thumb =
              rec.thumbnail?.contents?.[0]?.url ??
              rec.thumbnails?.at(-1)?.url ??
              `https://i.ytimg.com/vi/${rec.id}/hqdefault.jpg`;
            tracks.push({
              id: `yt-${rec.id}`,
              title: rec.title ?? "Untitled",
              artist: rec.artists?.map((a) => a.name).join(", ") || "YouTube Music",
              album: rec.album?.name || "YouTube Music",
              durationSec: rec.duration?.seconds ?? 200,
              coverUrl: thumb,
              accentColors: ["#f4f4f5", "#a1a1aa", "#52525b"],
              source: "youtube",
              sourceUri: `yt://${rec.id}`,
              quality: {
                codec: "OPUS",
                sampleRateHz: 48000,
                bitrateKbps: 160,
                lossless: false,
              },
              liked: false,
            });
          }
          res.end(JSON.stringify({ tracks }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ tracks: [], error: String(err) }));
        }
      });

      server.middlewares.use("/api/yt/discover", async (req, res) => {
        try {
          res.setHeader("Content-Type", "application/json");
          const url = new URL(req.url || "/", "http://localhost");
          const genresParam = (url.searchParams.get("genres") || "").trim();
          const artistsParam = (url.searchParams.get("artists") || "").trim();

          const genreQueries: Record<string, string> = {
            pop: "Top Global Pop Hits 2026",
            hiphop: "Hip Hop Rap Trending Songs",
            malayalam: "Malayalam Hit Songs",
            desi: "Bollywood Hindi Trending Songs",
            lofi: "Lofi Chill Beats Study",
            electronic: "Electronic Synthwave House Music",
            rnb: "R&B Soul Smooth Vibes",
            rock: "Alternative Indie Rock Songs",
            acoustic: "Acoustic Unplugged Indie Songs",
            phonk: "Phonk Gym Workout Bass Music",
          };

          const genreSeeds = genresParam
            .split(",")
            .map((g) => g.trim().toLowerCase())
            .filter(Boolean)
            .slice(0, 3)
            .map((g) => ({ tag: g, q: genreQueries[g] || `${g} hit songs` }));

          const artistSeeds = artistsParam
            .split(",")
            .map((a) => a.trim())
            .filter(Boolean)
            .slice(0, 2)
            .map((a) => ({ tag: "", q: `${a} mix songs` }));

          const seeds =
            genreSeeds.length > 0 || artistSeeds.length > 0
              ? [...genreSeeds, ...artistSeeds]
              : [{ tag: "pop", q: "Top Global Hits 2026" }];

          const yt = await getInnertube();
          const results = await Promise.all(
            seeds.map(async (seed) => {
              try {
                const musicRes = await yt.music.search(seed.q, { type: "song" });
                return { tag: seed.tag, items: (musicRes.songs?.contents ?? []).slice(0, 8) };
              } catch {
                return { tag: seed.tag, items: [] };
              }
            })
          );

          const seen = new Set<string>();
          const tracks: Array<Record<string, unknown>> = [];
          for (const batch of results) {
            for (const item of batch.items) {
              const rec = item as unknown as {
                id?: string;
                title?: string;
                artists?: Array<{ name?: string }>;
                album?: { name?: string };
                duration?: { seconds?: number };
                thumbnail?: { contents?: Array<{ url?: string }> };
                thumbnails?: Array<{ url?: string }>;
              };
              if (!rec.id || seen.has(rec.id)) continue;
              seen.add(rec.id);
              const thumb =
                rec.thumbnail?.contents?.[0]?.url ??
                rec.thumbnails?.at(-1)?.url ??
                `https://i.ytimg.com/vi/${rec.id}/hqdefault.jpg`;
              tracks.push({
                id: `yt-${rec.id}`,
                title: rec.title ?? "Untitled",
                artist: rec.artists?.map((a) => a.name).join(", ") || "YouTube Music",
                album: rec.album?.name || "YouTube Music",
                durationSec: rec.duration?.seconds ?? 200,
                coverUrl: thumb,
                accentColors: ["#f4f4f5", "#a1a1aa", "#52525b"],
                source: "youtube",
                sourceUri: `yt://${rec.id}`,
                genreTag: batch.tag || undefined,
                quality: {
                  codec: "OPUS",
                  sampleRateHz: 48000,
                  bitrateKbps: 160,
                  lossless: false,
                },
                liked: false,
              });
            }
          }
          res.end(JSON.stringify({ tracks }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ tracks: [], error: String(err) }));
        }
      });

      server.middlewares.use("/api/yt/related", async (req, res) => {
        try {
          res.setHeader("Content-Type", "application/json");
          const url = new URL(req.url || "/", "http://localhost");
          const videoId = (url.searchParams.get("videoId") || "").trim();
          const title = (url.searchParams.get("title") || "").trim();
          const artist = (url.searchParams.get("artist") || "").trim();

          const yt = await getInnertube();
          const tracks: Array<Record<string, unknown>> = [];
          const seen = new Set<string>(videoId ? [videoId] : []);

          if (videoId && /^[a-zA-Z0-9_-]{6,}$/.test(videoId)) {
            try {
              const upNext = await yt.music.getUpNext(videoId, true);
              const items = (upNext as unknown as { contents?: Array<Record<string, unknown>> })
                ?.contents ?? [];
              for (const raw of items.slice(0, 12)) {
                const rec = raw as {
                  video_id?: string;
                  id?: string;
                  title?: { text?: string } | string;
                  artists?: Array<{ name?: string }>;
                  byline?: { text?: string };
                  duration?: { seconds?: number };
                  thumbnail?: Array<{ url?: string }>;
                };
                const id = rec.video_id ?? rec.id;
                if (!id || seen.has(id)) continue;
                seen.add(id);
                const resolvedTitle =
                  typeof rec.title === "string" ? rec.title : rec.title?.text ?? "Untitled";
                const resolvedArtist =
                  rec.artists?.map((a) => a.name).join(", ") ||
                  rec.byline?.text ||
                  "YouTube Music";
                tracks.push({
                  id: `yt-${id}`,
                  title: resolvedTitle,
                  artist: resolvedArtist,
                  album: "Song Radio",
                  durationSec: rec.duration?.seconds ?? 200,
                  coverUrl: rec.thumbnail?.at(-1)?.url ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
                  accentColors: ["#f4f4f5", "#a1a1aa", "#52525b"],
                  source: "youtube",
                  sourceUri: `yt://${id}`,
                  quality: {
                    codec: "OPUS",
                    sampleRateHz: 48000,
                    bitrateKbps: 160,
                    lossless: false,
                  },
                  liked: false,
                });
              }
            } catch {
              // Fall through to search fallback below
            }
          }

          if (tracks.length < 4 && (artist || title)) {
            const q = `${artist} ${title} mix`.trim();
            const musicRes = await yt.music.search(q, { type: "song" });
            for (const item of (musicRes.songs?.contents ?? []).slice(0, 10)) {
              const rec = item as unknown as {
                id?: string;
                title?: string;
                artists?: Array<{ name?: string }>;
                album?: { name?: string };
                duration?: { seconds?: number };
                thumbnail?: { contents?: Array<{ url?: string }> };
                thumbnails?: Array<{ url?: string }>;
              };
              if (!rec.id || seen.has(rec.id)) continue;
              seen.add(rec.id);
              const thumb =
                rec.thumbnail?.contents?.[0]?.url ??
                rec.thumbnails?.at(-1)?.url ??
                `https://i.ytimg.com/vi/${rec.id}/hqdefault.jpg`;
              tracks.push({
                id: `yt-${rec.id}`,
                title: rec.title ?? "Untitled",
                artist: rec.artists?.map((a) => a.name).join(", ") || "YouTube Music",
                album: rec.album?.name || "Song Radio",
                durationSec: rec.duration?.seconds ?? 200,
                coverUrl: thumb,
                accentColors: ["#f4f4f5", "#a1a1aa", "#52525b"],
                source: "youtube",
                sourceUri: `yt://${rec.id}`,
                quality: {
                  codec: "OPUS",
                  sampleRateHz: 48000,
                  bitrateKbps: 160,
                  lossless: false,
                },
                liked: false,
              });
            }
          }

          res.end(JSON.stringify({ tracks }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ tracks: [], error: String(err) }));
        }
      });

      server.middlewares.use("/api/yt/resolve-video", async (req, res) => {
        try {
          const url = new URL(req.url || "/", "http://localhost");
          const artist = url.searchParams.get("artist") || "";
          const title = url.searchParams.get("title") || "";
          const targetDuration = Number(url.searchParams.get("duration") || "0");
          const primaryArtist = artist.split(",")[0]?.trim() || "";
          const cleanTitle = cleanTrackTitle(title);
          const query = `${cleanTitle} ${primaryArtist} official video song`.trim();

          const yt = await getInnertube();
          const pool: Array<{
            id: string;
            title: string;
            channel: string;
            durationSec: number;
            views: number;
            fromMusic: boolean;
          }> = [];

          const [searchRes, musicRes] = await Promise.allSettled([
            yt.search(query, { type: "video" }),
            yt.music.search(`${cleanTitle} ${primaryArtist}`, { type: "video" }),
          ]);

          if (searchRes.status === "fulfilled") {
            for (const v of searchRes.value.videos ?? []) {
              const rec = v as unknown as {
                id?: string;
                title?: { text?: string };
                author?: { name?: string };
                duration?: { seconds?: number };
                view_count?: { text?: string };
                short_view_count?: { text?: string };
              };
              if (rec.id && (rec.duration?.seconds ?? 0) > 60) {
                const views = parseViewCount(
                  rec.view_count?.text ?? rec.short_view_count?.text
                );
                pool.push({
                  id: rec.id,
                  title: rec.title?.text ?? "",
                  channel: rec.author?.name ?? "",
                  durationSec: rec.duration?.seconds ?? 0,
                  views,
                  fromMusic: false,
                });
              }
            }
          }

          if (musicRes.status === "fulfilled") {
            for (const item of musicRes.value.videos?.contents ?? []) {
              const rec = item as unknown as {
                id?: string;
                title?: string;
                artists?: Array<{ name?: string }>;
                duration?: { seconds?: number };
              };
              if (rec.id && (rec.duration?.seconds ?? 0) > 60) {
                pool.push({
                  id: rec.id,
                  title: rec.title ?? "",
                  channel: rec.artists?.map((a) => a.name).join(", ") ?? "",
                  durationSec: rec.duration?.seconds ?? 0,
                  views: 5_000,
                  fromMusic: true,
                });
              }
            }
          }

          const titleWords = cleanTitle
            .toLowerCase()
            .split(/\s+/)
            .filter((w) => w.length >= 3);

          let best: (typeof pool)[number] | null = null;
          let bestScore = -9999;

          for (const c of pool.slice(0, 20)) {
            const lt = c.title.toLowerCase();
            const lc = c.channel.toLowerCase();
            if (lt.includes("#shorts") || lc.endsWith("- topic")) continue;

            let score = c.fromMusic ? 105 : 100;

            // Strongly reward high view counts (official movie/music videos have 100K-100M+ views)
            score += Math.log10(c.views + 1) * 14;

            const matchedWords = titleWords.filter((w) =>
              new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(
                c.title
              )
            ).length;
            if (lt.includes(cleanTitle.toLowerCase())) {
              score += 75;
            } else if (titleWords.length > 0) {
              if (matchedWords === titleWords.length) score += 45;
              else if (matchedWords === 0) score -= 120;
              else score += matchedWords * 15 - (titleWords.length - matchedWords) * 25;
            }

            if (targetDuration > 0 && c.durationSec > 0) {
              score -= Math.min(60, Math.abs(c.durationSec - targetDuration) * 1.2);
            }

            if (
              lt.includes("official video") ||
              lt.includes("official music video") ||
              lt.includes("video song") ||
              lt.includes("full video") ||
              lt.includes("hd video")
            ) {
              score += 35;
            }

            for (const label of [
              "sony music",
              "t-series",
              "aditya music",
              "think music",
              "saregama",
              "lahari",
              "zee music",
              "geetha",
              "satyam",
              "manorama",
              "millennium",
              "vevo",
              "official",
            ]) {
              if (lc.includes(label)) {
                score += 35;
                break;
              }
            }

            for (const nonVideo of ["lyric", "lyrical", "audio", "jukebox"]) {
              if (lt.includes(nonVideo) && !cleanTitle.toLowerCase().includes(nonVideo)) {
                score -= 25;
              }
            }

            for (const bad of [
              "starmaker",
              "smule",
              "karaoke",
              "wesing",
              "singing",
              "choreography",
              "dance",
              "promo",
              "teaser",
              "trailer",
              "status",
              "whatsapp",
              "reaction",
              "cover",
              "mashup",
              "remix",
              "slowed",
              "reverb",
            ]) {
              if (
                (lt.includes(bad) || lc.includes(bad)) &&
                !cleanTitle.toLowerCase().includes(bad)
              ) {
                score -= 120;
              }
            }

            if (score > bestScore) {
              bestScore = score;
              best = c;
            }
          }

          res.setHeader("Content-Type", "application/json");
          if (best) {
            // Pre-warm 720p progressive cache immediately while frontend mounts video player
            void downloadVideoToCache(best.id, 720);
            res.end(
              JSON.stringify({
                videoId: best.id,
                title: best.title,
                durationSec: best.durationSec,
                views: best.views,
                score: Math.round(bestScore),
              })
            );
          } else {
            res.statusCode = 404;
            res.end(JSON.stringify({ error: "No matching music video found" }));
          }
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: String(err) }));
        }
      });

      server.middlewares.use("/api/yt/stream", async (req, res) => {
        try {
          const url = new URL(req.url || "/", "http://localhost");
          const videoId = url.searchParams.get("id");
          const quality = url.searchParams.get("quality");
          if (!videoId) {
            res.statusCode = 400;
            res.end("Missing video id");
            return;
          }

          if (quality) {
            const maxH = Number(quality) || 720;
            const safeId = videoId.replace(/[^a-zA-Z0-9_-]/g, "");
            const diskCached = path.join(AUDIO_CACHE_DIR, `${safeId}_vid_${maxH}.mp4`);
            const rawRange = req.headers.range;
            if (
              !fs.existsSync(diskCached) &&
              (!rawRange || String(rawRange).startsWith("bytes=0-"))
            ) {
              // Stream progressive MP4 directly via yt-dlp stdout for faster first-frame playback
              const bin = resolveYtDlpBin();
              const proc = spawn(bin, [
                "--js-runtimes",
                "node",
                "-f",
                `best[height<=${Math.min(maxH, 720)}][ext=mp4][acodec!=none][vcodec!=none]/18`,
                "--no-playlist",
                "-o",
                "-",
                `https://www.youtube.com/watch?v=${safeId}`,
              ]);
              res.statusCode = 200;
              res.setHeader("Content-Type", "video/mp4");
              proc.stdout.pipe(res);
              req.on("close", () => {
                try {
                  proc.kill();
                } catch {
                  // Ignore
                }
              });
              proc.on("error", () => {
                if (!res.headersSent) {
                  res.statusCode = 500;
                  res.end("Video stream failed");
                }
              });
              return;
            }
          } else {
            const safeId = videoId.replace(/[^a-zA-Z0-9_-]/g, "");
            const rawRange = req.headers.range;
            if (
              !findCachedAudioFile(safeId) &&
              (!rawRange || String(rawRange).startsWith("bytes=0-"))
            ) {
              void downloadToCache(videoId);
              const bin = resolveYtDlpBin();
              const proc = spawn(bin, [
                "--js-runtimes",
                "node",
                "-f",
                "bestaudio[ext=webm]/bestaudio[ext=m4a]/bestaudio",
                "--no-playlist",
                "-o",
                "-",
                `https://www.youtube.com/watch?v=${safeId}`,
              ]);
              res.statusCode = 200;
              res.setHeader("Content-Type", "audio/webm");
              proc.stdout.pipe(res);
              req.on("close", () => {
                try {
                  proc.kill();
                } catch {
                  // Ignore
                }
              });
              proc.on("error", () => {
                if (!res.headersSent) {
                  res.statusCode = 500;
                  res.end("Audio stream failed");
                }
              });
              return;
            }
          }

          const cachedFile = quality
            ? await downloadVideoToCache(videoId, Number(quality) || 720)
            : await downloadToCache(videoId);
          if (!cachedFile || !fs.existsSync(cachedFile)) {
            res.statusCode = 404;
            res.end("Media cache failed");
            return;
          }

          const stat = fs.statSync(cachedFile);
          const total = stat.size;
          const rawRange = req.headers.range;

          res.setHeader(
            "Content-Type",
            quality ? "video/mp4" : mimeFromExt(cachedFile)
          );
          res.setHeader("Accept-Ranges", "bytes");

          if (rawRange) {
            const m = String(rawRange).match(/bytes=(\d+)-(\d*)/);
            const start = m ? Number(m[1]) : 0;
            const end = m?.[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
            res.statusCode = 206;
            res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
            res.setHeader("Content-Length", String(end - start + 1));
            fs.createReadStream(cachedFile, { start, end }).pipe(res);
          } else {
            res.statusCode = 200;
            res.setHeader("Content-Length", String(total));
            fs.createReadStream(cachedFile).pipe(res);
          }
        } catch {
          if (!res.headersSent) res.statusCode = 500;
          res.end();
        }
      });

      server.middlewares.use("/api/discord/rpc", async (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }
        res.setHeader("Content-Type", "application/json");
        try {
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(Buffer.from(c));
          const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
            action?: "update" | "clear";
            clientId?: string;
            details?: string;
            state?: string;
            activityType?: "listening" | "watching";
            largeImage?: string;
            largeText?: string;
            smallImage?: string;
            smallText?: string;
            startTs?: number;
            endTs?: number;
            buttonLabel?: string;
            buttonUrl?: string;
          };

          const clientId = (body.clientId || "").trim();
          if (!clientId) {
            res.end(JSON.stringify({ ok: false, reason: "Missing Discord Client ID" }));
            return;
          }

          const encodeFrame = (op: number, data: unknown) => {
            const json = Buffer.from(JSON.stringify(data), "utf8");
            const header = Buffer.alloc(8);
            header.writeUInt32LE(op, 0);
            header.writeUInt32LE(json.length, 4);
            return Buffer.concat([header, json]);
          };

          const tryPipe = (pipeIdx: number): Promise<boolean> =>
            new Promise((resolve) => {
              const pipePath = `\\\\.\\pipe\\discord-ipc-${pipeIdx}`;
              const sock = net.connect(pipePath);
              const timer = setTimeout(() => {
                sock.destroy();
                resolve(false);
              }, 1200);

              sock.on("error", () => {
                clearTimeout(timer);
                resolve(false);
              });

              sock.on("connect", () => {
                sock.write(encodeFrame(0, { v: 1, client_id: clientId }));
                const isClear = body.action === "clear";
                const activity = isClear
                  ? undefined
                  : {
                      type: body.activityType === "watching" ? 3 : 2,
                      details: body.details?.slice(0, 128),
                      state: body.state?.slice(0, 128),
                      assets: {
                        large_image: body.largeImage || "layam_cover",
                        large_text: body.largeText || "LAYAM",
                        small_image: body.smallImage || "layam_badge",
                        small_text: body.smallText || "LAYAM Lossless",
                      },
                      ...(body.startTs && body.endTs
                        ? { timestamps: { start: body.startTs, end: body.endTs } }
                        : {}),
                      ...(body.buttonLabel && body.buttonUrl
                        ? { buttons: [{ label: body.buttonLabel, url: body.buttonUrl }] }
                        : {}),
                    };

                setTimeout(() => {
                  sock.write(
                    encodeFrame(1, {
                      cmd: "SET_ACTIVITY",
                      args: { pid: process.pid, ...(activity ? { activity } : {}) },
                      nonce: `${Date.now()}`,
                    })
                  );
                  setTimeout(() => {
                    clearTimeout(timer);
                    sock.end();
                    resolve(true);
                  }, 150);
                }, 80);
              });
            });

          let sent = false;
          for (let i = 0; i < 3; i++) {
            if (await tryPipe(i)) {
              sent = true;
              break;
            }
          }
          res.end(
            JSON.stringify(
              sent
                ? { ok: true }
                : { ok: false, reason: "Discord desktop client not detected" }
            )
          );
        } catch (err) {
          res.end(JSON.stringify({ ok: false, reason: String(err) }));
        }
      });
    },
  };
}

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [react(), tailwindcss(), ytAudioResolverPlugin()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || true,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  build: {
    target: "esnext",
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-react": ["react", "react-dom"],
          "vendor-motion": ["motion"],
          "vendor-icons": ["lucide-react"],
          "vendor-state": ["zustand"],
        },
      },
    },
  },
});
