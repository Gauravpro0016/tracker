import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import StudySession from "@/models/StudySession";
import Subject from "@/models/Subject";
import mongoose from "mongoose";
import {
  calculateStreaks,
  resolveSafeTimezone,
  formatDateKeyInTimezone,
  addDaysToDateKey,
  getStartOfDayInTimezone,
  getEndOfDayInTimezone,
} from "@/lib/streak";
import { getCachedAsync, setCachedAsync } from "@/lib/server-cache";

export const dynamic = "force-dynamic";

function isValidAnalyticsPayload(val: any): boolean {
  return Boolean(
    val &&
      typeof val === "object" &&
      val.streak &&
      typeof val.streak.historyMap === "object" &&
      val.streak.historyMap !== null &&
      Array.isArray(val.dailyData) &&
      val.stats &&
      typeof val.stats.totalHours === "number"
  );
}

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const rawRange = searchParams.get("range") || "week"; // today, week, month, year, all, custom
    const range =
      rawRange === "today" ||
      rawRange === "week" ||
      rawRange === "month" ||
      rawRange === "year" ||
      rawRange === "all" ||
      rawRange === "custom"
        ? rawRange
        : "week";
    const customFrom = searchParams.get("from");
    const customTo = searchParams.get("to");
    const exportCsv = searchParams.get("export") === "csv";
    const skipCache = searchParams.get("refresh") === "1";

    const cacheKey =
      !exportCsv && !skipCache && range !== "custom"
        ? `analytics:${user._id.toString()}:${range}`
        : null;
    if (cacheKey) {
      const cached = await getCachedAsync<any>(cacheKey);
      if (isValidAnalyticsPayload(cached)) {
        return NextResponse.json(cached, {
          headers: {
            "X-Cache": "hit",
            "Cache-Control": "private, no-store",
          },
        });
      }
    }

    void Subject;
    await connectToDatabase();

    const userTimezone = resolveSafeTimezone(user.timezone || "UTC");
    const dailyMinMinutes = user.settings?.dailyMinimumMinutes || 15;
    const userObjectId = user._id as mongoose.Types.ObjectId;

    // Fetch all sessions for streak calculation, heatmap, and lifetime metrics
    const allUserSessions = await StudySession.find(
      { userId: userObjectId },
      { startedAt: 1, durationSeconds: 1 }
    ).lean();

    const streakInfo = calculateStreaks(allUserSessions, userTimezone, dailyMinMinutes);

    // Determine exact calendar date range in user's timezone
    const now = new Date();
    const todayKey = formatDateKeyInTimezone(now, userTimezone);
    let startKey = todayKey;
    let endKey = todayKey;
    let startDate = getStartOfDayInTimezone(todayKey, userTimezone);
    let endDate = getEndOfDayInTimezone(todayKey, userTimezone);

    if (range === "today") {
      startKey = todayKey;
      endKey = todayKey;
      startDate = getStartOfDayInTimezone(startKey, userTimezone);
      endDate = now;
    } else if (range === "week") {
      startKey = addDaysToDateKey(todayKey, -6);
      endKey = todayKey;
      startDate = getStartOfDayInTimezone(startKey, userTimezone);
      endDate = getEndOfDayInTimezone(endKey, userTimezone);
    } else if (range === "month") {
      startKey = addDaysToDateKey(todayKey, -29);
      endKey = todayKey;
      startDate = getStartOfDayInTimezone(startKey, userTimezone);
      endDate = getEndOfDayInTimezone(endKey, userTimezone);
    } else if (range === "year") {
      startKey = addDaysToDateKey(todayKey, -364);
      endKey = todayKey;
      startDate = getStartOfDayInTimezone(startKey, userTimezone);
      endDate = getEndOfDayInTimezone(endKey, userTimezone);
    } else if (range === "all") {
      if (allUserSessions.length > 0) {
        let minTime = now.getTime();
        for (const s of allUserSessions) {
          const t = new Date(s.startedAt).getTime();
          if (!Number.isNaN(t) && t < minTime) minTime = t;
        }
        startKey = formatDateKeyInTimezone(new Date(minTime), userTimezone);
      } else {
        startKey = addDaysToDateKey(todayKey, -29);
      }
      endKey = todayKey;
      startDate = getStartOfDayInTimezone(startKey, userTimezone);
      endDate = getEndOfDayInTimezone(endKey, userTimezone);
    } else if (range === "custom" && customFrom && customTo) {
      const fromDate = new Date(customFrom);
      const toDate = new Date(customTo);
      if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime()) || fromDate > toDate) {
        return NextResponse.json({ error: "Invalid custom date range" }, { status: 400 });
      }
      const maxSpanMs = 366 * 24 * 60 * 60 * 1000;
      if (toDate.getTime() - fromDate.getTime() > maxSpanMs) {
        return NextResponse.json({ error: "Custom range cannot exceed 366 days" }, { status: 400 });
      }
      startDate = fromDate;
      endDate = toDate;
      startKey = formatDateKeyInTimezone(fromDate, userTimezone);
      endKey = formatDateKeyInTimezone(toDate, userTimezone);
    }

    const matchFilter: any = {
      userId: userObjectId,
      startedAt: { $gte: startDate, $lte: endDate },
    };

    // CSV export
    if (exportCsv) {
      const exportSessions = await StudySession.find(matchFilter)
        .sort({ startedAt: -1 })
        .populate("subjectId", "name")
        .lean();

      const csvSafe = (val: string) => {
        const s = String(val ?? "").replace(/"/g, '""');
        return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      };

      let csv = "Date,Started At,Ended At,Subject,Task,Duration (Minutes),Mode\n";
      exportSessions.forEach((s: any) => {
        const subName = csvSafe(s.subjectId?.name || "General");
        const mins = ((s.durationSeconds / 3600) * 60).toFixed(1);
        const taskSafe = csvSafe(s.task || "");
        const started = new Date(s.startedAt);
        const ended = new Date(s.endedAt);
        csv += `"${started.toLocaleDateString("en-CA", { timeZone: userTimezone })}", "${started.toLocaleTimeString("en-US", { timeZone: userTimezone })}", "${ended.toLocaleTimeString("en-US", { timeZone: userTimezone })}", "${subName}", "${taskSafe}", ${mins}, "${csvSafe(s.mode)}"\n`;
      });

      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="focusdesk-export-${range}.csv"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    // 1. Daily Aggregation Pipeline
    const dailyAggregation = await StudySession.aggregate([
      { $match: matchFilter },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: "$startedAt",
              timezone: userTimezone,
            },
          },
          totalSeconds: { $sum: "$durationSeconds" },
          sessionsCount: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const dailyData: Array<{ date: string; hours: number; sessions: number }> = [];
    const dayMap = new Map<string, { totalSeconds: number; sessionsCount: number }>();
    let totalSecondsInRange = 0;
    let totalSessionsInRange = 0;
    let bestDayObj = { date: "None", hours: 0 };

    dailyAggregation.forEach((item) => {
      dayMap.set(item._id, item);
      totalSecondsInRange += item.totalSeconds || 0;
      totalSessionsInRange += item.sessionsCount || 0;
      const itemHours = Number(((item.totalSeconds || 0) / 3600).toFixed(2));
      if (itemHours > bestDayObj.hours) {
        bestDayObj = { date: item._id, hours: itemHours };
      }
    });

    // Cap chart fill to max 366 consecutive calendar days (DST-safe)
    const earliestChartKey = addDaysToDateKey(endKey, -365);
    let cursorKey = startKey < earliestChartKey ? earliestChartKey : startKey;
    while (cursorKey <= endKey) {
      const found = dayMap.get(cursorKey);
      dailyData.push({
        date: cursorKey,
        hours: found ? Number((found.totalSeconds / 3600).toFixed(2)) : 0,
        sessions: found ? found.sessionsCount : 0,
      });
      cursorKey = addDaysToDateKey(cursorKey, 1);
    }

    // 2. Subject Distribution Pipeline
    const subjectAggregation = await StudySession.aggregate([
      { $match: matchFilter },
      {
        $group: {
          _id: "$subjectId",
          totalSeconds: { $sum: "$durationSeconds" },
          count: { $sum: 1 },
        },
      },
      { $sort: { totalSeconds: -1 } },
    ]);

    const subjectIds = subjectAggregation
      .map((s) => s._id)
      .filter((id) => id && mongoose.Types.ObjectId.isValid(id.toString()));
    const subjects =
      subjectIds.length > 0
        ? await Subject.find({ _id: { $in: subjectIds }, userId: userObjectId }).lean()
        : [];
    const subjectMap = new Map(subjects.map((s: any) => [s._id.toString(), s]));

    const subjectData = subjectAggregation.map((s) => {
      const sub = s._id ? subjectMap.get(s._id.toString()) : null;
      return {
        id: s._id ? s._id.toString() : "unassigned",
        name: sub ? sub.name : "General / No Subject",
        color: sub ? sub.color : "#737373",
        hours: Number((s.totalSeconds / 3600).toFixed(2)),
        seconds: s.totalSeconds,
        count: s.count,
      };
    });

    // 3. Hourly Productivity Pipeline (0-23 hours in userTimezone)
    const hourlyAggregation = await StudySession.aggregate([
      { $match: matchFilter },
      {
        $group: {
          _id: {
            $hour: {
              date: "$startedAt",
              timezone: userTimezone,
            },
          },
          totalSeconds: { $sum: "$durationSeconds" },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const hourlyMap = new Map(hourlyAggregation.map((h) => [h._id, h.totalSeconds]));
    const hourlyData = Array.from({ length: 24 }, (_, hour) => ({
      hour: `${hour.toString().padStart(2, "0")}:00`,
      hours: Number(((hourlyMap.get(hour) || 0) / 3600).toFixed(2)),
    }));

    // 4. Rolling 7-day Comparison (in userTimezone boundaries)
    const thisWeekStart = getStartOfDayInTimezone(addDaysToDateKey(todayKey, -6), userTimezone);
    const thisWeekEnd = getEndOfDayInTimezone(todayKey, userTimezone);
    const lastWeekStart = getStartOfDayInTimezone(addDaysToDateKey(todayKey, -13), userTimezone);

    const [thisWeekSum, lastWeekSum, maxSession] = await Promise.all([
      StudySession.aggregate([
        {
          $match: {
            userId: userObjectId,
            startedAt: { $gte: thisWeekStart, $lte: thisWeekEnd },
          },
        },
        { $group: { _id: null, total: { $sum: "$durationSeconds" } } },
      ]),
      StudySession.aggregate([
        {
          $match: {
            userId: userObjectId,
            startedAt: { $gte: lastWeekStart, $lt: thisWeekStart },
          },
        },
        { $group: { _id: null, total: { $sum: "$durationSeconds" } } },
      ]),
      StudySession.findOne(matchFilter).sort({ durationSeconds: -1 }).lean(),
    ]);

    const thisWeekSeconds = thisWeekSum[0]?.total || 0;
    const lastWeekSeconds = lastWeekSum[0]?.total || 0;
    let weekPercentChange = 0;
    if (lastWeekSeconds > 0) {
      weekPercentChange = Math.round(
        ((thisWeekSeconds - lastWeekSeconds) / lastWeekSeconds) * 100
      );
    } else if (thisWeekSeconds > 0) {
      weekPercentChange = 100;
    }

    const longestSessionSeconds = maxSession?.durationSeconds || 0;
    const totalHoursInRange = Number((totalSecondsInRange / 3600).toFixed(1));
    const avgHoursPerDay =
      dailyData.length > 0
        ? Number((totalHoursInRange / dailyData.length).toFixed(1))
        : 0;

    // Lifetime stats from all sessions
    const lifetimeSeconds = allUserSessions.reduce(
      (sum, s) => sum + (s.durationSeconds || 0),
      0
    );
    const lifetimeHours = Number((lifetimeSeconds / 3600).toFixed(1));
    const lifetimeSessions = allUserSessions.length;

    const payload = {
      range,
      userTimezone,
      streak: streakInfo,
      stats: {
        totalHours: totalHoursInRange,
        totalSessions: totalSessionsInRange,
        lifetimeHours,
        lifetimeSessions,
        averageHoursPerDay: avgHoursPerDay,
        bestDay: bestDayObj,
        longestSessionSeconds,
        topSubject: subjectData[0] || null,
        thisWeekHours: Number((thisWeekSeconds / 3600).toFixed(1)),
        lastWeekHours: Number((lastWeekSeconds / 3600).toFixed(1)),
        weekPercentChange,
      },
      dailyData,
      subjectData,
      hourlyData,
    };

    if (cacheKey) {
      await setCachedAsync(cacheKey, payload, 30 * 1000);
    }

    return NextResponse.json(payload, {
      headers: {
        "X-Cache": "miss",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error: any) {
    console.error("GET /api/analytics error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
