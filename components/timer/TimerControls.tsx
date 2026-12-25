"use client";

import React from "react";
import { Play, Pause, RotateCcw, Save, Maximize, Plus, SkipForward } from "lucide-react";
import { useTimerStore } from "@/store/timerStore";
import { toast } from "sonner";

interface TimerControlsProps {
  onSaveSession?: () => void;
  canSave?: boolean;
}

function TimerControls({ onSaveSession }: TimerControlsProps) {
  const {
    isRunning,
    start,
    pause,
    resume,
    reset,
    extendTime,
    skipPhase,
    startTime,
    accumulatedSeconds,
    mode,
    pomodoroPhase,
    setIsFullscreen,
  } = useTimerStore();

  const isPaused = !isRunning && (accumulatedSeconds > 0 || startTime !== null);

  const handleFullscreen = () => {
    if (!document.fullscreenElement) {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().then(() => {
          setIsFullscreen(true);
        }).catch(() => setIsFullscreen(true));
      } else {
        setIsFullscreen(true);
      }
    } else {
      setIsFullscreen(true);
    }
  };

  return (
    <div className="flex flex-col items-center gap-1.5 sm:gap-3 shrink-0">
      <div className="flex items-center gap-2 sm:gap-4 max-w-full justify-center">
        {/* Reset Button */}
        <button
          onClick={() => reset()}
          className="p-2.5 sm:px-5 sm:py-3.5 rounded-2xl bg-neutral-900/80 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800 transition-all active:scale-95 flex items-center gap-2 font-medium text-xs sm:text-sm shrink-0"
          title="Reset timer (R)"
        >
          <RotateCcw className="w-4 h-4" />
          <span className="hidden sm:inline">Reset</span>
        </button>

        {/* Start / Pause / Resume Primary Button */}
        {!isRunning ? (
          <button
            onClick={isPaused ? resume : start}
            className="px-6 sm:px-10 py-2.5 sm:py-4 rounded-2xl bg-white hover:bg-neutral-200 text-black font-bold text-sm sm:text-base transition-all active:scale-95 shadow-xl flex items-center gap-2 sm:gap-2.5 shrink-0"
            title="Start timer (Space)"
          >
            <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-black" />
            <span>{isPaused ? "Resume" : "Start"}</span>
          </button>
        ) : (
          <button
            onClick={pause}
            className="px-6 sm:px-10 py-2.5 sm:py-4 rounded-2xl bg-white hover:bg-neutral-200 text-black font-bold text-sm sm:text-base transition-all active:scale-95 shadow-xl flex items-center gap-2 sm:gap-2.5 shrink-0"
            title="Pause timer (Space)"
          >
            <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-black" />
            <span>Pause</span>
          </button>
        )}

        {/* +5m Quick Extend Button (Countdown & Pomodoro) */}
        {(mode === "countdown" || mode === "pomodoro") && (
          <button
            onClick={() => {
              extendTime(300);
              toast.success("+5m added to session");
            }}
            className="p-2.5 sm:px-3.5 sm:py-3.5 rounded-2xl bg-neutral-900/80 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800 transition-all active:scale-95 flex items-center gap-1 font-medium text-xs sm:text-sm shrink-0"
            title="Add 5 minutes (+5m)"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>5m</span>
          </button>
        )}

        {/* Skip Break / Skip Phase (Pomodoro) */}
        {mode === "pomodoro" && (
          <button
            onClick={() => {
              const nextMsg = pomodoroPhase === "focus" ? "Skipped to Break" : "Skipped Break — Focus Ready";
              skipPhase();
              toast.info(nextMsg);
            }}
            className="p-2.5 sm:px-3.5 sm:py-3.5 rounded-2xl bg-neutral-900/80 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800 transition-all active:scale-95 flex items-center gap-1 font-medium text-xs sm:text-sm shrink-0"
            title={pomodoroPhase === "focus" ? "Skip to break" : "Skip break back to focus"}
          >
            <SkipForward className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Skip</span>
          </button>
        )}

        {/* Fullscreen Quick Button */}
        <button
          onClick={handleFullscreen}
          className="p-2.5 sm:px-4 sm:py-3.5 rounded-2xl bg-neutral-900/80 hover:bg-neutral-800 text-neutral-400 hover:text-white border border-neutral-800 transition-all active:scale-95 flex items-center gap-1.5 font-medium text-xs sm:text-sm shrink-0"
          title="Enter Fullscreen (F)"
        >
          <Maximize className="w-4 h-4" />
          <span className="hidden sm:inline">Fullscreen</span>
        </button>

        {/* Save Session button (for stopwatch or manual stop) */}
        {mode === "stopwatch" && (accumulatedSeconds > 5 || isRunning) && (
          <button
            onClick={onSaveSession}
            className="p-2.5 sm:px-4 sm:py-3.5 rounded-2xl bg-neutral-900/80 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800 transition-all active:scale-95 flex items-center gap-2 font-medium text-xs sm:text-sm shrink-0"
            title="Save and finish session"
          >
            <Save className="w-4 h-4" />
            <span className="hidden sm:inline">Save</span>
          </button>
        )}
      </div>

      {/* Keyboard Shortcut Hint (Desktop only) */}
      <p className="hidden sm:flex text-[11px] text-neutral-500 items-center gap-2 select-none">
        <span>Press <kbd className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-400 font-mono text-[10px]">Space</kbd> to {isRunning ? "pause" : "start"}</span>
        <span>•</span>
        <span><kbd className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-400 font-mono text-[10px]">F</kbd> for fullscreen</span>
        <span>•</span>
        <span><kbd className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-400 font-mono text-[10px]">R</kbd> to reset</span>
      </p>
    </div>
  );
}

export default React.memo(TimerControls);
