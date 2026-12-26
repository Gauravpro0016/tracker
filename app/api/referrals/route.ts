import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import {
  ensureUserReferralAndCredits,
  applyReferralCode,
  REWARDS,
} from "@/lib/credits";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { getOrSetCache } from "@/lib/server-cache";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const origin = getSiteUrl() || req.nextUrl.origin;

    const { data: payload, cacheHit } = await getOrSetCache(
      `referrals:${user._id.toString()}`,
      45 * 1000,
      async () => {
        await connectToDatabase();
        await ensureUserReferralAndCredits(user);

        const referredUsers = await User.find({ referredBy: user._id })
          .select("name username avatar createdAt")
          .sort({ createdAt: -1 })
          .limit(25)
          .lean();

        return {
          referralCode: user.referralCode,
          referralLink: `${origin}/register?ref=${user.referralCode}`,
          referralCount: user.referralCount || referredUsers.length,
          alreadyReferred: Boolean(user.referredBy),
          aiCredits: user.aiCredits ?? REWARDS.STARTER_CREDITS,
          creditsEarnedFromReferrals:
            (user.referralCount || referredUsers.length) * REWARDS.REFERRER_BONUS,
          rewards: {
            referrerBonus: REWARDS.REFERRER_BONUS,
            referredBonus: REWARDS.REFERRED_BONUS,
          },
          referredUsers: referredUsers.map((u: any) => ({
            id: u._id.toString(),
            name: u.name,
            username: u.username,
            avatar: u.avatar || "",
            joinedAt: u.createdAt,
          })),
        };
      }
    );

    return NextResponse.json(payload, { headers: { "X-Cache": cacheHit } });
  } catch (error: any) {
    console.error("GET /api/referrals error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "referrals:post",
      limit: 15,
      windowMs: 15 * 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const rawCode = typeof body.referralCode === "string" ? body.referralCode.trim().toUpperCase() : "";
    const code = rawCode.replace(/[^A-Z0-9_-]/g, "");

    if (!code || code !== rawCode || code.length > 32) {
      return NextResponse.json({ error: "Invalid referral code" }, { status: 400 });
    }

    const result = await applyReferralCode(user._id, code);
    if (!result.applied) {
      return NextResponse.json(
        { error: result.error || "Could not apply referral code" },
        { status: 400 }
      );
    }

    const updatedUser = await User.findById(user._id).lean();

    return NextResponse.json({
      success: true,
      bonusReceived: result.referredBonus,
      aiCredits: updatedUser?.aiCredits,
      message: `Referral applied! You earned +${result.referredBonus} AI Credits.`,
    });
  } catch (error: any) {
    console.error("POST /api/referrals error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
