import type { Playlist, Track } from "../../types/music";

export interface SyncSnapshot {
  preferences: { selectedGenres: string[]; autoplayEnabled: boolean };
  tracks: Track[];
  playlists: Playlist[];
}
export interface SyncDocument { revision: number; snapshot: SyncSnapshot | null; operationId?: string }
export interface PendingSync { baseRevision: number; operationId: string; snapshot: SyncSnapshot }

export function collectSnapshot(state: { tracks: Track[]; playlists: Playlist[]; selectedGenres: string[]; autoplayEnabled: boolean }): SyncSnapshot {
  const referenced = new Set(state.playlists.flatMap((p) => p.trackIds));
  const tracks = state.tracks.filter((t) => t.source !== "local" && (t.liked || referenced.has(t.id)))
    .map((t): Track => ({
      id: t.id, title: t.title, artist: t.artist, album: t.album, durationSec: t.durationSec,
      coverUrl: t.coverUrl, accentColors: t.accentColors, source: t.source, sourceUri: t.sourceUri,
      liked: t.liked === true, mediaKind: t.mediaKind === "video" ? "video" : "audio",
      quality: { codec: "OPUS", sampleRateHz: 48000, lossless: false },
    }));
  const ids = new Set(tracks.map((t) => t.id));
  const playlists = state.playlists.filter((p) => p.source !== "local").map((p) => ({
    ...p, trackIds: p.trackIds.filter((id) => ids.has(id)),
  }));
  return { preferences: { selectedGenres: state.selectedGenres, autoplayEnabled: state.autoplayEnabled }, tracks, playlists };
}

/** Remote deletion must not remove files or device-only playlist entries. */
export function applySnapshot(local: { tracks: Track[]; playlists: Playlist[] }, remote: SyncSnapshot) {
  const localTracks = local.tracks.filter((t) => t.source === "local");
  const localIds = new Set(localTracks.map((t) => t.id));
  const remotePlaylists = remote.playlists.map((p) => ({
    ...p, trackIds: [...p.trackIds, ...(local.playlists.find((old) => old.id === p.id)?.trackIds.filter((id) => localIds.has(id)) ?? [])],
  }));
  const remoteIds = new Set(remotePlaylists.map((p) => p.id));
  const localPlaylists = local.playlists.filter((p) => !remoteIds.has(p.id) && (p.source === "local" || p.trackIds.some((id) => localIds.has(id))))
    .map((p) => ({ ...p, trackIds: p.trackIds.filter((id) => localIds.has(id)) }));
  return { tracks: [...localTracks, ...remote.tracks], playlists: [...localPlaylists, ...remotePlaylists], ...remote.preferences };
}

export function recoverConflict(remote: SyncSnapshot, local: SyncSnapshot, suffix: string): SyncSnapshot {
  const remoteTracks = new Map(remote.tracks.map((t) => [t.id, t]));
  for (const track of local.tracks) if (!remoteTracks.has(track.id)) remoteTracks.set(track.id, track);
  const copies = local.playlists.filter((p) => JSON.stringify(p) !== JSON.stringify(remote.playlists.find((r) => r.id === p.id)))
    .map((p) => ({ ...p, id: `recovered-${suffix}-${p.id}`.slice(0, 128), name: `${p.name.slice(0, 100)} (Recovered)` }));
  return { ...remote, tracks: [...remoteTracks.values()], playlists: [...remote.playlists, ...copies] };
}
