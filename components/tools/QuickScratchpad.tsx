"use client";

import React, { useState, useEffect } from "react";
import { X, Copy, Download, Trash2, NotebookPen } from "lucide-react";
import { toast } from "sonner";

const STORAGE_KEY = "focusdesk-quick-scratchpad";

interface QuickScratchpadProps {
  open: boolean;
  onClose: () => void;
}

export default function QuickScratchpad({ open, onClose }: QuickScratchpadProps) {
  const [notes, setNotes] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setNotes(saved);
    } catch {
      // ignore storage issues
    }
  }, []);

  const handleChange = (val: string) => {
    setNotes(val);
    try {
      localStorage.setItem(STORAGE_KEY, val);
    } catch {
      // ignore
    }
  };

  if (!open) return null;

  const handleCopy = async () => {
    if (!notes.trim()) return;
    await navigator.clipboard.writeText(notes);
    toast.success("Notes copied to clipboard");
  };

  const handleDownload = () => {
    if (!notes.trim()) return;
    const blob = new Blob([notes], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `focusdesk-notes-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#0a0a0d] border border-white/[0.1] shadow-2xl overflow-hidden text-white flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.07]">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <NotebookPen className="w-4 h-4 text-neutral-400" />
            <span>Quick Brain-Dump Scratchpad</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleCopy}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors"
              title="Copy notes"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors"
              title="Download .txt"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                handleChange("");
                toast.success("Scratchpad cleared");
              }}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-400 hover:bg-white/[0.06] transition-colors"
              title="Clear notes"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors ml-1"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <textarea
          value={notes}
          onChange={(e) => handleChange(e.target.value)}
          placeholder="Park distracting thoughts, formulas, or quick study notes here without breaking focus..."
          rows={10}
          autoFocus
          className="w-full p-4 bg-transparent text-sm text-neutral-200 placeholder-neutral-600 focus:outline-none resize-none leading-relaxed"
        />

        <div className="px-4 py-2.5 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-neutral-500">
          <span>Auto-saved locally</span>
          <span>{notes.length} chars</span>
        </div>
      </div>
    </div>
  );
}
