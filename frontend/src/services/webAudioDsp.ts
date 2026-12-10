const EQ_FREQS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export type AudioDeckId = "primary" | "secondary";

interface DeckNodes {
  element: HTMLMediaElement;
  source: MediaElementAudioSourceNode;
  gainNode: GainNode;
}

let audioCtx: AudioContext | null = null;
let analyserNode: AnalyserNode | null = null;
let masterGainNode: GainNode | null = null;
let filterNodes: BiquadFilterNode[] = [];
let fftScratch: Uint8Array<ArrayBuffer> | null = null;

const decks: Partial<Record<AudioDeckId, DeckNodes>> = {};
let elementSources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

function resetClosedContext(): void {
  audioCtx = null;
  analyserNode = null;
  masterGainNode = null;
  filterNodes = [];
  fftScratch = null;
  delete decks.primary;
  delete decks.secondary;
  elementSources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
}

function ensureGraph(): boolean {
  if (typeof window === "undefined") return false;
  if (audioCtx && audioCtx.state === "closed") {
    resetClosedContext();
  }
  if (audioCtx) return true;

  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return false;

  try {
    audioCtx = new Ctx();
    analyserNode = audioCtx.createAnalyser();
    analyserNode.fftSize = 128;
    analyserNode.smoothingTimeConstant = 0.78;
    fftScratch = new Uint8Array(analyserNode.frequencyBinCount);

    masterGainNode = audioCtx.createGain();
    masterGainNode.gain.value = 1;

    filterNodes = EQ_FREQS.map((freq) => {
      const filter = audioCtx!.createBiquadFilter();
      filter.type = "peaking";
      filter.frequency.value = freq;
      filter.Q.value = 1.4;
      filter.gain.value = 0;
      return filter;
    });

    for (let i = 0; i < filterNodes.length - 1; i++) {
      filterNodes[i].connect(filterNodes[i + 1]);
    }
    filterNodes[filterNodes.length - 1].connect(analyserNode);
    analyserNode.connect(masterGainNode);
    masterGainNode.connect(audioCtx.destination);
    return true;
  } catch {
    resetClosedContext();
    return false;
  }
}

export function computeCrossfadeGains(progress: number): {
  outgoing: number;
  incoming: number;
} {
  const clamped = Number.isFinite(progress)
    ? Math.max(0, Math.min(1, progress))
    : 0;
  if (clamped <= 0) return { outgoing: 1, incoming: 0 };
  if (clamped >= 1) return { outgoing: 0, incoming: 1 };
  const angle = clamped * Math.PI * 0.5;
  return {
    outgoing: Math.cos(angle),
    incoming: Math.sin(angle),
  };
}

export function attachAudioDsp(
  el: HTMLMediaElement,
  deckId: AudioDeckId = "primary"
): void {
  if (typeof window === "undefined" || !el) return;
  if (!ensureGraph() || !audioCtx || audioCtx.state === "closed" || filterNodes.length === 0) {
    return;
  }
  if (decks[deckId]?.element === el) {
    return;
  }

  try {
    let source = elementSources.get(el);
    if (!source) {
      source = audioCtx.createMediaElementSource(el);
      elementSources.set(el, source);
    } else {
      try {
        source.disconnect();
      } catch {
        // Ignore disconnect errors if node wasn't connected
      }
    }

    const existingDeck = decks[deckId];
    if (existingDeck) {
      try {
        existingDeck.gainNode.disconnect();
      } catch {
        // Ignore
      }
    }

    const gainNode = audioCtx.createGain();
    gainNode.gain.value = deckId === "primary" ? 1 : 0;

    source.connect(gainNode);
    gainNode.connect(filterNodes[0]);

    decks[deckId] = { element: el, source, gainNode };
  } catch {
    // Fallback cleanly if element is already attached to another context or blocked
  }
}

export function resumeAudioDsp(): void {
  if (!audioCtx || audioCtx.state === "closed") return;
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
}

export function applyWebEq(enabled: boolean, gainsDb: number[]): void {
  if (!audioCtx || audioCtx.state === "closed" || filterNodes.length === 0) return;
  filterNodes.forEach((node, idx) => {
    node.gain.value = enabled
      ? Math.max(-12, Math.min(12, gainsDb[idx] ?? 0))
      : 0;
  });
}

