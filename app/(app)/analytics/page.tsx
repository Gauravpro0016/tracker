"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";
import {
  Flame,
  Download,
  Calendar as CalendarIcon,
  Zap,
  FileBarChart,
  SlidersHorizontal,
  BarChart3,
  TrendingUp,
  PieChart as PieChartIcon,
  Activity,
  Grid3X3,
  RotateCcw,
} from "lucide-react";
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import HeatmapCalendar from "@/components/analytics/HeatmapCalendar";
import { formatDurationHuman } from "@/lib/utils";
import { getStorageItem, setStorageItem } from "@/lib/storage";
import { calculateStreaks } from "@/lib/streak";

type TrendChartType = "bar" | "area" | "line";
type SubjectChartType = "donut" | "pie" | "bars";
type DailyMetricType = "hours" | "sessions";

interface AnalyticsChartPrefs {
  dailyChartType: TrendChartType;
  dailyMetric: DailyMetricType;
  subjectChartType: SubjectChartType;
  hourlyChartType: TrendChartType;
  accentColor: string;
  showGrid: boolean;
  visibleCards: {
    heatmap: boolean;
    daily: boolean;
    subjects: boolean;
    hourly: boolean;
  };
}

const CHART_PREFS_KEY = "focusdesk-analytics-chart-prefs";

const DEFAULT_CHART_PREFS: AnalyticsChartPrefs = {
  dailyChartType: "bar",
  dailyMetric: "hours",
  subjectChartType: "donut",
  hourlyChartType: "bar",
  accentColor: "#ffffff",
  showGrid: false,
  visibleCards: {
    heatmap: true,
    daily: true,
    subjects: true,
    hourly: true,
  },
};

const ACCENT_CHOICES = [
  { label: "Snow", color: "#ffffff" },
  { label: "Cyan", color: "#22d3ee" },
  { label: "Violet", color: "#a78bfa" },
  { label: "Emerald", color: "#34d399" },
  { label: "Amber", color: "#fbbf24" },
];

