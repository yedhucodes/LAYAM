import { describe, expect, it } from "vitest";
import {
  applyWebEq,
  computeCrossfadeGains,
  getLiveBassEnergy,
  rampCrossfade,
  rampMasterGain,
  readLiveFftBins,
  readLiveFftBinsInto,
  resumeAudioDsp,
  setDeckGain,
  setMasterGain,
} from "./webAudioDsp";

describe("webAudioDsp", () => {
  describe("computeCrossfadeGains", () => {
    it("clamps boundary and non-finite inputs cleanly", () => {
      expect(computeCrossfadeGains(0)).toEqual({ outgoing: 1, incoming: 0 });
      expect(computeCrossfadeGains(-0.5)).toEqual({ outgoing: 1, incoming: 0 });
      expect(computeCrossfadeGains(Number.NaN)).toEqual({
        outgoing: 1,
        incoming: 0,
      });
      expect(computeCrossfadeGains(Number.POSITIVE_INFINITY)).toEqual({
        outgoing: 1,
        incoming: 0,
      });

      expect(computeCrossfadeGains(1)).toEqual({ outgoing: 0, incoming: 1 });
      expect(computeCrossfadeGains(1.75)).toEqual({ outgoing: 0, incoming: 1 });
    });

    it("satisfies equal-power curve (outgoing^2 + incoming^2 === 1) across 0..1", () => {
      const samples = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
      for (const p of samples) {
        const { outgoing, incoming } = computeCrossfadeGains(p);
        expect(outgoing).toBeGreaterThanOrEqual(0);
        expect(outgoing).toBeLessThanOrEqual(1);
        expect(incoming).toBeGreaterThanOrEqual(0);
        expect(incoming).toBeLessThanOrEqual(1);
        expect(outgoing * outgoing + incoming * incoming).toBeCloseTo(1, 10);
      }

      const mid = computeCrossfadeGains(0.5);
      expect(mid.outgoing).toBeCloseTo(Math.SQRT1_2, 10);
      expect(mid.incoming).toBeCloseTo(Math.SQRT1_2, 10);
    });

    it("is strictly monotonic across (0, 1)", () => {
      let prev = computeCrossfadeGains(0);
      for (let step = 1; step <= 20; step++) {
        const curr = computeCrossfadeGains(step / 20);
        expect(curr.outgoing).toBeLessThan(prev.outgoing);
        expect(curr.incoming).toBeGreaterThan(prev.incoming);
        prev = curr;
      }
    });
  });

  describe("Node-safe unattached DSP behavior", () => {
    it("returns safe fallback values from getLiveBassEnergy and FFT readers when unattached", () => {
      expect(getLiveBassEnergy()).toBe(0);
      expect(readLiveFftBins()).toBeNull();
      expect(readLiveFftBins(16)).toBeNull();
      expect(readLiveFftBins(0)).toBeNull();

      const out = new Float32Array(16);
      expect(readLiveFftBinsInto(out)).toBe(false);
      expect(readLiveFftBinsInto([])).toBe(false);
    });

    it("handles DSP control helpers safely when AudioContext is absent", () => {
      expect(() => resumeAudioDsp()).not.toThrow();
      expect(() => applyWebEq(true, [1, 2, 3])).not.toThrow();
      expect(() => setDeckGain("primary", 0.5)).not.toThrow();
      expect(() => rampCrossfade("primary", "secondary", 3)).not.toThrow();
      expect(() => setMasterGain(0.8)).not.toThrow();
      expect(() => rampMasterGain(0, 0.8)).not.toThrow();
    });
  });
});
