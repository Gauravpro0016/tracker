"use client";

import React, { useMemo, useState } from "react";
import {
  resolveSafeTimezone,
  formatDateKeyInTimezone,
  addDaysToDateKey,
  getDayOfWeekForDateKey,
} from "@/lib/streak";

interface HeatmapCalendarProps {
  historyMap: Record<string, number>; // date YYYY-MM-DD -> durationSeconds
  userTimezone?: string;
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

interface HeatmapDay {
  dateStr: string;
  seconds: number;
  dayOfWeek: number;
  isToday: boolean;
  isPlaceholder?: boolean;
}

export default function HeatmapCalendar({
  historyMap = {},
  userTimezone = "UTC",
}: HeatmapCalendarProps) {
  const [hoveredDay, setHoveredDay] = useState<{ date: string; seconds: number } | null>(null);

  const { weeks, monthLabels, activeDaysCount, totalHoursLastYear } = useMemo(() => {
    const safeTz = resolveSafeTimezone(userTimezone);
    const todayKey = formatDateKeyInTimezone(new Date(), safeTz);
    const startKey = addDaysToDateKey(todayKey, -364); // 365 days inclusive
    const leadingBlanks = getDayOfWeekForDateKey(startKey); // 0=Sun..6=Sat

    const cells: HeatmapDay[] = [];
    for (let b = 0; b < leadingBlanks; b++) {
      cells.push({
        dateStr: `pad-${b}`,
        seconds: 0,
        dayOfWeek: b,
        isToday: false,
        isPlaceholder: true,
      });
    }

    let activeDays = 0;
    let totalSecs = 0;
    for (let i = 364; i >= 0; i--) {
      const dateStr = addDaysToDateKey(todayKey, -i);
      const seconds = Number(historyMap?.[dateStr] || 0);
      if (seconds > 0) {
        activeDays++;
        totalSecs += seconds;
      }
      cells.push({
        dateStr,
        seconds,
        dayOfWeek: getDayOfWeekForDateKey(dateStr),
        isToday: dateStr === todayKey,
      });
    }

    const groupedWeeks: HeatmapDay[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      groupedWeeks.push(cells.slice(i, i + 7));
    }

    const labels: Array<{ weekIndex: number; label: string }> = [];
    let lastMonth = -1;
    groupedWeeks.forEach((week, idx) => {
      const firstReal = week.find((d) => !d.isPlaceholder);
      if (!firstReal) return;
      const monthIdx = Number(firstReal.dateStr.slice(5, 7)) - 1;
      if (monthIdx !== lastMonth && monthIdx >= 0 && monthIdx < 12) {
        labels.push({ weekIndex: idx, label: MONTH_NAMES[monthIdx] });
        lastMonth = monthIdx;
      }
    });

    return {
      weeks: groupedWeeks,
      monthLabels: labels,
      activeDaysCount: activeDays,
      totalHoursLastYear: Number((totalSecs / 3600).toFixed(1)),
    };
  }, [historyMap, userTimezone]);

  const getColor = (seconds: number) => {
    if (seconds <= 0) return "bg-neutral-900 border-neutral-800/80";
    if (seconds < 1800) return "bg-neutral-700 border-neutral-600"; // < 30 mins
    if (seconds < 5400) return "bg-neutral-500 border-neutral-400"; // 30m - 1.5 hrs
    if (seconds < 10800) return "bg-neutral-300 border-neutral-200"; // 1.5h - 3 hrs
    return "bg-white border-white"; // 3+ hrs
  };

  const formatStudyTime = (seconds: number) => {
    if (seconds <= 0) return "0 min";
    if (seconds < 60) return `${seconds}s`;
    const mins = Math.round(seconds / 60);
    if (mins < 60) return `${mins} min`;
    const hrs = (seconds / 3600).toFixed(1);
    return `${hrs}h (${mins}m)`;
  };

  return (
    <div className="w-full overflow-x-auto pb-2 select-none touch-pan-x overscroll-x-contain">
      <div className="min-w-[740px]">
        {/* Dynamic month labels aligned to week columns */}
        <div className="relative h-4 mb-1.5 text-[10px] text-neutral-500">
          {monthLabels.map((m, idx) => (
            <span
              key={`${m.label}-${m.weekIndex}-${idx}`}
              className="absolute top-0"
              style={{ left: `${m.weekIndex * 16}px` }}
            >
              {m.label}
            </span>
          ))}
        </div>

        {/* Heatmap Grid (Sun–Sat aligned columns) */}
        <div className="flex gap-1">
          {weeks.map((week, wIndex) => (
            <div key={wIndex} className="flex flex-col gap-1">
              {week.map((day) =>
                day.isPlaceholder ? (
                  <div key={day.dateStr} className="w-3 h-3 opacity-0" aria-hidden="true" />
                ) : (
                  <div
                    key={day.dateStr}
                    onClick={() => setHoveredDay({ date: day.dateStr, seconds: day.seconds })}
                    onMouseEnter={() => setHoveredDay({ date: day.dateStr, seconds: day.seconds })}
                    onMouseLeave={() => setHoveredDay(null)}
                    className={`w-3 h-3 rounded-[3px] border transition-transform hover:scale-125 active:scale-125 cursor-pointer ${getColor(
                      day.seconds
                    )} ${day.isToday ? "ring-1 ring-white/60 ring-offset-1 ring-offset-neutral-950" : ""}`}
                    title={`${day.dateStr}${day.isToday ? " (Today)" : ""}: ${formatStudyTime(day.seconds)}`}
                  />
                )
              )}
            </div>
          ))}
        </div>

        {/* Legend, Summary & Hovered Detail */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-400 mt-3 px-1">
          <div>
            {hoveredDay ? (
              <span className="text-white font-mono">
                {hoveredDay.date}:{" "}
                <span className="font-bold text-white">{formatStudyTime(hoveredDay.seconds)}</span>
              </span>
            ) : (
              <span className="text-neutral-500">
                <span className="text-neutral-300 font-mono font-semibold">{activeDaysCount}</span>{" "}
                active days ·{" "}
                <span className="text-neutral-300 font-mono font-semibold">{totalHoursLastYear}h</span>{" "}
                in the last 365 days
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-neutral-500">
            <span>Less</span>
            <div className="w-2.5 h-2.5 rounded-[2px] bg-neutral-900 border border-neutral-800" title="0 min" />
            <div className="w-2.5 h-2.5 rounded-[2px] bg-neutral-700" title="< 30 min" />
            <div className="w-2.5 h-2.5 rounded-[2px] bg-neutral-500" title="30 min - 1.5 hrs" />
            <div className="w-2.5 h-2.5 rounded-[2px] bg-neutral-300" title="1.5 hrs - 3 hrs" />
            <div className="w-2.5 h-2.5 rounded-[2px] bg-white" title="3+ hrs" />
            <span>More</span>
          </div>
        </div>
      </div>
    </div>
  );
}
