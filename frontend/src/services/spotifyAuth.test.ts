import { describe, expect, it } from "vitest";
import {
  extractSpotifyPlaylistId,
  generateCodeChallenge,
  generateCodeVerifier,
} from "./spotifyAuth";

describe("spotifyAuth", () => {
  it("generates valid PKCE code verifier and S256 challenge", async () => {
    const verifier = generateCodeVerifier();
    expect(verifier.length).toBe(64);
    const challenge = await generateCodeChallenge(verifier);
    expect(challenge).not.toContain("+");
    expect(challenge).not.toContain("/");
    expect(challenge).not.toContain("=");
    expect(challenge.length).toBeGreaterThan(20);
  });

  it("extracts playlist ID from Spotify URLs and URIs", () => {
    expect(
      extractSpotifyPlaylistId("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=123")
    ).toBe("37i9dQZF1DXcBWIGoYBM5M");
    expect(extractSpotifyPlaylistId("spotify:playlist:abc123XYZ")).toBe("abc123XYZ");
  });
});
