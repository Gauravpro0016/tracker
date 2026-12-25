"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Grid2X2,
  EyeOff,
  Brain,
  Calculator,
  Clock,
  Plus,
  Trash2,
  Play,
  CheckCircle2,
  Circle,
  RotateCcw,
  FilePlus2,
  Sparkles,
} from "lucide-react";
import { useTimerStore } from "@/store/timerStore";
import { getStorageItem, setStorageItem } from "@/lib/storage";
import { makeBlockId, StudyNoteData } from "@/lib/study-notes";
import { formatTime } from "@/lib/utils";
import { toast } from "sonner";

type ToolTab = "matrix" | "cloze" | "feynman" | "pacer" | "gpa" | "estimator";

interface MatrixTask {
  id: string;
  text: string;
  quadrant: "q1" | "q2" | "q3" | "q4";
  done: boolean;
}

interface CourseRow {
  id: string;
  name: string;
  credits: number;
  gradePoints: number;
}

const MATRIX_KEY = "focusdesk-eisenhower-matrix";
const COURSES_KEY = "focusdesk-gpa-courses";
const GUEST_NOTES_KEY = "focusdesk-guest-notes";

const GRADE_SCALE: Array<{ label: string; points: number }> = [
  { label: "A / A+ (4.0)", points: 4.0 },
  { label: "A- (3.7)", points: 3.7 },
  { label: "B+ (3.3)", points: 3.3 },
  { label: "B (3.0)", points: 3.0 },
  { label: "B- (2.7)", points: 2.7 },
  { label: "C+ (2.3)", points: 2.3 },
  { label: "C (2.0)", points: 2.0 },
  { label: "D (1.0)", points: 1.0 },
  { label: "F (0.0)", points: 0.0 },
];

