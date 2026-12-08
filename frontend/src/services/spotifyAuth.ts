import { Playlist, Track } from "../types/music";

const SPOTIFY_AUTH_URL = "https://accounts.spotify.com/authorize";
const SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token";
const SPOTIFY_API = "https://api.spotify.com/v1";

const SCOPES = [
  "user-read-private",
  "user-read-email",
  "user-library-read",
  "playlist-read-private",
  "playlist-read-collaborative",
].join(" ");

export interface SpotifyTokenBundle {
  accessToken: string;
  refreshToken?: string;
  expiresAtMs: number;
}

export function generateCodeVerifier(length = 64): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export async function generateCodeChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(digest);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function buildSpotifyAuthUrl(
  clientId: string,
  redirectUri: string
): Promise<{ url: string; verifier: string }> {
  const verifier = generateCodeVerifier();
  const challenge = await generateCodeChallenge(verifier);
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    scope: SCOPES,
    redirect_uri: redirectUri,
    code_challenge_method: "S256",
    code_challenge: challenge,
  });
  return { url: `${SPOTIFY_AUTH_URL}?${params.toString()}`, verifier };
}

export async function exchangeSpotifyCode(
  clientId: string,
  code: string,
  verifier: string,
  redirectUri: string
): Promise<SpotifyTokenBundle> {
  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    code_verifier: verifier,
  });
  const resp = await fetch(SPOTIFY_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!resp.ok) throw new Error(`Spotify token exchange failed (${resp.status})`);
  const json = await resp.json();
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAtMs: Date.now() + (json.expires_in ?? 3600) * 1000,
  };
}

function mapSpotifyTrack(raw: Record<string, unknown>): Track {
  const album = (raw.album as Record<string, unknown>) ?? {};
  const images = (album.images as Array<{ url: string }>) ?? [];
  const artists = (raw.artists as Array<{ name: string }>) ?? [];
  const durationMs = Number(raw.duration_ms ?? 180000);
  const id = String(raw.id ?? crypto.randomUUID());

  return {
    id: `sp-${id}`,
    title: String(raw.name ?? "Unknown Track"),
    artist: artists.map((a) => a.name).join(", ") || "Unknown Artist",
    album: String(album.name ?? "Spotify"),
    durationSec: Math.max(1, Math.round(durationMs / 1000)),
    coverUrl:
      images[0]?.url ??
      "https://images.unsplash.com/photo-1557672172-298e090bd0f1?w=600&q=80",
    accentColors: ["#10b981", "#38bdf8", "#8b5cf6"],
    source: "spotify",
    sourceUri: String(raw.uri ?? `spotify:track:${id}`),
    quality: {
      codec: "OPUS",
      sampleRateHz: 48000,
      bitrateKbps: 160,
      lossless: false,
    },
    liked: false,
  };
}

export async function fetchSpotifyLibrary(accessToken: string): Promise<{
  displayName: string;
  tracks: Track[];
  playlists: Playlist[];
}> {
  const headers = { Authorization: `Bearer ${accessToken}` };

  const [meRes, plRes, likedRes] = await Promise.all([
    fetch(`${SPOTIFY_API}/me`, { headers }),
    fetch(`${SPOTIFY_API}/me/playlists?limit=12`, { headers }),
    fetch(`${SPOTIFY_API}/me/tracks?limit=25`, { headers }),
  ]);

  const me = meRes.ok ? await meRes.json() : { display_name: "Spotify User" };
  const plJson = plRes.ok ? await plRes.json() : { items: [] };
  const likedJson = likedRes.ok ? await likedRes.json() : { items: [] };

  const likedTracks: Track[] = (likedJson.items ?? [])
    .map((item: { track?: Record<string, unknown> }) => item.track)
    .filter(Boolean)
    .map((t: Record<string, unknown>) => ({ ...mapSpotifyTrack(t), liked: true }));

  const playlists: Playlist[] = (plJson.items ?? []).map(
    (p: Record<string, unknown>) => {
      const imgs = (p.images as Array<{ url: string }>) ?? [];
      return {
        id: `sp-pl-${String(p.id)}`,
        name: String(p.name ?? "Spotify Playlist"),
        description: String(p.description || "Synced from Spotify • Routed via YT Ad-Free"),
        coverUrl:
          imgs[0]?.url ??
          "https://images.unsplash.com/photo-1557672172-298e090bd0f1?w=400&q=80",
        source: "spotify" as const,
        trackIds: [],
      };
    }
  );

  return {
    displayName: String(me.display_name ?? me.id ?? "Spotify User"),
    tracks: likedTracks,
    playlists,
  };
}

export function extractSpotifyPlaylistId(input: string): string | null {
  const match = input.match(/playlist[/:]([a-zA-Z0-9]+)/);
  return match ? match[1] : null;
}
