import { useShallow } from "zustand/react/shallow";
import { Film, Home, Library, LogIn, Settings, User } from "lucide-react";
import { motion } from "motion/react";
import { usePlayerStore } from "../../store/playerStore";

interface MobileBottomNavProps {
  onOpenAuth?: () => void;
}

export function MobileBottomNav({ onOpenAuth }: MobileBottomNavProps) {
  const { activeView, authUser, setActiveView } = usePlayerStore(useShallow((s) => ({
    activeView: s.activeView,
    authUser: s.authUser,
    setActiveView: s.setActiveView,
  })));

  const items = [
    { id: "home" as const, label: "Home", icon: Home },
    { id: "playlists" as const, label: "Library", icon: Library },
    { id: "videos" as const, label: "Video", icon: Film },
    { id: "profile" as const, label: "Profile", icon: User },
    { id: "settings" as const, label: "Settings", icon: Settings },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden relative z-30 shrink-0 border-t border-white/[0.08] bg-[#0a0a0e]/90 backdrop-blur-2xl px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <div className="flex items-center gap-1">
        <div className="grid grid-cols-5 items-center flex-1">
          {items.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scaleX: 1.05, scaleY: 0.9 }}
                transition={{ duration: 0.16 }}
                onClick={() => setActiveView(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[44px] rounded-xl text-[10px] font-medium transition-colors duration-200 cursor-pointer ${
                  active ? "text-white" : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 30 }}
                    className="absolute inset-x-1.5 inset-y-1 rounded-xl bg-white/[0.11] border border-white/[0.16]"
                  />
                )}
                <Icon className="relative z-10 h-5 w-5" />
                <span className="relative z-10">{item.label}</span>
              </motion.button>
            );
          })}
        </div>

        {onOpenAuth && (
          <motion.button
            type="button"
            whileTap={{ scaleX: 1.05, scaleY: 0.9 }}
            transition={{ duration: 0.16 }}
            onClick={onOpenAuth}
            aria-label={authUser ? `Account: ${authUser.name}` : "Sign in to LAYAM"}
            title={authUser ? `${authUser.name} — Account` : "Sign In"}
            className="relative shrink-0 flex flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 min-h-[44px] min-w-[44px] rounded-xl bg-white/[0.06] border border-white/10 text-[10px] font-medium text-cyan-200 hover:bg-white/[0.12] transition-colors duration-200 cursor-pointer"
          >
            {authUser ? (
              <>
                <span className="h-5 w-5 rounded-full bg-emerald-400/25 border border-emerald-400/40 text-[10px] font-bold text-emerald-200 flex items-center justify-center">
                  {authUser.name.slice(0, 1).toUpperCase()}
                </span>
                <span>Account</span>
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" />
                <span>Sign In</span>
              </>
            )}
          </motion.button>
        )}
      </div>
    </nav>
  );
}
