"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Plus,
  RotateCw,
  Trash2,
  Layers,
  CheckCircle2,
  Sparkles,
  BookOpen,
  Shuffle,
  ArrowLeftRight,
  Keyboard,
  XCircle,
} from "lucide-react";
import { FlashcardData, ReviewRating } from "@/lib/study-notes";

interface FlashcardStudioProps {
  cards: FlashcardData[];
  onCreateCard: (card: { deck: string; front: string; back: string }) => Promise<void>;
  onReviewCard: (id: string, rating: ReviewRating) => Promise<void>;
  onDeleteCard: (id: string) => Promise<void>;
}

export default function FlashcardStudio({
  cards,
  onCreateCard,
  onReviewCard,
  onDeleteCard,
}: FlashcardStudioProps) {
  const [selectedDeck, setSelectedDeck] = useState<string>("All");
  const [practiceAll, setPracticeAll] = useState(false);
  const [shuffled, setShuffled] = useState(false);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [swapSides, setSwapSides] = useState(false);
  const [studyMode, setStudyMode] = useState<"flip" | "quiz">("flip");
  const [typedAnswer, setTypedAnswer] = useState("");
  const [quizChecked, setQuizChecked] = useState<null | { correct: boolean; expected: string }>(null);
  const [quizStreak, setQuizStreak] = useState(0);

  const [flipped, setFlipped] = useState(false);
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [deckInput, setDeckInput] = useState("General");
  const [showAddForm, setShowAddForm] = useState(false);

  const decks = useMemo(() => {
    const set = new Set<string>(cards.map((c) => c.deck || "General"));
    return ["All", ...Array.from(set)];
  }, [cards]);

  const deckCards = useMemo(() => {
    if (selectedDeck === "All") return cards;
    return cards.filter((c) => (c.deck || "General") === selectedDeck);
  }, [cards, selectedDeck]);

  const dueQueue = useMemo(() => {
    const now = Date.now();
    const base = practiceAll
      ? [...deckCards]
      : deckCards.filter((c) => new Date(c.nextReviewAt).getTime() <= now);

    if (shuffled) {
      // Deterministic Fisher-Yates using shuffleSeed + id hashes
      for (let i = base.length - 1; i > 0; i--) {
        const j = (i * 7 + shuffleSeed * 13 + base[i]._id.charCodeAt(0)) % (i + 1);
        [base[i], base[j]] = [base[j], base[i]];
      }
    }
    return base;
  }, [deckCards, practiceAll, shuffled, shuffleSeed]);

  const activeCard = dueQueue[0] || null;
  const promptText = activeCard ? (swapSides ? activeCard.back : activeCard.front) : "";
  const answerText = activeCard ? (swapSides ? activeCard.front : activeCard.back) : "";

  useEffect(() => {
    setFlipped(false);
    setTypedAnswer("");
    setQuizChecked(null);
  }, [activeCard?._id, selectedDeck, practiceAll, swapSides, studyMode]);

  // Space to flip (in flip mode), 1-4 to rate when flipped/checked
  useEffect(() => {
    if (!activeCard) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        e.metaKey ||
        e.ctrlKey
      ) {
        return;
      }

      if (studyMode === "flip" && e.code === "Space") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped || quizChecked) {
        if (e.key === "1") onReviewCard(activeCard._id, "again");
        else if (e.key === "2") onReviewCard(activeCard._id, "hard");
        else if (e.key === "3") onReviewCard(activeCard._id, "good");
        else if (e.key === "4") onReviewCard(activeCard._id, "easy");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeCard, flipped, quizChecked, studyMode, onReviewCard]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!front.trim() || !back.trim()) return;
    await onCreateCard({
      deck: deckInput.trim() || "General",
      front: front.trim(),
      back: back.trim(),
    });
    setFront("");
    setBack("");
    setShowAddForm(false);
  };

  const handleCheckQuiz = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCard || !typedAnswer.trim()) return;
    const norm = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, "")
        .replace(/\s+/g, " ")
        .trim();
    const userNorm = norm(typedAnswer);
    const expNorm = norm(answerText);
    const isCorrect =
      userNorm === expNorm ||
      (userNorm.length >= 4 && (expNorm.includes(userNorm) || userNorm.includes(expNorm)));

    setQuizChecked({ correct: isCorrect, expected: answerText });
    setQuizStreak((s) => (isCorrect ? s + 1 : 0));
  };

  return (
    <div className="space-y-6">
      {/* Top Deck Filter & Study Controls Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {decks.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setSelectedDeck(d)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                selectedDeck === d
                  ? "bg-white text-black border-white font-semibold"
                  : "bg-white/[0.03] border-white/[0.08] text-neutral-400 hover:text-white"
              }`}
            >
              {d}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {/* Study Mode Toggle: Flip vs Type-Answer Quiz */}
          <div className="flex items-center p-0.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-[11px]">
            <button
              type="button"
              onClick={() => setStudyMode("flip")}
              className={`px-2.5 py-1 rounded-lg transition-colors ${
                studyMode === "flip" ? "bg-white text-black font-semibold" : "text-neutral-400 hover:text-white"
              }`}
            >
              Flip
            </button>
            <button
              type="button"
              onClick={() => setStudyMode("quiz")}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors ${
                studyMode === "quiz" ? "bg-white text-black font-semibold" : "text-neutral-400 hover:text-white"
              }`}
            >
              <Keyboard className="w-3 h-3" />
              <span>Type Quiz</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setShuffled((s) => !s);
              setShuffleSeed((n) => n + 1);
            }}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1 transition-colors ${
              shuffled
                ? "bg-cyan-400/15 border-cyan-400/35 text-cyan-200"
                : "bg-white/[0.03] border-white/[0.08] text-neutral-400 hover:text-white"
            }`}
            title="Shuffle deck order"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Shuffle</span>
          </button>

          <button
            type="button"
            onClick={() => setSwapSides((s) => !s)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1 transition-colors ${
              swapSides
                ? "bg-violet-400/15 border-violet-400/35 text-violet-200"
                : "bg-white/[0.03] border-white/[0.08] text-neutral-400 hover:text-white"
            }`}
            title="Swap Front and Back (recall prompts from definitions)"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Swap</span>
          </button>

          <button
            type="button"
            onClick={() => setPracticeAll((p) => !p)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
              practiceAll
                ? "bg-amber-400/15 border-amber-400/35 text-amber-200"
                : "bg-white/[0.03] border-white/[0.08] text-neutral-400 hover:text-white"
            }`}
          >
            {practiceAll ? "All Cards" : "Due Only"}
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm((s) => !s)}
            className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold text-xs flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Card</span>
          </button>
        </div>
      </div>

      {/* Add Card Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreate}
          className="p-5 rounded-2xl bg-[#0a0a0d] border border-white/[0.09] space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] text-neutral-400 block mb-1">Deck / Subject</label>
              <input
                type="text"
                value={deckInput}
                onChange={(e) => setDeckInput(e.target.value)}
                placeholder="e.g. Biology, DSA"
                className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-xs text-white focus:outline-none focus:border-white/30"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-[11px] text-neutral-400 block mb-1">
                Front (Question / Prompt)
              </label>
              <input
                type="text"
                value={front}
                onChange={(e) => setFront(e.target.value)}
                placeholder="What is the time complexity of Binary Search?"
                className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-xs text-white focus:outline-none focus:border-white/30"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] text-neutral-400 block mb-1">
              Back (Answer / Explanation)
            </label>
            <textarea
              value={back}
              onChange={(e) => setBack(e.target.value)}
              rows={2}
              placeholder="O(log n) — halves the sorted search space on each step."
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-xs text-white focus:outline-none focus:border-white/30 resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 rounded-xl text-xs text-neutral-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!front.trim() || !back.trim()}
              className="px-4 py-1.5 rounded-xl bg-white text-black font-semibold text-xs disabled:opacity-40"
            >
              Save Flashcard
            </button>
          </div>
        </form>
      )}

      {/* Active Recall Study Card */}
      <div className="rounded-3xl bg-[#0a0a0d] border border-white/[0.08] p-5 sm:p-8 flex flex-col items-center justify-center min-h-[300px] space-y-6">
        {activeCard ? (
          <>
            <div className="w-full flex items-center justify-between text-[11px] text-neutral-500">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-neutral-300">
                  {activeCard.deck}
                </span>
                {swapSides && (
                  <span className="px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-300 text-[10px]">
                    Swapped
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                {studyMode === "quiz" && quizStreak > 0 && (
                  <span className="text-amber-300 font-semibold">🔥 {quizStreak} streak</span>
                )}
                <span>{dueQueue.length} remaining in queue</span>
              </div>
            </div>

            {studyMode === "flip" ? (
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="w-full max-w-xl min-h-[170px] p-6 rounded-2xl bg-black/50 border border-white/[0.08] hover:border-white/20 transition-all flex flex-col items-center justify-center text-center gap-3 cursor-pointer"
              >
                <span className="text-[10px] uppercase tracking-widest text-neutral-500 font-semibold">
                  {flipped
                    ? swapSides
                      ? "Prompt"
                      : "Answer"
                    : `${swapSides ? "Answer Prompt" : "Question"} (Click or press Space)`}
                </span>
                <p className="text-base sm:text-lg font-semibold text-white leading-relaxed whitespace-pre-wrap">
                  {flipped ? answerText : promptText}
                </p>
                {!flipped && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-neutral-500 mt-1">
                    <RotateCw className="w-3 h-3" /> Reveal Answer
                  </span>
                )}
              </button>
            ) : (
              <div className="w-full max-w-xl space-y-4">
                <div className="p-6 rounded-2xl bg-black/50 border border-white/[0.08] text-center space-y-2">
                  <span className="text-[10px] uppercase tracking-widest text-neutral-500 font-semibold block">
                    Type Your Answer
                  </span>
                  <p className="text-base sm:text-lg font-semibold text-white leading-relaxed whitespace-pre-wrap">
                    {promptText}
                  </p>
                </div>

                {!quizChecked ? (
                  <form onSubmit={handleCheckQuiz} className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={typedAnswer}
                      onChange={(e) => setTypedAnswer(e.target.value)}
                      placeholder="Type your recall answer..."
                      autoFocus
                      className="flex-1 px-4 py-2.5 rounded-xl bg-black/60 border border-white/[0.1] text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-white/35"
                    />
                    <button
                      type="submit"
                      disabled={!typedAnswer.trim()}
                      className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs disabled:opacity-40 shrink-0"
                    >
                      Check Answer
                    </button>
                  </form>
                ) : (
                  <div
                    className={`p-4 rounded-2xl border space-y-1.5 ${
                      quizChecked.correct
                        ? "bg-emerald-500/10 border-emerald-500/30"
                        : "bg-rose-500/10 border-rose-500/30"
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold">
                      {quizChecked.correct ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                          <span className="text-emerald-300">Spot on!</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="w-4 h-4 text-rose-400" />
                          <span className="text-rose-300">Compare with expected answer:</span>
                        </>
                      )}
                    </div>
                    <p className="text-xs text-neutral-300">
                      <span className="text-neutral-500">You typed:</span> {typedAnswer}
                    </p>
                    <p className="text-xs sm:text-sm font-semibold text-white">
                      <span className="text-neutral-500 font-normal">Expected:</span> {quizChecked.expected}
                    </p>
                  </div>
                )}
              </div>
            )}

            {(flipped || quizChecked) && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full max-w-xl">
                {(
                  [
                    { id: "again", label: "Again", sub: "10m", cls: "hover:border-rose-500/40 text-rose-300" },
                    { id: "hard", label: "Hard", sub: "1d", cls: "hover:border-amber-400/40 text-amber-200" },
                    { id: "good", label: "Good", sub: "3d+", cls: "hover:border-emerald-400/40 text-emerald-300" },
                    { id: "easy", label: "Easy", sub: "4d+", cls: "hover:border-sky-400/40 text-sky-300" },
                  ] as const
                ).map((btn, i) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => onReviewCard(activeCard._id, btn.id)}
                    className={`py-2.5 px-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-center transition-colors ${btn.cls}`}
                  >
                    <span className="block text-xs font-semibold">
                      {btn.label} <span className="opacity-50 text-[10px]">({i + 1})</span>
                    </span>
                    <span className="block text-[10px] text-neutral-500">{btn.sub}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="text-center space-y-3 py-6">
            {deckCards.length === 0 ? (
              <>
                <BookOpen className="w-9 h-9 text-neutral-600 mx-auto" />
                <p className="text-sm font-medium text-neutral-300">No flashcards in this deck yet</p>
                <p className="text-xs text-neutral-500 max-w-md">
                  Click &ldquo;New Card&rdquo; above or click &ldquo;Make Flashcards&rdquo; inside any Study Note to auto-generate cards.
                </p>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-9 h-9 text-emerald-400 mx-auto" />
                <p className="text-sm font-semibold text-white">All caught up on due reviews!</p>
                <button
                  type="button"
                  onClick={() => setPracticeAll(true)}
                  className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-medium text-white inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  Practice All {deckCards.length} Cards Anyway
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Card Library List */}
      {deckCards.length > 0 && (
        <div className="rounded-2xl bg-[#0a0a0d] border border-white/[0.07] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 flex items-center gap-2">
              <Layers className="w-3.5 h-3.5" />
              Cards in {selectedDeck} ({deckCards.length})
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-80 overflow-y-auto pr-1">
            {deckCards.map((c) => (
              <div
                key={c._id}
                className="p-3 rounded-xl bg-black/40 border border-white/[0.06] flex flex-col justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-neutral-500 font-medium">{c.deck}</span>
                    <button
                      type="button"
                      onClick={() => onDeleteCard(c._id)}
                      className="text-neutral-600 hover:text-rose-400 transition-colors"
                      title="Delete card"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <p className="text-xs font-semibold text-white line-clamp-2">{c.front}</p>
                  <p className="text-[11px] text-neutral-400 line-clamp-2">{c.back}</p>
                </div>
                <span className="text-[10px] text-neutral-500">
                  Reviews: {c.reviews || 0} • Interval: {c.intervalDays || 0}d
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
