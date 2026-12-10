export class InputError extends Error {}
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new InputError("Expected an object");
  return value as Record<string, unknown>;
}
export function text(value: unknown, max: number, required = true): string {
  if (typeof value !== "string" || value.length > max || (required && !value.trim())) throw new InputError("Invalid text field");
  return value.trim();
}
export function strings(value: unknown, max: number, length = 200): string[] {
  if (!Array.isArray(value) || value.length > max) throw new InputError("Invalid list");
  return [...new Set(value.map((v) => text(v, length)))];
}
export function preferences(value: unknown) {
  const data = object(value);
  const autoplayEnabled = data.autoplayEnabled ?? data.autoplay;
  if (typeof autoplayEnabled !== "boolean") throw new InputError("autoplayEnabled must be boolean");
  return { selectedGenres: strings(data.selectedGenres, 20, 64), autoplayEnabled };
}
export function playlist(value: unknown) {
  const data = object(value);
  const id = text(data.id, 128);
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new InputError("Invalid playlist ID");
  const source = data.source ?? "mixed";
  if (!["spotify", "youtube", "mixed"].includes(String(source))) throw new InputError("Invalid playlist source");
  return {
    id, name: text(data.name, 120), description: text(data.description ?? "", 500, false),
    coverUrl: url(data.coverUrl ?? "/layam-logo.svg"), source: String(source), trackIds: strings(data.trackIds, 500),
  };
}
function url(value: unknown): string {
  const result = text(value, 1024);
  if (result !== "/layam-logo.svg" && !result.startsWith("https://")) throw new InputError("Expected an HTTPS image URL");
  return result;
}
function finite(value: unknown, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) throw new InputError("Invalid numeric field");
  return value;
}
export function portableTrack(value: unknown) {
  const data = object(value);
  const source = text(data.source, 10);
  const sourceUri = text(data.sourceUri, 200);
  if (!(source === "youtube" && /^yt:\/\/[a-zA-Z0-9_-]{11}$/.test(sourceUri)) &&
      !(source === "spotify" && /^spotify:track:[a-zA-Z0-9]+$/.test(sourceUri))) throw new InputError("Only portable online tracks can sync");
  const colors = data.accentColors;
  if (!Array.isArray(colors) || colors.length !== 3 || colors.some((c) => typeof c !== "string" || !/^#[a-fA-F0-9]{6}$/.test(c))) throw new InputError("Invalid track colors");
  return {
    id: text(data.id, 200), title: text(data.title, 300), artist: text(data.artist, 300),
    album: text(data.album, 300, false), durationSec: finite(data.durationSec, 0, 86400),
    coverUrl: url(data.coverUrl), accentColors: colors as string[], source, sourceUri,
    mediaKind: data.mediaKind === "video" ? "video" : "audio", liked: data.liked === true,
    quality: { codec: "OPUS", sampleRateHz: 48000, lossless: false },
  };
}
export function snapshot(value: unknown) {
  const data = object(value);
  if (!Array.isArray(data.tracks) || data.tracks.length > 500 || !Array.isArray(data.playlists) || data.playlists.length > 50) throw new InputError("Sync supports up to 500 online tracks and 50 playlists");
  const tracks = data.tracks.map(portableTrack);
  const playlists = data.playlists.map(playlist);
  const ids = new Set(tracks.map((t) => t.id));
  if (ids.size !== tracks.length || new Set(playlists.map((p) => p.id)).size !== playlists.length) throw new InputError("Duplicate IDs");
  if (playlists.some((p) => p.trackIds.some((id) => !ids.has(id)))) throw new InputError("Playlist references an unknown track");
  const result = { preferences: preferences(data.preferences), tracks, playlists };
  if (Buffer.byteLength(JSON.stringify(result)) > 650_000) throw new InputError("Sync data is too large");
  return result;
}
