import { LyricsLine } from "../types/music";

const LRC_LINE_RE = /^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/;

/**
 * Parses standard `.lrc` formatted lyrics into sorted `{ timeSec, text }` lines.
 */
export function parseLrc(lrcText: string): LyricsLine[] {
  const lines: LyricsLine[] = [];
  for (const raw of lrcText.split(/\r?\n/)) {
    const m = raw.trim().match(LRC_LINE_RE);
    if (!m) continue;
    const min = Number(m[1]);
    const sec = Number(m[2]);
    const msStr = (m[3] ?? "0").padEnd(3, "0").slice(0, 3);
    const ms = Number(msStr) / 1000;
    const text = m[4].trim();
    if (!text) continue;
    lines.push({ timeSec: min * 60 + sec + ms, text });
  }
  return lines.sort((a, b) => a.timeSec - b.timeSec);
}

const lyricsCache = new Map<string, LyricsLine[]>();

export async function fetchSyncedLyrics(
  artist: string,
  title: string
): Promise<LyricsLine[]> {
  const cleanTitle = title.replace(/\s*\(From\s+"[^"]+"\)/i, "").trim();
  const primaryArtist = artist.split(",")[0].trim();
  const key = `${primaryArtist.toLowerCase()}|${cleanTitle.toLowerCase()}`;

  const cached = lyricsCache.get(key);
  if (cached) return cached;

  try {
    const params = new URLSearchParams({
      artist_name: primaryArtist,
      track_name: cleanTitle,
    });
    const resp = await fetch(`https://lrclib.net/api/get?${params.toString()}`);
    if (resp.ok) {
      const json = (await resp.json()) as {
        syncedLyrics?: string | null;
        plainLyrics?: string | null;
      };
      if (json.syncedLyrics) {
        const parsed = parseLrc(json.syncedLyrics);
        if (parsed.length > 0) {
          lyricsCache.set(key, parsed);
          return parsed;
        }
      }
      if (json.plainLyrics) {
        const plain = json.plainLyrics
          .split(/\r?\n/)
          .map((t) => t.trim())
          .filter(Boolean)
          .map((text, idx) => ({ timeSec: idx * 8, text }));
        if (plain.length > 0) {
          lyricsCache.set(key, plain);
          return plain;
        }
      }
    }
  } catch {
    // Fall through to clean empty state
  }

  return [{ timeSec: 0, text: `No synced lyrics found for "${cleanTitle}".` }];
}
