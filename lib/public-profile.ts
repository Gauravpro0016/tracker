import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import StudySession from "@/models/StudySession";
import Subject from "@/models/Subject";
import { calculateStreaks } from "@/lib/streak";
import { calculateAchievementsProgress } from "@/lib/achievements";
import { getOrSetCache } from "@/lib/server-cache";

export interface PublicProfileData {
  user: {
    id: string;
    name: string;
    username: string;
    avatar: string;
    bio: string;
    educationLevel: string;
    targetExam: string;
    createdAt: string | Date;
  };
  stats: {
    totalHours: number;
    totalSessions: number;
    currentStreak: number;
    longestStreak: number;
    rank: {
      title: string;
      level: number;
      color: string;
    };
  };
  achievements: ReturnType<typeof calculateAchievementsProgress>;
  topSubjects: Array<{
    name: string;
    color: string;
    hours: number;
  }>;
}

export function normalizePublicUsername(input: string): string {
  let decoded = input;
  try {
    decoded = decodeURIComponent(input);
  } catch {
    decoded = input;
  }
  return decoded.trim().replace(/^@+/, "").toLowerCase();
}

export function isValidPublicUsername(username: string): boolean {
  return /^[a-z0-9_.-]{2,40}$/.test(username);
}

function isValidProfilePayload(val: any): val is PublicProfileData {
  return Boolean(
    val &&
      typeof val === "object" &&
      val.user &&
      typeof val.user.username === "string" &&
      val.stats &&
      typeof val.stats.totalHours === "number" &&
      typeof val.stats.currentStreak === "number"
  );
}

async function fetchPublicProfileFromMongo(
  rawUsername: string
): Promise<PublicProfileData | null> {
  await connectToDatabase();

  const user = await User.findOne(
    { username: rawUsername },
    {
      name: 1,
      username: 1,
      avatar: 1,
      bio: 1,
      educationLevel: 1,
      targetExam: 1,
      timezone: 1,
      settings: 1,
      createdAt: 1,
    }
  ).lean();

  if (!user) {
    return null;
  }

  const sessions = await StudySession.find(
    { userId: user._id },
    { startedAt: 1, durationSeconds: 1, subjectId: 1 }
  ).lean();

  const userTimezone = user.timezone || "UTC";
  const dailyMin = (user as any).settings?.dailyMinimumMinutes || 15;
  const streakInfo = calculateStreaks(sessions, userTimezone, dailyMin);

  const totalSeconds = sessions.reduce(
    (sum: number, s: any) => sum + (s.durationSeconds || 0),
    0
  );
  const totalHours = Number((totalSeconds / 3600).toFixed(1));
  const totalSessions = sessions.length;
  const longestStreak = streakInfo.longestStreak || streakInfo.currentStreak || 0;

  const achievementsData = calculateAchievementsProgress({
    totalHours,
    currentStreak: streakInfo.currentStreak,
    longestStreak,
    totalSessions,
  });

  const subjectMap: Record<string, number> = {};
  sessions.forEach((s: any) => {
    const subId = s.subjectId ? s.subjectId.toString() : "general";
    subjectMap[subId] = (subjectMap[subId] || 0) + (s.durationSeconds || 0);
  });

  const subjectIds = Object.keys(subjectMap).filter(
    (id) => id !== "general" && mongoose.Types.ObjectId.isValid(id)
  );
  const subjects =
    subjectIds.length > 0
      ? await Subject.find({ _id: { $in: subjectIds } }, { name: 1, color: 1 }).lean()
      : [];

  const subjectDetailsMap = new Map(subjects.map((sub: any) => [sub._id.toString(), sub]));

  const topSubjects = Object.entries(subjectMap)
    .map(([id, seconds]) => {
      if (id === "general") {
        return {
          name: "General Study",
          color: "#ffffff",
          hours: Number((seconds / 3600).toFixed(1)),
        };
      }
      const sub = subjectDetailsMap.get(id);
      return {
        name: sub ? sub.name : "Other",
        color: sub ? sub.color : "#a3a3a3",
        hours: Number((seconds / 3600).toFixed(1)),
      };
    })
    .sort((a, b) => b.hours - a.hours)
    .slice(0, 5);

  const rank =
    totalHours >= 200
      ? { title: "Grandmaster Scholar", level: 5, color: "text-amber-400" }
      : totalHours >= 100
      ? { title: "Deep Work Virtuoso", level: 4, color: "text-purple-400" }
      : totalHours >= 50
      ? { title: "Dedicated Scholar", level: 3, color: "text-sky-400" }
      : totalHours >= 20
      ? { title: "Consistent Learner", level: 2, color: "text-emerald-400" }
      : { title: "Focused Initiate", level: 1, color: "text-neutral-400" };

  return {
    user: {
      id: user._id.toString(),
      name: user.name,
      username: user.username,
      avatar: user.avatar || "",
      bio: user.bio || "",
      educationLevel: user.educationLevel || "",
      targetExam: user.targetExam || "",
      createdAt: user.createdAt instanceof Date ? user.createdAt.toISOString() : user.createdAt,
    },
    stats: {
      totalHours,
      totalSessions,
      currentStreak: streakInfo.currentStreak,
      longestStreak,
      rank,
    },
    achievements: achievementsData,
    topSubjects,
  };
}

/**
 * Fetches a scholar's public profile using cache-aside:
 * checks L1 + Redis first, and on a miss fetches from MongoDB and caches in Redis for subsequent requests.
 */
export async function getPublicProfileData(
  username: string
): Promise<{ data: PublicProfileData | null; cacheHit: "l1" | "redis" | "miss" }> {
  const rawUsername = normalizePublicUsername(username);
  if (!rawUsername || !isValidPublicUsername(rawUsername)) {
    return { data: null, cacheHit: "miss" };
  }

  const res = await getOrSetCache<PublicProfileData | null>(
    `publicProfile:${rawUsername}`,
    60 * 1000,
    () => fetchPublicProfileFromMongo(rawUsername)
  );

  // Guard against malformed cached shapes by falling back to fresh MongoDB query
  if (res.data !== null && !isValidProfilePayload(res.data)) {
    const fresh = await fetchPublicProfileFromMongo(rawUsername);
    return { data: fresh, cacheHit: "miss" };
  }

  return res;
}
