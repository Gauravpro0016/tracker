import crypto from "crypto";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import User, { IUser } from "@/models/User";
import StudySession from "@/models/StudySession";
import CreditTransaction from "@/models/CreditTransaction";
import { calculateStreaks } from "@/lib/streak";
import { calculateAchievementsProgress, Achievement } from "@/lib/achievements";
import { AI_COSTS, REWARDS } from "@/lib/credit-constants";
import { invalidateCacheKeysAsync } from "@/lib/server-cache";

export { AI_COSTS, REWARDS };

export function buildReferralCodeCandidate(seed: string): string {
  const clean = seed.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 6) || "FOCUS";
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `${clean}-${suffix}`;
}

export async function generateUniqueReferralCode(seed: string): Promise<string> {
  await connectToDatabase();
  for (let i = 0; i < 6; i++) {
    const candidate = buildReferralCodeCandidate(seed);
    const exists = await User.exists({ referralCode: candidate });
    if (!exists) return candidate;
  }
  return `FD-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

/**
 * Ensures an existing user document has referralCode and initialized aiCredits.
 */
export async function ensureUserReferralAndCredits(user: IUser): Promise<IUser> {
  let dirty = false;

  if (!user.referralCode) {
    user.referralCode = await generateUniqueReferralCode(user.username || user.name || "FD");
    dirty = true;
  }

  if (typeof user.aiCredits !== "number") {
    user.aiCredits = REWARDS.STARTER_CREDITS;
    dirty = true;
  }

  if (typeof user.totalCreditsEarned !== "number") {
    user.totalCreditsEarned = Math.max(REWARDS.STARTER_CREDITS, user.aiCredits);
    dirty = true;
  }

  if (typeof user.referralCount !== "number") {
    user.referralCount = 0;
    dirty = true;
  }

  if (!Array.isArray(user.unlockedAchievementRewards)) {
    user.unlockedAchievementRewards = [];
    dirty = true;
  }

  if (dirty) {
    await user.save();
  }

  return user;
}

/**
 * Syncs unlocked achievement badges with AI Credit payouts atomically.
 * Returns any newly unlocked achievements + updated balance.
 */
export async function syncUserAchievementCredits(userId: string | mongoose.Types.ObjectId): Promise<{
  newlyUnlocked: Array<{ id: string; title: string; creditsReward: number; tier: string }>;
  aiCredits: number;
  totalCreditsEarned: number;
  achievementProgress: ReturnType<typeof calculateAchievementsProgress>;
}> {
  await connectToDatabase();

  const user = await User.findById(userId);
  if (!user) {
    throw new Error("User not found");
  }

  await ensureUserReferralAndCredits(user);

  const sessions = await StudySession.find(
    { userId: user._id },
    { startedAt: 1, durationSeconds: 1 }
  ).lean();

  const totalSeconds = sessions.reduce((acc, s: any) => acc + (s.durationSeconds || 0), 0);
  const totalHours = Number((totalSeconds / 3600).toFixed(1));
  const totalSessions = sessions.length;

  const userTimezone = user.timezone || "UTC";
  const dailyMin = user.settings?.dailyMinimumMinutes || 15;
  const streaks = calculateStreaks(sessions, userTimezone, dailyMin);

  const achievementProgress = calculateAchievementsProgress({
    totalHours,
    currentStreak: streaks.currentStreak,
    longestStreak: streaks.longestStreak,
    totalSessions,
    referralCount: user.referralCount || 0,
  });

  const unlockedNow = achievementProgress.achievements.filter((a) => a.unlocked);
  const alreadyRewarded = new Set(user.unlockedAchievementRewards || []);
  const pendingRewards: Achievement[] = unlockedNow.filter((a) => !alreadyRewarded.has(a.id));

  const newlyUnlocked: Array<{ id: string; title: string; creditsReward: number; tier: string }> = [];

  for (const ach of pendingRewards) {
    // Atomic update ensures each achievement ID can only be rewarded once even under concurrent calls
    const updated = await User.findOneAndUpdate(
      {
        _id: user._id,
        unlockedAchievementRewards: { $ne: ach.id },
      },
      {
        $addToSet: { unlockedAchievementRewards: ach.id },
        $inc: {
          aiCredits: ach.creditsReward,
          totalCreditsEarned: ach.creditsReward,
        },
      },
      { new: true }
    );

    if (updated) {
      await CreditTransaction.create({
        userId: user._id,
        amount: ach.creditsReward,
        type: "achievement",
        reason: `Unlocked achievement: ${ach.title}`,
        meta: { achievementId: ach.id, tier: ach.tier },
      });

      newlyUnlocked.push({
        id: ach.id,
        title: ach.title,
        creditsReward: ach.creditsReward,
        tier: ach.tier,
      });
    }
  }

  const freshUser = await User.findById(user._id).lean();
  if (newlyUnlocked.length > 0) {
    await invalidateCacheKeysAsync([
      `userProfile:${user._id.toString()}`,
      user.username ? `publicProfile:${user.username}` : "",
    ].filter(Boolean));
  }

  return {
    newlyUnlocked,
    aiCredits: freshUser?.aiCredits ?? user.aiCredits,
    totalCreditsEarned: freshUser?.totalCreditsEarned ?? user.totalCreditsEarned,
    achievementProgress,
  };
}

/**
 * Checks whether an authenticated user has enough AI credits before calling Gemini.
 */
export async function checkUserCredits(
  userId: string | mongoose.Types.ObjectId,
  requiredAmount: number
): Promise<{ hasEnough: boolean; currentCredits: number }> {
  await connectToDatabase();
  const existing = await User.findById(userId);
  if (!existing) {
    return { hasEnough: false, currentCredits: 0 };
  }
  await ensureUserReferralAndCredits(existing);
  const currentCredits = existing.aiCredits ?? 0;
  return {
    hasEnough: currentCredits >= requiredAmount,
    currentCredits,
  };
}

/**
 * Atomically deduct AI credits when an authenticated user calls an AI endpoint.
 */
export async function consumeAICredits(
  userId: string | mongoose.Types.ObjectId,
  amount: number,
  reason: string,
  meta?: Record<string, any>
): Promise<{ ok: boolean; remainingCredits: number }> {
  await connectToDatabase();

  const existing = await User.findById(userId);
  if (!existing) {
    return { ok: false, remainingCredits: 0 };
  }
  await ensureUserReferralAndCredits(existing);

  const updated = await User.findOneAndUpdate(
    { _id: existing._id, aiCredits: { $gte: amount } },
    { $inc: { aiCredits: -amount } },
    { new: true }
  );

  if (!updated) {
    return { ok: false, remainingCredits: existing.aiCredits || 0 };
  }

  await CreditTransaction.create({
    userId: existing._id,
    amount: -amount,
    type: "usage",
    reason,
    meta: meta || {},
  });

  await invalidateCacheKeysAsync([`userProfile:${existing._id.toString()}`]);

  return { ok: true, remainingCredits: updated.aiCredits };
}

/**
 * Applies a referral code to a newly created user and rewards both parties.
 */
export async function applyReferralCode(
  newUserId: string | mongoose.Types.ObjectId,
  rawCode: string
): Promise<{ applied: boolean; error?: string; referrerBonus?: number; referredBonus?: number }> {
  const cleanCode = rawCode.trim().toUpperCase();
  if (!cleanCode) {
    return { applied: false, error: "Referral code is empty" };
  }

  await connectToDatabase();

  const newUser = await User.findById(newUserId);
  if (!newUser) {
    return { applied: false, error: "User not found" };
  }

  if (newUser.referredBy) {
    return { applied: false, error: "Referral reward already applied to this account" };
  }

  const normalizedUsername = rawCode.trim().replace(/^@/, "").toLowerCase();
  const referrer = await User.findOne({
    $or: [{ referralCode: cleanCode }, { username: normalizedUsername }],
  });
  if (!referrer) {
    return { applied: false, error: "Invalid referral code" };
  }

  if (referrer._id.toString() === newUser._id.toString()) {
    return { applied: false, error: "You cannot refer yourself" };
  }

  if (referrer.referredBy && referrer.referredBy.toString() === newUser._id.toString()) {
    return { applied: false, error: "Circular referral is not allowed" };
  }

  await ensureUserReferralAndCredits(referrer);
  await ensureUserReferralAndCredits(newUser);

  // Atomically mark newUser as referred and award welcome referral bonus
  const updatedNewUser = await User.findOneAndUpdate(
    { _id: newUser._id, referredBy: null },
    {
      $set: { referredBy: referrer._id },
      $inc: {
        aiCredits: REWARDS.REFERRED_BONUS,
        totalCreditsEarned: REWARDS.REFERRED_BONUS,
      },
    },
    { new: true }
  );

  if (!updatedNewUser) {
    return { applied: false, error: "Referral reward already claimed" };
  }

  await User.findByIdAndUpdate(referrer._id, {
    $inc: {
      referralCount: 1,
      aiCredits: REWARDS.REFERRER_BONUS,
      totalCreditsEarned: REWARDS.REFERRER_BONUS,
    },
  });

  await Promise.all([
    CreditTransaction.create({
      userId: newUser._id,
      amount: REWARDS.REFERRED_BONUS,
      type: "referral",
      reason: `Welcome referral bonus (invited by @${referrer.username})`,
      meta: { referrerId: referrer._id.toString(), referralCode: cleanCode },
    }),
    CreditTransaction.create({
      userId: referrer._id,
      amount: REWARDS.REFERRER_BONUS,
      type: "referral",
      reason: `Referral reward: @${newUser.username} joined FocusDesk`,
      meta: { referredUserId: newUser._id.toString(), referralCode: cleanCode },
    }),
  ]);

  // Trigger referral achievement rewards for referrer
  await syncUserAchievementCredits(referrer._id);
  await invalidateCacheKeysAsync([
    `userProfile:${newUser._id.toString()}`,
    `userProfile:${referrer._id.toString()}`,
    `referrals:${referrer._id.toString()}`,
    `referrals:${newUser._id.toString()}`,
  ]);

  return {
    applied: true,
    referrerBonus: REWARDS.REFERRER_BONUS,
    referredBonus: REWARDS.REFERRED_BONUS,
  };
}
