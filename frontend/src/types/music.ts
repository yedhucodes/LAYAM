export type AudioSourceType = "local" | "spotify" | "youtube";
export type MediaKind = "audio" | "video";
export type VideoQualityOption = "360p" | "480p" | "720p" | "1080p" | "1440p" | "2160p";

export interface VideoDetails {
  resolution: string;
  fps: number;
  videoCodec: string;
  streamUrl: string;
}

export interface AmbientSettings {
  enabled: boolean;
  intensity: number;
  blurPx: number;
}

export interface AudioQualityBadge {
  codec: "FLAC" | "ALAC" | "WAV" | "DSD" | "OGG" | "OPUS" | "AAC" | "MP3" | "Unknown";
  bitDepth?: number;
  sampleRateHz: number;
  bitrateKbps?: number;
  lossless: boolean;
  exclusiveMode?: boolean;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  coverUrl: string;
  accentColors: [string, string, string];
  source: AudioSourceType;
  sourceUri: string;
  mediaKind?: MediaKind;
  video?: VideoDetails;
  quality: AudioQualityBadge;
  liked?: boolean;
  explicit?: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  coverUrl: string;
  source: AudioSourceType | "mixed";
  trackIds: string[];
}

export interface AudioDevice {
  id: string;
  name: string;
  backend: "WASAPI Shared" | "WASAPI Exclusive";
  maxSampleRateHz: number;
  isDefault: boolean;
}

export interface SpotifyConnectDevice {
  id: string;
  name: string;
  type: "Computer" | "Smartphone" | "Speaker";
  isActive: boolean;
  volumePercent: number;
}

export interface LyricsLine {
  timeSec: number;
  text: string;
}

export interface EqBand {
  freqHz: number;
  label: string;
  gainDb: number;
}

export type ActiveView =
  | "home"
  | "spotify"
  | "youtube"
  | "lossless"
  | "playlists"
  | "videos"
  | "immersive"
  | "profile"
  | "settings";

export type SortByOption = "default" | "title" | "artist" | "duration" | "lossless";

export type SleepTimerMode = "off" | "15m" | "30m" | "45m" | "60m" | "end_of_track";

export interface LibraryUndoSnapshot {
  tracks: Track[];
  playlists: Playlist[];
  queue: Track[];
  selectedPlaylistId: string | null;
}

export interface UiToastState {
  id: string;
  message: string;
  tone?: "info" | "success" | "error";
  actionLabel?: string;
  undoSnapshot?: LibraryUndoSnapshot;
}
