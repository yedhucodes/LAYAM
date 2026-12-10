import { useShallow } from "zustand/react/shallow";
import { CheckCircle2, Link2, Radio, Sparkles, X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import {
  buildSpotifyAuthUrl,
  extractSpotifyPlaylistId,
} from "../../services/spotifyAuth";
import { isTauriRuntime } from "../../services/tauriBridge";
import { usePlayerStore } from "../../store/playerStore";
import { LiquidGlassButton } from "../glass/LiquidGlassButton";
import { CelebrationBurst } from "../glass/MotionPrimitives";

interface SpotifyConnectDialogProps {
  open: boolean;
  onClose: () => void;
}

export function SpotifyConnectDialog({ open, onClose }: SpotifyConnectDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const {
    spotifyConnected,
    spotifyUser,
    spotifyClientId,
    routeSpotifyViaYoutube,
    setSpotifyClientId,
    setRouteSpotifyViaYoutube,
    disconnectSpotify,
  } = usePlayerStore(useShallow((s) => ({
    spotifyConnected: s.spotifyConnected,
    spotifyUser: s.spotifyUser,
    spotifyClientId: s.spotifyClientId,
    routeSpotifyViaYoutube: s.routeSpotifyViaYoutube,
    setSpotifyClientId: s.setSpotifyClientId,
    setRouteSpotifyViaYoutube: s.setRouteSpotifyViaYoutube,
    disconnectSpotify: s.disconnectSpotify,
  })));

  const [clientIdInput, setClientIdInput] = useState(spotifyClientId);
  const [playlistUrl, setPlaylistUrl] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<"clientId" | "playlist" | null>(null);
  const [shakeSeq, setShakeSeq] = useState(0);
  const [celebrateLabel, setCelebrateLabel] = useState<string | null>(null);

  useEffect(() => {
    setClientIdInput(spotifyClientId);
  }, [spotifyClientId]);

  useEffect(() => {
    if (spotifyConnected && open) {
      setCelebrateLabel(
        spotifyUser ? `Spotify connected as ${spotifyUser}!` : "Spotify connected!"
      );
    }
  }, [spotifyConnected, spotifyUser, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setErrorField(null);
      setStatusMsg(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const resolvedRedirectUri = isTauriRuntime()
    ? "http://127.0.0.1:4382/callback"
    : window.location.hostname === "localhost"
      ? `http://127.0.0.1:${window.location.port || "1420"}/callback`
      : `${window.location.origin}/callback`;

  const handleOAuthConnect = async () => {
    const cleanId = clientIdInput.trim();
    if (!cleanId) {
      setErrorField("clientId");
      setShakeSeq((n) => n + 1);
      setStatusMsg("Enter your Spotify Developer Client ID first.");
      return;
    }
    setErrorField(null);
    setSpotifyClientId(cleanId);

    // Ensure PKCE sessionStorage & callback share the exact 127.0.0.1 origin
    if (!isTauriRuntime() && window.location.hostname === "localhost") {
      const port = window.location.port || "1420";
      window.location.assign(
        `http://127.0.0.1:${port}/?spotify_connect_cid=${encodeURIComponent(cleanId)}`
      );
      return;
    }

    const { url, verifier } = await buildSpotifyAuthUrl(cleanId, resolvedRedirectUri);
    sessionStorage.setItem("glarva_pkce_verifier", verifier);
    sessionStorage.setItem("glarva_pkce_redirect", resolvedRedirectUri);
    window.location.assign(url);
  };

  const handlePlaylistImport = () => {
    const plId = extractSpotifyPlaylistId(playlistUrl.trim());
    if (!plId) {
      setErrorField("playlist");
      setShakeSeq((n) => n + 1);
      setStatusMsg("Paste a valid Spotify playlist URL (open.spotify.com/playlist/...).");
      return;
    }
    setErrorField("playlist");
    setStatusMsg("Spotify playlist import is unavailable until token refresh and track retrieval are complete.");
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
      aria-labelledby="spotify-dialog-title"
      className="liquid-glass rounded-3xl p-0 text-white w-full max-w-lg border border-white/15 bg-[#0b0e16]/90 overflow-hidden"
    >
      <motion.div
        key={open ? "spotify-open" : "spotify-closed"}
        initial={{ opacity: 0, scale: 0.94, y: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformOrigin: "top right" }}
        className="p-6"
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-full bg-emerald-400/15 border border-emerald-400/35 flex items-center justify-center text-emerald-300">
              <Radio className="h-4 w-4" />
            </div>
            <div>
              <h1 id="spotify-dialog-title" className="text-lg font-semibold">
                Spotify + Ad-Free YouTube Routing
              </h1>
              <p className="text-xs text-white/50">
                Connect Spotify Free or Premium — audio routes ad-free via YouTube
              </p>
            </div>
          </div>
          <LiquidGlassButton
            variant="ghost"
            onClick={onClose}
            aria-label="Close Spotify dialog"
            autoFocus
          >
            <X className="h-4 w-4" />
          </LiquidGlassButton>
        </div>

        {celebrateLabel && (
          <div className="mb-4 flex justify-center">
            <CelebrationBurst active={Boolean(celebrateLabel)} label={celebrateLabel} />
          </div>
        )}

        {/* Route via YouTube Toggle */}
        <div className="mb-5 flex items-center justify-between rounded-2xl bg-cyan-500/10 border border-cyan-400/25 px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-cyan-200 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              Route Spotify Playback via YouTube (Ad-Free)
            </p>
            <p className="text-xs text-cyan-100/60">
              Matches artist, title & duration to official YT audio (works on Free tier)
            </p>
          </div>
          <LiquidGlassButton
            variant="pill"
            active={routeSpotifyViaYoutube}
            onClick={() => setRouteSpotifyViaYoutube(!routeSpotifyViaYoutube)}
          >
            {routeSpotifyViaYoutube ? "Routed" : "Off"}
          </LiquidGlassButton>
        </div>

        {/* OAuth PKCE Section */}
        <div
          key={`cid-${errorField === "clientId" ? shakeSeq : 0}`}
          className={`space-y-3 mb-5 rounded-2xl bg-white/[0.03] border p-4 ${
            errorField === "clientId"
              ? "border-rose-400/50 animate-shake"
              : "border-white/10"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-white/60">
              Spotify OAuth 2.0 PKCE
            </span>
            {spotifyConnected && (
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {spotifyUser}
              </span>
            )}
          </div>

          <input
            type="text"
            value={clientIdInput}
            onChange={(e) => {
              setClientIdInput(e.target.value);
              if (errorField === "clientId") setErrorField(null);
            }}
            placeholder="Spotify Developer Client ID (no secret needed)"
            aria-label="Spotify Developer Client ID"
            className="w-full rounded-xl bg-white/[0.06] border border-white/15 px-3.5 py-2 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-cyan-400/50"
          />

          <p className="text-[11px] text-white/50 font-mono truncate" title={resolvedRedirectUri}>
            Redirect URI: <span className="text-zinc-200">{resolvedRedirectUri}</span>
          </p>

          <div className="flex items-center gap-2">
            <LiquidGlassButton
              variant="primary"
              onClick={handleOAuthConnect}
              className="flex-1 !py-2 !text-xs"
            >
              Connect Spotify Account
            </LiquidGlassButton>
            {spotifyConnected && (
              <LiquidGlassButton
                variant="pill"
                onClick={() => {
                  disconnectSpotify();
                  setCelebrateLabel(null);
                }}
              >
                Disconnect
              </LiquidGlassButton>
            )}
          </div>
        </div>

        {/* Quick Public Playlist URL Import */}
        <div
          key={`pl-${errorField === "playlist" ? shakeSeq : 0}`}
          className={`space-y-2.5 rounded-2xl bg-white/[0.03] border p-4 ${
            errorField === "playlist"
              ? "border-rose-400/50 animate-shake"
              : "border-white/10"
          }`}
        >
          <span className="text-xs font-semibold uppercase tracking-wider text-white/60 flex items-center gap-1.5">
            <Link2 className="h-3.5 w-3.5" />
            Quick Import Public Playlist URL
          </span>
          <div className="flex items-center gap-2">
            <input
              type="url"
              value={playlistUrl}
              onChange={(e) => {
                setPlaylistUrl(e.target.value);
                if (errorField === "playlist") setErrorField(null);
              }}
              placeholder="https://open.spotify.com/playlist/..."
              aria-label="Spotify playlist URL"
              className="flex-1 rounded-xl bg-white/[0.06] border border-white/15 px-3 py-2 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-cyan-400/50"
            />
            <LiquidGlassButton variant="pill" onClick={handlePlaylistImport}>
              Import
            </LiquidGlassButton>
          </div>
          {statusMsg && (
            <p
              className={`text-[11px] pt-1 ${
                errorField ? "text-rose-400" : "text-cyan-300"
              }`}
            >
              {statusMsg}
            </p>
          )}
        </div>
      </motion.div>
    </dialog>
  );
}
