import { useShallow } from "zustand/react/shallow";
import { RotateCcw, X } from "lucide-react";
import { motion } from "motion/react";
import { CSSProperties, useEffect, useRef } from "react";
import {
  DEFAULT_EQ_BANDS,
  EQ_PRESETS,
  usePlayerStore,
} from "../../store/playerStore";
import { LiquidGlassButton } from "../glass/LiquidGlassButton";
import { RollingNumber } from "../glass/RollingNumber";

interface EqualizerDialogProps {
  open: boolean;
  onClose: () => void;
}

export function EqualizerDialog({ open, onClose }: EqualizerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const {
    eqEnabled,
    eqPresetName,
    eqBands,
    crossfadeSec,
    setEqEnabled,
    setEqBandGain,
    applyEqPreset,
    setCrossfadeSec,
  } = usePlayerStore(useShallow((s) => ({
    eqEnabled: s.eqEnabled,
    eqPresetName: s.eqPresetName,
    eqBands: s.eqBands,
    crossfadeSec: s.crossfadeSec,
    setEqEnabled: s.setEqEnabled,
    setEqBandGain: s.setEqBandGain,
    applyEqPreset: s.applyEqPreset,
    setCrossfadeSec: s.setCrossfadeSec,
  })));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleResetFlat = () => {
    usePlayerStore.setState({
      eqPresetName: "",
      eqBands: DEFAULT_EQ_BANDS.map((b) => ({ ...b, gainDb: 0 })),
    });
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      aria-labelledby="eq-dialog-title"
      className="liquid-glass rounded-3xl p-0 text-white w-full max-w-2xl border border-white/15 bg-[#0b0e16]/90 overflow-hidden"
    >
      <motion.div
        key={open ? "eq-open" : "eq-closed"}
        initial={{ opacity: 0, scale: 0.94, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformOrigin: "bottom right" }}
        className="p-6"
      >
        <div className="flex items-center justify-between mb-5 gap-3">
          <div>
            <h1 id="eq-dialog-title" className="text-lg font-semibold tracking-tight">
              10-Band Parametric Equalizer & DSP
            </h1>
            <p className="text-xs text-white/50">
              Real-time Biquad DSP applied across Local Lossless, Spotify, and YouTube
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <LiquidGlassButton
              variant="pill"
              onClick={handleResetFlat}
              aria-label="Reset Flat"
              title="Reset all 10 bands to 0 dB"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Flat
            </LiquidGlassButton>
            <LiquidGlassButton
              variant="pill"
              active={eqEnabled}
              onClick={() => setEqEnabled(!eqEnabled)}
            >
              {eqEnabled ? "DSP Active" : "Bypassed"}
            </LiquidGlassButton>
            <LiquidGlassButton
              variant="ghost"
              onClick={onClose}
              aria-label="Close equalizer"
              autoFocus
            >
              <X className="h-4 w-4" />
            </LiquidGlassButton>
          </div>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap gap-2 mb-6">
          {Object.keys(EQ_PRESETS).map((preset) => (
            <LiquidGlassButton
              key={preset}
              variant="pill"
              active={eqPresetName === preset}
              onClick={() => applyEqPreset(preset)}
            >
              {preset}
            </LiquidGlassButton>
          ))}
        </div>

        {/* 10-Band Sliders */}
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-3 mb-6">
          {eqBands.map((band, idx) => {
            const style = {
              "--attr-min": -12,
              "--attr-max": 12,
              "--control-value": band.gainDb,
            } as CSSProperties;
            return (
              <div
                key={band.freqHz}
                className="flex flex-col items-center gap-2 rounded-2xl bg-white/[0.03] border border-white/10 p-2.5"
              >
                <span className="text-[11px] font-mono text-cyan-300 inline-flex items-center">
                  <RollingNumber
                    value={band.gainDb > 0 ? `+${band.gainDb}` : band.gainDb}
                  />
                  <span>dB</span>
                </span>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  value={band.gainDb}
                  disabled={!eqEnabled}
                  onChange={(e) => setEqBandGain(idx, Number(e.target.value))}
                  aria-label={`${band.label} Hz gain`}
                  style={style}
                  className="liquid-slider"
                />
                <span className="text-[11px] text-white/55 font-medium">
                  {band.label}Hz
                </span>
              </div>
            );
          })}
        </div>

        {/* Audio Crossfade */}
        <div className="flex items-center justify-between gap-4 rounded-2xl bg-white/[0.03] border border-white/10 px-4 py-3">
          <div>
            <p className="text-sm font-medium">Audio Crossfade</p>
            <p className="text-xs text-white/45 inline-flex items-center gap-1">
              <span>Live dual-deck transition between tracks:</span>
              <span className="font-mono text-cyan-300 font-semibold inline-flex items-center">
                <RollingNumber value={crossfadeSec} />
                <span>s</span>
              </span>
            </p>
          </div>
          <input
            type="range"
            min={0}
            max={12}
            step={1}
            value={crossfadeSec}
            onChange={(e) => setCrossfadeSec(Number(e.target.value))}
            aria-label="Audio Crossfade duration in seconds"
            style={
              {
                "--attr-min": 0,
                "--attr-max": 12,
                "--control-value": crossfadeSec,
              } as CSSProperties
            }
            className="liquid-slider !w-44"
          />
        </div>
      </motion.div>
    </dialog>
  );
}
