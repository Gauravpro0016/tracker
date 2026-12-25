"use client";

import React, { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { Snowflake, Sparkles, TreePine, Power, Star } from "lucide-react";
import { useThemeStore } from "@/store/themeStore";
import { toast } from "sonner";

export default function WinterThemeControl() {
  const { data: session } = useSession();
  const [isOpen, setIsOpen] = useState(false);
  const { theme, setTheme, applyPreset } = useThemeStore();

  const snowfallEnabled = Boolean(theme.snowfallEnabled);
  const christmasMode = Boolean(theme.christmasMode);
  const newYearMode = Boolean(theme.newYearMode);
  const anyActive = snowfallEnabled || christmasMode || newYearMode;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest("#winter-theme-control")) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const syncThemeToServer = async (nextTheme: any) => {
    if (!session?.user) return;
    try {
      await fetch("/api/user", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: nextTheme }),
      });
    } catch {
      // keep local persistence even if offline
    }
  };

  const toggleNewYear = () => {
    const next = !newYearMode;
    setTheme({ newYearMode: next });
    syncThemeToServer(useThemeStore.getState().theme);
    toast.success(
      next ? "New Year Stars & Hover Trails turned ON" : "New Year Stars & Hover Trails turned OFF"
    );
  };

  const toggleSnowfall = () => {
    const next = !snowfallEnabled;
    setTheme({ snowfallEnabled: next });
    syncThemeToServer(useThemeStore.getState().theme);
    toast.success(next ? "3D Snowfall turned ON" : "3D Snowfall turned OFF");
  };

  const toggleChristmas = () => {
    const next = !christmasMode;
    setTheme({ christmasMode: next });
    syncThemeToServer(useThemeStore.getState().theme);
    toast.success(next ? "Christmas lights turned ON" : "Christmas lights turned OFF");
  };

  const handleQuickPreset = (presetKey: "newyear" | "christmas" | "winter" | "black-white") => {
    applyPreset(presetKey);
    if (presetKey === "black-white") {
      setTheme({ snowfallEnabled: false, christmasMode: false, newYearMode: false });
      toast.success("All seasonal effects turned OFF");
    } else if (presetKey === "newyear") {
      toast.success("New Year Stars & Gold theme enabled!");
    } else if (presetKey === "christmas") {
      toast.success("Christmas theme & snowfall enabled!");
    } else {
      toast.success("Winter frost theme & snowfall enabled!");
    }
    syncThemeToServer(useThemeStore.getState().theme);
  };

  return (
    <div id="winter-theme-control" className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Seasonal visual effects menu"
        aria-expanded={isOpen}
        className={`h-8 w-8 rounded-lg border transition-colors flex items-center justify-center shrink-0 ${
          newYearMode && !christmasMode
            ? "border-amber-400/35 bg-amber-400/10 text-amber-300"
            : christmasMode
            ? "border-rose-500/35 bg-rose-500/10 text-rose-300"
            : snowfallEnabled
            ? "border-sky-500/35 bg-sky-500/10 text-sky-300"
            : "border-white/[0.08] bg-white/[0.03] text-neutral-400 hover:text-white hover:bg-white/[0.07]"
        }`}
        title="New Year Stars, Snowfall & Christmas Theme (On / Off)"
      >
        {newYearMode && !snowfallEnabled ? (
          <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        ) : (
          <Snowflake
            className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${snowfallEnabled ? "animate-spin" : ""}`}
            style={snowfallEnabled ? { animationDuration: "8s" } : undefined}
          />
        )}
      </button>

      {isOpen && (
        <div className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-11 w-64 max-w-[calc(100vw-1.5rem)] p-3.5 rounded-2xl bg-[#0a0a0d]/95 backdrop-blur-xl border border-white/[0.1] shadow-2xl z-50 animate-fade-in text-white space-y-2.5">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
            <span className="text-xs font-semibold tracking-wide text-neutral-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Seasonal Effects
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                anyActive
                  ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                  : "bg-neutral-900 text-neutral-500 border border-neutral-800"
              }`}
            >
              {anyActive ? "ON" : "OFF"}
            </span>
          </div>

          {/* Individual On/Off Toggles */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={toggleNewYear}
              className="w-full flex items-center justify-between p-2.5 rounded-xl bg-neutral-900/70 hover:bg-neutral-900 border border-neutral-800 text-xs transition-colors"
            >
              <span className="flex items-center gap-2 text-neutral-200 font-medium">
                <Star className="w-3.5 h-3.5 text-amber-400" />
                New Year Stars &amp; Trails
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                  newYearMode
                    ? "bg-amber-400 text-black"
                    : "bg-neutral-800 text-neutral-400"
                }`}
              >
                {newYearMode ? "ON" : "OFF"}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleSnowfall}
              className="w-full flex items-center justify-between p-2.5 rounded-xl bg-neutral-900/70 hover:bg-neutral-900 border border-neutral-800 text-xs transition-colors"
            >
              <span className="flex items-center gap-2 text-neutral-200 font-medium">
                <Snowflake className="w-3.5 h-3.5 text-sky-400" />
                3D Snowfall Effect
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                  snowfallEnabled
                    ? "bg-sky-500 text-black"
                    : "bg-neutral-800 text-neutral-400"
                }`}
              >
                {snowfallEnabled ? "ON" : "OFF"}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleChristmas}
              className="w-full flex items-center justify-between p-2.5 rounded-xl bg-neutral-900/70 hover:bg-neutral-900 border border-neutral-800 text-xs transition-colors"
            >
              <span className="flex items-center gap-2 text-neutral-200 font-medium">
                <Sparkles className="w-3.5 h-3.5 text-rose-400" />
                Christmas Lights
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                  christmasMode
                    ? "bg-rose-500 text-white"
                    : "bg-neutral-800 text-neutral-400"
                }`}
              >
                {christmasMode ? "ON" : "OFF"}
              </span>
            </button>
          </div>

          {/* One-click Theme Presets */}
          <div className="pt-2 border-t border-neutral-800 space-y-1.5">
            <p className="text-[10px] uppercase tracking-wider text-neutral-500 font-semibold">
              Quick Theme
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => handleQuickPreset("newyear")}
                className={`py-2 px-2 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1 transition-all ${
                  theme.preset === "newyear"
                    ? "bg-amber-400/20 border-amber-400/50 text-amber-200"
                    : "bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white"
                }`}
              >
                <Star className="w-3 h-3 text-amber-400 shrink-0" />
                New Year
              </button>
              <button
                type="button"
                onClick={() => handleQuickPreset("christmas")}
                className={`py-2 px-2 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1 transition-all ${
                  theme.preset === "christmas"
                    ? "bg-rose-500/20 border-rose-500/50 text-rose-200"
                    : "bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white"
                }`}
              >
                <TreePine className="w-3 h-3 text-emerald-400 shrink-0" />
                Xmas
              </button>
              <button
                type="button"
                onClick={() => handleQuickPreset("winter")}
                className={`py-2 px-2 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1 transition-all ${
                  theme.preset === "winter"
                    ? "bg-sky-500/20 border-sky-500/50 text-sky-200"
                    : "bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white"
                }`}
              >
                <Snowflake className="w-3 h-3 text-sky-400 shrink-0" />
                Winter
              </button>
            </div>
            {anyActive && (
              <button
                type="button"
                onClick={() => handleQuickPreset("black-white")}
                className="w-full py-1.5 px-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[11px] text-neutral-400 hover:text-white flex items-center justify-center gap-1.5 transition-colors"
              >
                <Power className="w-3 h-3" />
                Turn Off All Effects
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
