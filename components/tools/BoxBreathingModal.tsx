"use client";

import React, { useState, useEffect } from "react";
import { X, HeartPulse } from "lucide-react";

interface BoxBreathingModalProps {
  open: boolean;
  onClose: () => void;
}

const PHASES = [
  { label: "Inhale Slowly", duration: 4, scale: 1.35 },
  { label: "Hold", duration: 4, scale: 1.35 },
  { label: "Exhale Gently", duration: 4, scale: 0.85 },
  { label: "Hold Empty", duration: 4, scale: 0.85 },
];

export default function BoxBreathingModal({ open, onClose }: BoxBreathingModalProps) {
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(4);
  const [cycles, setCycles] = useState(0);

  useEffect(() => {
    if (!open) {
      setPhaseIdx(0);
      setSecondsLeft(4);
      setCycles(0);
      return;
    }

    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        setPhaseIdx((p) => {
          const next = (p + 1) % PHASES.length;
          if (next === 0) setCycles((c) => c + 1);
          return next;
        });
        return 4;
      });
    }, 1000);

    return () => clearInterval(id);
  }, [open]);

  if (!open) return null;

  const current = PHASES[phaseIdx];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-[#0a0a0d] border border-white/[0.1] p-6 text-center text-white shadow-2xl space-y-6 relative"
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
            <span>Box Breathing Reset</span>
          </div>
          <p className="text-xs text-neutral-500">4-4-4-4 calm break between sessions</p>
        </div>

        <div className="h-44 flex items-center justify-center">
          <div
            className="w-28 h-28 rounded-full border border-sky-400/40 bg-sky-400/10 flex flex-col items-center justify-center transition-transform duration-[3800ms] ease-in-out shadow-[0_0_40px_rgba(56,189,248,0.12)]"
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