export default function AnalyticsPage() {
  const { data: session, status: authStatus } = useSession();
  const [range, setRange] = useState<"today" | "week" | "month" | "year">("week");
  const [showOptions, setShowOptions] = useState(false);
  const [chartPrefs, setChartPrefs] = useState<AnalyticsChartPrefs>(DEFAULT_CHART_PREFS);

  useEffect(() => {
    const saved = getStorageItem<AnalyticsChartPrefs | null>(CHART_PREFS_KEY, null);
    if (saved) {
      setChartPrefs({
        ...DEFAULT_CHART_PREFS,
        ...saved,
        visibleCards: {
          ...DEFAULT_CHART_PREFS.visibleCards,
          ...(saved.visibleCards || {}),
        },
      });
    }
  }, []);

  const updateChartPrefs = (updater: (prev: AnalyticsChartPrefs) => AnalyticsChartPrefs) => {
    setChartPrefs((prev) => {
      const next = updater(prev);
      setStorageItem(CHART_PREFS_KEY, next);
      return next;
    });
  };

  const {
    data: analytics,
    isError: analyticsError,
    refetch: refetchAnalytics,
  } = useQuery({
    queryKey: [
      "analytics",
      range,
      session?.user?.email || (authStatus === "loading" ? "loading" : "guest"),
    ],
    enabled: authStatus !== "loading",
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!session?.user) {
        // Guest mode fallback using local sessions and real timezone-aware streak calculation
        const local = getStorageItem<any[]>("focusdesk-guest-sessions", []);
        const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
        const streakInfo = calculateStreaks(local, localTz);
        const history = streakInfo.historyMap || {};

        const dayCount =
          range === "today" ? 1 : range === "week" ? 7 : range === "year" ? 365 : 30;
        const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: localTz });

        const daysArray = Array.from({ length: dayCount }, (_, i) => {
          const d = new Date();
          d.setDate(d.getDate() - (dayCount - 1 - i));
          const key = d.toLocaleDateString("en-CA", { timeZone: localTz });
          const secs = history[key] || 0;
          const daySessions = local.filter((s: any) => {
            const sd = new Date(s.startedAt);
            return (
              !isNaN(sd.getTime()) &&
              sd.toLocaleDateString("en-CA", { timeZone: localTz }) === key
            );
          }).length;
          return {
            date:
              dayCount <= 7
                ? d.toLocaleDateString("en-US", { weekday: "short" })
                : key.slice(5),
            hours: Number((secs / 3600).toFixed(2)),
            sessions: daySessions,
          };
        });

        const rangeDates = new Set(
          Array.from({ length: dayCount }, (_, i) => {
            const d = new Date();
            d.setDate(d.getDate() - (dayCount - 1 - i));
            return d.toLocaleDateString("en-CA", { timeZone: localTz });
          })
        );

        const filteredSessions = local.filter((s: any) => {
          if (range === "year") return true;
          const sd = new Date(s.startedAt);
          return (
            !isNaN(sd.getTime()) &&
            rangeDates.has(sd.toLocaleDateString("en-CA", { timeZone: localTz }))
          );
        });

        const total = filteredSessions.reduce(
          (sum: number, s: any) => sum + (s.durationSeconds || 0),
          0
        );

        const subjectBuckets: Record<
          string,
          { name: string; seconds: number; color: string }
        > = {};
        const hourlyBuckets = Array.from({ length: 24 }, () => 0);

        filteredSessions.forEach((s: any) => {
          const subName = s.subjectName || s.subject || "Focus Study";
          const subColor = s.subjectColor || "#ffffff";
          if (!subjectBuckets[subName]) {
            subjectBuckets[subName] = { name: subName, seconds: 0, color: subColor };
          }
          subjectBuckets[subName].seconds += s.durationSeconds || 0;

          const sd = new Date(s.startedAt);
          if (!isNaN(sd.getTime())) {
            hourlyBuckets[sd.getHours()] += (s.durationSeconds || 0) / 3600;
          }
        });

        const subjectData = Object.values(subjectBuckets).map((b) => ({
          name: b.name,
          hours: Number((b.seconds / 3600).toFixed(2)),
          color: b.color,
        }));

        const bestEntry = Object.entries(history).sort((a, b) => b[1] - a[1])[0];
        const topSub = [...subjectData].sort((a, b) => b.hours - a.hours)[0];

        return {
          range,
          userTimezone: localTz,
          streak: streakInfo,
          stats: {
            totalHours: Number((total / 3600).toFixed(1)),
            totalSessions: filteredSessions.length,
            averageHoursPerDay: Number((total / 3600 / Math.max(1, dayCount)).toFixed(1)),
            bestDay: bestEntry
              ? { date: bestEntry[0], hours: Number((bestEntry[1] / 3600).toFixed(1)) }
              : { date: todayStr, hours: 0 },
            longestSessionSeconds: filteredSessions.reduce(
              (max: number, s: any) => Math.max(max, s.durationSeconds || 0),
              0
            ),
            topSubject: topSub || {
              name: "Focus Study",
              hours: Number((total / 3600).toFixed(1)),
            },
            thisWeekHours: Number(
              daysArray
                .slice(-7)
                .reduce((sum, d) => sum + d.hours, 0)
                .toFixed(1)
            ),
            lastWeekHours: 0,
            weekPercentChange: 0,
          },
          dailyData: daysArray,
          subjectData:
            subjectData.length > 0
              ? subjectData
              : [{ name: "Focus Study", hours: 0, color: "#ffffff" }],
          hourlyData: hourlyBuckets.map((hVal, h) => ({
            hour: `${h}:00`,
            hours: Number(hVal.toFixed(2)),
          })),
        };
      }

      const res = await fetch(`/api/analytics?range=${range}`);
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error || `Failed to load analytics (HTTP ${res.status})`);
      }
      return res.json();
    },
  });

  const handleExportCsv = () => {
    if (!session?.user) {
      const local = getStorageItem<any[]>("focusdesk-guest-sessions", []);
      const rows = [
        ["Started At", "Duration (seconds)", "Subject", "Task"].join(","),
        ...local.map((s) =>
          [
            `"${s.startedAt || ""}"`,
            s.durationSeconds || 0,
            `"${(s.subjectName || s.subject || "Focus Study").replace(/"/g, '""')}"`,
            `"${(s.task || "").replace(/"/g, '""')}"`,
          ].join(",")
        ),
      ].join("\n");
      const blob = new Blob([rows], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `focusdesk-guest-analytics-${range}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return;
    }
    window.location.href = `/api/analytics?range=${range}&export=csv`;
  };

  const streak = analytics?.streak;
  const stats = analytics?.stats;
  const dailyData = analytics?.dailyData || [];
  const subjectData = analytics?.subjectData || [];
  const hourlyData = analytics?.hourlyData || [];
  const totalSubjectHours = subjectData.reduce((sum: number, s: any) => sum + (s.hours || 0), 0);

  const renderTrendChart = (
    data: any[],
    xKey: string,
    yKey: string,
    chartType: TrendChartType,
    unitLabel: string,
    isHourly = false
  ) => {
    const accent = chartPrefs.accentColor;
    const xTickFormatter = (val: string) =>
      !isHourly && val.includes("-") ? val.slice(5) : val;

    const commonAxes = (
      <>
        {chartPrefs.showGrid && (
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
        )}
        <XAxis
          dataKey={xKey}
          tick={{ fill: "#737373", fontSize: isHourly ? 10 : 11 }}
          tickFormatter={xTickFormatter}
          interval={isHourly ? 2 : "preserveEnd"}
          axisLine={{ stroke: "#262626" }}
          tickLine={false}
        />
        <YAxis
          tick={{ fill: "#737373", fontSize: isHourly ? 10 : 11 }}
          axisLine={{ stroke: "#262626" }}
          tickLine={false}
          allowDecimals={yKey !== "sessions"}
        />
        <Tooltip
          content={({ active, payload }) => {
            if (active && payload && payload.length) {
              return (
                <div className="bg-neutral-900 border border-neutral-800 p-2.5 rounded-xl text-xs text-white shadow-xl">
                  <p className="font-semibold">{payload[0].payload[xKey]}</p>
                  <p className="font-mono text-neutral-300">
                    {payload[0].value} {unitLabel}
                  </p>
                </div>
              );
            }
            return null;
          }}
        />
      </>
    );

    if (chartType === "area") {
      return (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id={`grad-${xKey}-${yKey}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={accent} stopOpacity={0.35} />
                <stop offset="95%" stopColor={accent} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            {commonAxes}
            <Area
              type="monotone"
              dataKey={yKey}
              stroke={accent}
              strokeWidth={2}
              fill={`url(#grad-${xKey}-${yKey})`}
            />
          </AreaChart>
        </ResponsiveContainer>
      );
    }

    if (chartType === "line") {
      return (
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            {commonAxes}
            <Line
              type="monotone"
              dataKey={yKey}
              stroke={accent}
              strokeWidth={2.2}
              dot={{ r: 3, fill: accent, strokeWidth: 0 }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      );
    }

    return (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          {commonAxes}
          <Bar
            dataKey={yKey}
            radius={isHourly ? [4, 4, 0, 0] : [6, 6, 0, 0]}
            fill={accent}
          />
        </BarChart>
      </ResponsiveContainer>
    );
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16 animate-fade-in text-white">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            Study Analytics &amp; Streaks
          </h1>
          <p className="text-xs text-neutral-400">
            Detailed insights into your focus hours, routines, and customizable charts
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Range filter buttons */}
          <div className="flex items-center p-1 bg-neutral-900 border border-neutral-800 rounded-xl">
            {(["today", "week", "month", "year"] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                  range === r
                    ? "bg-white text-black shadow"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowOptions((o) => !o)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-colors shrink-0 ${
              showOptions
                ? "bg-white text-black border-white font-semibold"
                : "bg-neutral-900 hover:bg-neutral-800 border-neutral-800 text-neutral-200"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Chart Options</span>
          </button>

          {/* Weekly Study Report Link */}
          <Link
            href="/report"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-neutral-200 text-xs font-bold text-black transition-colors shrink-0"
            title="Open Weekly Study Report"
          >
            <FileBarChart className="w-3.5 h-3.5" />
            <span>Weekly Report</span>
          </Link>

          {/* Export CSV button */}
          <button
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-medium text-neutral-300 hover:text-white transition-colors shrink-0"
            title="Download study data as CSV"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>
        </div>
      </div>

      {/* Expandable Chart Customization Panel */}
      {showOptions && (
        <div className="p-4 sm:p-5 rounded-3xl bg-neutral-950/85 border border-white/[0.12] backdrop-blur-xl shadow-xl space-y-4 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Customize Analytics Charts
              </h3>
              <p className="text-[11px] text-neutral-400">
                Choose chart styles, metrics, accent colors, and visible panels (saved automatically)
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setChartPrefs(DEFAULT_CHART_PREFS);
                setStorageItem(CHART_PREFS_KEY, DEFAULT_CHART_PREFS);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] text-neutral-300 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            {/* Accent Color Picker */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-neutral-400 block">
                Chart Accent Color
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {ACCENT_CHOICES.map((c) => (
                  <button
                    key={c.color}
                    type="button"
                    onClick={() => updateChartPrefs((p) => ({ ...p, accentColor: c.color }))}
                    className={`px-2 py-1 rounded-lg border text-[11px] flex items-center gap-1.5 transition-all ${
                      chartPrefs.accentColor === c.color
                        ? "border-white bg-white/[0.1] text-white font-semibold"
                        : "border-white/[0.08] bg-white/[0.02] text-neutral-400 hover:text-white"
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/20"
                      style={{ backgroundColor: c.color }}
                    />
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Daily Metric */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-neutral-400 block">
                Daily Trend Metric
              </span>
              <div className="flex items-center p-1 rounded-xl bg-black/50 border border-white/[0.08] w-fit">
                {(["hours", "sessions"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updateChartPrefs((p) => ({ ...p, dailyMetric: m }))}
                    className={`px-3 py-1 rounded-lg capitalize text-xs transition-colors ${
                      chartPrefs.dailyMetric === m
                        ? "bg-white text-black font-semibold"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Gridlines */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-neutral-400 block">
                Chart Gridlines
              </span>
              <button
                type="button"
                onClick={() => updateChartPrefs((p) => ({ ...p, showGrid: !p.showGrid }))}
                className={`px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  chartPrefs.showGrid
                    ? "bg-white text-black border-white font-semibold"
                    : "bg-black/40 border-white/[0.08] text-neutral-300 hover:text-white"
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5" />
                <span>{chartPrefs.showGrid ? "Gridlines On" : "Gridlines Off"}</span>
              </button>
            </div>

            {/* Section Visibility */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-neutral-400 block">
                Visible Panels
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: "heatmap", label: "Heatmap" },
                    { key: "daily", label: "Daily" },
                    { key: "subjects", label: "Subjects" },
                    { key: "hourly", label: "Hourly" },
                  ] as const
                ).map((item) => {
                  const active = chartPrefs.visibleCards[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() =>
                        updateChartPrefs((p) => ({
                          ...p,
                          visibleCards: {
                            ...p.visibleCards,
                            [item.key]: !p.visibleCards[item.key],
                          },
                        }))
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] transition-colors ${
                        active
                          ? "bg-white/[0.12] border-white/25 text-white font-semibold"
                          : "bg-black/30 border-white/[0.06] text-neutral-500 hover:text-neutral-300"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Error state if analytics request fails */}
      {analyticsError && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-3 text-xs text-rose-200">
          <span>Could not load latest analytics and streak data. Please try again.</span>
          <button
            type="button"
            onClick={() => refetchAnalytics()}
            className="px-3 py-1.5 rounded-lg bg-white text-black font-semibold hover:bg-neutral-200 transition-colors shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Streak Details Card */}
      <div className="p-4 sm:p-6 rounded-3xl bg-neutral-950/70 border border-neutral-800 backdrop-blur-md shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-5 sm:gap-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
            <Flame className="w-8 h-8 text-amber-500 fill-amber-500" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-2xl font-bold tracking-tight text-white">
                {streak?.currentStreak || 0} Day Streak
              </h2>
              {streak?.todayQualified && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-semibold">
                  Today Completed
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-400 mt-0.5">
              Target: study at least {streak?.dailyMinimumMinutes || 15} minutes each day to maintain momentum.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-t md:border-t-0 md:border-l border-neutral-800 pt-4 md:pt-0 md:pl-6">
          <div>
            <span className="text-[10px] text-neutral-500 uppercase tracking-wider block font-semibold">
              Current
            </span>
            <span className="text-lg font-bold font-mono text-amber-400">
              {streak?.currentStreak || 0}d
            </span>
          </div>
          <div>
            <span className="text-[10px] text-neutral-500 uppercase tracking-wider block font-semibold">
              Longest
            </span>
            <span className="text-lg font-bold font-mono text-white">
              {streak?.longestStreak || 0}d
            </span>
          </div>
          <div>
            <span className="text-[10px] text-neutral-500 uppercase tracking-wider block font-semibold">
              Total Days
            </span>
            <span className="text-lg font-bold font-mono text-white">
              {streak?.totalStudyDays || 0}d
            </span>
          </div>
        </div>
      </div>

      {/* GitHub-style 12-Month Heatmap Calendar */}
      {chartPrefs.visibleCards.heatmap && (
        <div className="p-4 sm:p-6 rounded-3xl bg-neutral-950/70 border border-neutral-800 backdrop-blur-md shadow-xl">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-neutral-400" />
                <span>Annual Activity Heatmap</span>
              </h3>
              <p className="text-xs text-neutral-400">
                Your study consistency across the last 365 days
              </p>
            </div>
          </div>
          <HeatmapCalendar
            historyMap={streak?.historyMap || {}}
            userTimezone={
              analytics?.userTimezone ||
              (typeof Intl !== "undefined"
                ? Intl.DateTimeFormat().resolvedOptions().timeZone
                : "UTC")
            }
          />
        </div>
      )}

      {/* 6 Summary Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
        <div className="p-3.5 sm:p-4 rounded-2xl bg-neutral-950/60 border border-neutral-800">
          <span className="text-[10px] text-neutral-500 uppercase block font-semibold mb-1">
            Total Hours
          </span>
          <span className="text-xl font-bold font-mono text-white">
            {stats?.totalHours || 0}h
          </span>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-neutral-950/60 border border-neutral-800">
          <span className="text-[10px] text-neutral-500 uppercase block font-semibold mb-1">
            Avg / Day
          </span>
          <span className="text-xl font-bold font-mono text-white">
            {stats?.averageHoursPerDay || 0}h
          </span>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-neutral-950/60 border border-neutral-800">
          <span className="text-[10px] text-neutral-500 uppercase block font-semibold mb-1">
            Best Day
          </span>
          <span className="text-base font-bold font-mono text-white truncate block">
            {stats?.bestDay?.hours ? `${stats.bestDay.hours}h` : "—"}
          </span>
          <span className="text-[9px] text-neutral-500 truncate block">
            {stats?.bestDay?.date || ""}
          </span>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-neutral-950/60 border border-neutral-800">
          <span className="text-[10px] text-neutral-500 uppercase block font-semibold mb-1">
            Longest Session
          </span>
          <span className="text-base font-bold font-mono text-white block">
            {stats?.longestSessionSeconds
              ? formatDurationHuman(stats.longestSessionSeconds)
              : "—"}
          </span>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-neutral-950/60 border border-neutral-800">
          <span className="text-[10px] text-neutral-500 uppercase block font-semibold mb-1">
            Total Sessions
          </span>
          <span className="text-xl font-bold font-mono text-white">
            {stats?.totalSessions || 0}
          </span>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-neutral-950/60 border border-neutral-800">
          <span className="text-[10px] text-neutral-500 uppercase block font-semibold mb-1">
            Top Subject
          </span>
          <span className="text-xs font-bold text-white truncate block">
            {stats?.topSubject?.name || "General"}
          </span>
          <span className="text-[10px] text-neutral-500 block font-mono">
            {stats?.topSubject?.hours || 0}h studied
          </span>
        </div>
      </div>

      {/* Main Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily Study Trend Chart */}
        {chartPrefs.visibleCards.daily && (
          <div className="min-w-0 p-4 sm:p-6 rounded-3xl bg-neutral-950/60 border border-neutral-800 backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-bold text-white">
                  {chartPrefs.dailyMetric === "hours"
                    ? "Study Hours per Day"
                    : "Sessions per Day"}
                </h3>
                <span className="text-[11px] text-neutral-400 capitalize">{range} View</span>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="flex items-center p-0.5 rounded-lg bg-black/50 border border-white/[0.08] text-[11px]">
                  {(
                    [
                      { id: "bar", label: "Bar", icon: BarChart3 },
                      { id: "area", label: "Area", icon: Activity },
                      { id: "line", label: "Line", icon: TrendingUp },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateChartPrefs((p) => ({ ...p, dailyChartType: opt.id }))
                        }
                        className={`px-2 py-1 rounded-md flex items-center gap-1 transition-colors ${
                          chartPrefs.dailyChartType === opt.id
                            ? "bg-white text-black font-semibold"
                            : "text-neutral-400 hover:text-white"
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span className="hidden sm:inline">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    updateChartPrefs((p) => ({
                      ...p,
                      dailyMetric: p.dailyMetric === "hours" ? "sessions" : "hours",
                    }))
                  }
                  className="px-2 py-1 rounded-lg bg-black/50 border border-white/[0.08] text-[11px] text-neutral-300 hover:text-white capitalize"
                  title="Switch between Hours and Sessions"
                >
                  {chartPrefs.dailyMetric}
                </button>
              </div>
            </div>

            <div className="h-52 sm:h-64 w-full min-w-0">
              {renderTrendChart(
                dailyData,
                "date",
                chartPrefs.dailyMetric,
                chartPrefs.dailyChartType,
                chartPrefs.dailyMetric === "hours" ? "hours" : "sessions",
                false
              )}
            </div>
          </div>
        )}

        {/* Subject Distribution Card */}
        {chartPrefs.visibleCards.subjects && (
          <div className="min-w-0 p-4 sm:p-6 rounded-3xl bg-neutral-950/60 border border-neutral-800 backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-bold text-white">Subject Distribution</h3>
                <span className="text-[11px] text-neutral-400">Share of Focus</span>
              </div>

              <div className="flex items-center p-0.5 rounded-lg bg-black/50 border border-white/[0.08] text-[11px]">
                {(
                  [
                    { id: "donut", label: "Donut", icon: PieChartIcon },
                    { id: "pie", label: "Pie", icon: PieChartIcon },
                    { id: "bars", label: "Bars", icon: BarChart3 },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateChartPrefs((p) => ({ ...p, subjectChartType: opt.id }))
                      }
                      className={`px-2 py-1 rounded-md flex items-center gap-1 transition-colors ${
                        chartPrefs.subjectChartType === opt.id
                          ? "bg-white text-black font-semibold"
                          : "text-neutral-400 hover:text-white"
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {subjectData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-xs text-neutral-500">
                No subject data logged for this period.
              </div>
            ) : chartPrefs.subjectChartType === "bars" ? (
              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {subjectData.map((sub: any) => {
                  const pct =
                    totalSubjectHours > 0
                      ? Math.round((sub.hours / totalSubjectHours) * 100)
                      : 0;
                  return (
                    <div
                      key={sub.name}
                      className="p-2.5 rounded-xl bg-neutral-900/45 border border-neutral-800/60 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-neutral-200 truncate">
                          {sub.name}
                        </span>
                        <span className="font-mono text-neutral-400 shrink-0">
                          {sub.hours}h ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-white/[0.06] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: sub.color || chartPrefs.accentColor,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-center gap-4 h-auto sm:h-64">
                <div className="h-56 sm:h-full w-full sm:w-1/2">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={subjectData}
                        dataKey="hours"
                        nameKey="name"
                        innerRadius={chartPrefs.subjectChartType === "donut" ? 50 : 0}
                        outerRadius={80}
                        paddingAngle={chartPrefs.subjectChartType === "donut" ? 3 : 1}
                      >
                        {subjectData.map((entry: any, index: number) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={entry.color || "#ffffff"}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            return (
                              <div className="bg-neutral-900 border border-neutral-800 p-2 rounded-xl text-xs text-white">
                                <p className="font-semibold">{payload[0].name}</p>
                                <p className="font-mono text-neutral-400">
                                  {payload[0].value} hours
                                </p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* Subject Legend List */}
                <div className="w-full sm:w-1/2 space-y-2 max-h-52 overflow-y-auto pr-1">
                  {subjectData.map((sub: any) => (
                    <div
                      key={sub.name}
                      className="flex items-center justify-between text-xs p-2 rounded-xl bg-neutral-900/40 border border-neutral-800/60"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: sub.color || "#ffffff" }}
                        />
                        <span className="truncate text-neutral-200">{sub.name}</span>
                      </div>
                      <span className="font-mono text-neutral-400 font-medium shrink-0">
                        {sub.hours}h
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Hourly Productivity (0-23 hours) */}
        {chartPrefs.visibleCards.hourly && (
          <div className="lg:col-span-2 min-w-0 p-4 sm:p-6 rounded-3xl bg-neutral-950/60 border border-neutral-800 backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Zap className="w-4 h-4 text-amber-400" />
                  <span>Productivity by Hour of Day</span>
                </h3>
                <p className="text-xs text-neutral-400">
                  Discover when your brain is most productive
                </p>
              </div>

              <div className="flex items-center p-0.5 rounded-lg bg-black/50 border border-white/[0.08] text-[11px]">
                {(
                  [
                    { id: "bar", label: "Bar", icon: BarChart3 },
                    { id: "area", label: "Area", icon: Activity },
                    { id: "line", label: "Line", icon: TrendingUp },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateChartPrefs((p) => ({ ...p, hourlyChartType: opt.id }))
                      }
                      className={`px-2 py-1 rounded-md flex items-center gap-1 transition-colors ${
                        chartPrefs.hourlyChartType === opt.id
                          ? "bg-white text-black font-semibold"
                          : "text-neutral-400 hover:text-white"
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-52 w-full">
              {renderTrendChart(
                hourlyData,
                "hour",
                "hours",
                chartPrefs.hourlyChartType,
                "hours logged",
                true
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

