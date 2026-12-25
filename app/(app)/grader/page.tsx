"use client";

import React, { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FileCheck2,
  Upload,
  FileText,
  Image as ImageIcon,
  X,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  MinusCircle,
  Printer,
  Download,
  TrendingUp,
  TrendingDown,
  Layers,
  CalendarPlus,
  Loader2,
  Coins,
  History,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { GradedAnswerEvaluation } from "@/lib/ai-service";
import { AI_COSTS } from "@/lib/credit-constants";
import { syncGuestCredits, checkGuestCredits, consumeGuestCredits } from "@/lib/guest-credits";
import { getStorageItem, setStorageItem } from "@/lib/storage";

interface UploadedFileItem {
  id: string;
  name: string;
  mimeType: string;
  base64: string;
  previewUrl?: string;
}

interface SavedGraderEntry {
  _id: string;
  title: string;
  createdAt: string;
  evaluation: GradedAnswerEvaluation;
}

const GUEST_GRADER_KEY = "focusdesk-guest-grader-history";
const GUEST_CARDS_KEY = "focusdesk-guest-flashcards";
const GUEST_PLANNER_KEY = "focusdesk-guest-planner";

function readFileAsBase64(file: File): Promise<UploadedFileItem> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        mimeType: file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg"),
        base64,
        previewUrl: file.type.startsWith("image/") ? result : undefined,
      });
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export default function AnswerSheetGraderPage() {
  const { data: session, status: authStatus } = useSession();
  const queryClient = useQueryClient();

  const [subject, setSubject] = useState("");
  const [examTitle, setExamTitle] = useState("");
  const [strictness, setStrictness] = useState<"lenient" | "standard" | "strict">("standard");
  const [totalMarksOverride, setTotalMarksOverride] = useState("");
  const [rubricNotes, setRubricNotes] = useState("");

  const [questionMode, setQuestionMode] = useState<"file" | "text">("file");
  const [questionPaperFiles, setQuestionPaperFiles] = useState<UploadedFileItem[]>([]);
  const [questionPaperText, setQuestionPaperText] = useState("");
  const [answerSheetFiles, setAnswerSheetFiles] = useState<UploadedFileItem[]>([]);

  const [evaluating, setEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState<GradedAnswerEvaluation | null>(null);
  const [historyList, setHistoryList] = useState<SavedGraderEntry[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const qpInputRef = useRef<HTMLInputElement>(null);
  const ansInputRef = useRef<HTMLInputElement>(null);

  const { data: creditsData, refetch: refetchCredits } = useQuery({
    queryKey: ["credits", session?.user?.email || (authStatus === "loading" ? "loading" : "guest")],
    enabled: authStatus !== "loading",
    queryFn: async () => {
      if (!session?.user) return syncGuestCredits();
      const res = await fetch("/api/credits");
      if (!res.ok) return null;
      return res.json();
    },
    staleTime: 15 * 1000,
  });

  const aiCredits = creditsData?.aiCredits ?? 0;

  // Load saved grader evaluations
  useEffect(() => {
    if (authStatus === "loading") return;
    if (!session?.user) {
      setHistoryList(getStorageItem<SavedGraderEntry[]>(GUEST_GRADER_KEY, []));
      return;
    }

    fetch("/api/ai/history?type=grader")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.items) {
          const mapped: SavedGraderEntry[] = d.items.map((it: any) => ({
            _id: it._id,
            title: it.title,
            createdAt: it.createdAt || it.updatedAt,
            evaluation: it.data,
          }));
          setHistoryList(mapped);
        }
      })
      .catch(() => {});
  }, [session?.user, authStatus]);

  const handleFilesSelected = async (
    files: FileList | null,
    target: "question" | "answer",
    maxFiles: number
  ) => {
    if (!files || files.length === 0) return;
    const validFiles = Array.from(files).filter((f) => {
      const ok = f.type === "application/pdf" || f.type.startsWith("image/");
      if (!ok) toast.error(`${f.name}: Only PDF or image files are supported`);
      if (f.size > 15 * 1024 * 1024) {
        toast.error(`${f.name}: File must be under 15MB`);
        return false;
      }
      return ok;
    });

    if (validFiles.length === 0) return;
    try {
      const loaded = await Promise.all(validFiles.map(readFileAsBase64));
      if (target === "question") {
        setQuestionPaperFiles((prev) => [...prev, ...loaded].slice(0, maxFiles));
      } else {
        setAnswerSheetFiles((prev) => [...prev, ...loaded].slice(0, maxFiles));
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to read file");
    }
  };

  const handleGrade = async () => {
    if (answerSheetFiles.length === 0) {
      toast.error("Upload the student's handwritten answer sheet (PDF or photo)");
      return;
    }
    if (questionPaperFiles.length === 0 && !questionPaperText.trim()) {
      toast.error("Upload the question paper (PDF/photo) or paste the questions");
      return;
    }

    if (!session?.user) {
      const check = checkGuestCredits(AI_COSTS.ANSWER_GRADER);
      if (!check.hasEnough) {
        toast.error(
          `Need ${AI_COSTS.ANSWER_GRADER} AI Credits (balance: ${check.currentCredits}). Study or sign in to earn more!`
        );
        return;
      }
    }

    setEvaluating(true);
    try {
      const res = await fetch("/api/ai/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: subject.trim() || "General Subject",
          examTitle: examTitle.trim() || undefined,
          strictness,
          rubricNotes: rubricNotes.trim() || undefined,
          totalMarksOverride: totalMarksOverride ? Number(totalMarksOverride) : undefined,
          questionPaperText: questionPaperText.trim() || undefined,
          questionPaperFiles: questionPaperFiles.map((f) => ({
            base64: f.base64,
            mimeType: f.mimeType,
            name: f.name,
          })),
          answerSheetFiles: answerSheetFiles.map((f) => ({
            base64: f.base64,
            mimeType: f.mimeType,
            name: f.name,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to grade answer sheet");
        return;
      }

      if (!session?.user && !data.isDemo) {
        consumeGuestCredits(AI_COSTS.ANSWER_GRADER, "Answer Sheet Evaluation");
      }
      queryClient.invalidateQueries({ queryKey: ["credits"] });
      refetchCredits();

      const graded: GradedAnswerEvaluation = data.evaluation;
      setEvaluation(graded);

      // Persist in history
      const entry: SavedGraderEntry = {
        _id: `grade_${Date.now()}`,
        title: `${graded.examTitle} (${graded.totalAwarded}/${graded.totalMax})`,
        createdAt: new Date().toISOString(),
        evaluation: graded,
      };

      if (!session?.user) {
        const next = [entry, ...historyList].slice(0, 20);
        setHistoryList(next);
        setStorageItem(GUEST_GRADER_KEY, next);
      } else {
        const hRes = await fetch("/api/ai/history", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "grader",
            title: entry.title,
            summary: `${graded.percentage}% (${graded.letterGrade}) • ${graded.weakTopics.length} weak topic(s)`,
            data: graded,
          }),
        });
        if (hRes.ok) {
          const hData = await hRes.json();
          if (hData?.item) {
            setHistoryList((prev) => [
              {
                _id: hData.item._id,
                title: hData.item.title,
                createdAt: hData.item.createdAt,
                evaluation: graded,
              },
              ...prev,
            ]);
          }
        }
      }

      toast.success(
        `Graded! Score: ${graded.totalAwarded}/${graded.totalMax} (${graded.percentage}%)`
      );
    } catch (err: any) {
      toast.error(err?.message || "Evaluation failed");
    } finally {
      setEvaluating(false);
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleDownloadMarkdown = () => {
    if (!evaluation) return;
    const lines: string[] = [
      `# ${evaluation.examTitle}`,
      `**Subject:** ${evaluation.subject} | **Score:** ${evaluation.totalAwarded}/${evaluation.totalMax} (${evaluation.percentage}% — Grade ${evaluation.letterGrade})`,
      "",
      `## Examiner Summary`,
      evaluation.overallFeedback,
      "",
      `## Strong Topics`,
      ...evaluation.strongTopics.map((s) => `- **${s.topic}** (${s.masteryPct}%): ${s.reason}`),
      "",
      `## Weak Topics Needing Improvement`,
      ...evaluation.weakTopics.map(
        (w) => `- **${w.topic}** (${w.masteryPct}%): ${w.gapSummary} — *Plan:* ${w.actionPlan}`
      ),
      "",
      `## Question-by-Question Marking`,
      ...evaluation.questions.flatMap((q) => [
        `### ${q.questionNumber} (${q.awardedMarks}/${q.maxMarks}) — ${q.topic}`,
        `**Question:** ${q.questionText}`,
        `**Student Answer (Transcribed):** ${q.transcribedAnswer}`,
        q.mistakesFound.length ? `**Mistakes:** ${q.mistakesFound.join("; ")}` : "",
        `**Tip:** ${q.improvementTip}`,
        "",
      ]),
      `## Improvement Action Plan`,
      ...evaluation.improvementPlan.map((step, i) => `${i + 1}. ${step}`),
    ];

    const blob = new Blob([lines.filter((l) => l !== undefined).join("\n")], {
      type: "text/markdown",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${evaluation.examTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-report.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Downloaded evaluation report (.md)");
  };

  const handleAddWeakTopicsToPlanner = async () => {
    if (!evaluation || evaluation.weakTopics.length === 0) {
      toast.info("No weak topics to schedule!");
      return;
    }

    const todayStr = new Date().toISOString().split("T")[0];
    if (!session?.user) {
      const existing = getStorageItem<{ items: any[]; exams: any[] }>(GUEST_PLANNER_KEY, {
        items: [],
        exams: [],
      });
      const added = evaluation.weakTopics.map((w, idx) => ({
        _id: `guest-plan-grade-${Date.now()}-${idx}`,
        title: `Revise Weak Topic: ${w.topic}`,
        date: todayStr,
        startTime: `${String(Math.min(20, 14 + idx)).padStart(2, "0")}:00`,
        endTime: `${String(Math.min(21, 14 + idx)).padStart(2, "0")}:45`,
        priority: "high",
        status: "pending",
        recurring: "none",
        notes: `${w.gapSummary} — ${w.actionPlan}`.slice(0, 900),
      }));
      setStorageItem(GUEST_PLANNER_KEY, {
        ...existing,
        items: [...added, ...(existing.items || [])],
      });
      toast.success(`Added ${added.length} revision blocks to Study Planner!`);
      return;
    }

    await Promise.all(
      evaluation.weakTopics.map((w, idx) =>
        fetch("/api/planner", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: `Revise Weak Topic: ${w.topic}`,
            date: todayStr,
            startTime: `${String(Math.min(20, 14 + idx)).padStart(2, "0")}:00`,
            endTime: `${String(Math.min(21, 14 + idx)).padStart(2, "0")}:45`,
            priority: "high",
            recurring: "none",
            notes: `${w.gapSummary} — ${w.actionPlan}`.slice(0, 900),
          }),
        })
      )
    );
    queryClient.invalidateQueries({ queryKey: ["planner"] });
    toast.success(`Added ${evaluation.weakTopics.length} revision blocks to Study Planner!`);
  };

  const handleAddWeakTopicsToFlashcards = async () => {
    if (!evaluation || evaluation.weakTopics.length === 0) {
      toast.info("No weak topics found to turn into flashcards!");
      return;
    }

    const cardsPayload = evaluation.weakTopics.map((w) => ({
      deck: evaluation.subject || "Weak Topics",
      front: `How do you fix & master "${w.topic}"?`,
      back: `Gap: ${w.gapSummary}\nAction: ${w.actionPlan}`,
    }));

    if (!session?.user) {
      const existing = getStorageItem<any[]>(GUEST_CARDS_KEY, []);
      const created = cardsPayload.map((c, idx) => ({
        _id: `card_grade_${Date.now()}_${idx}`,
        ...c,
        intervalDays: 0,
        easeFactor: 2.5,
        reviews: 0,
        nextReviewAt: new Date().toISOString(),
      }));
      setStorageItem(GUEST_CARDS_KEY, [...created, ...existing]);
      toast.success(`Created ${created.length} flashcards in "${evaluation.subject}" deck!`);
      return;
    }

    await Promise.all(
      cardsPayload.map((c) =>
        fetch("/api/flashcards", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(c),
        })
      )
    );
    toast.success(`Created ${cardsPayload.length} flashcards in Study Notes -> Flashcards!`);
  };

  const handleDeleteHistory = async (id: string) => {
    const remaining = historyList.filter((h) => h._id !== id);
    setHistoryList(remaining);
    if (!session?.user) {
      setStorageItem(GUEST_GRADER_KEY, remaining);
      return;
    }
    await fetch(`/api/ai/history?id=${id}`, { method: "DELETE" });
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-20 animate-fade-in text-white print:text-black print:bg-white print:p-0 print:max-w-none">
      {/* Header (hidden on PDF print) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/[0.08] pb-5 print:hidden">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight flex items-center gap-2.5">
            <FileCheck2 className="w-6 h-6 text-emerald-400" />
            <span>Handwritten Answer Sheet Checker</span>
          </h1>
          <p className="text-xs sm:text-sm text-neutral-400 mt-1">
            Upload a Question Paper &amp; handwritten Answer Sheet (PDF or photos) for marks, strong/weak topic diagnostics &amp; PDF report.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs font-medium">
            <Coins className="w-3.5 h-3.5 text-amber-400" />
            <span className="font-mono font-bold">{aiCredits}</span>
            <span className="text-neutral-400">credits</span>
          </div>

          <button
            type="button"
            onClick={() => setShowHistory((s) => !s)}
            className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors ${
              showHistory
                ? "bg-white text-black border-white font-semibold"
                : "bg-[#0a0a0d] border-white/[0.08] text-neutral-300 hover:text-white"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Checked Papers ({historyList.length})</span>
          </button>
        </div>
      </div>

      {/* Saved Checked Papers History */}
      {showHistory && (
        <div className="p-4 sm:p-5 rounded-3xl bg-[#0a0a0d] border border-white/[0.08] space-y-3 print:hidden">
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
            Previously Checked Answer Sheets
          </h3>
          {historyList.length === 0 ? (
            <p className="text-xs text-neutral-500 py-4 text-center">No graded papers yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {historyList.map((item) => (
                <div
                  key={item._id}
                  className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setEvaluation(item.evaluation);
                      setShowHistory(false);
                    }}
                    className="text-left min-w-0 flex-1"
                  >
                    <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                    <p className="text-[11px] text-neutral-400 mt-0.5">
                      {item.evaluation.subject} • {new Date(item.createdAt).toLocaleDateString()}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteHistory(item._id)}
                    className="p-1.5 text-neutral-500 hover:text-rose-400 shrink-0"
                    title="Delete saved evaluation"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Upload & Config Form (hidden on PDF print when viewing results) */}
      <div className={`space-y-5 ${evaluation ? "print:hidden" : ""}`}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Question Paper Input Card */}
          <div className="p-5 rounded-3xl bg-[#0a0a0d] border border-white/[0.08] space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-white">1. Question Paper</h2>
                <p className="text-[11px] text-neutral-400">Upload PDF/images or paste questions</p>
              </div>
              <div className="flex items-center p-0.5 rounded-lg bg-black/60 border border-white/[0.08] text-[11px]">
                <button
                  type="button"
                  onClick={() => setQuestionMode("file")}
                  className={`px-2.5 py-1 rounded-md ${
                    questionMode === "file" ? "bg-white text-black font-semibold" : "text-neutral-400"
                  }`}
                >
                  PDF / Photo
                </button>
                <button
                  type="button"
                  onClick={() => setQuestionMode("text")}
                  className={`px-2.5 py-1 rounded-md ${
                    questionMode === "text" ? "bg-white text-black font-semibold" : "text-neutral-400"
                  }`}
                >
                  Paste Text
                </button>
              </div>
            </div>

            {questionMode === "file" ? (
              <>
                <input
                  ref={qpInputRef}
                  type="file"
                  accept="application/pdf,image/*"
                  multiple
                  onChange={(e) => handleFilesSelected(e.target.files, "question", 6)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => qpInputRef.current?.click()}
                  className="w-full py-7 px-4 rounded-2xl border border-dashed border-white/[0.15] hover:border-white/35 bg-black/40 hover:bg-black/60 transition-colors flex flex-col items-center justify-center gap-2 text-center"
                >
                  <Upload className="w-6 h-6 text-neutral-400" />
                  <span className="text-xs font-semibold text-white">
                    Upload Question Paper PDF or Photos
                  </span>
                  <span className="text-[11px] text-neutral-500">
                    Supports .pdf, .png, .jpg (up to 6 pages)
                  </span>
                </button>

                {questionPaperFiles.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {questionPaperFiles.map((f) => (
                      <div
                        key={f.id}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-xs max-w-full"
                      >
                        {f.mimeType === "application/pdf" ? (
                          <FileText className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        ) : (
                          <ImageIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        )}
                        <span className="truncate max-w-[160px] text-neutral-200">{f.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setQuestionPaperFiles((prev) => prev.filter((x) => x.id !== f.id))
                          }
                          className="text-neutral-500 hover:text-white shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <textarea
                value={questionPaperText}
                onChange={(e) => setQuestionPaperText(e.target.value)}
                rows={6}
                placeholder="Paste the exam questions & marks distribution here (e.g. Q1 [5m]: Derive quadratic formula...)..."
                className="w-full p-3.5 rounded-2xl bg-black/55 border border-white/[0.08] text-xs sm:text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-white/30 resize-y"
              />
            )}
          </div>

          {/* Handwritten Answer Sheet Input Card */}
          <div className="p-5 rounded-3xl bg-[#0a0a0d] border border-white/[0.08] space-y-3.5">
            <div>
              <h2 className="text-sm font-bold text-white">2. Handwritten Answer Sheet</h2>
              <p className="text-[11px] text-neutral-400">
                Upload PDF scan or clear photos of student&apos;s handwritten pages
              </p>
            </div>

            <input
              ref={ansInputRef}
              type="file"
              accept="application/pdf,image/*"
              multiple
              onChange={(e) => handleFilesSelected(e.target.files, "answer", 8)}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => ansInputRef.current?.click()}
              className="w-full py-7 px-4 rounded-2xl border border-dashed border-emerald-400/25 hover:border-emerald-400/50 bg-emerald-500/[0.03] hover:bg-emerald-500/[0.06] transition-colors flex flex-col items-center justify-center gap-2 text-center"
            >
              <Upload className="w-6 h-6 text-emerald-400" />
              <span className="text-xs font-semibold text-white">
                Upload Answer Sheet PDF or Photos
              </span>
              <span className="text-[11px] text-neutral-500">
                Supports multi-page PDF or up to 8 handwritten page photos
              </span>
            </button>

            {answerSheetFiles.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {answerSheetFiles.map((f, i) => (
                  <div
                    key={f.id}
                    className="relative rounded-xl border border-white/[0.1] bg-black/50 p-2 flex flex-col items-center justify-center gap-1 group"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setAnswerSheetFiles((prev) => prev.filter((x) => x.id !== f.id))
                      }
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-neutral-900 border border-neutral-700 text-neutral-300 hover:text-white flex items-center justify-center"
                      title="Remove page"
                    >
                      <X className="w-3 h-3" />
                    </button>
                    {f.previewUrl ? (
                      <img
                        src={f.previewUrl}
                        alt={f.name}
                        className="w-full h-14 object-cover rounded-lg"
                      />
                    ) : (
                      <div className="w-full h-14 rounded-lg bg-rose-500/10 flex items-center justify-center">
                        <FileText className="w-6 h-6 text-rose-400" />
                      </div>
                    )}
                    <span className="text-[10px] text-neutral-400 truncate w-full text-center">
                      Pg {i + 1}: {f.name}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Grading Metadata & Action Strip */}
        <div className="p-4 sm:p-5 rounded-3xl bg-[#0a0a0d] border border-white/[0.08] space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="text-neutral-400 block mb-1">Subject</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Physics, Mathematics"
                className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-white"
              />
            </div>
            <div>
              <label className="text-neutral-400 block mb-1">Exam Title (optional)</label>
              <input
                type="text"
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                placeholder="e.g. Unit Test #3"
                className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-white"
              />
            </div>
            <div>
              <label className="text-neutral-400 block mb-1">Checking Strictness</label>
              <select
                value={strictness}
                onChange={(e) => setStrictness(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-white"
              >
                <option value="lenient">Lenient (Generous partial marks)</option>
                <option value="standard">Standard Examiner</option>
                <option value="strict">Strict Board / Exam Key</option>
              </select>
            </div>
            <div>
              <label className="text-neutral-400 block mb-1">Total Max Marks (optional)</label>
              <input
                type="number"
                min="1"
                value={totalMarksOverride}
                onChange={(e) => setTotalMarksOverride(e.target.value)}
                placeholder="Auto from paper"
                className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-white font-mono"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
            <input
              type="text"
              value={rubricNotes}
              onChange={(e) => setRubricNotes(e.target.value)}
              placeholder="Optional rubric / answer key instructions (e.g. deduct 0.5 for missing units)..."
              className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/[0.08] text-xs text-white"
            />
            <button
              type="button"
              onClick={handleGrade}
              disabled={evaluating}
              className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs flex items-center justify-center gap-2 shrink-0 disabled:opacity-50 shadow-lg"
            >
              {evaluating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Checking Handwriting &amp; Grading...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Check Answer Sheet ({AI_COSTS.ANSWER_GRADER} Credits)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* EVALUATION REPORT & PRINTABLE PDF SHEET */}
      {evaluation && (
        <div className="space-y-6 print:space-y-4">
          {/* Action Toolbar (hidden when printing to PDF) */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-2xl bg-[#0a0a0d] border border-white/[0.1] print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePrintPdf}
                className="px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Download / Print PDF Report</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-neutral-200 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export .MD</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAddWeakTopicsToPlanner}
                className="px-3 py-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-amber-200 text-xs font-semibold flex items-center gap-1.5"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>Schedule Weak Topics</span>
              </button>
              <button
                type="button"
                onClick={handleAddWeakTopicsToFlashcards}
                className="px-3 py-2 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 border border-violet-500/35 text-violet-200 text-xs font-semibold flex items-center gap-1.5"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Make Flashcards</span>
              </button>
            </div>
          </div>

          {/* Scorecard Overview */}
          <div className="p-6 rounded-3xl bg-[#0a0a0d] border border-white/[0.1] print:bg-white print:border-neutral-300 print:text-black flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-neutral-400 print:text-neutral-600 font-semibold">
                <span>FocusDesk Exam Evaluation Report</span>
                <span>•</span>
                <span>{evaluation.subject}</span>
              </div>
              <h2 className="text-2xl font-extrabold text-white print:text-black">
                {evaluation.examTitle}
              </h2>
              <p className="text-xs sm:text-sm text-neutral-300 print:text-neutral-700 leading-relaxed">
                {evaluation.overallFeedback}
              </p>
            </div>

            <div className="flex items-center gap-5 shrink-0 p-4 rounded-2xl bg-black/50 border border-white/[0.08] print:bg-neutral-100 print:border-neutral-300">
              <div className="text-center">
                <div className="text-3xl font-black font-mono text-white print:text-black">
                  {evaluation.totalAwarded}
                  <span className="text-base text-neutral-500">/{evaluation.totalMax}</span>
                </div>
                <div className="text-xs text-neutral-400 print:text-neutral-600">
                  {evaluation.percentage}% Marks
                </div>
              </div>
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 print:border-black print:bg-white flex items-center justify-center text-2xl font-black text-emerald-300 print:text-black">
                {evaluation.letterGrade}
              </div>
            </div>
          </div>

          {/* Strong Topics vs Weak Topics */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-5 rounded-3xl bg-[#0a0a0d] border border-emerald-500/25 print:bg-white print:border-neutral-300 space-y-3">
              <h3 className="text-sm font-bold text-emerald-300 print:text-emerald-800 flex items-center gap-2">
                <TrendingUp className="w-4 h-4" />
                <span>Strong Topics ({evaluation.strongTopics.length})</span>
              </h3>
              {evaluation.strongTopics.length === 0 ? (
                <p className="text-xs text-neutral-500">Keep building core accuracy to highlight strong areas.</p>
              ) : (
                <div className="space-y-3">
                  {evaluation.strongTopics.map((st, idx) => (
                    <div key={idx} className="p-3 rounded-2xl bg-emerald-500/[0.06] border border-emerald-500/20 print:bg-neutral-50 print:border-neutral-300 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-white print:text-black">{st.topic}</span>
                        <span className="font-mono text-emerald-300 print:text-emerald-700">{st.masteryPct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/[0.08] print:bg-neutral-200 overflow-hidden">
                        <div className="h-full bg-emerald-400" style={{ width: `${st.masteryPct}%` }} />
                      </div>
                      <p className="text-xs text-neutral-300 print:text-neutral-700">{st.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-5 rounded-3xl bg-[#0a0a0d] border border-rose-500/25 print:bg-white print:border-neutral-300 space-y-3">
              <h3 className="text-sm font-bold text-rose-300 print:text-rose-800 flex items-center gap-2">
                <TrendingDown className="w-4 h-4" />
                <span>Weak Topics Needing Improvement ({evaluation.weakTopics.length})</span>
              </h3>
              {evaluation.weakTopics.length === 0 ? (
                <p className="text-xs text-emerald-300">Outstanding! No major weak topics detected in this paper.</p>
              ) : (
                <div className="space-y-3">
                  {evaluation.weakTopics.map((wk, idx) => (
                    <div key={idx} className="p-3 rounded-2xl bg-rose-500/[0.06] border border-rose-500/20 print:bg-neutral-50 print:border-neutral-300 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-white print:text-black">{wk.topic}</span>
                        <span className="font-mono text-rose-300 print:text-rose-700">{wk.masteryPct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/[0.08] print:bg-neutral-200 overflow-hidden">
                        <div className="h-full bg-rose-400" style={{ width: `${wk.masteryPct}%` }} />
                      </div>
                      <p className="text-xs text-neutral-300 print:text-neutral-700">
                        <strong>Gap:</strong> {wk.gapSummary}
                      </p>
                      <p className="text-xs text-amber-200 print:text-neutral-800">
                        <strong>Action:</strong> {wk.actionPlan}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Question-by-Question Evaluation */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-white print:text-black">
              Question-by-Question Marks &amp; Handwritten Transcript
            </h3>
            <div className="space-y-3">
              {evaluation.questions.map((q, idx) => {
                const badge =
                  q.status === "full"
                    ? { icon: CheckCircle2, cls: "text-emerald-300 bg-emerald-500/10 border-emerald-500/30" }
                    : q.status === "partial"
                    ? { icon: AlertTriangle, cls: "text-amber-300 bg-amber-500/10 border-amber-500/30" }
                    : q.status === "unattempted"
                    ? { icon: MinusCircle, cls: "text-neutral-400 bg-white/[0.05] border-white/[0.1]" }
                    : { icon: XCircle, cls: "text-rose-300 bg-rose-500/10 border-rose-500/30" };
                const StatusIcon = badge.icon;

                return (
                  <div
                    key={idx}
                    className="min-w-0 break-words p-4 sm:p-5 rounded-2xl bg-[#0a0a0d] border border-white/[0.08] print:bg-white print:border-neutral-300 space-y-2.5 break-inside-avoid"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-white print:text-black">
                          {q.questionNumber}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-white/[0.05] print:bg-neutral-100 text-[11px] text-neutral-300 print:text-neutral-700">
                          {q.topic}
                        </span>
                      </div>

                      <div className={`px-2.5 py-1 rounded-xl border text-xs font-mono font-bold flex items-center gap-1.5 ${badge.cls} print:text-black print:border-neutral-400`}>
                        <StatusIcon className="w-3.5 h-3.5" />
                        <span>
                          {q.awardedMarks} / {q.maxMarks} marks
                        </span>
                      </div>
                    </div>

                    <p className="text-xs font-medium text-neutral-200 print:text-black">
                      {q.questionText}
                    </p>

                    <div className="p-3 rounded-xl bg-black/45 border border-white/[0.06] print:bg-neutral-50 print:border-neutral-200 text-xs text-neutral-300 print:text-neutral-800">
                      <span className="text-[10px] uppercase tracking-wider text-neutral-500 block font-semibold mb-1">
                        Transcribed Student Answer
                      </span>
                      {q.transcribedAnswer}
                    </div>

                    {q.mistakesFound.length > 0 && (
                      <div className="text-xs text-rose-300 print:text-rose-800">
                        <strong>Mistakes / Deductions:</strong> {q.mistakesFound.join(" • ")}
                      </div>
                    )}

                    <div className="text-xs text-emerald-300/90 print:text-emerald-800">
                      <strong>How to get full marks:</strong> {q.improvementTip}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Improvement Action Plan */}
          {evaluation.improvementPlan.length > 0 && (
            <div className="p-5 rounded-3xl bg-[#0a0a0d] border border-white/[0.08] print:bg-white print:border-neutral-300 space-y-2.5 break-inside-avoid">
              <h3 className="text-sm font-bold text-white print:text-black">
                Priority Improvement Roadmap
              </h3>
              <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm text-neutral-300 print:text-neutral-800">
                {evaluation.improvementPlan.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
