export interface BeatPulseState {
  baseline: number;
  previousEnergy: number;
  pulse: number;
  lastBeatAt: number;
}

export function createBeatPulseState(): BeatPulseState {
  return { baseline: 0, previousEnergy: 0, pulse: 0, lastBeatAt: -Infinity };
}

/** Turn measured bass rises into a brief visual kick. Silence never generates a beat. */
export function advanceBeatPulse(
  state: BeatPulseState,
  energy: number,
  dt: number,
  now: number
): BeatPulseState {
  const level = Number.isFinite(energy) ? Math.max(0, Math.min(1, energy)) : 0;
  const elapsed = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0;
  const baseline = state.baseline + (level - state.baseline) * (1 - Math.exp(-elapsed * 2));
  const rise = level - state.previousEnergy;
  const onset = level - baseline;
  const isBeat = level > 0.08 && rise > 0.012 &&
    onset > Math.max(0.035, baseline * 0.18) && now - state.lastBeatAt >= 180;

  return {
    baseline,
    previousEnergy: level,
    pulse: isBeat
      ? Math.min(1, 0.18 + onset * 3.2)
      : state.pulse * Math.exp(-elapsed * 8),
    lastBeatAt: isBeat ? now : state.lastBeatAt,
  };
}
