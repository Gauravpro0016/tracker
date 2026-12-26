"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  FileBarChart,
  ChevronLeft,
  ChevronRight,
  Mail,
  Share2,
  Printer,
  Flame,
  Clock,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  Zap,
  Award,
  Loader2,
  Sparkles,
  BookOpen,
  Play,
  Copy,
  Coins,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { toast } from "sonner";
import { getStorageItem } from "@/lib/storage";
import { calculateStreaks } from "@/lib/streak";
import { formatDurationHuman } from "@/lib/utils";
import { AI_COSTS } from "@/lib/credit-constants";
import { checkGuestCredits, consumeGuestCredits } from "@/lib/guest-credits";
import FormattedContent from "@/components/ai/FormattedContent";

function buildGuestWeeklyReport(weekOffset: number) {
  const localSessions = getStorageItem<any[]>("focusdesk-guest-sessions", []);
  const localTasks = getStorageItem<any[]>("focusdesk-guest-tasks", []);
  const guestOnboarding = getStorageItem<any>("focusdesk-guest-onboarding", {});
  const dailyGoalMinutes = guestOnboarding?.dailyGoalMinutes || 120;

  const now = new Date();
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  const day = monday.getDay();
  monday.setDate(monday.getDate() + (day === 0 ? -6 : 1 - day) - weekOffset * 7);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  const prevMonday = new Date(monday);
  prevMonday.setDate(monday.getDate() - 7);
  const prevSunday = new Date(monday.getTime() - 1);

  const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const dailyMap = new Map<string, { seconds: number; sessions: number }>();

  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    dailyMap.set(d.toLocaleDateString("en-CA"), { seconds: 0, sessions: 0 });
  }

  let totalSeconds = 0;
  let totalSessions = 0;
  let longestSessionSeconds = 0;
  let prevWeekSeconds = 0;
  const hourBuckets = new Array<number>(24).fill(0);

  for (const s of localSessions) {
    const dt = new Date(s.startedAt || s.createdAt || Date.now());
    const secs = s.durationSeconds || 0;
    if (dt >= monday && dt <= sunday) {
      totalSeconds += secs;
      totalSessions += 1;
      if (secs > longestSessionSeconds) longestSessionSeconds = secs;
      const key = dt.toLocaleDateString("en-CA");
      const existing = dailyMap.get(key);
      if (existing) {
        existing.seconds += secs;
        existing.sessions += 1;
      }
      hourBuckets[dt.getHours()] += secs;
    } else if (dt >= prevMonday && dt <= prevSunday) {
      prevWeekSeconds += secs;
    }
  }

  const dailyBreakdown = [];
  let activeDaysCount = 0;
  let daysMetGoal = 0;
  let bestDay = { day: "None", date: "", hours: 0 };

  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const dateStr = d.toLocaleDateString("en-CA");
    const stats = dailyMap.get(dateStr) || { seconds: 0, sessions: 0 };
    const minutes = Math.round(stats.seconds / 60);
    const hours = Number((stats.seconds / 3600).toFixed(2));
    const metGoal = minutes >= dailyGoalMinutes;

    if (minutes >= 15) activeDaysCount++;
    if (metGoal) daysMetGoal++;
    if (hours > bestDay.hours) bestDay = { day: dayNames[i], date: dateStr, hours };

    dailyBreakdown.push({
      day: dayNames[i],
      date: dateStr,
      hours,
      minutes,
      sessions: stats.sessions,
      metGoal,
    });
  }

  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const streaks = calculateStreaks(localSessions, localTz);
  const totalHours = Number((totalSeconds / 3600).toFixed(1));
  const previousWeekHours = Number((prevWeekSeconds / 3600).toFixed(1));
  const weekPercentChange =
    prevWeekSeconds > 0
      ? Math.round(((totalSeconds - prevWeekSeconds) / prevWeekSeconds) * 100)
      : totalSeconds > 0
      ? 100
      : 0;

  let peakHourIdx = -1;
  let peakSecs = 0;
  hourBuckets.forEach((secs, idx) => {
    if (secs > peakSecs) {
      peakSecs = secs;
      peakHourIdx = idx;
    }
  });
  const peakHourWindow =
    peakHourIdx >= 0
      ? `${String(peakHourIdx).padStart(2, "0")}:00 – ${String((peakHourIdx + 1) % 24).padStart(2, "0")}:00`
      : "No sessions yet";

  const weeklyGoalSeconds = dailyGoalMinutes * 60 * 7;
  const consistencyScore = Math.min(
    100,
    Math.round(
      (activeDaysCount / 7) * 50 +
        (daysMetGoal / 7) * 25 +
        Math.min(1, totalSeconds / Math.max(1, weeklyGoalSeconds)) * 25
    )
  );
  const grade =
    consistencyScore >= 92
      ? "S"
      : consistencyScore >= 82
      ? "A+"
      : consistencyScore >= 70
      ? "A"
      : consistencyScore >= 55
      ? "B"
      : consistencyScore >= 35
      ? "C"
      : "D";

  const weekLabel = `${monday.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  })} – ${sunday.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })}`;

  return {
    weekOffset,
    weekLabel,
    totalHours,
    totalMinutes: Math.round(totalSeconds / 60),
    totalSessions,
    avgSessionMinutes: totalSessions > 0 ? Math.round(totalSeconds / 60 / totalSessions) : 0,
    longestSessionSeconds,
    previousWeekHours,
    weekPercentChange,
    dailyGoalMinutes,
    activeDaysCount,
    daysMetGoal,
    consistencyScore,
    grade,
    bestDay,
    peakHourWindow,
    topSubject: totalSessions > 0 ? { name: "Focus Study", color: "#ffffff", hours: totalHours, sharePercent: 100 } : null,
    dailyBreakdown,
    subjectBreakdown: totalSessions > 0 ? [{ name: "Focus Study", color: "#ffffff", hours: totalHours, minutes: Math.round(totalSeconds / 60), sessions: totalSessions, sharePercent: 100 }] : [],
    completedTasksCount: localTasks.filter((t: any) => t.completed).length,
    habitCheckinsCount: 0,
    currentStreak: streaks.currentStreak,
    longestStreak: streaks.longestStreak,
    summaryText:
      totalSessions === 0
        ? "No deep-work sessions were logged in this week on your local device. Start a Pomodoro block to build your weekly report!"
        : `You logged ${totalHours} hours across ${activeDaysCount} active days in guest mode! Create a free account to email weekly reports and earn AI Credits.`,
    smtpConfigured: false,
  };
}

