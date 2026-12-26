import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import CreditTransaction from "@/models/CreditTransaction";
import { syncUserAchievementCredits, AI_COSTS, REWARDS } from "@/lib/credits";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    // Auto-sync any newly earned achievement credits
    const syncResult = await syncUserAchievementCredits(user._id);

    const transactions = await CreditTransaction.find({ userId: user._id })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean();

    return NextResponse.json(
      {
        aiCredits: syncResult.aiCredits,
        totalCreditsEarned: syncResult.totalCreditsEarned,
        newlyUnlocked: syncResult.newlyUnlocked,
        earnedAchievementCredits: syncResult.achievementProgress.earnedAchievementCredits,
        totalPotentialCredits: syncResult.achievementProgress.totalPotentialCredits,
        costs: AI_COSTS,
        rewards: REWARDS,
        transactions,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error: any) {
    console.error("GET /api/credits error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST() {
  return GET();
}
