import { Check, Laptop, Smartphone, Speaker, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { usePlayerStore } from "../../store/playerStore";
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
    setWasapiExclusive,
  } = usePlayerStore();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="device-dialog-title"
      className="liquid-glass rounded-3xl p-6 text-white w-full max-w-lg border border-white/15 bg-[#0b0e16]/90"
    >
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 id="device-dialog-title" className="text-lg font-semibold">
            Audio Output & Spotify Connect
          </h1>
          <p className="text-xs text-white/50">
            Configure bit-perfect Windows WASAPI routing or transfer playback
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

      {/* WASAPI Exclusive Toggle */}
      <div className="mb-5 flex items-center justify-between rounded-2xl bg-cyan-500/10 border border-cyan-400/25 px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-cyan-200">
            WASAPI Exclusive Mode (Bit-Perfect)
          </p>
          <p className="text-xs text-cyan-100/60">
            Bypasses Windows mixer resampling for 24-bit/192kHz DAC output
          </p>
        </div>
        <LiquidGlassButton
          variant="pill"
          active={wasapiExclusive}
          onClick={() => setWasapiExclusive(!wasapiExclusive)}
        >
          {wasapiExclusive ? "Enabled" : "Shared"}
        </LiquidGlassButton>
      </div>

      {/* Windows Audio Devices */}
      <h2 className="text-xs font-semibold uppercase tracking-wider text-white/45 mb-2">
        Windows Audio Hardware
      </h2>
      <div className="space-y-2 mb-6">
        {devices.map((dev) => {
          const selected = dev.id === activeDeviceId;
          return (
            <button
              key={dev.id}
              type="button"
              onClick={() => setActiveDevice(dev.id)}
              className={`w-full flex items-center justify-between rounded-2xl px-4 py-3 text-left border transition cursor-pointer ${
                selected
                  ? "bg-white/10 border-cyan-400/40"
                  : "bg-white/[0.03] border-white/10 hover:bg-white/[0.07]"
              }`}
            >
              <div className="flex items-center gap-3">
                <Speaker className="h-4 w-4 text-cyan-300" />
                <div>
                  <p className="text-sm font-medium">{dev.name}</p>
                  <p className="text-xs text-white/45">
                    {dev.backend} • Up to {(dev.maxSampleRateHz / 1000).toFixed(1)}kHz
                  </p>
                </div>
              </div>
              {selected && <Check className="h-4 w-4 text-cyan-300" />}
            </button>
          );
        })}
      </div>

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
    </dialog>
  );
}
