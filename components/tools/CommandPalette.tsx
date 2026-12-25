"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Timer,
  Sparkles,
  LayoutDashboard,
  FileBarChart,
  Calendar,
  BarChart3,
  CheckSquare,
  Target,
  Trophy,
  Music,
  Palette,
  User,
  Play,
  Pause,
  RotateCcw,
  Maximize,
  CloudRain,
  Wind,
  VolumeX,
  Snowflake,
  Star,
  NotebookPen,
  HeartPulse,
  CornerDownLeft,
  FileText,
  Wrench,
  Plus,
  SkipForward,
  Waves,
  Radio,
  FileCheck2,
} from "lucide-react";
import { useTimerStore } from "@/store/timerStore";
import { useThemeStore } from "@/store/themeStore";
import { ambientSound } from "@/lib/ambient";
import { toast } from "sonner";

interface CommandItem {
  id: string;
  group: "Actions" | "Atmosphere" | "Navigate";
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords?: string;
  action: () => void;
}

interface CommandPaletteProps {
  onToggleFullscreen: () => void;
  onOpenScratchpad: () => void;
  onOpenBreathing: () => void;
}

export default function CommandPalette({
  onToggleFullscreen,
  onOpenScratchpad,
  onOpenBreathing,
}: CommandPaletteProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const { isRunning, start, pause, reset, extendTime, skipPhase, setMode, setTargetSeconds } = useTimerStore();
  const { theme, setTheme } = useThemeStore();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };

    const onOpenEvent = () => setOpen(true);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("focusdesk:open-command-palette", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("focusdesk:open-command-palette", onOpenEvent);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const commands: CommandItem[] = useMemo(() => {
    const go = (href: string) => () => {
      setOpen(false);
      router.push(href);
    };

    return [
      // Actions
      {
        id: "timer-toggle",
        group: "Actions",
        label: isRunning ? "Pause Focus Timer" : "Start Focus Timer",
        hint: "Space",
        icon: isRunning ? Pause : Play,
        keywords: "timer play pause resume start",
        action: () => {
          setOpen(false);
          if (isRunning) pause();
          else start();
        },
      },
      {
        id: "timer-reset",
        group: "Actions",
        label: "Reset & Save Session",
        hint: "R",
        icon: RotateCcw,
        keywords: "reset save session",
        action: () => {
          setOpen(false);
          reset();
        },
      },
      {
        id: "timer-extend-5m",
        group: "Actions",
        label: "Add +5 Minutes to Timer",
        icon: Plus,
        keywords: "extend add 5 minutes",
        action: () => {
          setOpen(false);
          extendTime(300);
          toast.success("+5m added to timer");
        },
      },
      {
        id: "timer-skip-phase",
        group: "Actions",
        label: "Skip Pomodoro Phase / Break",
        icon: SkipForward,
        keywords: "skip break pomodoro phase",
        action: () => {
          setOpen(false);
          skipPhase();
          toast.info("Skipped Pomodoro phase");
        },
      },
      {
        id: "mode-pomodoro",
        group: "Actions",
        label: "Switch to Pomodoro (25m)",
        icon: Timer,
        keywords: "pomodoro 25",
        action: () => {
          setOpen(false);
          setMode("pomodoro");
          router.push("/timer");
        },
      },
      {
        id: "mode-deep50",
        group: "Actions",
        label: "Start 50m Deep Work Countdown",
        icon: Timer,
        keywords: "deep work 50 countdown",
        action: () => {
          setOpen(false);
          setMode("countdown");
          setTargetSeconds(50 * 60);
          start();
          router.push("/timer");
        },
      },
      {
        id: "open-scratchpad",
        group: "Actions",
        label: "Open Quick Brain-Dump Scratchpad",
        hint: "Ctrl+J",
        icon: NotebookPen,
        keywords: "notes scratchpad brain dump memo",
        action: () => {
          setOpen(false);
          onOpenScratchpad();
        },
      },
      {
        id: "open-breathing",
        group: "Actions",
        label: "1-Minute Box Breathing Break (4-4-4-4)",
        icon: HeartPulse,
        keywords: "breathe break relax reset",
        action: () => {
          setOpen(false);
          onOpenBreathing();
        },
      },
      {
        id: "fullscreen",
        group: "Actions",
        label: "Toggle Fullscreen Immersion",
        hint: "F",
        icon: Maximize,
        keywords: "fullscreen zen",
        action: () => {
          setOpen(false);
          onToggleFullscreen();
        },
      },

      // Atmosphere
      {
        id: "amb-rain",
        group: "Atmosphere",
        label: "Play Ambient Rain",
        icon: CloudRain,
        keywords: "sound audio rain ambient",
        action: () => {
          setOpen(false);
          ambientSound.play("rain");
          toast.success("Ambient Rain playing");
        },
      },
      {
        id: "amb-white",
        group: "Atmosphere",
        label: "Play White Noise",
        icon: Wind,
        keywords: "sound audio white noise focus",
        action: () => {
          setOpen(false);
          ambientSound.play("whitenoise");
          toast.success("White Noise playing");
        },
      },
      {
        id: "amb-brown",
        group: "Atmosphere",
        label: "Play Brown Noise (Deep Focus)",
        icon: Waves,
        keywords: "sound audio brown noise deep focus",
        action: () => {
          setOpen(false);
          ambientSound.toggleChannel("brownnoise", 0.65);
          toast.success("Toggled Brown Noise");
        },
      },
      {
        id: "amb-binaural",
        group: "Atmosphere",
        label: "Play Alpha 10Hz Focus Waves",
        icon: Radio,
        keywords: "sound audio binaural alpha 10hz waves",
        action: () => {
          setOpen(false);
          ambientSound.toggleChannel("binaural", 0.55);
          toast.success("Toggled Alpha 10Hz Waves");
        },
      },
      {
        id: "amb-stop",
        group: "Atmosphere",
        label: "Mute Ambient Sound",
        icon: VolumeX,
        keywords: "stop mute ambient",
        action: () => {
          setOpen(false);
          ambientSound.play("none");
          toast.success("Ambient sound stopped");
        },
      },
      {
        id: "fx-snow",
        group: "Atmosphere",
        label: `Turn 3D Snowfall ${theme.snowfallEnabled ? "OFF" : "ON"}`,
        icon: Snowflake,
        keywords: "winter snow snowfall effect",
        action: () => {
          setOpen(false);
          const next = !theme.snowfallEnabled;
          setTheme({ snowfallEnabled: next });
          toast.success(`3D Snowfall ${next ? "ON" : "OFF"}`);
        },
      },
      {
        id: "fx-newyear",
        group: "Atmosphere",
        label: `Turn New Year Stars & Trails ${theme.newYearMode ? "OFF" : "ON"}`,
        icon: Star,
        keywords: "new year stars cursor trail",
        action: () => {
          setOpen(false);
          const next = !theme.newYearMode;
          setTheme({ newYearMode: next });
          toast.success(`New Year Stars & Trails ${next ? "ON" : "OFF"}`);
        },
      },

      // Navigate
      { id: "nav-timer", group: "Navigate", label: "Focus Timer", icon: Timer, action: go("/timer") },
      { id: "nav-notes", group: "Navigate", label: "Study Notes & Flashcards", icon: FileText, keywords: "notion docs flashcards active recall", action: go("/notes") },
      { id: "nav-ai", group: "Navigate", label: "AI Study Coach", icon: Sparkles, action: go("/ai") },
      { id: "nav-grader", group: "Navigate", label: "Handwritten Answer Grader (PDF)", icon: FileCheck2, keywords: "grade answer sheet handwritten pdf marks weak strong topics", action: go("/grader") },
      { id: "nav-dash", group: "Navigate", label: "Dashboard", icon: LayoutDashboard, action: go("/dashboard") },
      { id: "nav-report", group: "Navigate", label: "Weekly Study Report", icon: FileBarChart, action: go("/report") },
      { id: "nav-planner", group: "Navigate", label: "Study Planner", icon: Calendar, action: go("/planner") },
      { id: "nav-tools", group: "Navigate", label: "Study Lab (Matrix, Cloze, Feynman, GPA)", icon: Wrench, keywords: "eisenhower matrix cloze feynman gpa pacer tools", action: go("/tools") },
      { id: "nav-analytics", group: "Navigate", label: "Analytics & Streaks", icon: BarChart3, action: go("/analytics") },
      { id: "nav-habits", group: "Navigate", label: "Daily Habits", icon: CheckSquare, action: go("/habits") },
      { id: "nav-goals", group: "Navigate", label: "Study Goals", icon: Target, action: go("/goals") },
      { id: "nav-rank", group: "Navigate", label: "Global Rankings", icon: Trophy, action: go("/leaderboard") },
      { id: "nav-music", group: "Navigate", label: "YouTube & Spotify Music", icon: Music, keywords: "youtube spotify playlist audio", action: go("/music") },
      { id: "nav-appearance", group: "Navigate", label: "Appearance & Themes", icon: Palette, action: go("/appearance") },
      { id: "nav-profile", group: "Navigate", label: "Profile & Badges", icon: User, action: go("/profile") },
    ];
  }, [
    isRunning,
    pause,
    start,
    reset,
    extendTime,
    skipPhase,
    setMode,
    setTargetSeconds,
    router,
    onOpenScratchpad,
    onOpenBreathing,
    onToggleFullscreen,
    theme.snowfallEnabled,
    theme.newYearMode,
    setTheme,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        (c.keywords || "").toLowerCase().includes(q)
    );
  }, [commands, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  if (!open) return null;

  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((i) =>
        filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === "Enter" && filtered[selectedIdx]) {
      e.preventDefault();
      filtered[selectedIdx].action();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-3 animate-fade-in"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#0a0a0d] border border-white/[0.12] shadow-2xl overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 h-12 border-b border-white/[0.07]">
          <Search className="w-4 h-4 text-neutral-500 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Type a command or jump to a page..."
            className="flex-1 bg-transparent text-sm text-white placeholder-neutral-500 focus:outline-none"
          />
          <kbd className="text-[10px] font-mono text-neutral-500 px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/[0.08]">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <p className="text-xs text-neutral-500 text-center py-8">
              No matching commands
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={item.action}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left text-xs transition-colors ${
                    isSelected
                      ? "bg-white/[0.09] text-white"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0 text-neutral-400" />
                    <span className="truncate font-medium">{item.label}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] text-neutral-500">{item.group}</span>
                    {item.hint && (
                      <kbd className="text-[10px] font-mono text-neutral-400 px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/[0.08]">
                        {item.hint}
                      </kbd>
                    )}
                    {isSelected && <CornerDownLeft className="w-3 h-3 text-neutral-400" />}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
