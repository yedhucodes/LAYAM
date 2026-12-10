import { Check, Laptop, RefreshCw, Smartphone, Speaker, X } from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { isTauriRuntime, nativeListAudioDevices } from "../../services/tauriBridge";
import { useShallow } from "zustand/react/shallow";
import { usePlayerStore } from "../../store/playerStore";
import { AudioDevice } from "../../types/music";
import { LiquidGlassButton } from "../glass/LiquidGlassButton";

interface AudioDeviceDialogProps {
  open: boolean;
  onClose: () => void;
}

export function AudioDeviceDialog({ open, onClose }: AudioDeviceDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const {
    devices,
    activeDeviceId,
    wasapiExclusive,
    spotifyConnected,
    spotifyDevices,
    setActiveDevice,
    setDevices,
    setWasapiExclusive,
  } = usePlayerStore(useShallow((s) => ({
    devices: s.devices,
    activeDeviceId: s.activeDeviceId,
    wasapiExclusive: s.wasapiExclusive,
    spotifyConnected: s.spotifyConnected,
    spotifyDevices: s.spotifyDevices,
    setActiveDevice: s.setActiveDevice,
    setDevices: s.setDevices,
    setWasapiExclusive: s.setWasapiExclusive,
  })));

  const [refreshing, setRefreshing] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);
  const inTauri = isTauriRuntime();

  const refreshDevices = useCallback(async () => {
    setRefreshing(true);
    setStatusLabel(null);
    try {
      if (inTauri) {
        const nativeDevices = await nativeListAudioDevices();
        if (nativeDevices.length > 0) {
          setDevices(nativeDevices);
          setStatusLabel(`Detected ${nativeDevices.length} WASAPI output device(s).`);
          return;
        }
      }

      if (typeof navigator !== "undefined" && navigator.mediaDevices?.enumerateDevices) {
        const all = await navigator.mediaDevices.enumerateDevices();
        const outputs = all.filter((d) => d.kind === "audiooutput");
        if (outputs.length > 0) {
          const mapped: AudioDevice[] = outputs.map((d, idx) => ({
            id: d.deviceId || `web-output-${idx}`,
            name:
              d.label?.trim() ||
              (d.deviceId === "default"
                ? "System Default Audio Output"
                : `Audio Output ${idx + 1}`),
            backend: "WASAPI Shared",
            maxSampleRateHz: 48000,
            isDefault: d.deviceId === "default" || idx === 0,
          }));
          setDevices(mapped);
          setStatusLabel(`Detected ${mapped.length} browser audio output(s).`);
          return;
        }
      }

      setStatusLabel(
        inTauri
          ? "Using default WASAPI system output."
          : "Browser exposes default Web Audio output."
      );
    } catch {
      setStatusLabel("Could not enumerate extra outputs; using system default.");
    } finally {
      setRefreshing(false);
    }
  }, [inTauri, setDevices]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      void refreshDevices();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, refreshDevices]);

  const activeDevice = devices.find((d) => d.id === activeDeviceId) ?? devices[0];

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
      aria-labelledby="device-dialog-title"
      className="liquid-glass rounded-3xl p-0 text-white w-full max-w-lg border border-white/15 bg-[#0b0e16]/90 overflow-hidden"
    >
      <motion.div
        key={open ? "device-open" : "device-closed"}
        initial={{ opacity: 0, scale: 0.94, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformOrigin: "bottom right" }}
        className="p-6"
      >
        <div className="flex items-center justify-between mb-5 gap-3">
          <div>
            <h1 id="device-dialog-title" className="text-lg font-semibold">
              Audio Output & Spotify Connect
            </h1>
            <p className="text-xs text-white/50">
              {inTauri
                ? "Configure Windows WASAPI routing or transfer playback"
                : "Web Audio API output routing (WASAPI exclusive requires desktop Tauri)"}
            </p>
          </div>
          <LiquidGlassButton
            variant="ghost"
            onClick={onClose}
            aria-label="Close device dialog"
            autoFocus
          >
            <X className="h-4 w-4" />
          </LiquidGlassButton>
        </div>

        {/* Truthful Output Mode Banner */}
        <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl bg-cyan-500/10 border border-cyan-400/25 px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-cyan-200">
              {inTauri
                ? "WASAPI Exclusive Mode (Bit-Perfect)"
                : "Web Audio Output Mode"}
            </p>
            <p className="text-xs text-cyan-100/60">
              {inTauri
                ? wasapiExclusive
                  ? "Requests exclusive hardware access; falls back to Shared if unsupported"
                  : "Windows WASAPI Shared mixer active"
                : "Running in browser — audio routes through Web Audio DSP mixer"}
            </p>
          </div>
          {inTauri ? (
            <LiquidGlassButton
              variant="pill"
              active={wasapiExclusive}
              onClick={() => setWasapiExclusive(!wasapiExclusive)}
            >
              {wasapiExclusive ? "Exclusive" : "Shared"}
            </LiquidGlassButton>
          ) : (
            <span className="shrink-0 text-[11px] font-semibold text-cyan-200 bg-cyan-400/15 px-2.5 py-1 rounded-full border border-cyan-400/30">
              Web Audio
            </span>
          )}
        </div>

        {/* Audio Output Hardware Header + Refresh */}
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-white/45">
            {inTauri ? "Windows Audio Hardware" : "Web Audio Output Devices"}
          </h2>
          <LiquidGlassButton
            variant="pill"
            onClick={() => void refreshDevices()}
            disabled={refreshing}
            aria-label="Refresh audio devices"
            className="!px-2.5 !py-1 !text-[11px]"
          >
            <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
            Refresh Devices
          </LiquidGlassButton>
        </div>

        {statusLabel && (
          <p className="text-[11px] text-cyan-300/90 mb-2">{statusLabel}</p>
        )}

        <div className="space-y-2 mb-6 max-h-52 overflow-y-auto glass-scroll rubber-scroll pr-0.5">
          {devices.map((dev, idx) => {
            const selected = dev.id === activeDeviceId;
            return (
              <motion.button
                key={dev.id}
                type="button"
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.18, delay: Math.min(idx * 0.025, 0.18) }}
                whileTap={{ scaleX: 1.02, scaleY: 0.96 }}
                onClick={() => {
                  setActiveDevice(dev.id);
                  setStatusLabel(`Selected output: ${dev.name}`);
                }}
                className={`w-full flex items-center justify-between rounded-2xl px-4 py-3 text-left border transition-colors duration-200 cursor-pointer ${
                  selected
                    ? "bg-white/10 border-cyan-400/45"
                    : "bg-white/[0.03] border-white/10 hover:bg-white/[0.07]"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Speaker className="h-4 w-4 text-cyan-300 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{dev.name}</p>
                    <p className="text-xs text-white/45 truncate">
                      {inTauri ? dev.backend : "Web Audio Output"} • Up to{" "}
                      {(dev.maxSampleRateHz / 1000).toFixed(1)}kHz
                      {dev.isDefault ? " • Default" : ""}
                    </p>
                  </div>
                </div>
                {selected && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-300 shrink-0">
                    <Check className="h-4 w-4" />
                    Active
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>

        {activeDevice && (
          <p className="text-[11px] text-white/50 mb-4">
            Active output:{" "}
            <span className="text-white font-medium">{activeDevice.name}</span>
          </p>
        )}

        {/* Spotify Connect Devices */}
        <h2 className="text-xs font-semibold uppercase tracking-wider text-white/45 mb-2">
          Spotify Connect ({spotifyConnected ? "Active" : "Disconnected"})
        </h2>
        <div className="space-y-2">
          {spotifyDevices.map((sp) => (
            <div
              key={sp.id}
              className="flex items-center justify-between rounded-2xl bg-white/[0.03] border border-white/10 px-4 py-3"
            >
              <div className="flex items-center gap-3">
                {sp.type === "Smartphone" ? (
                  <Smartphone className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Laptop className="h-4 w-4 text-emerald-400" />
                )}
                <div>
                  <p className="text-sm font-medium">{sp.name}</p>
                  <p className="text-xs text-white/45">
                    {sp.isActive ? "Currently playing here" : "Available on network"}
                  </p>
                </div>
              </div>
              {sp.isActive && (
                <span className="text-[11px] font-semibold text-emerald-300 bg-emerald-400/15 px-2.5 py-0.5 rounded-full border border-emerald-400/30">
                  Active
                </span>
              )}
            </div>
          ))}
        </div>
      </motion.div>
    </dialog>
  );
}
