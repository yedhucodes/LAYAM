import { invoke } from "@tauri-apps/api/core";
import { MediaKind, Track } from "../types/music";
import { isTauriRuntime } from "./tauriBridge";

export interface DiscordPresencePayload {
  clientId: string;
  details: string;
  state: string;
  activityType: "listening" | "watching";
  largeImage: string;
  largeText: string;
  smallImage: string;
  smallText: string;
  startTs?: number;
  endTs?: number;
  buttonLabel?: string;
  buttonUrl?: string;
}

export function buildDiscordPresencePayload(opts: {
  clientId: string;
  track: Track;
  isPlaying: boolean;
  positionSec: number;
  durationSec: number;
  mediaMode: MediaKind;
  nowMs?: number;
}): DiscordPresencePayload {
  const { clientId, track, isPlaying, positionSec, durationSec, mediaMode, nowMs = Date.now() } = opts;

  const qualityText = track.quality.lossless
    ? `${track.quality.codec} ${track.quality.bitDepth ?? 24}b/${Math.round(
        track.quality.sampleRateHz / 1000
      )}k`
    : track.source === "youtube"
      ? "YT Ad-Free"
      : "Spotify → YT";

  const isOnlineArtwork =
    track.coverUrl.startsWith("http://") || track.coverUrl.startsWith("https://");

  let startTs: number | undefined;
  let endTs: number | undefined;
  if (isPlaying && durationSec > 0) {
    const nowSec = Math.floor(nowMs / 1000);
    const clampedPos = Math.max(0, Math.min(durationSec, Math.floor(positionSec)));
    startTs = nowSec - clampedPos;
    endTs = startTs + Math.ceil(durationSec);
  }

  return {
    clientId: clientId.trim(),
    details: track.title || "LAYAM",
    state: `${track.artist || "Unknown Artist"} • ${qualityText}`,
    activityType: mediaMode === "video" ? "watching" : "listening",
    largeImage: isOnlineArtwork ? track.coverUrl : "layam_cover",
    largeText: track.album || "LAYAM Lossless",
    smallImage: "layam_badge",
    smallText: isPlaying
      ? mediaMode === "video"
        ? "LAYAM • Ambilight Video"
        : "LAYAM • Lossless Audio"
      : "Paused on LAYAM",
    startTs,
    endTs,
  };
}

export async function syncDiscordPresence(
  payload: DiscordPresencePayload
): Promise<{ ok: boolean; reason?: string }> {
  if (!payload.clientId) {
    return { ok: false, reason: "Missing Discord Client ID" };
  }
  if (isTauriRuntime()) {
    try {
      await invoke("discord_rpc_update", { payload });
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: String(err) };
    }
  }
  try {
    const resp = await fetch("/api/discord/rpc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update", ...payload }),
    });
    return (await resp.json()) as { ok: boolean; reason?: string };
  } catch (err) {
    return { ok: false, reason: String(err) };
  }
}

export async function clearDiscordPresence(clientId: string): Promise<void> {
  if (isTauriRuntime()) {
    try {
      await invoke("discord_rpc_clear");
    } catch {
      // Ignore
    }
    return;
  }
  if (!clientId.trim()) return;
  try {
    await fetch("/api/discord/rpc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clear", clientId: clientId.trim() }),
    });
  } catch {
    // Ignore
  }
}
