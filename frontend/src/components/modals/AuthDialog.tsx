import { authenticate, accountError, resetPassword } from "../../services/cloud/firebaseAuth";
import { recordDiagnostic } from "../../services/diagnosticLog";
import { LogOut, Radio, UserCheck, X } from "lucide-react";
import { motion } from "motion/react";
import { FormEvent, useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { usePlayerStore } from "../../store/playerStore";
import { LiquidGlassButton } from "../glass/LiquidGlassButton";
import { CelebrationBurst } from "../glass/MotionPrimitives";

interface AuthDialogProps {
  open: boolean;
  onClose: () => void;
  onOpenSpotify: () => void;
}

export function AuthDialog({ open, onClose, onOpenSpotify }: AuthDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const { authUser, setAuthSession, logout } = usePlayerStore(useShallow((s) => ({
    authUser: s.authUser,
    setAuthSession: s.setAuthSession,
    logout: s.logout,
  })));

  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeSeq, setShakeSeq] = useState(0);
  const [celebrateLabel, setCelebrateLabel] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      setErrorMsg(null);
      setCelebrateLabel(null);
      d.showModal();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const triggerSuccessAndClose = (label: string) => {
    setCelebrateLabel(label);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setCelebrateLabel(null);
      onClose();
    }, 650);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || password.length < 6) {
      setErrorMsg("Enter a valid email and password (min 6 characters).");
      setShakeSeq((n) => n + 1);
      return;
    }
    if (mode === "register" && !name.trim()) {
      setErrorMsg("Please enter your display name.");
      setShakeSeq((n) => n + 1);
      return;
    }

    setSubmitting(true);
    const successText = mode === "register" ? "Account created!" : "Signed in to LAYAM!";
    try {
      const user = await authenticate(email, password, mode === "register" ? name : undefined);
      setAuthSession({ id: user.uid, name: user.displayName || email.split("@")[0], email: user.email || email }, null);
      setPassword("");
      triggerSuccessAndClose(successText);
    } catch (error) {
      recordDiagnostic("account", accountError(error), { code: (error as { code?: string })?.code ?? "unknown" });
      setErrorMsg(accountError(error));
      setShakeSeq((n) => n + 1);
    } finally {
      setSubmitting(false);
    }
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
      aria-labelledby="auth-dialog-title"
      className="liquid-glass rounded-3xl p-0 text-zinc-100 w-full max-w-md border border-white/15 bg-[#0c0c10]/95 overflow-hidden"
    >
      <motion.div
        key={open ? "auth-open" : "auth-closed"}
        initial={{ opacity: 0, scale: 0.94, y: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformOrigin: "top right" }}
        className="p-6"
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <h1 id="auth-dialog-title" className="font-display text-xl font-bold">
              {authUser ? "Account" : mode === "login" ? "Sign In to LAYAM" : "Create Account"}
            </h1>
            <p className="text-xs text-zinc-400">
              Save playlists and favorites for this account on this device
            </p>
          </div>
          <LiquidGlassButton
            variant="ghost"
            onClick={onClose}
            aria-label="Close account dialog"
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

        {authUser ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 flex items-center gap-3">
              <div className="h-11 w-11 rounded-full bg-zinc-100 text-zinc-950 font-display font-bold flex items-center justify-center">
                {authUser.name.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold truncate">{authUser.name}</p>
                <p className="text-xs text-zinc-400 truncate">{authUser.email}</p>
              </div>
              <UserCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            </div>

            <div className="flex items-center gap-2">
              <LiquidGlassButton
                variant="pill"
                onClick={() => {
                  onClose();
                  onOpenSpotify();
                }}
                className="flex-1"
              >
                <Radio className="h-3.5 w-3.5 text-emerald-400" />
                Spotify Connect
              </LiquidGlassButton>
              <LiquidGlassButton
                variant="pill"
                onClick={() => {
                  logout();
                  onClose();
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </LiquidGlassButton>
            </div>
          </div>
        ) : (
          <form
            key={shakeSeq}
            noValidate
            onSubmit={handleSubmit}
            className={`space-y-3.5 ${errorMsg ? "animate-shake" : ""}`}
          >
            <div className="grid grid-cols-2 gap-1.5 rounded-full bg-white/[0.05] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setErrorMsg(null);
                }}
                className={`rounded-full py-1.5 text-xs font-semibold transition-colors duration-200 cursor-pointer ${
                  mode === "login" ? "bg-zinc-100 text-zinc-950" : "text-zinc-400 hover:text-white"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setErrorMsg(null);
                }}
                className={`rounded-full py-1.5 text-xs font-semibold transition-colors duration-200 cursor-pointer ${
                  mode === "register" ? "bg-zinc-100 text-zinc-950" : "text-zinc-400 hover:text-white"
                }`}
              >
                Create Account
              </button>
            </div>

            {mode === "register" && (
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Display name"
                aria-label="Display name"
                className="w-full rounded-xl bg-white/[0.06] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/40"
              />
            )}

            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              aria-label="Email address"
              required
              className="w-full rounded-xl bg-white/[0.06] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/40"
            />

            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 chars)"
              aria-label="Password"
              required
              className="w-full rounded-xl bg-white/[0.06] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/40"
            />

            {errorMsg && <p role="alert" className="text-xs text-rose-400">{errorMsg}</p>}
            {mode === "login" && <button type="button" disabled={submitting} className="text-xs text-zinc-300" onClick={async () => {
              setSubmitting(true);
              try { await resetPassword(email); setErrorMsg("If an account exists, a password reset email has been sent."); }
              catch (error) { setErrorMsg(accountError(error)); }
              finally { setSubmitting(false); }
            }}>Forgot password?</button>}

            <LiquidGlassButton
              variant="primary"
              type="submit"
              disabled={submitting}
              className="w-full"
            >
              {submitting
                ? "Signing in…"
                : mode === "login"
                ? "Sign In"
                : "Create Account"}
            </LiquidGlassButton>

            <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  setAuthSession(
                    { id: "guest", name: "Guest", email: "local@layam.app", isGuest: true },
                    null
                  );
                  triggerSuccessAndClose("Guest session active!");
                }}
                className="text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                Continue as Guest
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSpotify();
                }}
                className="text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer flex items-center gap-1"
              >
                <Radio className="h-3 w-3" />
                Connect Spotify
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </dialog>
  );
}
