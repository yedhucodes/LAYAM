import { useShallow } from "zustand/react/shallow";
import { downloadSyncRecovery } from "../../services/cloud/cloudSync";
import {
  CheckCircle2,
  Download,
  Film,
  Gauge,
  Headphones,
  Keyboard,
  LogIn,
  LogOut,
  Moon,
  Radio,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  Volume2,
} from "lucide-react";
import { motion } from "motion/react";
import { CSSProperties, useEffect, useState } from "react";
import {
  buildDiscordPresencePayload,
  syncDiscordPresence,
} from "../../services/discordRpc";
import { EQ_PRESETS, usePlayerStore } from "../../store/playerStore";
import { clearDiagnosticLog, downloadDiagnosticLog, getDiagnosticLog, subscribeDiagnosticLog } from "../../services/diagnosticLog";
import { clearPlaybackMetrics, getPlaybackMetrics, subscribePlaybackMetrics } from "../../services/playbackMetrics";
import { SleepTimerMode, VideoQualityOption } from "../../types/music";
import { LiquidGlassButton } from "../glass/LiquidGlassButton";
import { RollingNumber } from "../glass/RollingNumber";

interface SettingsViewProps {
  onOpenAuth: () => void;
  onOpenSpotify: () => void;
  onOpenEq: () => void;
  onOpenDevices: () => void;
  onOpenShortcuts?: () => void;
}

const VIDEO_QUALITIES: VideoQualityOption[] = [
  "360p",
  "480p",
  "720p",
  "1080p",
  "1440p",
  "2160p",
];

const SLEEP_TIMER_OPTIONS: Array<{ mode: SleepTimerMode; label: string }> = [
  { mode: "off", label: "Off" },
  { mode: "15m", label: "15m" },
  { mode: "30m", label: "30m" },
  { mode: "45m", label: "45m" },
  { mode: "60m", label: "60m" },
  { mode: "end_of_track", label: "End of track" },
];

const SPEED_PRESETS = [0.75, 1, 1.25, 1.5, 2] as const;

