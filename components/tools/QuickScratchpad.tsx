"use client";

import React, { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { X, Copy, Download, Trash2, NotebookPen, FilePlus2 } from "lucide-react";
import { toast } from "sonner";
import { makeBlockId, StudyNoteData } from "@/lib/study-notes";

const STORAGE_KEY = "focusdesk-quick-scratchpad";
const GUEST_NOTES_KEY = "focusdesk-guest-notes";

interface QuickScratchpadProps {
  open: boolean;
  onClose: () => void;
}

export default function QuickScratchpad({ open, onClose }: QuickScratchpadProps) {
  const { data: session } = useSession();
  const router = useRouter();
  const [notes, setNotes] = useState("");
  const [savingNote, setSavingNote] = useState(false);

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

  const handlePromoteToStudyNote = async () => {
    const clean = notes.trim();
    if (!clean) {
      toast.error("Write something first to save as a Study Note");
      return;
    }

    const lines = clean.split("\n").filter((l) => l.trim().length > 0);
    const title = lines[0].slice(0, 60) || "Scratchpad Note";
    const blocks = lines.map((line) => ({
      id: makeBlockId(),
      type: line.startsWith("- ") ? ("bullet" as const) : ("p" as const),
      content: line.startsWith("- ") ? line.slice(2).trim() : line.trim(),
    }));

    setSavingNote(true);
    try {
      if (!session?.user) {
        const raw = localStorage.getItem(GUEST_NOTES_KEY);
        const existing: StudyNoteData[] = raw ? JSON.parse(raw) : [];
        const created: StudyNoteData = {
          _id: `note_${Date.now()}`,
          title,
          icon: "📝",
          subject: "Scratchpad",
          pinned: false,
          blocks,
        };
        localStorage.setItem(GUEST_NOTES_KEY, JSON.stringify([created, ...existing]));
      } else {
        const res = await fetch("/api/notes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            icon: "📝",
            subject: "Scratchpad",
            pinned: false,
            blocks,
          }),
        });
        if (!res.ok) throw new Error("Failed");
      }

      toast.success("Saved to Study Notes!");
      onClose();
      router.push("/notes");
    } catch {
      toast.error("Could not save to Study Notes");
    } finally {
      setSavingNote(false);
    }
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
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.07] gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-white min-w-0">
            <NotebookPen className="w-4 h-4 text-neutral-400 shrink-0" />
            <span className="truncate">Quick Brain-Dump Scratchpad</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handlePromoteToStudyNote}
              disabled={savingNote || !notes.trim()}
              className="px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[11px] font-medium text-neutral-200 flex items-center gap-1 disabled:opacity-40 transition-colors"
              title="Save directly into Study Notes"
            >
              <FilePlus2 className="w-3 h-3 text-cyan-400" />
              <span className="hidden sm:inline">Save to Notes</span>
            </button>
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