export default function StudyLabToolsPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const { setTask, setMode, setTargetSeconds } = useTimerStore();

  const [tab, setTab] = useState<ToolTab>("matrix");

  // ------------------------------------------------------------------
  // 1. Eisenhower Priority Matrix
  // ------------------------------------------------------------------
  const [matrixTasks, setMatrixTasks] = useState<MatrixTask[]>([]);
  const [matrixInput, setMatrixInput] = useState("");
  const [matrixQuadrant, setMatrixQuadrant] = useState<MatrixTask["quadrant"]>("q1");

  useEffect(() => {
    const saved = getStorageItem<MatrixTask[]>(MATRIX_KEY, [
      { id: "m1", text: "Solve mock exam section A", quadrant: "q1", done: false },
      { id: "m2", text: "Outline next week's thesis notes", quadrant: "q2", done: false },
    ]);
    setMatrixTasks(saved);
  }, []);

  const saveMatrix = (next: MatrixTask[]) => {
    setMatrixTasks(next);
    setStorageItem(MATRIX_KEY, next);
  };

  const addMatrixTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!matrixInput.trim()) return;
    const next: MatrixTask = {
      id: `mx-${Date.now()}`,
      text: matrixInput.trim(),
      quadrant: matrixQuadrant,
      done: false,
    };
    saveMatrix([next, ...matrixTasks]);
    setMatrixInput("");
  };

  const launchTaskTimer = (title: string) => {
    setTask(title);
    setMode("pomodoro");
    setTargetSeconds(25 * 60);
    toast.success(`Loaded "${title}" into Focus Timer`);
    router.push("/timer");
  };

  // ------------------------------------------------------------------
  // 2. Cloze / Fill-in-the-Blank Trainer
  // ------------------------------------------------------------------
  const [clozeSource, setClozeSource] = useState(
    "Cellular respiration converts [glucose] and [oxygen] into [ATP], carbon dioxide, and water inside the [mitochondria]."
  );
  const [revealedIndices, setRevealedIndices] = useState<Record<number, boolean>>({});
  const [autoMaskPct, setAutoMaskPct] = useState(25);

  const clozeTokens = useMemo(() => {
    // Support explicit [bracket] blanks or auto-mask longer keywords
    if (clozeSource.includes("[")) {
      const parts = clozeSource.split(/(\[[^\]]+\])/g);
      return parts.map((part, idx) => {
        if (part.startsWith("[") && part.endsWith("]") && part.length > 2) {
          return { idx, text: part.slice(1, -1), isBlank: true };
        }
        return { idx, text: part, isBlank: false };
      });
    }

    const words = clozeSource.split(/(\s+)/);
    const step = Math.max(2, Math.round(100 / Math.max(10, autoMaskPct)));
    let candidateCount = 0;
    return words.map((w, idx) => {
      const clean = w.replace(/[^a-zA-Z0-9]/g, "");
      if (clean.length >= 5) {
        candidateCount++;
        if (candidateCount % step === 0) {
          return { idx, text: w, isBlank: true };
        }
      }
      return { idx, text: w, isBlank: false };
    });
  }, [clozeSource, autoMaskPct]);

  // ------------------------------------------------------------------
  // 3. Feynman Technique Worksheet
  // ------------------------------------------------------------------
  const [feynmanConcept, setFeynmanConcept] = useState("");
  const [feynmanSimple, setFeynmanSimple] = useState("");
  const [feynmanGaps, setFeynmanGaps] = useState("");
  const [feynmanAnalogy, setFeynmanAnalogy] = useState("");
  const [savingFeynman, setSavingFeynman] = useState(false);

  const saveFeynmanToNotes = async () => {
    if (!feynmanConcept.trim()) {
      toast.error("Enter a concept title first");
      return;
    }
    const payload = {
      title: `Feynman: ${feynmanConcept.trim()}`,
      icon: "🧠",
      subject: "Feynman Method",
      pinned: false,
      blocks: [
        { id: makeBlockId(), type: "h1" as const, content: feynmanConcept.trim() },
        { id: makeBlockId(), type: "h2" as const, content: "1. Simple Explanation (Plain English)" },
        { id: makeBlockId(), type: "p" as const, content: feynmanSimple.trim() || "—" },
        { id: makeBlockId(), type: "h2" as const, content: "2. Knowledge Gaps Identified" },
        { id: makeBlockId(), type: "callout" as const, content: feynmanGaps.trim() || "—" },
        { id: makeBlockId(), type: "h2" as const, content: "3. Real-World Analogy" },
        { id: makeBlockId(), type: "quote" as const, content: feynmanAnalogy.trim() || "—" },
      ],
    };

    setSavingFeynman(true);
    try {
      if (!session?.user) {
        const existing = getStorageItem<StudyNoteData[]>(GUEST_NOTES_KEY, []);
        const created: StudyNoteData = { _id: `note_${Date.now()}`, ...payload };
        setStorageItem(GUEST_NOTES_KEY, [created, ...existing]);
      } else {
        const res = await fetch("/api/notes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error("Failed");
      }
      toast.success("Feynman sheet saved to Study Notes!");
      router.push("/notes");
    } catch {
      toast.error("Could not save to Study Notes");
    } finally {
      setSavingFeynman(false);
    }
  };

  // ------------------------------------------------------------------
  // 4. Exam Question Pace / Split Timer
  // ------------------------------------------------------------------
  const [pacerRunning, setPacerRunning] = useState(false);
  const [pacerElapsedMs, setPacerElapsedMs] = useState(0);
  const [pacerLastAnchor, setPacerLastAnchor] = useState<number | null>(null);
  const [pacerSplits, setPacerSplits] = useState<Array<{ q: number; durationSec: number }>>([]);
  const [lastSplitAtSec, setLastSplitAtSec] = useState(0);

  useEffect(() => {
    if (!pacerRunning) return;
    const anchor = Date.now();
    setPacerLastAnchor(anchor);
    const id = setInterval(() => {
      setPacerElapsedMs((prev) => prev + 250);
    }, 250);
    return () => clearInterval(id);
  }, [pacerRunning]);

  const totalPacerSec = Math.floor(pacerElapsedMs / 1000);
  const currentQSec = Math.max(0, totalPacerSec - lastSplitAtSec);

  const recordQuestionSplit = () => {
    const qNum = pacerSplits.length + 1;
    const splitSec = Math.max(1, totalPacerSec - lastSplitAtSec);
    setPacerSplits((prev) => [{ q: qNum, durationSec: splitSec }, ...prev]);
    setLastSplitAtSec(totalPacerSec);
  };

  const resetPacer = () => {
    setPacerRunning(false);
    setPacerElapsedMs(0);
    setPacerLastAnchor(null);
    setPacerSplits([]);
    setLastSplitAtSec(0);
  };

  const avgSplitSec =
    pacerSplits.length > 0
      ? Math.round(
          pacerSplits.reduce((s, r) => s + r.durationSec, 0) / pacerSplits.length
        )
      : 0;

  // ------------------------------------------------------------------
  // 5. Weighted GPA & Final Score Needed Calculator
  // ------------------------------------------------------------------
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [newCourseName, setNewCourseName] = useState("");
  const [newCourseCredits, setNewCourseCredits] = useState(3);
  const [newCourseGrade, setNewCourseGrade] = useState(4.0);

  const [currentGradePct, setCurrentGradePct] = useState(86);
  const [finalWeightPct, setFinalWeightPct] = useState(30);
  const [targetGradePct, setTargetGradePct] = useState(90);

  useEffect(() => {
    setCourses(
      getStorageItem<CourseRow[]>(COURSES_KEY, [
        { id: "c1", name: "Calculus II", credits: 4, gradePoints: 3.7 },
        { id: "c2", name: "Data Structures", credits: 3, gradePoints: 4.0 },
      ])
    );
  }, []);

  const saveCourses = (next: CourseRow[]) => {
    setCourses(next);
    setStorageItem(COURSES_KEY, next);
  };

  const gpaStats = useMemo(() => {
    const totalCreds = courses.reduce((s, c) => s + (Number(c.credits) || 0), 0);
    const totalPoints = courses.reduce(
      (s, c) => s + (Number(c.credits) || 0) * (Number(c.gradePoints) || 0),
      0
    );
    return {
      credits: totalCreds,
      gpa: totalCreds > 0 ? (totalPoints / totalCreds).toFixed(2) : "0.00",
    };
  }, [courses]);

  const neededFinalScore = useMemo(() => {
    const w = Math.max(1, Math.min(99, finalWeightPct)) / 100;
    const needed = (targetGradePct - currentGradePct * (1 - w)) / w;
    return Number(needed.toFixed(1));
  }, [currentGradePct, finalWeightPct, targetGradePct]);

  // ------------------------------------------------------------------
  // 6. Study Block Estimator & Finish-Time Calculator
  // ------------------------------------------------------------------
  const [workUnits, setWorkUnits] = useState(40);
  const [minsPerUnit, setMinsPerUnit] = useState(3);
  const [blockStyle, setBlockStyle] = useState<"25/5" | "50/10">("50/10");

  const estimate = useMemo(() => {
    const focusMins = Math.max(5, workUnits * minsPerUnit);
    const focusBlockLen = blockStyle === "25/5" ? 25 : 50;
    const breakLen = blockStyle === "25/5" ? 5 : 10;
    const blocks = Math.max(1, Math.ceil(focusMins / focusBlockLen));
    const totalBreakMins = Math.max(0, blocks - 1) * breakLen;
    const totalWallMins = focusMins + totalBreakMins;
    const finishDt = new Date(Date.now() + totalWallMins * 60 * 1000);
    return {
      focusMins,
      blocks,
      totalBreakMins,
      totalWallMins,
      finishTime: finishDt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };
  }, [workUnits, minsPerUnit, blockStyle]);

  const TABS: Array<{ id: ToolTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "matrix", label: "Priority Matrix", icon: Grid2X2 },
    { id: "cloze", label: "Cloze Recall", icon: EyeOff },
    { id: "feynman", label: "Feynman Sheet", icon: Brain },
    { id: "pacer", label: "Exam Pacer", icon: Clock },
    { id: "gpa", label: "GPA & Final", icon: Calculator },
    { id: "estimator", label: "Block Estimator", icon: Sparkles },
  ];

  const quadrants: Array<{
    key: MatrixTask["quadrant"];
    title: string;
    subtitle: string;
    accent: string;
  }> = [
    { key: "q1", title: "Do First", subtitle: "Urgent & Important", accent: "text-rose-300 border-rose-500/25" },
    { key: "q2", title: "Schedule", subtitle: "Important, Not Urgent", accent: "text-emerald-300 border-emerald-500/25" },
    { key: "q3", title: "Delegate / Quick", subtitle: "Urgent, Low Impact", accent: "text-amber-300 border-amber-500/25" },
    { key: "q4", title: "Drop / Later", subtitle: "Low Priority", accent: "text-neutral-400 border-white/[0.08]" },
  ];

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-20 animate-fade-in text-white">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-cyan-400" />
            <span>Student Study Lab &amp; Tools</span>
          </h1>
          <p className="text-xs sm:text-sm text-neutral-400 mt-1">
            Eisenhower Matrix, Active Recall Cloze, Feynman Worksheet, Exam Pacer, GPA Calculator, and Finish-Time Estimator.
          </p>
        </div>
      </div>

      {/* Tool Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#0a0a0d] border border-white/[0.08] overflow-x-auto scrollbar-none">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 shrink-0 transition-colors ${
                active
                  ? "bg-white text-black font-semibold shadow-sm"
                  : "text-neutral-400 hover:text-white hover:bg-white/[0.04]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Eisenhower Matrix */}
      {tab === "matrix" && (
        <div className="space-y-5">
          <form
            onSubmit={addMatrixTask}
            className="p-4 rounded-2xl bg-[#0a0a0d] border border-white/[0.08] flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={matrixInput}
              onChange={(e) => setMatrixInput(e.target.value)}
              placeholder="Add study task and sort by urgency & importance..."
              className="flex-1 px-3.5 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-xs sm:text-sm text-white focus:outline-none focus:border-white/30"
            />
            <select
              value={matrixQuadrant}
              onChange={(e) => setMatrixQuadrant(e.target.value as MatrixTask["quadrant"])}
              className="px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-xs text-white focus:outline-none"
            >
              <option value="q1">Do First (Urgent + Important)</option>
              <option value="q2">Schedule (Important)</option>
              <option value="q3">Delegate / Quick</option>
              <option value="q4">Drop / Later</option>
            </select>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs flex items-center justify-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Task</span>
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {quadrants.map((q) => {
              const items = matrixTasks.filter((t) => t.quadrant === q.key);
              return (
                <div
                  key={q.key}
                  className={`p-4 sm:p-5 rounded-2xl bg-[#0a0a0d] border ${q.accent} space-y-3 min-h-[210px]`}
                >
                  <div className="flex items-center justify-between border-b border-white/[0.06] pb-2">
                    <div>
                      <h3 className={`text-sm font-bold ${q.accent.split(" ")[0]}`}>{q.title}</h3>
                      <p className="text-[11px] text-neutral-500">{q.subtitle}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-white/[0.05] text-[11px] font-mono text-neutral-300">
                      {items.length}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {items.length === 0 ? (
                      <p className="text-xs text-neutral-600 text-center py-6">No tasks here</p>
                    ) : (
                      items.map((item) => (
                        <div
                          key={item.id}
                          className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07] flex items-center justify-between gap-2 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              saveMatrix(
                                matrixTasks.map((m) =>
                                  m.id === item.id ? { ...m, done: !m.done } : m
                                )
                              )
                            }
                            className="flex items-center gap-2 text-left min-w-0 flex-1"
                          >
                            {item.done ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                              <Circle className="w-4 h-4 text-neutral-500 shrink-0" />
                            )}
                            <span
                              className={`truncate ${
                                item.done ? "line-through text-neutral-500" : "text-neutral-200"
                              }`}
                            >
                              {item.text}
                            </span>
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            {!item.done && (
                              <button
                                type="button"
                                onClick={() => launchTaskTimer(item.text)}
                                className="p-1.5 rounded-lg bg-white text-black hover:bg-neutral-200"
                                title="Launch Focus Timer with this task"
                              >
                                <Play className="w-3 h-3 fill-current" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                saveMatrix(matrixTasks.filter((m) => m.id !== item.id))
                              }
                              className="p-1.5 text-neutral-500 hover:text-rose-400"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: Cloze / Fill-in-the-Blank Trainer */}
      {tab === "cloze" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="p-5 rounded-3xl bg-[#0a0a0d] border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Source Study Paragraph</h3>
              <span className="text-[11px] text-neutral-500">
                Use [brackets] or auto-mask
              </span>
            </div>
            <textarea
              value={clozeSource}
              onChange={(e) => {
                setClozeSource(e.target.value);
                setRevealedIndices({});
              }}
              rows={8}
              placeholder="Paste notes here! Wrap key terms in [brackets] or let Study Lab auto-blank keywords."
              className="w-full p-3.5 rounded-2xl bg-black/55 border border-white/[0.08] text-xs sm:text-sm text-neutral-200 focus:outline-none focus:border-white/30 resize-y leading-relaxed"
            />
            {!clozeSource.includes("[") && (
              <div className="flex items-center justify-between text-xs text-neutral-400">
                <span>Auto-blank density:</span>
                <div className="flex items-center gap-1.5">
                  {[20, 33, 50].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        setAutoMaskPct(pct);
                        setRevealedIndices({});
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] ${
                        autoMaskPct === pct
                          ? "bg-white text-black font-semibold"
                          : "bg-white/[0.05] text-neutral-400"
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="p-5 rounded-3xl bg-[#0a0a0d] border border-white/[0.08] space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Interactive Cloze Test</h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const all: Record<number, boolean> = {};
                      clozeTokens.forEach((t) => {
                        if (t.isBlank) all[t.idx] = true;
                      });
                      setRevealedIndices(all);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-[11px] text-neutral-300"
                  >
                    Reveal All
                  </button>
                  <button
                    type="button"
                    onClick={() => setRevealedIndices({})}
                    className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-[11px] text-neutral-300"
                  >
                    Hide All
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-black/50 border border-white/[0.06] text-sm sm:text-base leading-loose text-neutral-200">
                {clozeTokens.map((tok) =>
                  tok.isBlank ? (
                    <button
                      key={tok.idx}
                      type="button"
                      onClick={() =>
                        setRevealedIndices((prev) => ({
                          ...prev,
                          [tok.idx]: !prev[tok.idx],
                        }))
                      }
                      className={`mx-1 px-2.5 py-0.5 rounded-lg font-semibold transition-all border ${
                        revealedIndices[tok.idx]
                          ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                          : "bg-white/[0.08] border-white/20 text-transparent select-none hover:bg-white/[0.15]"
                      }`}
                      title="Click to reveal / hide"
                    >
                      {tok.text}
                    </button>
                  ) : (
                    <span key={tok.idx}>{tok.text}</span>
                  )
                )}
              </div>
            </div>

            <p className="text-[11px] text-neutral-500">
              Tip: Click any hidden blank pill to test your active recall and verify your answer.
            </p>
          </div>
        </div>
      )}

      {/* TAB 3: Feynman Technique Worksheet */}
      {tab === "feynman" && (
        <div className="p-5 sm:p-6 rounded-3xl bg-[#0a0a0d] border border-white/[0.08] space-y-4 max-w-3xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
            <div>
              <h3 className="text-sm font-bold text-white">Feynman Active Learning Sheet</h3>
              <p className="text-xs text-neutral-400">
                If you can&apos;t explain it simply, you don&apos;t understand it well enough yet.
              </p>
            </div>
            <button
              type="button"
              onClick={saveFeynmanToNotes}
              disabled={savingFeynman}
              className="px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs flex items-center gap-1.5 shrink-0 disabled:opacity-40"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Save to Study Notes</span>
            </button>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="text-xs text-neutral-400 block mb-1">Topic / Concept</label>
              <input
                type="text"
                value={feynmanConcept}
                onChange={(e) => setFeynmanConcept(e.target.value)}
                placeholder="e.g. Bayes' Theorem or Photosynthesis Light Reactions"
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/[0.08] text-xs sm:text-sm text-white focus:outline-none focus:border-white/30"
              />
            </div>

            <div>
              <label className="text-xs text-neutral-400 block mb-1">
                1. Explain it simply (no jargon)
              </label>
              <textarea
                rows={4}
                value={feynmanSimple}
                onChange={(e) => setFeynmanSimple(e.target.value)}
                placeholder="Write out how the concept works as if teaching a 10-year-old..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/[0.08] text-xs sm:text-sm text-white focus:outline-none focus:border-white/30 resize-y"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="text-xs text-neutral-400 block mb-1">
                  2. Where did I get stuck? (Knowledge Gaps)
                </label>
                <textarea
                  rows={3}
                  value={feynmanGaps}
                  onChange={(e) => setFeynmanGaps(e.target.value)}
                  placeholder="Missing formulas, edge cases, or unclear steps..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/[0.08] text-xs sm:text-sm text-white focus:outline-none focus:border-white/30 resize-none"
                />
              </div>
              <div>
                <label className="text-xs text-neutral-400 block mb-1">
                  3. Memorable Analogy
                </label>
                <textarea
                  rows={3}
                  value={feynmanAnalogy}
                  onChange={(e) => setFeynmanAnalogy(e.target.value)}
                  placeholder="It works just like..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/[0.08] text-xs sm:text-sm text-white focus:outline-none focus:border-white/30 resize-none"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Exam Question Pace / Split Timer */}
      {tab === "pacer" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 p-6 rounded-3xl bg-[#0a0a0d] border border-white/[0.08] flex flex-col items-center justify-center text-center space-y-5">
            <div className="space-y-1">
              <span className="text-[11px] uppercase tracking-widest text-neutral-500 font-semibold">
                Timed Mock Exam Pacer
              </span>
              <div className="font-mono text-5xl font-bold text-white tabular-nums">
                {formatTime(totalPacerSec, true)}
              </div>
              <p className="text-xs text-neutral-400 font-mono">
                Current Q#{pacerSplits.length + 1}: {formatTime(currentQSec, true)}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setPacerRunning((r) => !r)}
                className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs transition-colors"
              >
                {pacerRunning ? "Pause" : totalPacerSec > 0 ? "Resume" : "Start Exam"}
              </button>
              <button
                type="button"
                onClick={recordQuestionSplit}
                disabled={!pacerRunning && totalPacerSec === 0}
                className="px-4 py-2.5 rounded-xl bg-cyan-400/15 hover:bg-cyan-400/25 border border-cyan-400/35 text-cyan-200 font-semibold text-xs disabled:opacity-40"
              >
                Next Question (Split)
              </button>
              <button
                type="button"
                onClick={resetPacer}
                className="p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-neutral-300"
                title="Reset pacer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 p-5 rounded-3xl bg-[#0a0a0d] border border-white/[0.08] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
              <h3 className="text-sm font-bold text-white">Question Pace Splits</h3>
              <div className="flex items-center gap-3 text-xs font-mono text-neutral-400">
                <span>Questions: <strong className="text-white">{pacerSplits.length}</strong></span>
                <span>Avg / Q: <strong className="text-emerald-300">{formatTime(avgSplitSec, true)}</strong></span>
              </div>
            </div>

            {pacerSplits.length === 0 ? (
              <p className="text-xs text-neutral-500 text-center py-12">
                Start the exam timer and click &ldquo;Next Question (Split)&rdquo; after each problem to track your speed.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
                {pacerSplits.map((sp) => (
                  <div
                    key={sp.q}
                    className="p-2.5 rounded-xl bg-black/45 border border-white/[0.06] flex items-center justify-between text-xs font-mono"
                  >
                    <span className="text-neutral-400">Q#{sp.q}</span>
                    <span className="text-white font-semibold">{formatTime(sp.durationSec, true)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: Weighted GPA & Final Score Needed */}
      {tab === "gpa" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 p-5 rounded-3xl bg-[#0a0a0d] border border-white/[0.08] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Semester GPA Calculator</h3>
                <p className="text-xs text-neutral-400">4.0 credit-weighted scale</p>
              </div>
              <div className="text-right">
                <span className="text-2xl font-extrabold font-mono text-emerald-400">
                  {gpaStats.gpa}
                </span>
                <span className="block text-[10px] text-neutral-500">
                  {gpaStats.credits} total credits
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newCourseName}
                onChange={(e) => setNewCourseName(e.target.value)}
                placeholder="Course name..."
                className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-xs text-white"
              />
              <input
                type="number"
                min="1"
                max="10"
                value={newCourseCredits}
                onChange={(e) => setNewCourseCredits(Math.max(1, Number(e.target.value) || 1))}
                className="w-20 px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-xs text-white font-mono"
                title="Credits"
              />
              <select
                value={newCourseGrade}
                onChange={(e) => setNewCourseGrade(Number(e.target.value))}
                className="px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-xs text-white"
              >
                {GRADE_SCALE.map((g) => (
                  <option key={g.label} value={g.points}>
                    {g.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!newCourseName.trim()) return;
                  saveCourses([
                    ...courses,
                    {
                      id: `c-${Date.now()}`,
                      name: newCourseName.trim(),
                      credits: newCourseCredits,
                      gradePoints: newCourseGrade,
                    },
                  ]);
                  setNewCourseName("");
                }}
                className="px-3.5 py-2 rounded-xl bg-white text-black font-bold text-xs shrink-0"
              >
                Add
              </button>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {courses.map((c) => (
                <div
                  key={c.id}
                  className="p-2.5 px-3 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-between text-xs"
                >
                  <span className="font-medium text-white truncate">{c.name}</span>
                  <div className="flex items-center gap-3 shrink-0 font-mono text-neutral-400">
                    <span>{c.credits} cr</span>
                    <span className="text-white">{c.gradePoints.toFixed(1)}</span>
                    <button
                      type="button"
                      onClick={() => saveCourses(courses.filter((x) => x.id !== c.id))}
                      className="text-neutral-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Final Exam Grade Needed */}
          <div className="lg:col-span-5 p-5 rounded-3xl bg-[#0a0a0d] border border-white/[0.08] space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-white">Final Exam Score Needed</h3>
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="text-neutral-400 block mb-1">Current Grade (%)</label>
                  <input
                    type="number"
                    value={currentGradePct}
                    onChange={(e) => setCurrentGradePct(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-neutral-400 block mb-1">Final Exam Weight (%)</label>
                  <input
                    type="number"
                    min="1"
                    max="99"
                    value={finalWeightPct}
                    onChange={(e) => setFinalWeightPct(Number(e.target.value) || 1)}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-neutral-400 block mb-1">Target Overall Grade (%)</label>
                  <input
                    type="number"
                    value={targetGradePct}
                    onChange={(e) => setTargetGradePct(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-white font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-black/55 border border-white/[0.08] text-center space-y-1">
              <span className="text-[11px] uppercase tracking-wider text-neutral-500 font-semibold">
                Required Score on Final
              </span>
              <div
                className={`text-3xl font-extrabold font-mono ${
                  neededFinalScore > 100
                    ? "text-rose-400"
                    : neededFinalScore <= 75
                    ? "text-emerald-400"
                    : "text-amber-300"
                }`}
              >
                {neededFinalScore}%
              </div>
              <p className="text-[11px] text-neutral-400">
                {neededFinalScore > 100
                  ? "Above 100% — check if extra credit is available."
                  : neededFinalScore <= 0
                  ? "Target already secured!"
                  : "Achievable with steady focused blocks."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: Study Block Estimator & Finish Time */}
      {tab === "estimator" && (
        <div className="p-5 sm:p-6 rounded-3xl bg-[#0a0a0d] border border-white/[0.08] max-w-2xl space-y-5">
          <div>
            <h3 className="text-sm font-bold text-white">Study Block &amp; Finish-Time Estimator</h3>
            <p className="text-xs text-neutral-400">
              Know exactly how many Pomodoro/Deep Work blocks a textbook chapter or problem set takes.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="text-neutral-400 block mb-1">Pages / Problems</label>
              <input
                type="number"
                min="1"
                value={workUnits}
                onChange={(e) => setWorkUnits(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-white font-mono"
              />
            </div>
            <div>
              <label className="text-neutral-400 block mb-1">Minutes per Unit</label>
              <input
                type="number"
                min="1"
                value={minsPerUnit}
                onChange={(e) => setMinsPerUnit(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-white font-mono"
              />
            </div>
            <div>
              <label className="text-neutral-400 block mb-1">Block Style</label>
              <select
                value={blockStyle}
                onChange={(e) => setBlockStyle(e.target.value as "25/5" | "50/10")}
                className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-white"
              >
                <option value="25/5">25m / 5m Pomodoro</option>
                <option value="50/10">50m / 10m Deep Work</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="p-3.5 rounded-2xl bg-black/45 border border-white/[0.07] text-center">
              <span className="text-[10px] text-neutral-500 uppercase block">Blocks Needed</span>
              <span className="text-xl font-bold font-mono text-white">{estimate.blocks}</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-black/45 border border-white/[0.07] text-center">
              <span className="text-[10px] text-neutral-500 uppercase block">Focus Time</span>
              <span className="text-xl font-bold font-mono text-cyan-300">{estimate.focusMins}m</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-black/45 border border-white/[0.07] text-center">
              <span className="text-[10px] text-neutral-500 uppercase block">Breaks</span>
              <span className="text-xl font-bold font-mono text-neutral-300">{estimate.totalBreakMins}m</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-black/45 border border-white/[0.07] text-center">
              <span className="text-[10px] text-neutral-500 uppercase block">Done Around</span>
              <span className="text-xl font-bold font-mono text-emerald-400">{estimate.finishTime}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setMode(blockStyle === "25/5" ? "pomodoro" : "countdown");
              setTargetSeconds((blockStyle === "25/5" ? 25 : 50) * 60);
              setTask(`${workUnits} units (${blockStyle} block)`);
              router.push("/timer");
            }}
            className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs inline-flex items-center gap-2"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Start First {blockStyle.split("/")[0]}m Block</span>
          </button>
        </div>
      )}
    </div>
  );
}

