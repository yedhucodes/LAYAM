import { describe, expect, it, vi } from "vitest";
import {
  checkCloudHealth,
  submitCloudFeedback,
  syncCloudPreferences,
} from "./layamCloudApi";

describe("layamCloudApi", () => {
  it("gracefully reports offline when Firebase cloud config is missing", async () => {
    const health = await checkCloudHealth("");
    expect(health).toEqual({ ok: false, offline: true });
  });

  it("rejects invalid feedback messages locally without network calls", async () => {
    const res = await submitCloudFeedback("hi", "1.0.0", null, "https://api.example.com");
    expect(res.ok).toBe(false);
    expect(res.error).toContain("5 and 1000");
  });

  it("requires an auth token for private user preferences sync", async () => {
    const res = await syncCloudPreferences(
      { selectedGenres: ["malayalam"], autoplayEnabled: true },
      "",
      "https://api.example.com"
    );
    expect(res.ok).toBe(false);
    expect(res.error).toContain("Authentication required");
  });

  it("sends Bearer token when syncing preferences to configured API", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);

    const res = await syncCloudPreferences(
      { selectedGenres: ["lofi"], autoplayEnabled: true },
      "id-token-123",
      "https://api.example.com"
    );
    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.com/user/preferences",
      expect.objectContaining({
        method: "PUT",
        headers: expect.objectContaining({
          Authorization: "Bearer id-token-123",
        }),
      })
    );
    vi.unstubAllGlobals();
  });
});
