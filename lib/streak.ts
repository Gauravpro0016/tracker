// Timezone-aware streak and calendar date helpers (safe on both Node and browser)
export interface StreakResult {
  currentStreak: number;
  longestStreak: number;
  totalStudyDays: number;
  todayStudiedSeconds: number;
  todayQualified: boolean;
  dailyMinimumMinutes: number;
  historyMap: Record<string, number>; // dateString YYYY-MM-DD -> totalSeconds
}

const DATE_KEY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function resolveSafeTimezone(tz?: string): string {
  const candidate = (tz || "UTC").trim() || "UTC";
  try {
    new Date().toLocaleDateString("en-CA", { timeZone: candidate });
    return candidate;
  } catch {
    return "UTC";
  }
}

export function formatDateKeyInTimezone(
  date: Date,
  timeZone: string = "UTC"
): string {
  const safeTz = resolveSafeTimezone(timeZone);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value || "1970";
  const m = parts.find((p) => p.type === "month")?.value || "01";
  const d = parts.find((p) => p.type === "day")?.value || "01";
  return `${y}-${m}-${d}`;
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const match = DATE_KEY_REGEX.exec(dateKey);
  if (!match) return dateKey;
  const dt = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + deltaDays)
  );
  return dt.toISOString().slice(0, 10);
}

/** Returns 0 (Sun) through 6 (Sat) for a YYYY-MM-DD calendar key. */
export function getDayOfWeekForDateKey(dateKey: string): number {
  const match = DATE_KEY_REGEX.exec(dateKey);
  if (!match) return 0;
  return new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  ).getUTCDay();
}

function getTimezoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);

  const getNum = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value || 0);
  const year = getNum("year");
  const month = getNum("month");
  const day = getNum("day");
  const hour = getNum("hour") % 24;
  const minute = getNum("minute");
  const second = getNum("second");

  const tzAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  return tzAsUtc - date.getTime();
}

/** Returns the exact UTC Date representing 00:00:00.000 of `dateKey` in `timeZone`. */
export function getStartOfDayInTimezone(
  dateKey: string,
  timeZone: string = "UTC"
): Date {
  const safeTz = resolveSafeTimezone(timeZone);
  const match = DATE_KEY_REGEX.exec(dateKey);
  if (!match) return new Date(dateKey);
  const utcMidnight = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    0,
    0,
    0,
    0
  );
  const offset1 = getTimezoneOffsetMs(new Date(utcMidnight), safeTz);
  const candidate1 = new Date(utcMidnight - offset1);
  // Refinement pass handles DST boundaries accurately
  const offset2 = getTimezoneOffsetMs(candidate1, safeTz);
  return new Date(utcMidnight - offset2);
}

/** Returns the exact UTC Date representing 23:59:59.999 of `dateKey` in `timeZone`. */
export function getEndOfDayInTimezone(
  dateKey: string,
  timeZone: string = "UTC"
): Date {
  const nextStart = getStartOfDayInTimezone(addDaysToDateKey(dateKey, 1), timeZone);
  return new Date(nextStart.getTime() - 1);
}

export function getHourInTimezone(date: Date, timeZone: string = "UTC"): number {
  const safeTz = resolveSafeTimezone(timeZone);
  const hourStr = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTz,
    hour: "2-digit",
    hour12: false,
  }).format(date);
  const h = parseInt(hourStr, 10);
  return Number.isNaN(h) ? 0 : h % 24;
}

export function calculateStreaks(
  sessions: Array<{ startedAt: Date | string; durationSeconds: number }>,
  userTimezone: string = "UTC",
  dailyMinimumMinutes: number = 15
): StreakResult {
  const safeTimezone = resolveSafeTimezone(userTimezone);
  const dailyMinimumSeconds = dailyMinimumMinutes * 60;
  const historyMap: Record<string, number> = {};

  // Group seconds by YYYY-MM-DD in the user's timezone
  sessions.forEach((session) => {
    const d = new Date(session.startedAt);
    if (isNaN(d.getTime())) return;

    const dateStr = formatDateKeyInTimezone(d, safeTimezone);
    historyMap[dateStr] = (historyMap[dateStr] || 0) + (session.durationSeconds || 0);
  });

  // Determine today and yesterday in user's timezone using pure calendar math (DST-safe)
  const todayStr = formatDateKeyInTimezone(new Date(), safeTimezone);
  const yesterdayStr = addDaysToDateKey(todayStr, -1);

  const todayStudiedSeconds = historyMap[todayStr] || 0;
  const todayQualified = todayStudiedSeconds >= dailyMinimumSeconds;

  // Active study dates: any day where user logged at least 5 seconds of focus
  const studyDates = Object.keys(historyMap)
    .filter((dateStr) => historyMap[dateStr] >= 5)
    .sort(); // ascending YYYY-MM-DD

  const studySet = new Set(studyDates);
  const totalStudyDays = studyDates.length;

  let currentStreak = 0;
  let cursorKey: string | null = null;

  if (studySet.has(todayStr)) {
    cursorKey = todayStr;
  } else if (studySet.has(yesterdayStr)) {
    // Yesterday was studied; today is still in progress (grace period)
    cursorKey = yesterdayStr;
  }

  if (cursorKey) {
    while (studySet.has(cursorKey)) {
      currentStreak++;
      cursorKey = addDaysToDateKey(cursorKey, -1);
    }
  }

  // Calculate longest streak across history
  let longestStreak = 0;
  if (studyDates.length > 0) {
    let currentRun = 1;
    longestStreak = 1;

    for (let i = 1; i < studyDates.length; i++) {
      if (addDaysToDateKey(studyDates[i - 1], 1) === studyDates[i]) {
        currentRun++;
        if (currentRun > longestStreak) {
          longestStreak = currentRun;
        }
      } else {
        currentRun = 1;
      }
    }
  }

  if (currentStreak > longestStreak) {
    longestStreak = currentStreak;
  }

  return {
    currentStreak,
    longestStreak,
    totalStudyDays,
    todayStudiedSeconds,
    todayQualified,
    dailyMinimumMinutes,
    historyMap,
  };
}
