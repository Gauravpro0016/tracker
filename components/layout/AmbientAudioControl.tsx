"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { ambientSound, AmbientChannelId } from "@/lib/ambient";
import {
  Volume2,
  VolumeX,
  CloudRain,
  Wind,
  Music,
  Sparkles,
  Headphones,
  Waves,
  Radio,
} from "lucide-react";

const CHANNELS: Array<{
  id: AmbientChannelId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}> = [
  { id: "rain", label: "Rain", icon: CloudRain, color: "text-sky-400" },
  { id: "whitenoise", label: "Pink Noise", icon: Wind, color: "text-emerald-400" },
  { id: "brownnoise", label: "Brown Noise", icon: Waves, color: "text-amber-400" },
  { id: "wind", label: "Forest Wind", icon: Wind, color: "text-teal-300" },
  { id: "binaural", label: "Alpha 10Hz", icon: Radio, color: "text-cyan-400" },
  { id: "lofi", label: "Lo-Fi Chords", icon: Music, color: "text-purple-400" },
];

export default function AmbientAudioControl() {
  const [isOpen, setIsOpen] = useState(false);
  const [activeVols, setActiveVols] = useState<Partial<Record<AmbientChannelId, number>>>({});

  const syncFromManager = () => {
    const active = ambientSound.getActiveChannels();
    const map: Partial<Record<AmbientChannelId, number>> = {};
    active.forEach((c) => {
      map[c.id] = c.volume;
    });
    setActiveVols(map);
  };

  useEffect(() => {
    if (isOpen) {
      syncFromManager();
    }
  }, [isOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest("#ambient-control-container")) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const activeCount = Object.keys(activeVols).length;

  const handleToggle = (id: AmbientChannelId) => {
    ambientSound.toggleChannel(id, 0.6);
    syncFromManager();
  };

  const handleChannelVol = (id: AmbientChannelId, vol: number) => {
    ambientSound.setChannelVolume(id, vol);
    setActiveVols((prev) => ({ ...prev, [id]: vol }));
  };

  const handleStopAll = () => {
    ambientSound.stop();
    setActiveVols({});
  };

  return (
    <div className="relative" id="ambient-control-container">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Ambient sound mixer"
        aria-expanded={isOpen}
        className={`h-8 px-2 sm:px-2.5 rounded-lg border transition-colors flex items-center gap-1.5 text-xs font-medium ${
          activeCount > 0
            ? "border-white/25 bg-white/[0.1] text-white"
            : "border-white/[0.08] bg-white/[0.03] text-neutral-400 hover:text-white hover:bg-white/[0.07]"
        }`}
        title="Multi-Layer Ambient Sound Mixer"
      >
        <Volume2 className={`w-3.5 h-3.5 ${activeCount > 0 ? "text-cyan-300" : ""}`} />
        <span className="hidden sm:inline">
          {activeCount > 0 ? `Mix (${activeCount})` : "Sound"}
        </span>
      </button>

      {isOpen && (
        <div className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-11 w-72 max-w-[calc(100vw-1.5rem)] p-3.5 bg-[#0a0a0d]/95 backdrop-blur-xl border border-white/[0.1] rounded-2xl shadow-2xl z-50 text-white animate-fade-in">
          <div className="flex items-center justify-between pb-2 border-b border-white/[0.08] mb-2.5">
            <span className="text-[11px] font-semibold tracking-wider text-neutral-300 uppercase flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              Sound Mixer
            </span>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={handleStopAll}
                className="text-[11px] text-neutral-400 hover:text-rose-400 flex items-center gap-1"
              >
                <VolumeX className="w-3 h-3" /> Mute All
              </button>
            )}
          </div>

          <p className="text-[10px] text-neutral-500 mb-2">
            Layer multiple sounds together for custom deep-focus acoustics.
          </p>

          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
            {CHANNELS.map((ch) => {
              const Icon = ch.icon;
              const activeVol = activeVols[ch.id];
              const isOn = activeVol !== undefined;
              return (
                <div
                  key={ch.id}
                  className={`p-2 rounded-xl border transition-colors ${
                    isOn
                      ? "bg-white/[0.07] border-white/[0.15]"
                      : "bg-white/[0.02] border-white/[0.06] hover:border-white/[0.1]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggle(ch.id)}
                      className="flex items-center gap-2 text-xs font-medium text-left flex-1 min-w-0"
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${ch.color}`} />
                      <span className={isOn ? "text-white font-semibold" : "text-neutral-400"}>
                        {ch.label}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggle(ch.id)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors ${
                        isOn ? "bg-white text-black" : "bg-neutral-900 text-neutral-500"
                      }`}
                    >
                      {isOn ? "ON" : "OFF"}
                    </button>
                  </div>

                  {isOn && (
                    <div className="flex items-center gap-2 mt-1.5 pt-1.5 border-t border-white/[0.06]">
                      <input
                        type="range"
                        min="0.05"
                        max="1"
                        step="0.05"
                        value={activeVol}
                        onChange={(e) => handleChannelVol(ch.id, parseFloat(e.target.value))}
                        className="w-full h-1 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-white"
                      />
                      <span className="text-[10px] font-mono text-neutral-400 w-7 text-right">
                        {Math.round(activeVol * 100)}%
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-2.5 border-t border-white/[0.08] mt-2.5">
            <Link
              href="/music"
              onClick={() => setIsOpen(false)}
              className="w-full py-2 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-neutral-200 flex items-center justify-center gap-1.5 transition-colors font-medium"
            >
              <Headphones className="w-3.5 h-3.5 text-amber-400" />
              <span>YouTube &amp; Spotify Music</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
