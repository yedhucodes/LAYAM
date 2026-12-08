const EQ_FREQS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

let audioCtx: AudioContext | null = null;
let sourceNode: MediaElementAudioSourceNode | null = null;
let analyserNode: AnalyserNode | null = null;
let filterNodes: BiquadFilterNode[] = [];
let attachedElement: HTMLMediaElement | null = null;
let fftScratch: Uint8Array<ArrayBuffer> | null = null;

export function attachAudioDsp(el: HTMLMediaElement): void {
  if (typeof window === "undefined" || attachedElement === el) return;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;

  try {
    audioCtx = new Ctx();
    sourceNode = audioCtx.createMediaElementSource(el);
    analyserNode = audioCtx.createAnalyser();
    analyserNode.fftSize = 128;
    analyserNode.smoothingTimeConstant = 0.78;
    fftScratch = new Uint8Array(analyserNode.frequencyBinCount);

    filterNodes = EQ_FREQS.map((freq) => {
      const filter = audioCtx!.createBiquadFilter();
      filter.type = "peaking";
      filter.frequency.value = freq;
      filter.Q.value = 1.4;
      filter.gain.value = 0;
      return filter;
    });

    let prev: AudioNode = sourceNode;
    for (const f of filterNodes) {
      prev.connect(f);
      prev = f;
    }
    prev.connect(analyserNode);
    analyserNode.connect(audioCtx.destination);
    attachedElement = el;
  } catch {
    // Fallback cleanly if element is already attached or context blocked
  }
}

export function resumeAudioDsp(): void {
  if (audioCtx && audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
}

export function applyWebEq(enabled: boolean, gainsDb: number[]): void {
  if (filterNodes.length === 0) return;
  filterNodes.forEach((node, idx) => {
    node.gain.value = enabled ? Math.max(-12, Math.min(12, gainsDb[idx] ?? 0)) : 0;
  });
}

export function readLiveFftBins(count = 32): number[] | null {
  if (!analyserNode || !fftScratch) return null;
  analyserNode.getByteFrequencyData(fftScratch);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const val = fftScratch[i % fftScratch.length] / 255;
    out.push(Math.max(0.05, Math.min(1, val)));
  }
  return out;
}
