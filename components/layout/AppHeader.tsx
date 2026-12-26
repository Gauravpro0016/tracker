"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";
import { Menu, Maximize, Flame, Play, Pause, Headphones, Coins, Search, Youtube, Sparkles } from "lucide-react";
import { useTimerStore } from "@/store/timerStore";
import { useMusicStore } from "@/store/musicStore";
import { formatTime } from "@/lib/utils";
import { getStorageItem } from "@/lib/storage";
import { calculateStreaks } from "@/lib/streak";
import { syncGuestCredits } from "@/lib/guest-credits";
import AmbientAudioControl from "./AmbientAudioControl";
import WinterThemeControl from "@/components/effects/WinterThemeControl";

function SpotifyIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.498 17.306c-.215.353-.674.464-1.026.25-2.812-1.718-6.352-2.107-10.523-1.155-.403.092-.806-.16-.898-.563-.092-.403.16-.806.563-.898 4.568-1.044 8.484-.598 11.634 1.34.352.215.464.674.25 1.026zm1.467-3.26c-.27.441-.849.58-1.29.31-3.218-1.977-8.125-2.55-11.932-1.393-.497.151-1.025-.132-1.176-.629-.151-.497.132-1.025.629-1.176 4.353-1.321 9.774-.683 13.459 1.58.441.27.58.849.31 1.29zm.126-3.41c-3.858-2.291-10.223-2.502-13.889-1.389-.59.18-1.22-.16-1.4-.75-.18-.59.16-1.22.75-1.4 4.218-1.28 11.248-1.037 15.688 1.6c.53.315.704 1.006.39 1.536-.314.53-1.005.704-1.535.39z" />
    </svg>
  );
}

interface HeaderProps {
  setMobileOpen: (open: boolean) => void;
  toggleFullscreen: () => void;
}

const ROUTE_TITLES: Record<string, string> = {
  "/timer": "Focus Timer",
  "/ai": "AI Study Coach",
  "/grader": "Answer Sheet Grader",
  "/notes": "Study Notes",
  "/planner": "Study Planner",
  "/tools": "Study Lab",
  "/habits": "Habit Tracker",
  "/goals": "Study Goals",
  "/dashboard": "Dashboard",
  "/analytics": "Analytics",
  "/report": "Weekly Report",
  "/leaderboard": "Rankings",
  "/groups": "Study Groups",
  "/music": "Music Hub",
  "/profile": "Profile & Achievements",
  "/appearance": "Appearance",
  "/contact": "Support",
};

