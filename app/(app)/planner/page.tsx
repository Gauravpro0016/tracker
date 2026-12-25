"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import {
  Calendar,
  Clock,
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  Play,
  Flag,
  GraduationCap,
  X,
  List as ListIcon,
  Columns3,
  Kanban,
  Search,
  Download,
  ChevronLeft,
  ChevronRight,
  Zap,
  ArrowRightCircle,
  Repeat,
  StickyNote,
} from "lucide-react";
import { useTimerStore } from "@/store/timerStore";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

const GUEST_PLANNER_KEY = "focusdesk-guest-planner";

interface PlannerSubject {
  _id: string;
  name: string;
  color: string;
  icon?: string;
}

interface PlannerItemData {
  _id: string;
  title: string;
  subjectId?: PlannerSubject | null;
  date: string;
  startTime: string;
  endTime: string;
  priority: "low" | "medium" | "high";
  status: "pending" | "done";
  recurring: "none" | "daily" | "weekly";
  notes?: string;
}

interface ExamItemData {
  _id: string;
  title: string;
  subjectId?: PlannerSubject | null;
  examDate: string;
  targetScore?: string;
  notes?: string;
}

function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseMinutes(hhmm: string): number | null {
  const [h, m] = (hhmm || "").split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function getDurationMinutes(startTime: string, endTime: string): number {
  const start = parseMinutes(startTime);
  const end = parseMinutes(endTime);
  if (start === null || end === null || end <= start) return 45;
  return Math.min(240, Math.max(5, end - start));
}

function formatMinutesLabel(mins: number): string {
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function addMinutesToTime(hhmm: string, addMins: number): string {
  const start = parseMinutes(hhmm) ?? 9 * 60;
  const total = Math.min(23 * 60 + 55, start + addMins);
  const h = String(Math.floor(total / 60)).padStart(2, "0");
  const m = String(total % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function getNextRoundedSlot(durationMins: number): { start: string; end: string } {
  const now = new Date();
  let nextHour = now.getHours() + 1;
  if (nextHour > 22) nextHour = 22;
  const start = `${String(nextHour).padStart(2, "0")}:00`;
  const end = addMinutesToTime(start, durationMins);
  return { start, end };
}

function getWeekDays(weekOffset: number) {
  const now = new Date();
  const currentDay = now.getDay(); // 0=Sun..6=Sat
  const diffToMonday = currentDay === 0 ? -6 : 1 - currentDay;
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(now.getDate() + diffToMonday + weekOffset * 7);

  const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return dayNames.map((label, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    return {
      label,
      dateStr: formatLocalDate(d),
      dayNumber: d.getDate(),
      monthShort: d.toLocaleDateString("en-US", { month: "short" }),
      weekday: d.getDay(),
    };
  });
}

function getWeekdayFromDateStr(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return -1;
  return new Date(y, m - 1, d).getDay();
}

export default function PlannerPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const { setSubjectId, setTask, setMode, setTargetSeconds } = useTimerStore();

  const todayStr = useMemo(() => formatLocalDate(new Date()), []);

  const [viewMode, setViewMode] = useState<"list" | "week" | "board">("list");
  const [weekOffset, setWeekOffset] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<"all" | "high" | "medium" | "low">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "done">("all");

  const [showAddPlan, setShowAddPlan] = useState(false);
  const [showAddExam, setShowAddExam] = useState(false);
  const [guestItems, setGuestItems] = useState<PlannerItemData[]>([]);
  const [guestExams, setGuestExams] = useState<ExamItemData[]>([]);

  // Plan Form State
  const [planTitle, setPlanTitle] = useState("");
  const [planSubject, setPlanSubject] = useState("");
  const [planDate, setPlanDate] = useState(todayStr);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:30");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [recurring, setRecurring] = useState<"none" | "daily" | "weekly">("none");
  const [planNotes, setPlanNotes] = useState("");

  // Exam Form State
  const [examTitle, setExamTitle] = useState("");
  const [examDate, setExamDate] = useState("");
  const [targetScore, setTargetScore] = useState("");

  useEffect(() => {
    if (!session?.user) {
      try {
        const raw = localStorage.getItem(GUEST_PLANNER_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          setGuestItems(Array.isArray(parsed) ? parsed : parsed?.items || []);
          setGuestExams(Array.isArray(parsed) ? [] : parsed?.exams || []);
        } else {
          const starterItems: PlannerItemData[] = [
            {
              _id: `guest-plan-${Date.now()}-1`,
              title: "Deep Work: Core Concept Mastery",
              date: todayStr,
              startTime: "09:00",
              endTime: "10:30",
              priority: "high",
              status: "pending",
              recurring: "none",
              notes: "Close extra tabs and solve 3 practice problems after reading.",
            },
            {
              _id: `guest-plan-${Date.now()}-2`,
              title: "Active Recall & Flashcard Sprint",
              date: todayStr,
              startTime: "16:00",
              endTime: "16:25",
              priority: "medium",
              status: "pending",
              recurring: "daily",
              notes: "25m Pomodoro review in Study Notes -> Flashcards.",
            },
          ];
          setGuestItems(starterItems);
          localStorage.setItem(
            GUEST_PLANNER_KEY,
            JSON.stringify({ items: starterItems, exams: [] })
          );
        }
      } catch {
        // ignore
      }
    }
  }, [session?.user, todayStr]);

  const saveGuestData = (nextItems: PlannerItemData[], nextExams: ExamItemData[]) => {
    setGuestItems(nextItems);
    setGuestExams(nextExams);
    try {
      localStorage.setItem(
        GUEST_PLANNER_KEY,
        JSON.stringify({ items: nextItems, exams: nextExams })
      );
    } catch {
      // ignore
    }
  };

  const { data: plannerData } = useQuery({
    queryKey: ["planner"],
    queryFn: async () => {
      const res = await fetch("/api/planner");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: !!session?.user,
  });

  const { data: subjects = [] } = useQuery<PlannerSubject[]>({
    queryKey: ["subjects"],
    queryFn: async () => {
      const res = await fetch("/api/subjects");
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!session?.user,
  });

  const items: PlannerItemData[] = session?.user ? plannerData?.items || [] : guestItems;
  const exams: ExamItemData[] = session?.user ? plannerData?.exams || [] : guestExams;

  const createPlanMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await fetch("/api/planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["planner"] });
      setShowAddPlan(false);
      setPlanTitle("");
      setPlanNotes("");
      toast.success("Study block scheduled!");
    },
    onError: () => {
      toast.error("Could not schedule study block");
    },
  });

  const createExamMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await fetch("/api/planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, type: "exam" }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["planner"] });
      setShowAddExam(false);
      setExamTitle("");
      setExamDate("");
      setTargetScore("");
      toast.success("Exam countdown added!");
    },
  });

  const updatePlanMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: Record<string, any> }) => {
      const res = await fetch(`/api/planner/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["planner"] }),
  });

  const deletePlanMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/planner/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["planner"] });
      toast.success("Task removed");
    },
  });

  const deleteExamMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/planner/${id}?type=exam`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["planner"] });
      toast.success("Exam removed");
    },
  });

  const handleToggleStatus = (item: PlannerItemData) => {
    const nextStatus = item.status === "done" ? "pending" : "done";
    if (!session?.user) {
      saveGuestData(
        guestItems.map((p) => (p._id === item._id ? { ...p, status: nextStatus } : p)),
        guestExams
      );
      return;
    }
    updatePlanMutation.mutate({ id: item._id, updates: { status: nextStatus } });
  };

  const handleTogglePriority = (item: PlannerItemData) => {
    const nextPriority: "low" | "medium" | "high" =
      item.priority === "high" ? "medium" : "high";
    if (!session?.user) {
      saveGuestData(
        guestItems.map((p) => (p._id === item._id ? { ...p, priority: nextPriority } : p)),
        guestExams
      );
      return;
    }
    updatePlanMutation.mutate({ id: item._id, updates: { priority: nextPriority } });
  };

  const handleDeletePlan = (id: string) => {
    if (!session?.user) {
      saveGuestData(
        guestItems.filter((p) => p._id !== id),
        guestExams
      );
      toast.success("Task removed");
      return;
    }
    deletePlanMutation.mutate(id);
  };

  const handleDeleteExam = (id: string) => {
    if (!session?.user) {
      saveGuestData(
        guestItems,
        guestExams.filter((e) => e._id !== id)
      );
      toast.success("Exam removed");
      return;
    }
    deleteExamMutation.mutate(id);
  };

  const openAddPlanModal = (opts?: {
    title?: string;
    date?: string;
    durationMins?: number;
    priority?: "low" | "medium" | "high";
  }) => {
    const mins = opts?.durationMins ?? 60;
    const slot = getNextRoundedSlot(mins);
    setPlanTitle(opts?.title ?? "");
    setPlanDate(opts?.date ?? todayStr);
    setStartTime(slot.start);
    setEndTime(slot.end);
    setPriority(opts?.priority ?? "medium");
    setRecurring("none");
    setPlanNotes("");
    setShowAddPlan(true);
  };

  const handleCreatePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!planTitle.trim()) return;
    const matchedSubject = subjects.find((s) => s._id === planSubject) || null;

    if (!session?.user) {
      const created: PlannerItemData = {
        _id: `guest-plan-${Date.now()}`,
        title: planTitle.trim(),
        subjectId: matchedSubject,
        date: planDate,
        startTime,
        endTime,
        priority,
        status: "pending",
        recurring,
        notes: planNotes.trim() || undefined,
      };
      saveGuestData([created, ...guestItems], guestExams);
      setShowAddPlan(false);
      setPlanTitle("");
      setPlanNotes("");
      toast.success("Study block scheduled!");
      return;
    }

    createPlanMutation.mutate({
      title: planTitle.trim(),
      subjectId: planSubject || null,
      date: planDate,
      startTime,
      endTime,
      priority,
      recurring,
      notes: planNotes.trim() || undefined,
    });
  };

  const handleCreateExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examTitle.trim() || !examDate) return;

    if (!session?.user) {
      const created: ExamItemData = {
        _id: `guest-exam-${Date.now()}`,
        title: examTitle.trim(),
        examDate,
        targetScore: targetScore.trim(),
      };
      saveGuestData(guestItems, [...guestExams, created]);
      setShowAddExam(false);
      setExamTitle("");
      setExamDate("");
      setTargetScore("");
      toast.success("Exam countdown added!");
      return;
    }

    createExamMutation.mutate({
      title: examTitle.trim(),
      examDate,
      targetScore: targetScore.trim(),
    });
  };

  const handleStartTimerFromPlan = (item: PlannerItemData) => {
    const mins = getDurationMinutes(item.startTime, item.endTime);
    setSubjectId(item.subjectId?._id || null);
    setTask(item.title);
    setMode(mins === 25 ? "pomodoro" : "countdown");
    setTargetSeconds(mins * 60);
    toast.success(`Timer loaded: ${mins}m — ${item.title}`);
    router.push("/timer");
  };

  const overdueItems = useMemo(
    () => items.filter((item) => item.status === "pending" && item.date < todayStr && item.recurring === "none"),
    [items, todayStr]
  );

  const handleMoveOverdueToToday = async () => {
    if (overdueItems.length === 0) return;
    if (!session?.user) {
      saveGuestData(
        guestItems.map((item) =>
          item.status === "pending" && item.date < todayStr && item.recurring === "none"
            ? { ...item, date: todayStr }
            : item
        ),
        guestExams
      );
      toast.success(`Moved ${overdueItems.length} task(s) to today`);
      return;
    }

    await Promise.all(
      overdueItems.map((item) =>
        fetch(`/api/planner/${item._id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ date: todayStr }),
        })
      )
    );
    queryClient.invalidateQueries({ queryKey: ["planner"] });
    toast.success(`Moved ${overdueItems.length} task(s) to today`);
  };

  const handleExportICS = () => {
    const pendingOrAll = items.filter((i) => i.date);
    if (pendingOrAll.length === 0) {
      toast.error("No scheduled blocks to export");
      return;
    }
    const escapeIcs = (str: string) =>
      str.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");

    const events = pendingOrAll.map((item) => {
      const dateCompact = item.date.replace(/-/g, "");
      const startCompact = item.startTime.replace(":", "") + "00";
      const endCompact = item.endTime.replace(":", "") + "00";
      return [
        "BEGIN:VEVENT",
        `UID:${item._id}@focusdesk.app`,
        `SUMMARY:${escapeIcs(item.title)}`,
        item.notes ? `DESCRIPTION:${escapeIcs(item.notes)}` : "DESCRIPTION:FocusDesk Study Block",
        `DTSTART:${dateCompact}T${startCompact}`,
        `DTEND:${dateCompact}T${endCompact}`,
        "END:VEVENT",
      ].join("\r\n");
    });

    const icsContent = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//FocusDesk//Study Planner//EN",
      ...events,
      "END:VCALENDAR",
    ].join("\r\n");

    const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `focusdesk-study-plan-${todayStr}.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Downloaded .ics calendar file!");
  };

  // Summary metrics for today
  const todayStats = useMemo(() => {
    const todayWeekday = getWeekdayFromDateStr(todayStr);
    const todayBlocks = items.filter(
      (item) =>
        item.date === todayStr ||
        item.recurring === "daily" ||
        (item.recurring === "weekly" && getWeekdayFromDateStr(item.date) === todayWeekday)
    );
    const doneCount = todayBlocks.filter((i) => i.status === "done").length;
    const totalMinutes = todayBlocks.reduce(
      (acc, i) => acc + getDurationMinutes(i.startTime, i.endTime),
      0
    );
    const doneMinutes = todayBlocks
      .filter((i) => i.status === "done")
      .reduce((acc, i) => acc + getDurationMinutes(i.startTime, i.endTime), 0);
    const progressPct =
      todayBlocks.length > 0 ? Math.round((doneCount / todayBlocks.length) * 100) : 0;

    return {
      totalCount: todayBlocks.length,
      doneCount,
      totalMinutes,
      doneMinutes,
      progressPct,
    };
  }, [items, todayStr]);

  // Filtered items
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items
      .filter((item) => {
        if (priorityFilter !== "all" && item.priority !== priorityFilter) return false;
        if (statusFilter !== "all" && item.status !== statusFilter) return false;
        if (
          q &&
          !item.title.toLowerCase().includes(q) &&
          !(item.notes || "").toLowerCase().includes(q) &&
          !(item.subjectId?.name || "").toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === "pending" ? -1 : 1;
        const dateCmp = a.date.localeCompare(b.date);
        if (dateCmp !== 0) return dateCmp;
        return a.startTime.localeCompare(b.startTime);
      });
  }, [items, searchQuery, priorityFilter, statusFilter]);

  const weekDays = useMemo(() => getWeekDays(weekOffset), [weekOffset]);

  const priorityColors: Record<string, string> = {
    high: "text-red-300 bg-red-500/10 border-red-500/30",
    medium: "text-amber-300 bg-amber-500/10 border-amber-500/30",
    low: "text-emerald-300 bg-emerald-500/10 border-emerald-500/30",
  };

  return (
    <div className="space-y-6 pb-20 animate-fade-in">
      {/* Header & Top Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <Calendar className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
            <span>Study Planner &amp; Exam Tracker</span>
          </h1>
          <p className="text-xs sm:text-sm text-neutral-400 mt-1">
            Time-block sessions, launch straight into Focus Timer, track exams, or export to Calendar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Toggle */}
          <div className="flex items-center p-1 bg-[#0a0a0d] border border-white/[0.08] rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                viewMode === "list"
                  ? "bg-white text-black font-semibold"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              <ListIcon className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("week")}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                viewMode === "week"
                  ? "bg-white text-black font-semibold"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span>Week</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("board")}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                viewMode === "board"
                  ? "bg-white text-black font-semibold"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>Board</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportICS}
            title="Export Calendar (.ics)"
            className="px-3 py-2 rounded-xl border border-white/[0.1] bg-[#0a0a0d] text-xs font-medium text-neutral-300 hover:text-white hover:bg-white/[0.06] flex items-center gap-1.5 transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">.ICS</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddExam(true)}
            className="px-3 py-2 rounded-xl border border-white/[0.1] bg-[#0a0a0d] text-xs font-semibold text-neutral-200 hover:bg-white/[0.08] flex items-center gap-1.5 transition-all"
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Add Exam</span>
          </button>

          <button
            type="button"
            onClick={() => openAddPlanModal()}
            className="px-3.5 py-2 rounded-xl bg-white text-black hover:bg-neutral-200 text-xs font-bold flex items-center gap-1.5 transition-all shadow-lg"
          >
            <Plus className="w-4 h-4" />
            <span>Add Plan</span>
          </button>
        </div>
      </div>

      {/* Today's Progress + Quick Block Presets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-2xl bg-[#0a0a0d] border border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] uppercase tracking-wider font-semibold text-neutral-500">
                Today&apos;s Execution ({todayStr})
              </p>
              <div className="flex items-baseline gap-2.5 mt-1">
                <span className="text-2xl font-bold text-white tabular-nums">
                  {todayStats.doneCount}/{todayStats.totalCount} blocks
                </span>
                <span className="text-xs text-neutral-400 font-mono">
                  {formatMinutesLabel(todayStats.doneMinutes)} / {formatMinutesLabel(todayStats.totalMinutes)} planned
                </span>
              </div>
            </div>

            {overdueItems.length > 0 && (
              <button
                type="button"
                onClick={handleMoveOverdueToToday}
                className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 hover:bg-amber-500/20 text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <ArrowRightCircle className="w-3.5 h-3.5" />
                <span>Move {overdueItems.length} overdue to today</span>
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="w-full h-2 rounded-full bg-white/[0.06] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 to-cyan-400 rounded-full transition-all duration-500"
                style={{ width: `${todayStats.progressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-neutral-500">
              <span>{todayStats.progressPct}% complete today</span>
              <span>Click Play on any block to start Focus Timer</span>
            </div>
          </div>
        </div>

        {/* Quick Presets */}
        <div className="lg:col-span-5 rounded-2xl bg-[#0a0a0d] border border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-neutral-500 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>Quick Schedule Presets</span>
            </p>
            <span className="text-[11px] text-neutral-500">Next open slot</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() =>
                openAddPlanModal({
                  title: "Pomodoro Sprint",
                  durationMins: 25,
                  priority: "medium",
                })
              }
              className="p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.07] text-left transition-all group"
            >
              <div className="text-xs font-bold text-white group-hover:text-cyan-300">25m</div>
              <div className="text-[11px] text-neutral-400 truncate">Pomodoro</div>
            </button>
            <button
              type="button"
              onClick={() =>
                openAddPlanModal({
                  title: "Deep Work Session",
                  durationMins: 90,
                  priority: "high",
                })
              }
              className="p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.07] text-left transition-all group"
            >
              <div className="text-xs font-bold text-white group-hover:text-amber-300">90m</div>
              <div className="text-[11px] text-neutral-400 truncate">Deep Work</div>
            </button>
            <button
              type="button"
              onClick={() =>
                openAddPlanModal({
                  title: "Active Recall Revision",
                  durationMins: 45,
                  priority: "medium",
                })
              }
              className="p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.07] text-left transition-all group"
            >
              <div className="text-xs font-bold text-white group-hover:text-emerald-300">45m</div>
              <div className="text-[11px] text-neutral-400 truncate">Revision</div>
            </button>
          </div>
        </div>
      </div>

      {/* Exam Countdowns Strip */}
      {exams.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-white" />
              <span>Upcoming Exam Countdowns</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {exams.map((exam) => {
              const targetDate = new Date(exam.examDate);
              const now = new Date();
              const diffDays = Math.ceil(
                (targetDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
              );

              return (
                <div
                  key={exam._id}
                  className="bg-[#0a0a0d] border border-white/[0.08] hover:border-white/[0.16] rounded-2xl p-4 relative group transition-all flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center shrink-0 font-mono border ${
                        diffDays <= 7
                          ? "bg-red-500/10 border-red-500/30 text-red-300"
                          : "bg-white/[0.05] border-white/[0.1] text-white"
                      }`}
                    >
                      <span className="text-sm font-black leading-none">
                        {diffDays > 0 ? diffDays : 0}
                      </span>
                      <span className="text-[9px] uppercase tracking-wider text-neutral-400 mt-0.5">
                        days
                      </span>
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-sm text-white truncate">{exam.title}</h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400 mt-0.5">
                        <span>{new Date(exam.examDate).toLocaleDateString()}</span>
                        {exam.targetScore && (
                          <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-neutral-200 text-[10px]">
                            Target: {exam.targetScore}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        openAddPlanModal({
                          title: `Prep: ${exam.title}`,
                          durationMins: 60,
                          priority: "high",
                        })
                      }
                      title="Schedule prep block"
                      className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.08] transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteExam(exam._id)}
                      className="p-1.5 rounded-lg text-neutral-500 hover:text-red-400 hover:bg-white/[0.05] transition-colors"
                      title="Remove exam"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter study blocks by title, subject, or notes..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0a0a0d] border border-white/[0.08] text-xs sm:text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-white/25"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 rounded-xl bg-[#0a0a0d] border border-white/[0.08] text-[11px]">
            {(["all", "high", "medium", "low"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriorityFilter(p)}
                className={`px-2.5 py-1 rounded-lg capitalize transition-colors ${
                  priorityFilter === p
                    ? "bg-white text-black font-semibold"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="flex items-center p-1 rounded-xl bg-[#0a0a0d] border border-white/[0.08] text-[11px]">
            {(["all", "pending", "done"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-2.5 py-1 rounded-lg capitalize transition-colors ${
                  statusFilter === s
                    ? "bg-white text-black font-semibold"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Content Views */}
      {viewMode === "list" && (
        <div className="space-y-2.5">
          {filteredItems.length === 0 ? (
            <div className="text-center py-14 rounded-3xl bg-[#0a0a0d] border border-dashed border-white/[0.1] space-y-3">
              <Calendar className="w-8 h-8 text-neutral-600 mx-auto" />
              <div>
                <p className="text-sm font-medium text-neutral-300">No study blocks match</p>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Create a study block above or clear your filters.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openAddPlanModal()}
                className="px-4 py-2 rounded-xl bg-white text-black font-bold text-xs hover:bg-neutral-200 transition-colors"
              >
                + Schedule Study Block
              </button>
            </div>
          ) : (
            filteredItems.map((item) => {
              const duration = getDurationMinutes(item.startTime, item.endTime);
              const isOverdue = item.status === "pending" && item.date < todayStr && item.recurring === "none";

              return (
                <div
                  key={item._id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border transition-all ${
                    item.status === "done"
                      ? "bg-[#0a0a0d]/40 border-white/[0.05] opacity-65"
                      : isOverdue
                        ? "bg-[#0d0a0a] border-red-500/25 hover:border-red-500/40"
                        : "bg-[#0a0a0d] border-white/[0.08] hover:border-white/[0.18]"
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(item)}
                      className="text-neutral-400 hover:text-white transition-colors mt-0.5 shrink-0"
                    >
                      {item.status === "done" ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`font-semibold text-sm ${
                            item.status === "done"
                              ? "line-through text-neutral-500"
                              : "text-white"
                          }`}
                        >
                          {item.title}
                        </span>

                        {item.subjectId && (
                          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/[0.06] text-[11px] text-neutral-200">
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: item.subjectId.color }}
                            />
                            {item.subjectId.name}
                          </span>
                        )}

                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                            priorityColors[item.priority] || priorityColors.medium
                          }`}
                        >
                          {item.priority}
                        </span>

                        {isOverdue && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-red-500/15 text-red-300 border border-red-500/30">
                            Overdue
                          </span>
                        )}

                        {item.recurring !== "none" && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] bg-white/[0.05] text-neutral-400 flex items-center gap-1">
                            <Repeat className="w-2.5 h-2.5" />
                            {item.recurring}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-400 font-mono">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {item.date === todayStr ? "Today" : item.date}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {item.startTime} – {item.endTime} ({formatMinutesLabel(duration)})
                        </span>
                      </div>

                      {item.notes && (
                        <p className="text-xs text-neutral-400 flex items-start gap-1.5 pt-0.5">
                          <StickyNote className="w-3.5 h-3.5 text-neutral-500 shrink-0 mt-0.5" />
                          <span>{item.notes}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 shrink-0 pl-8 sm:pl-0">
                    {item.status !== "done" && (
                      <button
                        type="button"
                        onClick={() => handleStartTimerFromPlan(item)}
                        className="px-3 py-1.5 rounded-xl bg-white text-black hover:bg-neutral-200 font-bold text-xs flex items-center gap-1.5 transition-all"
                        title={`Launch ${duration}m timer`}
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Start {formatMinutesLabel(duration)}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleTogglePriority(item)}
                      title="Toggle high priority"
                      className={`p-2 rounded-xl border transition-colors ${
                        item.priority === "high"
                          ? "border-red-500/30 text-red-300 bg-red-500/10"
                          : "border-white/[0.08] text-neutral-500 hover:text-white"
                      }`}
                    >
                      <Flag className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeletePlan(item._id)}
                      className="p-2 text-neutral-500 hover:text-red-400 transition-colors"
                      title="Delete block"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {viewMode === "week" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0a0a0d] border border-white/[0.08] rounded-2xl p-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w - 1)}
                className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-neutral-300"
                title="Previous week"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset(0)}
                className="px-3 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-white"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w + 1)}
                className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-neutral-300"
                title="Next week"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <span className="text-xs font-mono text-neutral-400">
              {weekDays[0].monthShort} {weekDays[0].dayNumber} – {weekDays[6].monthShort}{" "}
              {weekDays[6].dayNumber}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
            {weekDays.map((day) => {
              const isToday = day.dateStr === todayStr;
              const dayItems = filteredItems.filter(
                (item) =>
                  item.date === day.dateStr ||
                  item.recurring === "daily" ||
                  (item.recurring === "weekly" && getWeekdayFromDateStr(item.date) === day.weekday)
              );

              return (
                <div
                  key={day.dateStr}
                  className={`rounded-2xl p-3 flex flex-col gap-2 min-h-[260px] border transition-colors ${
                    isToday
                      ? "bg-white/[0.04] border-white/25"
                      : "bg-[#0a0a0d] border-white/[0.08]"
                  }`}
                >
                  <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
                    <div>
                      <span
                        className={`text-xs font-bold uppercase tracking-wider ${
                          isToday ? "text-white" : "text-neutral-400"
                        }`}
                      >
                        {day.label}
                      </span>
                      <span className="ml-1.5 text-[11px] font-mono text-neutral-500">
                        {day.monthShort} {day.dayNumber}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openAddPlanModal({ date: day.dateStr })}
                      className="p-1 rounded-md text-neutral-500 hover:text-white hover:bg-white/[0.08]"
                      title={`Add study block on ${day.dateStr}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-2 flex-1">
                    {dayItems.length === 0 ? (
                      <p className="text-[11px] text-neutral-600 text-center py-8">Free day</p>
                    ) : (
                      dayItems.map((it) => (
                        <div
                          key={`${day.dateStr}-${it._id}`}
                          className={`p-2.5 rounded-xl border text-xs space-y-1.5 transition-all ${
                            it.status === "done"
                              ? "bg-black/40 border-white/[0.05] opacity-60"
                              : "bg-white/[0.03] border-white/[0.08] hover:border-white/[0.2]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(it)}
                              className="text-left font-medium text-white line-clamp-2 flex-1"
                            >
                              {it.status === "done" ? "✓ " : ""}
                              {it.title}
                            </button>
                          </div>
                          <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400">
                            <span>{it.startTime}</span>
                            {it.status !== "done" && (
                              <button
                                type="button"
                                onClick={() => handleStartTimerFromPlan(it)}
                                className="text-white hover:text-cyan-300 flex items-center gap-0.5 font-sans font-semibold"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                                <span>Focus</span>
                              </button>
                            )}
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

      {viewMode === "board" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              key: "pending",
              title: "To Study",
              accent: "text-neutral-200",
              list: filteredItems.filter((i) => i.status === "pending" && i.priority !== "high"),
            },
            {
              key: "high",
              title: "High Priority",
              accent: "text-red-300",
              list: filteredItems.filter((i) => i.status === "pending" && i.priority === "high"),
            },
            {
              key: "done",
              title: "Completed",
              accent: "text-emerald-300",
              list: filteredItems.filter((i) => i.status === "done"),
            },
          ].map((col) => (
            <div
              key={col.key}
              className="rounded-2xl bg-[#0a0a0d] border border-white/[0.08] p-4 flex flex-col gap-3 min-h-[300px]"
            >
              <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
                <h3 className={`text-xs font-bold uppercase tracking-wider ${col.accent}`}>
                  {col.title}
                </h3>
                <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-[11px] font-mono text-neutral-300">
                  {col.list.length}
                </span>
              </div>

              <div className="space-y-2.5 flex-1">
                {col.list.length === 0 ? (
                  <p className="text-xs text-neutral-600 text-center py-10">Empty column</p>
                ) : (
                  col.list.map((item) => {
                    const mins = getDurationMinutes(item.startTime, item.endTime);
                    return (
                      <div
                        key={item._id}
                        className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] hover:border-white/[0.16] space-y-2 transition-all"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`text-xs font-semibold leading-snug ${
                              item.status === "done"
                                ? "line-through text-neutral-500"
                                : "text-white"
                            }`}
                          >
                            {item.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(item)}
                            className="text-neutral-400 hover:text-white shrink-0"
                          >
                            {item.status === "done" ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            ) : (
                              <Circle className="w-4 h-4" />
                            )}
                          </button>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-neutral-400 font-mono">
                          <span>
                            {item.date === todayStr ? "Today" : item.date} · {item.startTime}
                          </span>
                          <span>{formatMinutesLabel(mins)}</span>
                        </div>

                        <div className="flex items-center justify-between pt-1.5 border-t border-white/[0.06]">
                          {item.status !== "done" ? (
                            <button
                              type="button"
                              onClick={() => handleStartTimerFromPlan(item)}
                              className="px-2.5 py-1 rounded-lg bg-white text-black font-bold text-[11px] flex items-center gap-1 hover:bg-neutral-200"
                            >
                              <Play className="w-2.5 h-2.5 fill-current" />
                              <span>Focus</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-emerald-400">Done</span>
                          )}

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleTogglePriority(item)}
                              className="p-1 text-neutral-500 hover:text-white"
                              title="Toggle priority"
                            >
                              <Flag className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePlan(item._id)}
                              className="p-1 text-neutral-500 hover:text-red-400"
                              title="Delete"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal: Add Study Plan */}
      {showAddPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div className="w-full max-w-md bg-neutral-950 border border-neutral-800 rounded-3xl p-5 sm:p-6 shadow-2xl relative text-white max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <h3 className="font-bold text-base">Schedule Study Block</h3>
              <button
                type="button"
                onClick={() => setShowAddPlan(false)}
                className="text-neutral-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePlan} className="mt-4 space-y-3.5">
              <div>
                <label className="text-xs text-neutral-400 block mb-1">Task / Topic</label>
                <input
                  type="text"
                  required
                  value={planTitle}
                  onChange={(e) => setPlanTitle(e.target.value)}
                  placeholder="e.g. Organic Chemistry Past Paper"
                  className="w-full px-3 py-2 bg-neutral-900 border border-neutral-800 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-white"
                />
              </div>

              {subjects.length > 0 && (
                <div>
                  <label className="text-xs text-neutral-400 block mb-1">Subject</label>
                  <select
                    value={planSubject}
                    onChange={(e) => setPlanSubject(e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-900 border border-neutral-800 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-white"
                  >
                    <option value="">General Study</option>
                    {subjects.map((sub) => (
                      <option key={sub._id} value={sub._id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="text-xs text-neutral-400 block mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={planDate}
                  onChange={(e) => setPlanDate(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-900 border border-neutral-800 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-neutral-400 block mb-1">Start Time</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-900 border border-neutral-800 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs text-neutral-400 block mb-1">End Time</label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-900 border border-neutral-800 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-neutral-400 block mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as "low" | "medium" | "high")}
                    className="w-full px-3 py-2 bg-neutral-900 border border-neutral-800 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-neutral-400 block mb-1">Recurring</label>
                  <select
                    value={recurring}
                    onChange={(e) => setRecurring(e.target.value as "none" | "daily" | "weekly")}
                    className="w-full px-3 py-2 bg-neutral-900 border border-neutral-800 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-white"
                  >
                    <option value="none">None</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs text-neutral-400 block mb-1">Notes (optional)</label>
                <textarea
                  value={planNotes}
                  onChange={(e) => setPlanNotes(e.target.value)}
                  rows={2}
                  placeholder="Chapter numbers, links, or recall goals..."
                  className="w-full px-3 py-2 bg-neutral-900 border border-neutral-800 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-white resize-none"
                />
              </div>

              <div className="pt-3 border-t border-neutral-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddPlan(false)}
                  className="px-4 py-2 text-xs font-medium text-neutral-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createPlanMutation.isPending}
                  className="px-5 py-2 bg-white text-black font-bold text-xs rounded-xl hover:bg-neutral-200"
                >
                  Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Exam */}
      {showAddExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div className="w-full max-w-md bg-neutral-950 border border-neutral-800 rounded-3xl p-5 sm:p-6 shadow-2xl relative text-white max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <h3 className="font-bold text-base">Add Exam Deadline</h3>
              <button
                type="button"
                onClick={() => setShowAddExam(false)}
                className="text-neutral-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateExam} className="mt-4 space-y-3.5">
              <div>
                <label className="text-xs text-neutral-400 block mb-1">Exam Title</label>
                <input
                  type="text"
                  required
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  placeholder="e.g. MCAT / Final Exam"
                  className="w-full px-3 py-2 bg-neutral-900 border border-neutral-800 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-white"
                />
              </div>

              <div>
                <label className="text-xs text-neutral-400 block mb-1">Exam Date</label>
                <input
                  type="date"
                  required
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-900 border border-neutral-800 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-white"
                />
              </div>

              <div>
                <label className="text-xs text-neutral-400 block mb-1">Target Score (optional)</label>
                <input
                  type="text"
                  value={targetScore}
                  onChange={(e) => setTargetScore(e.target.value)}
                  placeholder="e.g. 95% or A+"
                  className="w-full px-3 py-2 bg-neutral-900 border border-neutral-800 rounded-xl text-xs sm:text-sm text-white focus:outline-none focus:border-white"
                />
              </div>

              <div className="pt-3 border-t border-neutral-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddExam(false)}
                  className="px-4 py-2 text-xs font-medium text-neutral-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createExamMutation.isPending}
                  className="px-5 py-2 bg-white text-black font-bold text-xs rounded-xl hover:bg-neutral-200"
                >
                  Save Exam
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
