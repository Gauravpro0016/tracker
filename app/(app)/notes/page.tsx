"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useSession } from "next-auth/react";
import { FileText, Layers } from "lucide-react";
import { toast } from "sonner";
import NotionBlockEditor from "@/components/notes/NotionBlockEditor";
import FlashcardStudio from "@/components/notes/FlashcardStudio";
import {
  StudyNoteData,
  FlashcardData,
  NOTE_TEMPLATES,
  ReviewRating,
  calculateNextReview,
  makeBlockId,
} from "@/lib/study-notes";

const GUEST_NOTES_KEY = "focusdesk-guest-notes";
const GUEST_CARDS_KEY = "focusdesk-guest-flashcards";

function createStarterGuestNote(): StudyNoteData {
  const tpl = NOTE_TEMPLATES[1]; // Cornell Notes starter
  return {
    _id: `note_${Date.now()}`,
    title: "Welcome to Study Notes",
    icon: tpl.icon,
    subject: "Study Guide",
    pinned: true,
    blocks: [
      { id: makeBlockId(), type: "h1", content: "How to use FocusDesk Notes" },
      {
        id: makeBlockId(),
        type: "callout",
        content: 'Type "/" in any empty line to switch block types, or use "Make Flashcards" above!',
      },
      {
        id: makeBlockId(),
        type: "bullet",
        content: "Active Recall: Testing yourself beats passive re-reading by 2x",
      },
      {
        id: makeBlockId(),
        type: "bullet",
        content: "Spaced Repetition: Reviewing just before forgetting locks concepts into long-term memory",
      },
      { id: makeBlockId(), type: "todo", content: "Try flipping to the Flashcards tab", checked: false },
    ],
  };
}

function createStarterGuestCards(): FlashcardData[] {
  return [
    {
      _id: `card_${Date.now()}`,
      deck: "Study Skills",
      front: "Why is Active Recall better than re-reading notes?",
      back: "Retrieving an answer from memory strengthens neural pathways far more effectively than passive review.",
      intervalDays: 0,
      easeFactor: 2.5,
      reviews: 0,
      nextReviewAt: new Date().toISOString(),
    },
  ];
}

