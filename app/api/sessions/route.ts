import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import StudySession from "@/models/StudySession";
import Subject from "@/models/Subject";
import { createSessionSchema } from "@/lib/validators";
import { syncUserAchievementCredits } from "@/lib/credits";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { invalidateCachePrefixAsync, invalidateCacheKeysAsync } from "@/lib/server-cache";
import { isValidObjectId } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const parsedLimit = parseInt(searchParams.get("limit") || "50", 10);
    const parsedPage = parseInt(searchParams.get("page") || "1", 10);
    const limit = Number.isNaN(parsedLimit) ? 50 : Math.max(1, Math.min(100, parsedLimit));
    const page = Number.isNaN(parsedPage) ? 1 : Math.max(1, parsedPage);
    const subjectId = searchParams.get("subjectId");

    void Subject;
    await connectToDatabase();

    const query: any = { userId: user._id.toString() };
    if (subjectId && isValidObjectId(subjectId)) {
      query.subjectId = subjectId;
    }

    const sessions = await StudySession.find(query)
      .sort({ startedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("subjectId", "name color icon")
      .lean();

    return NextResponse.json(sessions);
  } catch (error: any) {
    console.error("GET /api/sessions error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "sessions:post",
      limit: 40,
      windowMs: 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = createSessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation error", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const startedAtDate = new Date(parsed.data.startedAt);
    const endedAtDate = new Date(parsed.data.endedAt);
    if (
      Number.isNaN(startedAtDate.getTime()) ||
      Number.isNaN(endedAtDate.getTime()) ||
      endedAtDate.getTime() < startedAtDate.getTime()
    ) {
      return NextResponse.json(
        { error: "Invalid session start or end timestamp" },
        { status: 400 }
      );
    }

    void Subject;
    await connectToDatabase();

    let validSubjectId: string | null = null;
    if (parsed.data.subjectId && isValidObjectId(parsed.data.subjectId)) {
      const owned = await Subject.exists({
        _id: parsed.data.subjectId,
        userId: user._id,
      });
      if (owned) validSubjectId = parsed.data.subjectId;
    }

    const newSession = await StudySession.create({
      userId: user._id.toString(),
      subjectId: validSubjectId,
      task: parsed.data.task,
      mode: parsed.data.mode,
      durationSeconds: parsed.data.durationSeconds,
      startedAt: startedAtDate,
      endedAt: endedAtDate,
      notes: parsed.data.notes || "",
    });

    const populated = await StudySession.findById(newSession._id).populate(
      "subjectId",
      "name color icon"
    );

    // Sync unlocked achievements and award AI credits automatically
    let newlyUnlocked: any[] = [];
    let aiCredits: number | undefined;
    try {
      const creditSync = await syncUserAchievementCredits(user._id);
      newlyUnlocked = creditSync.newlyUnlocked;
      aiCredits = creditSync.aiCredits;
    } catch (creditErr) {
      console.warn("Achievement credit sync failed:", creditErr);
    }

    const sessionObj = populated ? populated.toObject() : newSession.toObject();
    const uid = user._id.toString();
    await Promise.all([
      invalidateCacheKeysAsync([
        `userProfile:${uid}`,
        `leaderboard:user:${uid}`,
        `leaderboard:user:${uid}:today`,
        `leaderboard:user:${uid}:week`,
        `leaderboard:user:${uid}:month`,
        `leaderboard:user:${uid}:all`,
        `analytics:${uid}:today`,
        `analytics:${uid}:week`,
        `analytics:${uid}:month`,
        `analytics:${uid}:year`,
        `analytics:${uid}:all`,
        `weeklyReport:${uid}:0`,
        `weeklyReport:${uid}:1`,
        `weeklyReport:${uid}:2`,
        `weeklyReport:${uid}:3`,
        `weeklyReport:${uid}:4`,
        `leaderboard:today:50`,
        `leaderboard:week:50`,
        `leaderboard:month:50`,
        `leaderboard:all:50`,
        user.username ? `publicProfile:${user.username}` : "",
      ].filter(Boolean)),
      invalidateCachePrefixAsync("leaderboard:"),
      invalidateCachePrefixAsync(`analytics:${uid}:`),
      invalidateCachePrefixAsync(`weeklyReport:${uid}:`),
    ]);
    return NextResponse.json(
      {
        ...sessionObj,
        newlyUnlocked,
        aiCredits,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("POST /api/sessions error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

