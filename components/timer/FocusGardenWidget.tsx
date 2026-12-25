"use client";

import React, { useState, useEffect } from "react";
import {
  Trees,
  ShieldCheck,
  Eye,
  Target,
  Star,
  X,
  AlertTriangle,
} from "lucide-react";
import { useTimerStore } from "@/store/timerStore";
import { getStorageItem, setStorageItem } from "@/lib/storage";
import { toast } from "sonner";

const RATINGS_KEY = "focusdesk-session-ratings";

interface FocusGardenWidgetProps {
  elapsedFocusSeconds: number;
}

export default function FocusGardenWidget({ elapsedFocusSeconds }: FocusGardenWidgetProps) {
  const {
    isRunning,
    mode,
    pomodoroPhase,
    strictFocusEnabled,
    setStrictFocusEnabled,
    eyeCareEnabled,
    setEyeCareEnabled,
    intention,
    setIntention,
    lastSessionSavedAt,
    clearLastSessionRatingPrompt,
  } = useTimerStore();

  const [mounted, setMounted] = useState(false);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [avgRating, setAvgRating] = useState<number | null>(null);
  const [ratingCount, setRatingCount] = useState(0);

  useEffect(() => {
    setMounted(true);
    const saved = getStorageItem<number[]>(RATINGS_KEY, []);
    if (saved.length > 0) {
      setRatingCount(saved.length);
      setAvgRating(
        Number((saved.reduce((a, b) => a + b, 0) / saved.length).toFixed(1))
      );
    }
  }, []);

  // Strict Focus tab-switch guard
  useEffect(() => {
    if (!strictFocusEnabled || !isRunning) return;
    if (mode === "pomodoro" && pomodoroPhase !== "focus") return;

    const handleVisibility = () => {
      if (document.hidden) {
        setTabSwitches((c) => c + 1);
      } else {
        toast.warning("Strict Focus active — stay on FocusDesk to protect your tree!", {
          id: "strict-focus-warn",
        });
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [strictFocusEnabled, isRunning, mode, pomodoroPhase]);

  const mins = Math.floor(elapsedFocusSeconds / 60);
  const treeStage =
    mins >= 90
      ? { emoji: "🌳", name: "Ancient Oak", next: "Max growth!" }
      : mins >= 50
      ? { emoji: "🌸", name: "Blooming Tree", next: `${90 - mins}m to Oak` }
      : mins >= 25
      ? { emoji: "🌲", name: "Study Pine", next: `${50 - mins}m to Blossom` }
      : mins >= 10
      ? { emoji: "🌿", name: "Growing Sapling", next: `${25 - mins}m to Pine` }
      : { emoji: "🌱", name: "Seedling", next: `${Math.max(1, 10 - mins)}m to Sapling` };

  const integrity = Math.max(0, 100 - tabSwitches * 10);

  const handleRateSession = (stars: number) => {
    const existing = getStorageItem<number[]>(RATINGS_KEY, []);
    const next = [...existing.slice(-49), stars];
    setStorageItem(RATINGS_KEY, next);
    setRatingCount(next.length);
    setAvgRating(Number((next.reduce((a, b) => a + b, 0) / next.length).toFixed(1)));
    clearLastSessionRatingPrompt();
    toast.success(`Rated focus quality: ${stars}/5 ★`);
  };

  return (
    <div className="w-full max-w-xl mx-auto mt-2 sm:mt-3 space-y-2 shrink-0 px-1">
      {/* Compact Session Tools Strip */}
      <div className="p-2.5 sm:p-3 rounded-2xl bg-neutral-950/65 border border-white/[0.08] backdrop-blur-md flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          {/* Forest-inspired Virtual Focus Tree */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-lg leading-none" title={treeStage.name}>
              {treeStage.emoji}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Trees className="w-3 h-3 text-emerald-400 shrink-0 hidden sm:inline" />
                <span className="font-semibold text-white truncate">{treeStage.name}</span>
                <span className="text-[10px] text-neutral-500 hidden sm:inline">
                  ({treeStage.next})
                </span>
              </div>
              {avgRating !== null && (
                <p className="text-[10px] text-neutral-500">
                  Avg focus quality: <strong className="text-amber-300">{avgRating}★</strong> ({ratingCount})
                </p>
              )}
            </div>
          </div>

          {/* Toggles: Strict Focus & 20-20-20 Eye Care */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !strictFocusEnabled;
                setStrictFocusEnabled(next);
                if (next) setTabSwitches(0);
                toast.success(next ? "Strict Focus Guard ON" : "Strict Focus Guard OFF");
              }}
              className={`px-2.5 py-1 rounded-xl border text-[11px] font-medium flex items-center gap-1 transition-colors ${
                strictFocusEnabled
                  ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                  : "bg-white/[0.03] border-white/[0.08] text-neutral-400 hover:text-white"
              }`}
              title="Track tab switches while studying"
            >
              {strictFocusEnabled && tabSwitches > 0 ? (
                <AlertTriangle className="w-3 h-3 text-amber-400" />
              ) : (
                <ShieldCheck className="w-3 h-3" />
              )}
              <span>{strictFocusEnabled ? `Integrity ${integrity}%` : "Strict"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !eyeCareEnabled;
                setEyeCareEnabled(next);
                toast.success(next ? "20-20-20 Eye Care reminders ON" : "Eye Care OFF");
              }}
              className={`px-2.5 py-1 rounded-xl border text-[11px] font-medium flex items-center gap-1 transition-colors ${
                eyeCareEnabled
                  ? "bg-cyan-500/15 border-cyan-500/35 text-cyan-300"
                  : "bg-white/[0.03] border-white/[0.08] text-neutral-400 hover:text-white"
              }`}
              title="Remind every 20m to look 20ft away for 20s"
            >
              <Eye className="w-3 h-3" />
              <span>20-20-20</span>
            </button>
          </div>
        </div>

        {/* Focus Commitment Intention */}
        <div className="flex items-center gap-2 bg-black/40 border border-white/[0.06] rounded-xl px-2.5 py-1.5">
          <Target className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
          <input
            type="text"
            value={intention}
            onChange={(e) => setIntention(e.target.value)}
            placeholder="Session intention: e.g. Finish 15 calculus problems without checking phone..."
            className="w-full bg-transparent text-[11px] text-neutral-200 placeholder-neutral-600 focus:outline-none"
          />
          {intention && (
            <button
              type="button"
              onClick={() => setIntention("")}
              className="text-neutral-600 hover:text-neutral-300 shrink-0"
              title="Clear intention"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Post-Session Quick 1-5 Star Quality Rating */}
      {mounted && lastSessionSavedAt && Date.now() - lastSessionSavedAt < 120000 && (
        <div className="p-2.5 px-3.5 rounded-2xl bg-amber-400/[0.07] border border-amber-400/25 flex items-center justify-between gap-2 animate-fade-in">
          <span className="text-[11px] font-medium text-amber-200">
            Session saved! Rate your focus depth:
          </span>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => handleRateSession(n)}
                className="p-1 rounded-lg hover:bg-amber-400/20 text-amber-300 transition-transform hover:scale-110"
                title={`Rate ${n} stars`}
              >
                <Star className="w-3.5 h-3.5 fill-amber-400/30 hover:fill-amber-400" />
              </button>
            ))}
            <button
              type="button"
              onClick={clearLastSessionRatingPrompt}
              className="p-1 text-neutral-500 hover:text-white ml-1"
              title="Dismiss"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
