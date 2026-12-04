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

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();
    await ensureUserReferralAndCredits(user);

    const referredUsers = await User.find({ referredBy: user._id })
      .select("name username avatar createdAt")
      .sort({ createdAt: -1 })
      .limit(25)
      .lean();

    const origin =
      req.nextUrl.origin || process.env.NEXTAUTH_URL || "https://focusdesk.app";

    return NextResponse.json({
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
    });
  } catch (error: any) {
    console.error("GET /api/referrals error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const code = (body.referralCode || "").trim();

    if (!code) {
      return NextResponse.json({ error: "Referral code is required" }, { status: 400 });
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
