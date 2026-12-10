let activeVideo: HTMLVideoElement | null = null;
let audioContext: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let stream: MediaStream | null = null;
let bins: Uint8Array<ArrayBuffer> | null = null;
let trackListener: (() => void) | null = null;

/** Analyze a copy of the video's audio without changing its playback path. */
export function attachVideoAudioAnalysis(video: HTMLVideoElement): void {
  if (activeVideo === video) {
    if (audioContext?.state === "suspended") void audioContext.resume().catch(() => {});
    return;
  }
  detachVideoAudioAnalysis();

  const capture = (video as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream;
  const Context = window.AudioContext;
  if (!capture || !Context) return;

  try {
    stream = capture.call(video);
    audioContext = new Context();
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.72;
    const silentOutput = audioContext.createGain();
    silentOutput.gain.value = 0;
    analyser.connect(silentOutput);
    silentOutput.connect(audioContext.destination);
    bins = new Uint8Array(analyser.frequencyBinCount);
    activeVideo = video;

    let connected = false;
    trackListener = () => {
      if (connected || !stream?.getAudioTracks().length || !audioContext || !analyser) return;
      try {
        audioContext.createMediaStreamSource(stream).connect(analyser);
        connected = true;
        void audioContext.resume().catch(() => {});
      } catch {
        // Video remains audible through its normal media element path.
      }
    };
    stream.addEventListener("addtrack", trackListener);
    trackListener();
  } catch {
    detachVideoAudioAnalysis();
  }
}

export function detachVideoAudioAnalysis(video?: HTMLVideoElement): void {
  if (video && activeVideo !== video) return;
  if (stream && trackListener) stream.removeEventListener("addtrack", trackListener);
  if (audioContext) void audioContext.close().catch(() => {});
  activeVideo = null;
  audioContext = null;
  analyser = null;
  stream = null;
  bins = null;
  trackListener = null;
}

export function getLiveVideoBassEnergy(): number {
  if (!activeVideo || activeVideo.paused || audioContext?.state !== "running" || !analyser || !bins) {
    return 0;
  }
  analyser.getByteFrequencyData(bins);
  return Math.max(0, Math.min(1, ((bins[0] ?? 0) + (bins[1] ?? 0) + (bins[2] ?? 0)) / (3 * 255)));
}