function formatCountdown(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function SettingsView({
  onOpenAuth,
  onOpenSpotify,
  onOpenEq,
  onOpenDevices,
  onOpenShortcuts,
}: SettingsViewProps) {
  const {
    cloudSyncStatus,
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
    playbackRate,
    setPlaybackRate,
    sleepTimerMode,
    sleepTimerEndsAt,
    setSleepTimer,
    clearSleepTimer,
    eqPresetName,
    applyEqPreset,
    videoQuality,
    setVideoQuality,
    ambientSettings,
    setAmbientSettings,
  } = usePlayerStore(useShallow((s) => ({
    cloudSyncStatus: s.cloudSyncStatus,
    authUser: s.authUser,
    logout: s.logout,
    spotifyConnected: s.spotifyConnected,
    spotifyUser: s.spotifyUser,
    spotifyClientId: s.spotifyClientId,
    routeSpotifyViaYoutube: s.routeSpotifyViaYoutube,
    setRouteSpotifyViaYoutube: s.setRouteSpotifyViaYoutube,
    disconnectSpotify: s.disconnectSpotify,
    discordRpcEnabled: s.discordRpcEnabled,
    discordClientId: s.discordClientId,
    setDiscordRpcEnabled: s.setDiscordRpcEnabled,
    setDiscordClientId: s.setDiscordClientId,
    currentTrack: s.currentTrack,
    isPlaying: s.isPlaying,
    mediaMode: s.mediaMode,
    autoplayEnabled: s.autoplayEnabled,
    setAutoplayEnabled: s.setAutoplayEnabled,
    wasapiExclusive: s.wasapiExclusive,
    setWasapiExclusive: s.setWasapiExclusive,
    crossfadeSec: s.crossfadeSec,
    setCrossfadeSec: s.setCrossfadeSec,
    playbackRate: s.playbackRate,
    setPlaybackRate: s.setPlaybackRate,
    sleepTimerMode: s.sleepTimerMode,
    sleepTimerEndsAt: s.sleepTimerEndsAt,
    setSleepTimer: s.setSleepTimer,
    clearSleepTimer: s.clearSleepTimer,
    eqPresetName: s.eqPresetName,
    applyEqPreset: s.applyEqPreset,
    videoQuality: s.videoQuality,
    setVideoQuality: s.setVideoQuality,
    ambientSettings: s.ambientSettings,
    setAmbientSettings: s.setAmbientSettings,
  })));

  const [rpcTestStatus, setRpcTestStatus] = useState<string | null>(null);
  const [testingRpc, setTestingRpc] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [diagnostics, setDiagnostics] = useState(getDiagnosticLog);
  const [playbackMetrics, setPlaybackMetrics] = useState(getPlaybackMetrics);

  useEffect(() => subscribeDiagnosticLog(() => setDiagnostics(getDiagnosticLog())), []);
  useEffect(() => subscribePlaybackMetrics(() => setPlaybackMetrics(getPlaybackMetrics())), []);

  useEffect(() => {
    if (!sleepTimerEndsAt) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [sleepTimerEndsAt]);

  const sleepRemainingSec =
    sleepTimerEndsAt !== null
      ? Math.max(0, Math.ceil((sleepTimerEndsAt - nowMs) / 1000))
      : null;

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
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6 pb-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-white">
            Settings, Connectors & Logins
          </h2>
          <p className="text-xs text-zinc-400 mt-1">
            Manage your LAYAM account, Spotify & Discord connectors, audio DSP, and Ambilight video
          </p>
        </div>
        {onOpenShortcuts && (
          <LiquidGlassButton
            variant="pill"
            onClick={onOpenShortcuts}
            aria-label="Keyboard Shortcuts (?)"
          >
            <Keyboard className="h-3.5 w-3.5 text-cyan-300" />
            Keyboard Shortcuts (?)
          </LiquidGlassButton>
        )}
      </div>

      {/* 1. Logins & Accounts */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, delay: 0.03 }}
        className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 space-y-4"
      >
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
      </motion.section>

      <section className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 space-y-3">
        <h3 className="text-sm font-semibold">Cloud sync</h3>
        <p role="status" className="text-sm text-zinc-300">{cloudSyncStatus}</p>
        <p className="text-xs text-zinc-400">Preferences, online playlists and liked tracks sync with your account. Local files stay on this device.</p>
        {authUser && !authUser.isGuest && <button type="button" className="text-xs underline" onClick={() => {
          try { downloadSyncRecovery(); } catch (error) { usePlayerStore.setState({ cloudSyncStatus: String(error instanceof Error ? error.message : error) }); }
        }}>Download conflict recovery copy</button>}
      </section>

      <section className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">Diagnostic log</h3>
            <p className="text-xs text-zinc-400 mt-1">Recent errors and playback timings stay on this device. Export them when reporting a problem.</p>
          </div>
          <div className="flex gap-2">
            <LiquidGlassButton variant="pill" onClick={downloadDiagnosticLog} disabled={diagnostics.length === 0 && playbackMetrics.length === 0}>
              <Download className="h-3.5 w-3.5" /> Download log
            </LiquidGlassButton>
            <LiquidGlassButton variant="ghost" onClick={() => { clearDiagnosticLog(); clearPlaybackMetrics(); }} disabled={diagnostics.length === 0 && playbackMetrics.length === 0}>
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </LiquidGlassButton>
          </div>
        </div>
        {playbackMetrics.length > 0 && (
          <p className="text-xs text-zinc-300">
            Last start: {playbackMetrics[playbackMetrics.length - 1].playEventMs} ms
            {playbackMetrics[playbackMetrics.length - 1].rebufferMs !== null
              ? ` · last buffering: ${playbackMetrics[playbackMetrics.length - 1].rebufferMs} ms`
              : ""}
          </p>
        )}
        {diagnostics.length === 0 ? (
          <p className="text-xs text-zinc-400">No errors recorded.</p>
        ) : (
          <div className="max-h-56 overflow-y-auto space-y-2" aria-label="Recent diagnostic entries">
            {diagnostics.slice(0, 10).map((entry, index) => (
              <div key={`${entry.time}-${index}`} className="rounded-xl bg-white/[0.03] border border-white/[0.07] px-3 py-2 text-xs">
                <div className="flex flex-wrap gap-2 text-zinc-400">
                  <span>{new Date(entry.time).toLocaleString()}</span>
                  <span className="text-amber-300">{entry.area}</span>
                </div>
                <p className="text-zinc-200 mt-1 break-words">{entry.message}</p>
                {Object.keys(entry.details).length > 0 && (
                  <p className="text-zinc-500 mt-1 break-words font-mono">{JSON.stringify(entry.details)}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Connectors (Discord RPC & Spotify Routing) */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, delay: 0.06 }}
        className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 space-y-4"
      >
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
                  className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border transition-colors duration-200 cursor-pointer ${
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
      </motion.section>

      {/* 3. Playback Speed & Sleep Timer */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, delay: 0.09 }}
        className="grid grid-cols-1 lg:grid-cols-2 gap-4"
      >
        <div className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
              <Gauge className="h-4 w-4 text-cyan-300" />
              Playback Speed
            </h3>
            <span className="font-mono text-xs font-semibold text-cyan-300 inline-flex items-center">
              <RollingNumber value={playbackRate.toFixed(2)} />
              <span>x</span>
            </span>
          </div>

          <input
            type="range"
            min={0.5}
            max={2}
            step={0.05}
            value={playbackRate}
            onChange={(e) => setPlaybackRate(Number(e.target.value))}
            aria-label="Playback speed"
            style={
              {
                "--attr-min": 0.5,
                "--attr-max": 2,
                "--control-value": playbackRate,
              } as CSSProperties
            }
            className="liquid-slider w-full"
          />

          <div className="flex flex-wrap gap-1.5">
            {SPEED_PRESETS.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => setPlaybackRate(rate)}
                className={`glass-interactive px-2.5 py-1 rounded-full text-[11px] font-mono border cursor-pointer ${
                  playbackRate === rate
                    ? "bg-cyan-400/20 border-cyan-400/50 text-cyan-200 font-semibold"
                    : "bg-white/[0.05] border-white/10 text-zinc-300 hover:bg-white/10"
                }`}
              >
                {rate}x
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
              <Moon className="h-4 w-4 text-indigo-300" />
              Sleep Timer
            </h3>
            <span className="font-mono text-xs font-semibold text-indigo-200 inline-flex items-center gap-1">
              {sleepTimerMode === "off" ? (
                "Off"
              ) : sleepTimerMode === "end_of_track" ? (
                "After track"
              ) : sleepRemainingSec !== null ? (
                <RollingNumber value={formatCountdown(sleepRemainingSec)} />
              ) : (
                sleepTimerMode
              )}
            </span>
          </div>

          <p className="text-[11px] text-zinc-400">
            Smoothly fades Web Audio master gain to zero and pauses playback without altering your saved volume.
          </p>

          <div className="flex flex-wrap gap-1.5">
            {SLEEP_TIMER_OPTIONS.map((opt) => (
              <button
                key={opt.mode}
                type="button"
                onClick={() =>
                  opt.mode === "off" ? clearSleepTimer() : setSleepTimer(opt.mode)
                }
                className={`glass-interactive px-3 py-1 rounded-full text-[11px] border cursor-pointer ${
                  sleepTimerMode === opt.mode
                    ? "bg-indigo-400/25 border-indigo-400/50 text-indigo-100 font-semibold"
                    : "bg-white/[0.05] border-white/10 text-zinc-300 hover:bg-white/10"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </motion.section>

      {/* 4. Audio DSP & Video / Ambilight */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, delay: 0.12 }}
        className="grid grid-cols-1 lg:grid-cols-2 gap-4"
      >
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
                className={`glass-interactive px-2.5 py-1 rounded-full text-[11px] border cursor-pointer ${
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
              <span>Audio Crossfade</span>
              <span className="font-mono text-white inline-flex items-center">
                <RollingNumber value={crossfadeSec} />
                <span>s</span>
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              value={crossfadeSec}
              onChange={(e) => setCrossfadeSec(Number(e.target.value))}
              aria-label="Crossfade seconds"
              style={
                {
                  "--attr-min": 0,
                  "--attr-max": 12,
                  "--control-value": crossfadeSec,
                } as CSSProperties
              }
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
                  className={`glass-interactive px-2.5 py-1 rounded-full text-[11px] font-mono border cursor-pointer ${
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
              <span className="font-mono text-white inline-flex items-center">
                <RollingNumber value={Math.round(ambientSettings.intensity * 100)} />
                <span>%</span>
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
              style={
                {
                  "--attr-min": 20,
                  "--attr-max": 100,
                  "--control-value": Math.round(ambientSettings.intensity * 100),
                } as CSSProperties
              }
              className="liquid-slider w-full"
            />
          </div>
        </section>
      </motion.div>
    </motion.div>
  );
}