export default function AppHeader({ setMobileOpen, toggleFullscreen }: HeaderProps) {
  const pathname = usePathname();
  const currentTitle =
    ROUTE_TITLES[pathname] ||
    (pathname.startsWith("/groups/dm/")
      ? "Encrypted Direct Chat"
      : pathname.startsWith("/groups/")
      ? "Study Group Room"
      : pathname.startsWith("/profile/") || pathname.startsWith("/u/")
      ? "Profile"
      : "Workspace");
  const { data: session, status: authStatus } = useSession();
  const { isRunning, mode, secondsLeft, accumulatedSeconds, startTime, pause, resume } = useTimerStore();

  const currentTrack = useMusicStore((state) => state.currentTrack);
  const isPlaying = useMusicStore((state) => state.isPlaying);

  // Live streak query (updates immediately upon session save, authenticated or guest)
  const { data: analytics } = useQuery({
    queryKey: ["streak", session?.user?.email || (authStatus === "loading" ? "loading" : "guest")],
    queryFn: async () => {
      if (authStatus === "loading") {
        return { streak: { currentStreak: 0 } };
      }
      if (!session?.user) {
        const local = getStorageItem<any[]>("focusdesk-guest-sessions", []);
        const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
        const streakInfo = calculateStreaks(local, localTz);
        return { streak: streakInfo };
      }
      const res = await fetch("/api/analytics?range=week");
      if (!res.ok) return { streak: { currentStreak: 0 } };
      return res.json();
    },
    staleTime: 30 * 1000,
  });

  const currentStreak = analytics?.streak?.currentStreak || 0;

  // Live AI Credits query (updates immediately on session save or AI usage)
  const { data: creditsData } = useQuery({
    queryKey: ["credits", session?.user?.email || (authStatus === "loading" ? "loading" : "guest")],
    enabled: authStatus !== "loading",
    queryFn: async () => {
      if (!session?.user) {
        return syncGuestCredits();
      }
      const res = await fetch("/api/credits");
      if (!res.ok) return { aiCredits: 50 };
      return res.json();
    },
    staleTime: 20 * 1000,
  });

  const aiCredits = creditsData?.aiCredits ?? 0;
  const [mounted, setMounted] = useState(false);
  const [, setHeaderTick] = useState(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || !isRunning) return;
    const id = setInterval(() => {
      setHeaderTick((t) => (t + 1) % 1000000);
    }, 500);
    return () => clearInterval(id);
  }, [mounted, isRunning]);

  // Calculate live preview seconds for header pill
  let displaySeconds = 0;
  if (mounted) {
    const delta = isRunning && startTime ? Math.floor((Date.now() - startTime) / 1000) : 0;
    if (mode === "stopwatch") {
      displaySeconds = accumulatedSeconds + delta;
    } else {
      displaySeconds = Math.max(0, secondsLeft - delta);
    }
  }

  return (
    <header className="h-14 border-b border-white/[0.08] bg-[#050508]/75 backdrop-blur-2xl shadow-[0_8px_32px_rgba(0,0,0,0.4)] px-3 sm:px-5 lg:px-7 flex items-center justify-between sticky top-0 z-30 print:hidden">
      {/* Left: Mobile hamburger, Active Page & Running Timer Status */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="lg:hidden h-8 w-8 flex items-center justify-center rounded-xl text-neutral-300 hover:text-white hover:bg-white/[0.08] border border-white/[0.1] shrink-0 transition-colors"
          title="Open Menu"
          aria-label="Open navigation menu"
        >
          <Menu className="w-4 h-4" />
        </button>

        {/* Active route pill */}
        <div className="hidden sm:flex items-center gap-2 px-2.5 h-8 rounded-xl bg-white/[0.03] border border-white/[0.07] text-xs shrink-0">
          <Sparkles className="w-3 h-3 text-cyan-400/80 shrink-0" />
          <span className="font-medium text-neutral-200 tracking-tight">{currentTitle}</span>
        </div>

        {/* Running status pill */}
        {mounted && isRunning && (
          <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 h-8 rounded-lg bg-white/[0.04] border border-white/[0.08] text-xs shrink-0 max-w-[160px] sm:max-w-none">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="text-neutral-400 font-medium capitalize hidden md:inline">{mode}</span>
            <span className="font-mono font-semibold text-white tabular-nums truncate">
              {formatTime(displaySeconds, true)}
            </span>
            <button
              type="button"
              onClick={isRunning ? pause : resume}
              className="p-0.5 hover:text-white text-neutral-400 shrink-0"
              title={isRunning ? "Pause" : "Resume"}
              aria-label={isRunning ? "Pause timer" : "Resume timer"}
            >
              {isRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            </button>
          </div>
        )}
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        {/* Command Palette Trigger */}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("focusdesk:open-command-palette"))}
          className="h-8 px-2 sm:px-2.5 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07] text-neutral-400 hover:text-white transition-colors flex items-center gap-2 text-xs shrink-0"
          title="Quick Command Palette (Ctrl+K)"
          aria-label="Open Quick Command Palette"
        >
          <Search className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden md:inline text-neutral-400">Command</span>
          <kbd className="hidden md:inline text-[10px] font-mono text-neutral-500 px-1 py-0.5 rounded bg-white/[0.04] border border-white/[0.08]">
            ⌘K
          </kbd>
        </button>

        {/* Music Hub Link (Spotify / YouTube) */}
        <Link
          href="/music"
          className={`h-8 px-2 sm:px-2.5 rounded-lg border transition-colors flex items-center gap-1.5 text-xs font-medium shrink-0 ${
            currentTrack
              ? "border-white/20 bg-white/[0.08] text-white"
              : "border-white/[0.08] bg-white/[0.03] text-neutral-400 hover:text-white hover:bg-white/[0.07]"
          }`}
          title={currentTrack ? `Now Playing: ${currentTrack.title}` : "YouTube & Spotify Music Hub"}
        >
          {currentTrack ? (
            currentTrack.type === "youtube" ? (
              <Youtube className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            ) : (
              <SpotifyIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            )
          ) : (
            <Headphones className="w-3.5 h-3.5 shrink-0" />
          )}

          <span className="hidden sm:inline truncate max-w-[110px]">
            {currentTrack ? currentTrack.title : "Music"}
          </span>

          {currentTrack && isPlaying && (
            <span className="flex items-end gap-0.5 h-2.5 ml-0.5">
              <span className="w-0.5 h-2 bg-emerald-400 animate-pulse" />
              <span className="w-0.5 h-2.5 bg-emerald-400 animate-pulse delay-75" />
              <span className="w-0.5 h-1.5 bg-emerald-400 animate-pulse delay-150" />
            </span>
          )}
        </Link>

        {/* Ambient sound widget */}
        <AmbientAudioControl />

        {/* Winter, Christmas & New Year Effects Toggle */}
        <WinterThemeControl />

        {/* AI Credits pill */}
        <Link
          href="/ai"
          className="h-8 flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07] text-neutral-300 hover:text-white text-xs font-medium transition-colors shrink-0"
          title={`Available AI Credits: ${aiCredits} (Click to use in AI Coach)`}
        >
          <Coins className="w-3.5 h-3.5 text-amber-400/90 shrink-0" />
          <span className="font-mono font-semibold text-white tabular-nums">{aiCredits}</span>
        </Link>

        {/* Streak icon & count */}
        <Link
          href="/analytics"
          className="h-8 flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07] text-neutral-300 hover:text-white text-xs font-medium transition-colors shrink-0"
          title={`Current Streak: ${currentStreak} days`}
        >
          <Flame
            className={`w-3.5 h-3.5 ${
              currentStreak > 0 ? "text-amber-400 fill-amber-400/90" : "text-neutral-600"
            }`}
          />
          <span className="font-mono font-semibold text-white tabular-nums">{currentStreak}d</span>
        </Link>

        {/* Fullscreen button */}
        <button
          type="button"
          onClick={toggleFullscreen}
          className="hidden sm:flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-neutral-400 hover:text-white hover:bg-white/[0.07] transition-colors shrink-0"
          title="Fullscreen Mode (F)"
          aria-label="Toggle fullscreen timer mode"
        >
          <Maximize className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
}