export default function WeeklyReportPage() {
  const { data: session, status: authStatus } = useSession();
  const queryClient = useQueryClient();
  const [weekOffset, setWeekOffset] = useState(0);
  const [aiBreakdown, setAiBreakdown] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const {
    data: report,
    isLoading,
    isError: reportError,
    refetch: refetchReport,
  } = useQuery({
    queryKey: ["weeklyReport", weekOffset, session?.user?.email || (authStatus === "loading" ? "loading" : "guest")],
    enabled: authStatus !== "loading",
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!session?.user) {
        return buildGuestWeeklyReport(weekOffset);
      }
      const res = await fetch(`/api/reports/weekly?weekOffset=${weekOffset}`);
      if (!res.ok) throw new Error("Failed to load weekly report");
      return res.json();
    },
  });

  const emailMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/reports/weekly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weekOffset }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send email");
      return data;
    },
    onSuccess: (data) => {
      toast.success(data.message || "Weekly report emailed!");
    },
    onError: (err: any) => {
      toast.error(err.message || "Could not send email report");
    },
  });

  const handleCopySummary = async () => {
    if (!report) return;
    const siteLabel =
      typeof window !== "undefined" ? window.location.host : "focusdesks.vercel.app";
    const text = `📊 My FocusDesk Weekly Study Report (${report.weekLabel})\n⏱️ Total Focus: ${report.totalHours}h (${report.totalSessions} sessions)\n🔥 Active Streak: ${report.currentStreak} days\n🎯 Consistency Score: ${report.consistencyScore}/100 (Grade ${report.grade})\nFocus Better, Achieve Better — ${siteLabel}`;
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Weekly summary copied to clipboard!");
    } catch {
      toast.error("Failed to copy summary");
    }
  };

  const handleShare = async () => {
    if (!report) return;
    const text = `I logged ${report.totalHours}h of deep focus this week on FocusDesk (Grade ${report.grade} consistency)! Focus Better, Achieve Better.`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `FocusDesk Weekly Report — ${report.weekLabel}`,
          text,
          url: window.location.origin,
        });
      } catch {
        handleCopySummary();
      }
    } else {
      handleCopySummary();
    }
  };

  const handleGenerateAiBreakdown = async () => {
    if (!report) return;
    if (!session?.user) {
      const guestCheck = checkGuestCredits(AI_COSTS.WEEKLY_INSIGHT);
      if (!guestCheck.hasEnough) {
        toast.error(
          `Need ${AI_COSTS.WEEKLY_INSIGHT} AI Credits (balance: ${guestCheck.currentCredits}). Study more or create an account to earn credits!`
        );
        return;
      }
    }

    setAiLoading(true);
    try {
      const prompt = `Analyze my weekly study report (${report.weekLabel}) and give me 3 concise, high-impact improvements for next week:\n- Total Focus: ${report.totalHours}h across ${report.totalSessions} sessions (${report.weekPercentChange >= 0 ? "+" : ""}${report.weekPercentChange}% vs prior week)\n- Consistency Score: ${report.consistencyScore}/100 (Grade ${report.grade})\n- Active Days: ${report.activeDaysCount}/7 | Goal Days Hit: ${report.daysMetGoal}/7\n- Peak Focus Window: ${report.peakHourWindow}\n- Top Subject: ${report.topSubject?.name || "General"}\n- Streak: ${report.currentStreak} days`;

      const res = await fetch("/api/ai/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: prompt }],
          userContext: { source: "weekly-report" },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not generate AI coaching breakdown");
        return;
      }
      if (!session?.user && !data.isDemo) {
        consumeGuestCredits(AI_COSTS.WEEKLY_INSIGHT, "Weekly Report AI Breakdown");
      }
      queryClient.invalidateQueries({ queryKey: ["credits"] });
      setAiBreakdown(data.reply);
      toast.success("AI Weekly Coaching ready!");
    } catch {
      toast.error("Failed to generate AI breakdown");
    } finally {
      setAiLoading(false);
    }
  };

  const gradeBadgeStyle = useMemo(() => {
    const g = report?.grade || "C";
    if (g === "S" || g === "A+") return "from-violet-500/20 to-amber-500/20 border-violet-500/40 text-violet-200";
    if (g === "A") return "from-emerald-500/20 to-sky-500/20 border-emerald-500/40 text-emerald-200";
    return "from-neutral-800/60 to-neutral-900 border-neutral-700 text-white";
  }, [report?.grade]);

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-20 animate-fade-in text-white">
      {/* Header & Week Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-400 mb-1">
            <FileBarChart className="w-3.5 h-3.5" />
            <span>Weekly Performance Digest</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            Weekly Study Report
          </h1>
          <p className="text-xs text-neutral-400">
            Track consistency, subject focus split, and week-over-week progress
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Week Navigation */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-900 border border-neutral-800 text-xs">
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w + 1)}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
              title="Previous Week"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 font-semibold text-neutral-200 min-w-[140px] text-center">
              {weekOffset === 0 ? "This Week" : weekOffset === 1 ? "Last Week" : `${weekOffset}w ago`}
            </span>
            <button
              type="button"
              disabled={weekOffset === 0}
              onClick={() => setWeekOffset((w) => Math.max(0, w - 1))}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors disabled:opacity-30"
              title="Next Week"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {session?.user && (
            <button
              type="button"
              onClick={() => emailMutation.mutate()}
              disabled={emailMutation.isPending || isLoading}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs transition-colors disabled:opacity-50"
            >
              {emailMutation.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Mail className="w-3.5 h-3.5" />
              )}
              <span>Email Report</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleShare}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold text-neutral-200 transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Share</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold text-neutral-200 transition-colors"
            title="Print or Save as PDF"
          >
            <Printer className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {reportError ? (
        <div className="p-10 rounded-3xl bg-rose-500/10 border border-rose-500/30 flex flex-col items-center justify-center gap-3 text-center">
          <p className="text-sm font-semibold text-rose-200">
            Could not load your weekly study report right now.
          </p>
          <button
            type="button"
            onClick={() => refetchReport()}
            className="px-4 py-2 rounded-xl bg-white text-black text-xs font-bold hover:bg-neutral-200 transition-colors"
          >
            Retry
          </button>
        </div>
      ) : isLoading || !report ? (
        <div className="p-16 rounded-3xl bg-neutral-950/60 border border-neutral-800 flex items-center justify-center gap-2 text-neutral-400 text-sm">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Generating weekly study report...</span>
        </div>
      ) : (
        <>
          {/* Hero Consistency Grade & Week Overview */}
          <div className="p-5 sm:p-7 rounded-3xl bg-neutral-950/80 border border-neutral-800 backdrop-blur-md shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <div
                className={`w-20 h-20 rounded-3xl bg-gradient-to-br border flex flex-col items-center justify-center shrink-0 shadow-lg ${gradeBadgeStyle}`}
              >
                <span className="text-[10px] uppercase font-bold opacity-75">Grade</span>
                <span className="text-3xl font-black tracking-tight">{report.grade}</span>
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono text-neutral-400">{report.weekLabel}</span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      report.weekPercentChange >= 0
                        ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                        : "bg-amber-500/10 text-amber-400 border border-amber-500/30"
                    }`}
                  >
                    {report.weekPercentChange >= 0 ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : (
                      <TrendingDown className="w-3 h-3" />
                    )}
                    {report.weekPercentChange >= 0
                      ? `+${report.weekPercentChange}%`
                      : `${report.weekPercentChange}%`}{" "}
                    vs prior week
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold">
                  {report.totalHours} Hours Focused
                </h2>
                <p className="text-xs sm:text-sm text-neutral-400 max-w-xl leading-relaxed">
                  {report.summaryText}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 border-t lg:border-t-0 lg:border-l border-neutral-800 pt-4 lg:pt-0 lg:pl-6 shrink-0">
              <div className="text-center px-2">
                <span className="text-xl font-black font-mono text-violet-300 block">
                  {report.consistencyScore}
                </span>
                <span className="text-[10px] uppercase text-neutral-500 font-semibold">
                  Score / 100
                </span>
              </div>
              <div className="text-center px-2">
                <span className="text-xl font-black font-mono text-amber-400 flex items-center justify-center gap-1">
                  <Flame className="w-4 h-4 fill-amber-500" />
                  {report.currentStreak}d
                </span>
                <span className="text-[10px] uppercase text-neutral-500 font-semibold">
                  Streak
                </span>
              </div>
              <div className="text-center px-2">
                <span className="text-xl font-black font-mono text-emerald-400 block">
                  {report.activeDaysCount}/7
                </span>
                <span className="text-[10px] uppercase text-neutral-500 font-semibold">
                  Active Days
                </span>
              </div>
            </div>
          </div>

          {/* 5 Key Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="p-4 rounded-2xl bg-neutral-950/60 border border-neutral-800">
              <span className="text-[10px] uppercase text-neutral-500 font-bold block mb-1">
                Sessions
              </span>
              <span className="text-xl font-bold font-mono text-white">
                {report.totalSessions}
              </span>
            </div>
            <div className="p-4 rounded-2xl bg-neutral-950/60 border border-neutral-800">
              <span className="text-[10px] uppercase text-neutral-500 font-bold block mb-1">
                Avg Session
              </span>
              <span className="text-xl font-bold font-mono text-white">
                {report.avgSessionMinutes}m
              </span>
            </div>
            <div className="p-4 rounded-2xl bg-neutral-950/60 border border-neutral-800">
              <span className="text-[10px] uppercase text-neutral-500 font-bold block mb-1">
                Longest Block
              </span>
              <span className="text-base font-bold font-mono text-white">
                {report.longestSessionSeconds
                  ? formatDurationHuman(report.longestSessionSeconds)
                  : "—"}
              </span>
            </div>
            <div className="p-4 rounded-2xl bg-neutral-950/60 border border-neutral-800">
              <span className="text-[10px] uppercase text-neutral-500 font-bold block mb-1">
                Peak Focus Window
              </span>
              <span className="text-sm font-bold font-mono text-amber-300">
                {report.peakHourWindow}
              </span>
            </div>
            <div className="p-4 rounded-2xl bg-neutral-950/60 border border-neutral-800 col-span-2 sm:col-span-1">
              <span className="text-[10px] uppercase text-neutral-500 font-bold block mb-1">
                Tasks &amp; Habits
              </span>
              <span className="text-sm font-bold font-mono text-emerald-400">
                {report.completedTasksCount} tasks • {report.habitCheckinsCount} habits
              </span>
            </div>
          </div>

          {/* Chart & Subject Split */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Daily Mon-Sun Breakdown */}
            <div className="lg:col-span-2 p-5 sm:p-6 rounded-3xl bg-neutral-950/70 border border-neutral-800 backdrop-blur-md">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Clock className="w-4 h-4 text-neutral-400" />
                    <span>Mon – Sun Daily Focus Hours</span>
                  </h3>
                  <p className="text-xs text-neutral-400">
                    Daily goal: {report.dailyGoalMinutes} mins ({report.daysMetGoal}/7 days hit target)
                  </p>
                </div>
                {report.bestDay?.hours > 0 && (
                  <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-emerald-400">
                    Best: {report.bestDay.day} ({report.bestDay.hours}h)
                  </span>
                )}
              </div>

              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={report.dailyBreakdown}
                    margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                  >
                    <XAxis
                      dataKey="day"
                      tick={{ fill: "#a3a3a3", fontSize: 11 }}
                      axisLine={{ stroke: "#262626" }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: "#737373", fontSize: 11 }}
                      axisLine={{ stroke: "#262626" }}
                      tickLine={false}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const d = payload[0].payload;
                          return (
                            <div className="bg-neutral-900 border border-neutral-800 p-2.5 rounded-xl text-xs text-white shadow-xl">
                              <p className="font-bold">
                                {d.day} ({d.date})
                              </p>
                              <p className="font-mono text-neutral-300 mt-0.5">
                                {d.hours}h ({d.minutes}m) • {d.sessions} sessions
                              </p>
                              <p className="text-[10px] text-emerald-400 mt-0.5">
                                {d.metGoal ? "✓ Daily goal achieved" : "Below daily goal"}
                              </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="hours" radius={[6, 6, 0, 0]}>
                      {report.dailyBreakdown.map((entry: any, idx: number) => (
                        <Cell
                          key={`day-${idx}`}
                          fill={
                            entry.metGoal
                              ? "#10b981"
                              : entry.hours > 0
                              ? "#ffffff"
                              : "#262626"
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Subject Breakdown */}
            <div className="p-5 sm:p-6 rounded-3xl bg-neutral-950/70 border border-neutral-800 backdrop-blur-md flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2 mb-1">
                  <BookOpen className="w-4 h-4 text-neutral-400" />
                  <span>Subject Allocation</span>
                </h3>
                <p className="text-xs text-neutral-400 mb-4">
                  Where your deep work went this week
                </p>

                {report.subjectBreakdown.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <p className="text-xs text-neutral-500">
                      No subject sessions recorded in this week.
                    </p>
                    <Link
                      href="/timer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-black font-bold text-xs hover:bg-neutral-200"
                    >
                      <Play className="w-3.5 h-3.5 fill-black" />
                      <span>Start a Session</span>
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                    {report.subjectBreakdown.map((sub: any) => (
                      <div key={sub.name} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2 truncate">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: sub.color || "#ffffff" }}
                            />
                            <span className="font-semibold text-neutral-200 truncate">
                              {sub.name}
                            </span>
                          </div>
                          <span className="font-mono text-neutral-400 shrink-0">
                            {sub.hours}h ({sub.sharePercent}%)
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-neutral-900 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(4, sub.sharePercent)}%`,
                              backgroundColor: sub.color || "#ffffff",
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-4 mt-4 border-t border-neutral-800/80 flex items-center justify-between gap-2 print:hidden">
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="text-xs text-neutral-400 hover:text-white flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Digest</span>
                </button>
                <Link
                  href="/ai"
                  className="text-xs font-semibold text-violet-400 hover:text-violet-300 flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Ask AI Coach</span>
                </Link>
              </div>
            </div>
          </div>

          {/* AI Coach Weekly Breakdown (Spend Earned AI Credits) */}
          <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-violet-950/30 via-neutral-950 to-neutral-950 border border-violet-500/30 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2 text-white">
                  <Sparkles className="w-4 h-4 text-violet-400" />
                  <span>AI Coach Weekly Action Plan</span>
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Use your earned AI Credits to turn this week&apos;s metrics into a tailored action plan for next week.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateAiBreakdown}
                disabled={aiLoading}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs transition-all shrink-0 disabled:opacity-50 shadow-md shadow-violet-600/20"
              >
                {aiLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Coins className="w-3.5 h-3.5 text-amber-300" />
                )}
                <span>
                  {aiBreakdown ? "Regenerate Advice" : "Get AI Action Plan"} (-{AI_COSTS.WEEKLY_INSIGHT} Credits)
                </span>
              </button>
            </div>

            {aiBreakdown && (
              <div className="p-4 rounded-2xl bg-neutral-900/70 border border-neutral-800 text-xs sm:text-sm text-neutral-200 leading-relaxed">
                <FormattedContent content={aiBreakdown} />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
