import {
  CheckCircle2,
  Film,
  Headphones,
  LogIn,
  LogOut,
  Radio,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  Volume2,
} from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import {
  buildDiscordPresencePayload,
  syncDiscordPresence,
} from "../../services/discordRpc";
import { EQ_PRESETS } from "../../store/playerStore";
import { usePlayerStore } from "../../store/playerStore";
import { VideoQualityOption } from "../../types/music";
import { LiquidGlassButton } from "../glass/LiquidGlassButton";

interface SettingsViewProps {
  onOpenAuth: () => void;
  onOpenSpotify: () => void;
  onOpenEq: () => void;
  onOpenDevices: () => void;
}

const VIDEO_QUALITIES: VideoQualityOption[] = [
  "360p",
  "480p",
  "720p",
  "1080p",
  "1440p",
  "2160p",
];

export function SettingsView({
  onOpenAuth,
  onOpenSpotify,
  onOpenEq,
  onOpenDevices,
}: SettingsViewProps) {
  const {
    authUser,
    logout,
    spotifyConnected,
    spotifyUser,
    spotifyClientId,
    routeSpotifyViaYoutube,
    setRouteSpotifyViaYoutube,
    disconnectSpotify,
    discordRpcEnabled,
    discordClientId,
    setDiscordRpcEnabled,
    setDiscordClientId,
    currentTrack,
    isPlaying,
    mediaMode,
    autoplayEnabled,
    setAutoplayEnabled,
    wasapiExclusive,
    setWasapiExclusive,
    crossfadeSec,
    setCrossfadeSec,
    eqPresetName,
    applyEqPreset,
    videoQuality,
    setVideoQuality,
    ambientSettings,
    setAmbientSettings,
  } = usePlayerStore();

  const [rpcTestStatus, setRpcTestStatus] = useState<string | null>(null);
  const [testingRpc, setTestingRpc] = useState(false);

  const handleTestDiscordRpc = async () => {
    if (!discordClientId.trim()) {
      setRpcTestStatus("Enter your Discord Application Client ID first.");
      return;
    }
    setTestingRpc(true);
    setRpcTestStatus("Testing Discord IPC connection...");
    const payload = buildDiscordPresencePayload({
      clientId: discordClientId,
      track: currentTrack,
      isPlaying,
      positionSec: 0,
      durationSec: currentTrack.durationSec || 200,
      mediaMode,
    });
    const res = await syncDiscordPresence(payload);
    setTestingRpc(false);
    setRpcTestStatus(
      res.ok
        ? "Connected! Discord Rich Presence updated."
        : res.reason || "Discord desktop client not detected."
    );
  };

  return (
    <motion.div
      key="settings-view"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6 pb-8"
    >
      <div>
        <h2 className="font-display text-2xl font-extrabold text-white">
          Settings, Connectors & Logins
        </h2>
        <p className="text-xs text-zinc-400 mt-1">
          Manage your LAYAM account, Spotify & Discord connectors, audio DSP, and Ambilight video
        </p>
      </div>

      {/* 1. Logins & Accounts */}
      <section className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 space-y-4">
        <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
          <UserCheck className="h-4 w-4 text-cyan-300" />
          Logins & Accounts
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* LAYAM Account */}
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 flex flex-col justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-white">LAYAM Account</p>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                {authUser
                  ? `${authUser.name} (${authUser.email || "Guest"})`
                  : "Not signed in"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <LiquidGlassButton variant="pill" onClick={onOpenAuth}>
                <LogIn className="h-3.5 w-3.5" />
                {authUser ? "Switch Account" : "Sign In / Register"}
              </LiquidGlassButton>
              {authUser && (
                <LiquidGlassButton variant="ghost" onClick={logout} title="Sign Out">
                  <LogOut className="h-3.5 w-3.5" />
                </LiquidGlassButton>
              )}
            </div>
          </div>

          {/* Spotify Account */}
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-white">
                  Spotify OAuth 2.0 PKCE
                </p>
                {spotifyConnected && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    Connected
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-400 mt-0.5 truncate">
                {spotifyConnected
                  ? `Signed in as ${spotifyUser}`
                  : spotifyClientId
                    ? `Client ID: ${spotifyClientId.slice(0, 10)}…`
                    : "Connect Spotify Free or Premium"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <LiquidGlassButton variant="pill" onClick={onOpenSpotify}>
                <Radio className="h-3.5 w-3.5 text-emerald-300" />
                {spotifyConnected ? "Manage Spotify" : "Connect Spotify"}
              </LiquidGlassButton>
              {spotifyConnected && (
                <LiquidGlassButton variant="ghost" onClick={disconnectSpotify}>
                  Disconnect
                </LiquidGlassButton>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Connectors (Discord RPC & Spotify Routing) */}
      <section className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 space-y-4">
        <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-300" />
          Connectors
        </h3>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Discord Rich Presence */}
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 overflow-hidden">
            <div className="relative h-24 w-full overflow-hidden border-b border-white/10">
              <img
                src="/layam-discord-banner.jpg"
                alt="LAYAM Discord Banner"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#07090f] via-transparent to-transparent" />
              <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
                <span className="text-xs font-bold text-white">
                  Discord Rich Presence
                </span>
                <button
                  type="button"
                  onClick={() => setDiscordRpcEnabled(!discordRpcEnabled)}
                  className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border transition cursor-pointer ${
                    discordRpcEnabled
                      ? "bg-indigo-400/25 border-indigo-400/50 text-indigo-200"
                      : "bg-white/[0.06] border-white/10 text-zinc-400"
                  }`}
                >
                  {discordRpcEnabled ? "Active" : "Disabled"}
                </button>
              </div>
            </div>

            <div className="p-4 space-y-3">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={discordClientId}
                  onChange={(e) => setDiscordClientId(e.target.value)}
                  placeholder="Discord Application Client ID"
                  aria-label="Discord Client ID"
                  className="flex-1 rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-indigo-400/50"
                />
                <LiquidGlassButton
                  variant="pill"
                  onClick={() => void handleTestDiscordRpc()}
                  disabled={testingRpc}
                >
                  {testingRpc ? "Testing..." : "Test RPC"}
                </LiquidGlassButton>
              </div>
              {rpcTestStatus && (
                <p className="text-[11px] text-indigo-200">{rpcTestStatus}</p>
              )}
            </div>
          </div>

          {/* Routing & Autoplay Connectors */}
          <div className="space-y-3">
            <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-white">
                  Spotify → YouTube Ad-Free Routing
                </p>
                <p className="text-[11px] text-zinc-400">
                  Play Spotify tracks ad-free via official YT audio
                </p>
              </div>
              <LiquidGlassButton
                variant="pill"
                active={routeSpotifyViaYoutube}
                onClick={() => setRouteSpotifyViaYoutube(!routeSpotifyViaYoutube)}
              >
                {routeSpotifyViaYoutube ? "On" : "Off"}
              </LiquidGlassButton>
            </div>

            <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-white">
                  Recommendation Autoplay Radio
                </p>
                <p className="text-[11px] text-zinc-400">
                  Automatically queue next song from your chosen genres
                </p>
              </div>
              <LiquidGlassButton
                variant="pill"
                active={autoplayEnabled}
                onClick={() => setAutoplayEnabled(!autoplayEnabled)}
              >
                {autoplayEnabled ? "On" : "Off"}
              </LiquidGlassButton>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Audio DSP & Video / Ambilight */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-emerald-300" />
              Audio & Equalizer
            </h3>
            <div className="flex items-center gap-2">
              <LiquidGlassButton variant="pill" onClick={onOpenEq}>
                <SlidersHorizontal className="h-3.5 w-3.5" />
                10-Band EQ
              </LiquidGlassButton>
              <LiquidGlassButton variant="pill" onClick={onOpenDevices}>
                <Headphones className="h-3.5 w-3.5" />
                Devices
              </LiquidGlassButton>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {Object.keys(EQ_PRESETS).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => applyEqPreset(preset)}
                className={`px-2.5 py-1 rounded-full text-[11px] border transition cursor-pointer ${
                  eqPresetName === preset
                    ? "bg-zinc-100 text-zinc-950 font-semibold border-white"
                    : "bg-white/[0.05] text-zinc-300 border-white/10 hover:bg-white/10"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/10">
            <span className="text-xs text-zinc-300">WASAPI Exclusive Mode</span>
            <LiquidGlassButton
              variant="pill"
              active={wasapiExclusive}
              onClick={() => setWasapiExclusive(!wasapiExclusive)}
            >
              {wasapiExclusive ? "Exclusive" : "Shared"}
            </LiquidGlassButton>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs text-zinc-400">
              <span>Crossfade</span>
              <span className="font-mono text-white">{crossfadeSec}s</span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              value={crossfadeSec}
              onChange={(e) => setCrossfadeSec(Number(e.target.value))}
              aria-label="Crossfade seconds"
              className="liquid-slider w-full"
            />
          </div>
        </section>

        <section className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 space-y-4">
          <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
            <Film className="h-4 w-4 text-cyan-300" />
            Video & Full-Screen Ambilight
          </h3>

          <div className="space-y-1.5">
            <span className="text-xs text-zinc-400">Preferred Video Quality</span>
            <div className="flex flex-wrap gap-1.5">
              {VIDEO_QUALITIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setVideoQuality(q)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-mono border transition cursor-pointer ${
                    videoQuality === q
                      ? "bg-cyan-400/20 border-cyan-400/50 text-cyan-200 font-semibold"
                      : "bg-white/[0.05] border-white/10 text-zinc-400 hover:text-white"
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/10">
            <span className="text-xs text-zinc-300">Ambilight Backdrop</span>
            <LiquidGlassButton
              variant="pill"
              active={ambientSettings.enabled}
              onClick={() =>
                setAmbientSettings({ enabled: !ambientSettings.enabled })
              }
            >
              {ambientSettings.enabled ? "Enabled" : "Off"}
            </LiquidGlassButton>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs text-zinc-400">
              <span>Ambilight Intensity</span>
              <span className="font-mono text-white">
                {Math.round(ambientSettings.intensity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={20}
              max={100}
              value={Math.round(ambientSettings.intensity * 100)}
              onChange={(e) =>
                setAmbientSettings({ intensity: Number(e.target.value) / 100 })
              }
              aria-label="Ambilight intensity"
              className="liquid-slider w-full"
            />
          </div>
        </section>
      </div>
    </motion.div>
  );
}
