import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

describe("diagnostic log", () => {
  it("keeps a bounded log across reloads and removes sensitive values", async () => {
    const data = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key),
    });
    vi.resetModules();
    const log = await import("./diagnosticLog");
    for (let index = 0; index < 105; index++) {
      log.recordDiagnostic("playback", `Failure ${index}`, { code: index });
    }
    log.recordDiagnostic("network", "Failed https://example.com/?token=secret Bearer abc123", {
      account: "person@example.com",
    });
    expect(log.getDiagnosticLog()).toHaveLength(100);
    expect(log.getDiagnosticLog()[0].message).not.toContain("secret");
    expect(log.getDiagnosticLog()[0].message).not.toContain("abc123");
    expect(log.getDiagnosticLog()[0].details.account).toBe("[email]");

    vi.resetModules();
    const reloaded = await import("./diagnosticLog");
    expect(reloaded.getDiagnosticLog()).toHaveLength(100);
    reloaded.clearDiagnosticLog();
    expect(reloaded.getDiagnosticLog()).toEqual([]);
  });
});