export function setDeckGain(deckId: AudioDeckId, gain: number): void {
  if (!audioCtx || audioCtx.state === "closed") return;
  const deck = decks[deckId];
  if (!deck) return;
  const clamped = Number.isFinite(gain) ? Math.max(0, Math.min(1, gain)) : 0;
  const now = audioCtx.currentTime;
  deck.gainNode.gain.cancelScheduledValues(now);
  deck.gainNode.gain.setValueAtTime(clamped, now);
}

export function rampCrossfade(
  fromDeck: AudioDeckId,
  toDeck: AudioDeckId,
  durationSec: number
): void {
  if (!audioCtx || audioCtx.state === "closed") return;
  const outDeck = decks[fromDeck];
  const inDeck = decks[toDeck];
  const dur = Number.isFinite(durationSec) ? Math.max(0.05, durationSec) : 0.05;
  const now = audioCtx.currentTime;
  const steps = 32;
  const outCurve = new Float32Array(steps);
  const inCurve = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    const { outgoing, incoming } = computeCrossfadeGains(i / (steps - 1));
    outCurve[i] = outgoing;
    inCurve[i] = incoming;
  }

  if (outDeck) {
    const param = outDeck.gainNode.gain;
    param.cancelScheduledValues(now);
    try {
      param.setValueCurveAtTime(outCurve, now, dur);
    } catch {
      param.setValueAtTime(param.value, now);
      param.linearRampToValueAtTime(0, now + dur);
    }
  }

  if (inDeck) {
    const param = inDeck.gainNode.gain;
    param.cancelScheduledValues(now);
    try {
      param.setValueCurveAtTime(inCurve, now, dur);
    } catch {
      param.setValueAtTime(0, now);
      param.linearRampToValueAtTime(1, now + dur);
    }
  }
}

export function setMasterGain(gain: number): void {
  if (!audioCtx || audioCtx.state === "closed" || !masterGainNode) return;
  const clamped = Number.isFinite(gain) ? Math.max(0, Math.min(1, gain)) : 1;
  const now = audioCtx.currentTime;
  masterGainNode.gain.cancelScheduledValues(now);
  masterGainNode.gain.setValueAtTime(clamped, now);
}

export function rampMasterGain(gain: number, durationSec: number): void {
  if (!audioCtx || audioCtx.state === "closed" || !masterGainNode) return;
  const clamped = Number.isFinite(gain) ? Math.max(0, Math.min(1, gain)) : 1;
  const dur = Number.isFinite(durationSec) ? Math.max(0.02, durationSec) : 0.02;
  const now = audioCtx.currentTime;
  masterGainNode.gain.cancelScheduledValues(now);
  masterGainNode.gain.setValueAtTime(masterGainNode.gain.value, now);
  masterGainNode.gain.linearRampToValueAtTime(clamped, now + dur);
}

export function getLiveBassEnergy(): number {
  if (!audioCtx || audioCtx.state === "closed" || !analyserNode || !fftScratch) {
    return 0;
  }
  analyserNode.getByteFrequencyData(fftScratch);
  const sum =
    (fftScratch[0] ?? 0) + (fftScratch[1] ?? 0) + (fftScratch[2] ?? 0);
  return Math.max(0, Math.min(1, sum / (3 * 255)));
}

export function readLiveFftBinsInto(out: Float32Array | number[]): boolean {
  if (
    !audioCtx ||
    audioCtx.state === "closed" ||
    !analyserNode ||
    !fftScratch ||
    out.length === 0
  ) {
    return false;
  }
  analyserNode.getByteFrequencyData(fftScratch);
  const len = fftScratch.length;
  for (let i = 0; i < out.length; i++) {
    const val = fftScratch[i % len] / 255;
    out[i] = Math.max(0.05, Math.min(1, val));
  }
  return true;
}

export function readLiveFftBins(count = 32): number[] | null {
  if (
    !audioCtx ||
    audioCtx.state === "closed" ||
    !analyserNode ||
    !fftScratch ||
    count <= 0
  ) {
    return null;
  }
  analyserNode.getByteFrequencyData(fftScratch);
  const out = new Array<number>(count);
  const len = fftScratch.length;
  for (let i = 0; i < count; i++) {
    const val = fftScratch[i % len] / 255;
    out[i] = Math.max(0.05, Math.min(1, val));
  }
  return out;
}
