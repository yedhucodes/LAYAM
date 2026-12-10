import { describe, expect, it } from "vitest";
import { advanceBeatPulse, createBeatPulseState } from "./beatPulse";

describe("beatPulse", () => {
  it("stays still through silence and steady bass, then kicks on a new rise", () => {
    let state = createBeatPulseState();
    for (let i = 0; i < 20; i++) {
      state = advanceBeatPulse(state, 0, 1 / 30, i * 33);
      expect(state.pulse).toBe(0);
    }

    state = advanceBeatPulse(state, 0.3, 1 / 30, 700);
    const firstKick = state.pulse;
    expect(firstKick).toBeGreaterThan(0);
    state = advanceBeatPulse(state, 0.3, 1 / 30, 733);
    expect(state.pulse).toBeLessThan(firstKick);
    state = advanceBeatPulse(state, 0.5, 1 / 30, 766);
    expect(state.pulse).toBeLessThan(firstKick);
    state = advanceBeatPulse(state, 0.05, 1 / 30, 900);
    state = advanceBeatPulse(state, 0.4, 1 / 30, 933);
    expect(state.pulse).toBeGreaterThan(0);
    expect(state.lastBeatAt).toBe(933);
  });
});
