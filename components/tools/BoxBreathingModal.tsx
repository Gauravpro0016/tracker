"use client";

import React, { useState, useEffect } from "react";
import { X, HeartPulse } from "lucide-react";

interface BoxBreathingModalProps {
  open: boolean;
  onClose: () => void;
}

type BreathProtocolKey = "box" | "calm" | "sigh";

const PROTOCOLS: Record<
  BreathProtocolKey,
  {
    name: string;
    subtitle: string;
    phases: Array<{ label: string; duration: number; scale: number }>;
  }
> = {
  box: {
    name: "Box (4-4-4-4)",
    subtitle: "Navy SEAL reset for sharp focus",
    phases: [
      { label: "Inhale Slowly", duration: 4, scale: 1.35 },
      { label: "Hold", duration: 4, scale: 1.35 },
      { label: "Exhale Gently", duration: 4, scale: 0.85 },
      { label: "Hold Empty", duration: 4, scale: 0.85 },
    ],
  },
  calm: {
    name: "Relax (4-7-8)",
    subtitle: "Calm exam anxiety fast",
    phases: [
      { label: "Inhale Nose", duration: 4, scale: 1.35 },
      { label: "Hold Breath", duration: 7, scale: 1.35 },
      { label: "Long Exhale", duration: 8, scale: 0.82 },
    ],
  },
  sigh: {
    name: "Deep Sigh (4-2-6)",
    subtitle: "Fast nervous-system reset",
    phases: [
      { label: "Deep Inhale", duration: 4, scale: 1.35 },
      { label: "Top-Up Sip", duration: 2, scale: 1.45 },
      { label: "Slow Release", duration: 6, scale: 0.82 },
    ],
  },
};

export default function BoxBreathingModal({ open, onClose }: BoxBreathingModalProps) {
  const [protocol, setProtocol] = useState<BreathProtocolKey>("box");
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(PROTOCOLS.box.phases[0].duration);
  const [cycles, setCycles] = useState(0);

  useEffect(() => {
    const phases = PROTOCOLS[protocol].phases;
    setPhaseIdx(0);
    setSecondsLeft(phases[0].duration);
    setCycles(0);
  }, [protocol, open]);

  useEffect(() => {
    if (!open) return;

    const phases = PROTOCOLS[protocol].phases;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        let nextIdx = 0;
        setPhaseIdx((p) => {
          nextIdx = (p + 1) % phases.length;
          if (nextIdx === 0) setCycles((c) => c + 1);
          return nextIdx;
        });
        return phases[(phaseIdx + 1) % phases.length].duration;
      });
    }, 1000);

    return () => clearInterval(id);
  }, [open, protocol, phaseIdx]);

  if (!open) return null;

  const activeProto = PROTOCOLS[protocol];
  const current = activeProto.phases[phaseIdx] || activeProto.phases[0];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-[#0a0a0d] border border-white/[0.1] p-6 text-center text-white shadow-2xl space-y-5 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.06]"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-neutral-400">
            <HeartPulse className="w-3.5 h-3.5 text-sky-400" />
            <span>Guided Break Breathing</span>
          </div>
          <p className="text-xs text-neutral-500">{activeProto.subtitle}</p>
        </div>

        {/* Protocol Switcher */}
        <div className="flex items-center justify-center gap-1 p-1 rounded-xl bg-black/50 border border-white/[0.08] text-[11px]">
          {(Object.keys(PROTOCOLS) as BreathProtocolKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setProtocol(key)}
              className={`px-2.5 py-1 rounded-lg transition-colors ${
                protocol === key
                  ? "bg-white text-black font-semibold"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              {PROTOCOLS[key].name}
            </button>
          ))}
        </div>

        <div className="h-44 flex items-center justify-center">
          <div
            className="w-28 h-28 rounded-full border border-sky-400/40 bg-sky-400/10 flex flex-col items-center justify-center transition-transform duration-[1800ms] ease-in-out shadow-[0_0_40px_rgba(56,189,248,0.12)]"
            style={{ transform: `scale(${current.scale})` }}
          >
            <span className="font-mono text-2xl font-bold text-white">{secondsLeft}</span>
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-sm font-semibold text-white">{current.label}</p>
          <p className="text-[11px] text-neutral-500">
            Completed cycles: <span className="font-mono text-neutral-300">{cycles}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