export default function NotesWorkspacePage() {
  const { data: session, status } = useSession();
  const [tab, setTab] = useState<"notes" | "flashcards">("notes");
  const [notes, setNotes] = useState<StudyNoteData[]>([]);
  const [cards, setCards] = useState<FlashcardData[]>([]);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const saveTimeoutRef = useRef<Record<string, NodeJS.Timeout>>({});

  // Load Notes & Flashcards (DB if signed in, localStorage if Guest)
  useEffect(() => {
    if (status === "loading") return;

    if (!session?.user) {
      try {
        const rawNotes = localStorage.getItem(GUEST_NOTES_KEY);
        const parsedNotes: StudyNoteData[] = rawNotes
          ? JSON.parse(rawNotes)
          : [createStarterGuestNote()];
        if (!rawNotes) {
          localStorage.setItem(GUEST_NOTES_KEY, JSON.stringify(parsedNotes));
        }
        setNotes(parsedNotes);
        setSelectedNoteId(parsedNotes[0]?._id || null);

        const rawCards = localStorage.getItem(GUEST_CARDS_KEY);
        const parsedCards: FlashcardData[] = rawCards
          ? JSON.parse(rawCards)
          : createStarterGuestCards();
        if (!rawCards) {
          localStorage.setItem(GUEST_CARDS_KEY, JSON.stringify(parsedCards));
        }
        setCards(parsedCards);
      } catch {
        setNotes([createStarterGuestNote()]);
        setCards(createStarterGuestCards());
      }
      return;
    }

    (async () => {
      const [nRes, cRes] = await Promise.all([
        fetch("/api/notes"),
        fetch("/api/flashcards"),
      ]);
      if (nRes.ok) {
        const nData: StudyNoteData[] = await nRes.json();
        setNotes(nData);
        if (nData.length > 0) setSelectedNoteId(nData[0]._id);
      }
      if (cRes.ok) {
        const cData: FlashcardData[] = await cRes.json();
        setCards(cData);
      }
    })();
  }, [session?.user, status]);

  const persistGuestNotes = (next: StudyNoteData[]) => {
    try {
      localStorage.setItem(GUEST_NOTES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const persistGuestCards = (next: FlashcardData[]) => {
    try {
      localStorage.setItem(GUEST_CARDS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleCreateNote = async (templateId = "blank") => {
    const tpl = NOTE_TEMPLATES.find((t) => t.id === templateId) || NOTE_TEMPLATES[0];
    const payload = {
      title: tpl.id === "blank" ? "Untitled Note" : tpl.name,
      icon: tpl.icon,
      subject: tpl.subject,
      pinned: false,
      blocks: tpl.blocks(),
    };

    if (!session?.user) {
      const created: StudyNoteData = {
        _id: `note_${Date.now()}`,
        ...payload,
      };
      const next = [created, ...notes];
      setNotes(next);
      setSelectedNoteId(created._id);
      persistGuestNotes(next);
      return;
    }

    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const created: StudyNoteData = await res.json();
      setNotes((prev) => [created, ...prev]);
      setSelectedNoteId(created._id);
    }
  };

  const pendingUpdatesRef = useRef<Record<string, Partial<StudyNoteData>>>({});

  const flushNoteSave = useCallback((id: string) => {
    const merged = pendingUpdatesRef.current[id];
    if (!merged || Object.keys(merged).length === 0) return;
    delete pendingUpdatesRef.current[id];
    if (saveTimeoutRef.current[id]) {
      clearTimeout(saveTimeoutRef.current[id]);
      delete saveTimeoutRef.current[id];
    }
    void fetch(`/api/notes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(merged),
      keepalive: true,
    }).finally(() => {
      if (Object.keys(pendingUpdatesRef.current).length === 0) {
        setSaving(false);
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      for (const id of Object.keys(pendingUpdatesRef.current)) {
        flushNoteSave(id);
      }
    };
  }, [flushNoteSave]);

  const handleUpdateNote = useCallback(
    (id: string, updates: Partial<StudyNoteData>) => {
      setNotes((prev) => {
        const next = prev.map((n) => (n._id === id ? { ...n, ...updates } : n));
        if (!session?.user) {
          persistGuestNotes(next);
        }
        return next;
      });

      if (!session?.user) return;

      // Merge pending field edits so rapid title + block edits never drop earlier fields
      pendingUpdatesRef.current[id] = {
        ...(pendingUpdatesRef.current[id] || {}),
        ...updates,
      };

      setSaving(true);
      if (saveTimeoutRef.current[id]) {
        clearTimeout(saveTimeoutRef.current[id]);
      }
      saveTimeoutRef.current[id] = setTimeout(() => {
        flushNoteSave(id);
      }, 500);
    },
    [session?.user, flushNoteSave]
  );

  const handleDeleteNote = async (id: string) => {
    const remaining = notes.filter((n) => n._id !== id);
    setNotes(remaining);
    if (selectedNoteId === id) {
      setSelectedNoteId(remaining[0]?._id || null);
    }

    if (!session?.user) {
      persistGuestNotes(remaining);
      toast.success("Note deleted");
      return;
    }

    const res = await fetch(`/api/notes/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Note deleted");
    }
  };

  const handleDuplicateNote = async (note: StudyNoteData) => {
    const payload = {
      title: `${note.title || "Untitled Note"} (Copy)`,
      icon: note.icon || "📝",
      subject: note.subject || "General",
      pinned: false,
      blocks: note.blocks.map((b) => ({
        ...b,
        id: makeBlockId(),
      })),
    };

    if (!session?.user) {
      const created: StudyNoteData = {
        _id: `note_${Date.now()}`,
        ...payload,
      };
      const next = [created, ...notes];
      setNotes(next);
      setSelectedNoteId(created._id);
      persistGuestNotes(next);
      toast.success("Page duplicated");
      return;
    }

    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const created: StudyNoteData = await res.json();
      setNotes((prev) => [created, ...prev]);
      setSelectedNoteId(created._id);
      toast.success("Page duplicated");
    }
  };

  const handleCreateCard = async (card: {
    deck: string;
    front: string;
    back: string;
  }) => {
    if (!session?.user) {
      const created: FlashcardData = {
        _id: `card_${Date.now()}`,
        deck: card.deck,
        front: card.front,
        back: card.back,
        intervalDays: 0,
        easeFactor: 2.5,
        reviews: 0,
        nextReviewAt: new Date().toISOString(),
      };
      const next = [created, ...cards];
      setCards(next);
      persistGuestCards(next);
      toast.success("Flashcard added!");
      return;
    }

    const res = await fetch("/api/flashcards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(card),
    });
    if (res.ok) {
      const created: FlashcardData = await res.json();
      setCards((prev) => [created, ...prev]);
      toast.success("Flashcard added!");
    }
  };

  const handleGenerateFlashcards = async (
    generated: Array<{ deck: string; front: string; back: string }>
  ) => {
    if (!session?.user) {
      const created: FlashcardData[] = generated.map((g, idx) => ({
        _id: `card_${Date.now()}_${idx}`,
        deck: g.deck,
        front: g.front,
        back: g.back,
        intervalDays: 0,
        easeFactor: 2.5,
        reviews: 0,
        nextReviewAt: new Date().toISOString(),
      }));
      const next = [...created, ...cards];
      setCards(next);
      persistGuestCards(next);
      toast.success(`Added ${created.length} flashcards to Flashcards tab!`);
      setTab("flashcards");
      return;
    }

    const res = await fetch("/api/flashcards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cards: generated }),
    });
    if (res.ok) {
      const data = await res.json();
      setCards((prev) => [...(data.cards || []), ...prev]);
      toast.success(`Created ${data.count || generated.length} flashcards!`);
      setTab("flashcards");
    }
  };

  const handleReviewCard = async (id: string, rating: ReviewRating) => {
    const existing = cards.find((c) => c._id === id);
    if (!existing) return;

    if (!session?.user) {
      const updatedFields = calculateNextReview(existing, rating);
      const next = cards.map((c) =>
        c._id === id
          ? {
              ...c,
              intervalDays: updatedFields.intervalDays,
              easeFactor: updatedFields.easeFactor,
              reviews: updatedFields.reviews,
              nextReviewAt: updatedFields.nextReviewAt.toISOString(),
            }
          : c
      );
      setCards(next);
      persistGuestCards(next);
      return;
    }

    const res = await fetch(`/api/flashcards/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating }),
    });
    if (res.ok) {
      const updated: FlashcardData = await res.json();
      setCards((prev) => prev.map((c) => (c._id === id ? updated : c)));
    }
  };

  const handleDeleteCard = async (id: string) => {
    const next = cards.filter((c) => c._id !== id);
    setCards(next);
    if (!session?.user) {
      persistGuestCards(next);
      toast.success("Flashcard deleted");
      return;
    }
    const res = await fetch(`/api/flashcards/${id}`, { method: "DELETE" });
    if (res.ok) toast.success("Flashcard deleted");
  };

  const dueCount = cards.filter(
    (c) => new Date(c.nextReviewAt).getTime() <= Date.now()
  ).length;

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-24 animate-fade-in text-white">
      {/* Header & Workspace Mode Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Study Notes &amp; Flashcards
          </h1>
          <p className="text-xs text-neutral-400">
            Notion-style block docs, student templates, and spaced-repetition active recall.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0a0a0d] border border-white/[0.08] w-fit">
          <button
            type="button"
            onClick={() => setTab("notes")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
              tab === "notes"
                ? "bg-white text-black font-semibold"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Study Notes ({notes.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("flashcards")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
              tab === "flashcards"
                ? "bg-white text-black font-semibold"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Flashcards</span>
            {dueCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                  tab === "flashcards"
                    ? "bg-black text-white"
                    : "bg-amber-400/20 text-amber-300"
                }`}
              >
                {dueCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {tab === "notes" ? (
        <NotionBlockEditor
          notes={notes}
          selectedId={selectedNoteId}
          saving={saving}
          onSelectNote={setSelectedNoteId}
          onCreateNote={handleCreateNote}
          onUpdateNote={handleUpdateNote}
          onDeleteNote={handleDeleteNote}
          onDuplicateNote={handleDuplicateNote}
          onGenerateFlashcards={handleGenerateFlashcards}
        />
      ) : (
        <FlashcardStudio
          cards={cards}
          onCreateCard={handleCreateCard}
          onReviewCard={handleReviewCard}
          onDeleteCard={handleDeleteCard}
        />
      )}
    </div>
  );
}
