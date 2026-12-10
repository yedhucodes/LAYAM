import { CheckCircle2, Keyboard, RotateCcw, Sparkles, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { ReactNode } from "react";
import { ShortcutGroup } from "../../services/keyboardShortcuts";
import { LibraryUndoSnapshot, UiToastState } from "../../types/music";

interface UndoToastProps {
  toast: UiToastState | null;
  onUndo: (snapshot: LibraryUndoSnapshot) => void;
  onDismiss: () => void;
}

/**
 * Principles #17 (Reversible Actions) & #19 (Fling):
 * Reversible undo toast with sub-240ms entrance and flick-to-dismiss gesture.
 */
export function UndoToast({ toast, onUndo, onDismiss }: UndoToastProps) {
  const toneBorder =
    toast?.tone === "error"
      ? "border-rose-400/40 bg-rose-950/75"
      : toast?.tone === "success"
      ? "border-emerald-400/40 bg-emerald-950/75"
      : "border-white/20 bg-zinc-900/85";

  return (
    <div className="pointer-events-none fixed bottom-24 left-1/2 z-50 -translate-x-1/2 px-3 w-full max-w-md flex justify-center">
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.id}
            role="status"
            aria-live="polite"
            drag
            dragConstraints={{ left: -120, right: 120, top: -48, bottom: 72 }}
            dragElastic={0.35}
            dragSnapToOrigin
            onDragEnd={(_event, info) => {
              if (
                Math.abs(info.velocity.y) > 300 ||
                Math.abs(info.velocity.x) > 300 ||
                Math.abs(info.offset.y) > 48 ||
                Math.abs(info.offset.x) > 90
              ) {
                onDismiss();
              }
            }}
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.94 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: "bottom center" }}
            className={`pointer-events-auto flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-xs text-white shadow-2xl backdrop-blur-2xl cursor-grab active:cursor-grabbing ${toneBorder}`}
          >
            <span className="flex-1 font-medium leading-snug">{toast.message}</span>

            {toast.undoSnapshot && (
              <motion.button
                type="button"
                whileTap={{ scaleX: 1.05, scaleY: 0.92 }}
                transition={{ duration: 0.16 }}
                onClick={() => {
                  onUndo(toast.undoSnapshot!);
                  onDismiss();
                }}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 transition-colors duration-150 cursor-pointer shrink-0"
              >
                <RotateCcw className="h-3 w-3" />
                {toast.actionLabel ?? "Undo"}
              </motion.button>
            )}

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="rounded-full p-1 text-white/55 hover:text-white hover:bg-white/10 transition-colors duration-150 cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  groups: ShortcutGroup[];
}

/**
 * Principle #5 (Origin Awareness) & #11 (Doherty Threshold):
 * Origin-aware glass keyboard shortcut cheatsheet modal (< 240ms).
 */
export function ShortcutsModal({ open, onClose, groups }: ShortcutsModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          data-shortcuts-modal-open="true"
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard shortcuts"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: "top right" }}
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass w-full max-w-2xl max-h-[82vh] overflow-y-auto glass-scroll rubber-scroll rounded-3xl p-5 sm:p-6 text-white shadow-2xl border border-white/20"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-400/15 border border-cyan-400/30 text-cyan-300">
                  <Keyboard className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-base font-bold tracking-tight">
                    Keyboard Shortcuts
                  </h2>
                  <p className="text-[11px] text-white/55">
                    Press <kbd className="px-1 py-0.5 rounded bg-white/10 text-[10px]">?</kbd>{" "}
                    anytime to toggle, or{" "}
                    <kbd className="px-1 py-0.5 rounded bg-white/10 text-[10px]">Esc</kbd> to
                    close
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close keyboard shortcuts"
                className="glass-interactive rounded-full p-2 text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {groups.map((group) => (
                <section
                  key={group.title}
                  className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-3.5 space-y-2.5"
                >
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300/90">
                    {group.title}
                  </h3>
                  <ul className="space-y-2">
                    {group.items.map((item) => (
                      <li
                        key={`${group.title}-${item.label}`}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-white/75 truncate">{item.label}</span>
                        <span className="flex items-center gap-1 shrink-0">
                          {item.keys.map((k) => (
                            <kbd
                              key={k}
                              className="rounded-md bg-white/12 border border-white/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white"
                            >
                              {k}
                            </kbd>
                          ))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface DestinationPulseProps {
  active: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * Principle #16 (Change Blindness):
 * Emits a crisp destination ring & highlight pulse when an item lands in Queue/Playlist.
 */
export function DestinationPulse({
  active,
  children,
  className = "",
}: DestinationPulseProps) {
  return (
    <div className={`relative inline-flex ${className}`}>
      <AnimatePresence>
        {active && (
          <motion.span
            key="pulse-ring"
            aria-hidden="true"
            initial={{ opacity: 0.85, scale: 0.92 }}
            animate={{ opacity: 0, scale: 1.38 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.32, ease: "easeOut" }}
            className="pointer-events-none absolute -inset-1 rounded-2xl border-2 border-emerald-400/80 shadow-[0_0_18px_rgba(52,211,153,0.55)]"
          />
        )}
      </AnimatePresence>
      {children}
    </div>
  );
}

interface CelebrationBurstProps {
  active: boolean;
  label?: string;
}

/**
 * Principle #18 (Peak-End Rule):
 * Celebratory shimmer pill confirming playlist/connection completion (<= 320ms).
 */
export function CelebrationBurst({ active, label = "Success!" }: CelebrationBurstProps) {
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 10, scale: 0.88 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.92 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-emerald-500/25 via-cyan-500/25 to-purple-500/25 border border-emerald-400/45 px-3.5 py-1.5 text-xs font-semibold text-emerald-100 shadow-[0_0_24px_rgba(52,211,153,0.3)] backdrop-blur-xl"
        >
          <motion.span
            initial={{ rotate: -25, scale: 0.7 }}
            animate={{ rotate: 0, scale: 1 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex text-emerald-300"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
          </motion.span>
          <span>{label}</span>
          <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
