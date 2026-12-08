import { Film, Home, Library, Settings, User } from "lucide-react";
import { motion } from "motion/react";
import { usePlayerStore } from "../../store/playerStore";

interface MobileBottomNavProps {
  onOpenAuth?: () => void;
}

export function MobileBottomNav(_props: MobileBottomNavProps) {
  const { activeView, setActiveView } = usePlayerStore();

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
      <div className="grid grid-cols-5 items-center">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <motion.button
              key={item.id}
              type="button"
              whileTap={{ scale: 0.88 }}
              onClick={() => setActiveView(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[44px] text-[10px] font-medium transition-colors cursor-pointer ${
                active ? "text-white" : "text-zinc-500"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
}
