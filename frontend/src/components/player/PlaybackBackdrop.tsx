import { useShallow } from "zustand/react/shallow";
import { usePlayerStore } from "../../store/playerStore";
import { FluidShaderCanvas } from "../glass/FluidShaderCanvas";

/** Keep frame-sampled video colors out of the main application render tree. */
export function PlaybackBackdrop() {
  const { ambientEdgeColors, extractedPalette, mediaMode, isPlaying, ambientSettings } =
    usePlayerStore(useShallow((state) => ({
      ambientEdgeColors: state.ambientEdgeColors,
      extractedPalette: state.extractedPalette,
      mediaMode: state.mediaMode,
      isPlaying: state.isPlaying,
      ambientSettings: state.ambientSettings,
    })));
  const videoAmbient = mediaMode === "video" && ambientSettings.enabled;
  const colors: [string, string, string] = videoAmbient
    ? [ambientEdgeColors[0], ambientEdgeColors[1], ambientEdgeColors[2]]
    : extractedPalette;

  return (
    <>
      <FluidShaderCanvas
        colors={colors}
        isPlaying={isPlaying}
        audioSource={mediaMode}
        intensity={videoAmbient ? Math.max(1.15, ambientSettings.intensity * 1.45) : 0.9}
      />
      {videoAmbient && (
        <div
          aria-hidden="true"
          style={{
            opacity: Math.min(0.85, ambientSettings.intensity * 0.72),
            background: [
              `radial-gradient(ellipse 80% 45% at 50% 0%, ${ambientEdgeColors[0]}99 0%, transparent 72%)`,
              `radial-gradient(ellipse 45% 80% at 100% 50%, ${ambientEdgeColors[1]}88 0%, transparent 72%)`,
              `radial-gradient(ellipse 80% 45% at 50% 100%, ${ambientEdgeColors[2]}99 0%, transparent 72%)`,
              `radial-gradient(ellipse 45% 80% at 0% 50%, ${ambientEdgeColors[3]}88 0%, transparent 72%)`,
            ].join(", "),
          }}
          className="pointer-events-none fixed inset-0 z-0"
        />
      )}
    </>
  );
}
