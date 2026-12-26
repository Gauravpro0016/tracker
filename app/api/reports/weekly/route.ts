import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import StudySession from "@/models/StudySession";
import Subject from "@/models/Subject";
import Task from "@/models/Task";
import HabitLog from "@/models/HabitLog";
import {
  calculateStreaks,
  resolveSafeTimezone,
  formatDateKeyInTimezone,
  addDaysToDateKey,
  getDayOfWeekForDateKey,
  getStartOfDayInTimezone,
  getEndOfDayInTimezone,
  getHourInTimezone,
} from "@/lib/streak";
import { isSmtpConfigured, sendWeeklyReportEmail } from "@/lib/mailer";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { getOrSetCache } from "@/lib/server-cache";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

function computeGrade(score: number): string {
  if (score >= 92) return "S";
  if (score >= 82) return "A+";
  if (score >= 70) return "A";
  if (score >= 55) return "B";
  if (score >= 35) return "C";
  return "D";
}

async function generateWeeklyReportData(user: any, weekOffset: number) {
  const userObjectId = user._id as mongoose.Types.ObjectId;
  const userTimezone = resolveSafeTimezone(user.timezone || "UTC");
  const dailyMinMinutes = user.settings?.dailyMinimumMinutes || 15;
  const dailyGoalMinutes = user.dailyGoalMinutes || 120;

  // Compute exact Monday-Sunday boundaries in the user's timezone
  const todayKey = formatDateKeyInTimezone(new Date(), userTimezone);
  const todayDow = getDayOfWeekForDateKey(todayKey); // 0=Sun, 1=Mon...6=Sat
  const diffToMon = todayDow === 0 ? -6 : 1 - todayDow;
  const weekStartStr = addDaysToDateKey(todayKey, diffToMon - weekOffset * 7);
  const weekEndStr = addDaysToDateKey(weekStartStr, 6);

  const weekStart = getStartOfDayInTimezone(weekStartStr, userTimezone);
  const weekEnd = getEndOfDayInTimezone(weekEndStr, userTimezone);

  const prevWeekStartStr = addDaysToDateKey(weekStartStr, -7);
  const prevWeekStart = getStartOfDayInTimezone(prevWeekStartStr, userTimezone);
  const prevWeekEnd = new Date(weekStart.getTime() - 1);

  const [allUserSessions, weekSessions, prevWeekSessions, completedTasksCount, habitCheckinsCount] =
    await Promise.all([
      StudySession.find({ userId: userObjectId }, { startedAt: 1, durationSeconds: 1 }).lean(),
      StudySession.find({
        userId: userObjectId,
        startedAt: { $gte: weekStart, $lte: weekEnd },
      })
        .populate("subjectId", "name color")
        .lean(),
      StudySession.find(
        {
          userId: userObjectId,
          startedAt: { $gte: prevWeekStart, $lte: prevWeekEnd },
        },
        { durationSeconds: 1 }
      ).lean(),
      Task.countDocuments({
        userId: userObjectId,
        completed: true,
        updatedAt: { $gte: weekStart, $lte: weekEnd },
      }),
      HabitLog.countDocuments({
        userId: userObjectId,
        completed: true,
        date: {
          $gte: weekStartStr,
          $lte: weekEndStr,
        },
      }),
    ]);

  const streaks = calculateStreaks(allUserSessions, userTimezone, dailyMinMinutes);

  // Build 7-day map (Mon-Sun)
  const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const dailyMap = new Map<string, { seconds: number; sessions: number }>();

  for (let i = 0; i < 7; i++) {
    const key = addDaysToDateKey(weekStartStr, i);
    dailyMap.set(key, { seconds: 0, sessions: 0 });
  }

  const subjectMap = new Map<string, { name: string; color: string; seconds: number; count: number }>();
  const hourBuckets = new Array<number>(24).fill(0);

  let totalSeconds = 0;
  let longestSessionSeconds = 0;

  for (const s of weekSessions as any[]) {
    const secs = s.durationSeconds || 0;
    totalSeconds += secs;
    if (secs > longestSessionSeconds) longestSessionSeconds = secs;

    const dt = new Date(s.startedAt);
    const dateKey = formatDateKeyInTimezone(dt, userTimezone);
    const entry = dailyMap.get(dateKey);
    if (entry) {
      entry.seconds += secs;
      entry.sessions += 1;
    }

    const hourNum = getHourInTimezone(dt, userTimezone);
    hourBuckets[hourNum] += secs;

    // Subject aggregation
    const subName = s.subjectId?.name || "General Study";
    const subColor = s.subjectId?.color || "#a3a3a3";
    const subKey = s.subjectId?._id?.toString() || "general";
    const prevSub = subjectMap.get(subKey) || { name: subName, color: subColor, seconds: 0, count: 0 };
    prevSub.seconds += secs;
    prevSub.count += 1;
    subjectMap.set(subKey, prevSub);
  }

  const dailyBreakdown: Array<{
    day: string;
    date: string;
    hours: number;
    minutes: number;
    sessions: number;
    metGoal: boolean;
  }> = [];

  let activeDaysCount = 0;
  let daysMetGoal = 0;
  let bestDay = { day: "None", date: "", hours: 0 };

  for (let i = 0; i < 7; i++) {
    const dateStr = addDaysToDateKey(weekStartStr, i);
    const stats = dailyMap.get(dateStr) || { seconds: 0, sessions: 0 };
    const minutes = Math.round(stats.seconds / 60);
    const hours = Number((stats.seconds / 3600).toFixed(2));
    const metGoal = minutes >= dailyGoalMinutes;

    if (minutes >= dailyMinMinutes) activeDaysCount++;
    if (metGoal) daysMetGoal++;
    if (hours > bestDay.hours) {
      bestDay = { day: dayNames[i], date: dateStr, hours };
    }

    dailyBreakdown.push({
      day: dayNames[i],
      date: dateStr,
      hours,
      minutes,
      sessions: stats.sessions,
      metGoal,
    });
  }

  const prevWeekSeconds = (prevWeekSessions as any[]).reduce(
    (sum, s) => sum + (s.durationSeconds || 0),
    0
  );
  const totalHours = Number((totalSeconds / 3600).toFixed(1));
  const previousWeekHours = Number((prevWeekSeconds / 3600).toFixed(1));

  let weekPercentChange = 0;
  if (prevWeekSeconds > 0) {
    weekPercentChange = Math.round(((totalSeconds - prevWeekSeconds) / prevWeekSeconds) * 100);
  } else if (totalSeconds > 0) {
    weekPercentChange = 100;
  }

  const subjectBreakdown = Array.from(subjectMap.values())
    .sort((a, b) => b.seconds - a.seconds)
    .map((s) => ({
      name: s.name,
      color: s.color,
      hours: Number((s.seconds / 3600).toFixed(2)),
      minutes: Math.round(s.seconds / 60),
      sessions: s.count,
      sharePercent: totalSeconds > 0 ? Math.round((s.seconds / totalSeconds) * 100) : 0,
    }));

  // Peak productivity hour
  let peakHourIdx = -1;
  let peakHourSecs = 0;
  hourBuckets.forEach((secs, idx) => {
    if (secs > peakHourSecs) {
      peakHourSecs = secs;
      peakHourIdx = idx;
    }
  });
  const peakHourWindow =
    peakHourIdx >= 0
      ? `${String(peakHourIdx).padStart(2, "0")}:00 – ${String((peakHourIdx + 1) % 24).padStart(2, "0")}:00`
      : "No sessions yet";

  // Consistency score (0 - 100)
  const weeklyGoalSeconds = dailyGoalMinutes * 60 * 7;
  const activeScore = (activeDaysCount / 7) * 50;
  const goalDaysScore = (daysMetGoal / 7) * 25;
  const volumeScore = Math.min(1, totalSeconds / Math.max(1, weeklyGoalSeconds)) * 25;
  const consistencyScore = Math.min(100, Math.round(activeScore + goalDaysScore + volumeScore));
  const grade = computeGrade(consistencyScore);

  const totalSessions = weekSessions.length;
  const avgSessionMinutes =
    totalSessions > 0 ? Math.round(totalSeconds / 60 / totalSessions) : 0;

  const weekLabel = `${weekStart.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: userTimezone,
  })} – ${weekEnd.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: userTimezone,
  })}`;

  const topSubjectName = subjectBreakdown[0]?.name || "General Study";

  let summaryText = "";
  if (totalSessions === 0) {
    summaryText =
      "No deep-work sessions were logged during this week. Even a single 25-minute Pomodoro block gets momentum moving!";
  } else if (weekPercentChange >= 15) {
    summaryText = `Strong momentum! You logged ${totalHours} hours across ${activeDaysCount} active days (${weekPercentChange}% higher than the prior week), leading with ${topSubjectName}. Peak focus happened around ${peakHourWindow}.`;
  } else if (activeDaysCount >= 5) {
    summaryText = `Excellent weekly consistency with ${activeDaysCount}/7 active days and ${totalHours} hours of deep focus. Keep protecting your ${streaks.currentStreak}-day streak during ${peakHourWindow}.`;
  } else {
    summaryText = `You completed ${totalHours} hours across ${totalSessions} sessions (${topSubjectName} led your week). Aim for ${dailyGoalMinutes}m daily targets on off-days to lift your Grade ${grade} score even higher.`;
  }

  return {
    weekOffset,
    weekLabel,
    startDate: weekStartStr,
    endDate: weekEndStr,
    totalHours,
    totalMinutes: Math.round(totalSeconds / 60),
    totalSessions,
    avgSessionMinutes,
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
    topSubject: subjectBreakdown[0] || null,
    dailyBreakdown,
    subjectBreakdown,
    completedTasksCount,
    habitCheckinsCount,
    currentStreak: streaks.currentStreak,
    longestStreak: streaks.longestStreak,
    summaryText,
    smtpConfigured: isSmtpConfigured(),
  };
}

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const weekOffset = Math.max(0, Math.min(52, parseInt(searchParams.get("weekOffset") || "0", 10) || 0));

    const { data: report, cacheHit } = await getOrSetCache(
      `weeklyReport:${user._id.toString()}:${weekOffset}`,
      60 * 1000,
      async () => {
        await connectToDatabase();
        void Subject;
        return generateWeeklyReportData(user, weekOffset);
      }
    );

    const safeReport =
      report && Array.isArray(report.dailyBreakdown) && typeof report.totalHours === "number"
        ? report
        : await (async () => {
            await connectToDatabase();
            void Subject;
            return generateWeeklyReportData(user, weekOffset);
          })();

    return NextResponse.json(safeReport, {
      headers: {
        "X-Cache": safeReport === report ? cacheHit : "miss",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error: any) {
    console.error("GET /api/reports/weekly error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "reports:email",
      limit: 5,
      windowMs: 15 * 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isSmtpConfigured()) {
      return NextResponse.json(
        {
          error:
            "SMTP is not configured on the server yet. Add SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS to .env.local.",
        },
        { status: 503 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawOffset = Number(body.weekOffset ?? 0);
    const weekOffset = Number.isNaN(rawOffset) ? 0 : Math.max(0, Math.min(52, Math.trunc(rawOffset)));

    await connectToDatabase();
    void Subject;

    const report = await generateWeeklyReportData(user, weekOffset);
    const origin = getSiteUrl() || req.nextUrl.origin;

    const result = await sendWeeklyReportEmail({
      to: user.email,
      name: user.name || "Scholar",
      reportUrl: `${origin}/report`,
      weekLabel: report.weekLabel,
      totalHours: report.totalHours,
      totalSessions: report.totalSessions,
      consistencyScore: report.consistencyScore,
      grade: report.grade,
      currentStreak: report.currentStreak,
      topSubject: report.topSubject?.name || "General Study",
      weekPercentChange: report.weekPercentChange,
      summaryText: report.summaryText,
    });

    if (!result.sent) {
      return NextResponse.json(
        { error: result.error || "Failed to send weekly report email" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Weekly report emailed to ${user.email}!`,
    });
  } catch (error: any) {
    console.error("POST /api/reports/weekly error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
