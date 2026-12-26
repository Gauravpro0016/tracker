import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import User from "@/models/User";
import StudySession from "@/models/StudySession";
import Task from "@/models/Task";
import Subject from "@/models/Subject";
import Habit from "@/models/Habit";
import HabitLog from "@/models/HabitLog";
import Goal from "@/models/Goal";
import PlannerItem from "@/models/PlannerItem";
import Exam from "@/models/Exam";
import CreditTransaction from "@/models/CreditTransaction";
import StudyNote from "@/models/StudyNote";
import Flashcard from "@/models/Flashcard";
import AIHistory from "@/models/AIHistory";
import StudyGroup from "@/models/StudyGroup";
import GroupMember from "@/models/GroupMember";
import GroupMessage from "@/models/GroupMessage";
import DirectConversation from "@/models/DirectConversation";
import DirectMessage from "@/models/DirectMessage";
import ChatAttachment from "@/models/ChatAttachment";
import { refreshGoogleDriveAccessToken } from "@/lib/google-drive-backup";
import { ensureUserReferralAndCredits, REWARDS } from "@/lib/credits";
import { asPlainString, stripUnsafeKeys } from "@/lib/security";
import {
  getOrSetCache,
  invalidateCacheKeysAsync,
  invalidateCachePrefixAsync,
} from "@/lib/server-cache";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
    const uid = (session?.user as any)?.id;
    if (uid) {
      const cached = await getOrSetCache<any>(`userProfile:${uid}`, 30 * 1000, async () => {
        const u = await getAuthenticatedUser(session);
        if (!u) return null;
        await ensureUserReferralAndCredits(u);
        const data = u.toObject();
        delete data.passwordHash;
        return data;
      });
      if (!cached.data) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      return NextResponse.json(cached.data, { headers: { "X-Cache": cached.cacheHit } });
    }

    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureUserReferralAndCredits(user);

    const userData = user.toObject();
    delete userData.passwordHash;
    return NextResponse.json(userData);
  } catch (error: any) {
    console.error("GET /api/user error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const previousUsername = user.username;
    const rawBody = await req.json().catch(() => ({}));
    const body = stripUnsafeKeys(rawBody || {});

    const cleanName = asPlainString(body.name, 80);
    if (cleanName !== null && cleanName.length > 0) user.name = cleanName;
    if (typeof body.username === "string") {
      const cleanUsername = body.username.toLowerCase().trim().replace(/[^a-z0-9_.-]/g, "");
      if (cleanUsername.length >= 3 && cleanUsername.length <= 32 && cleanUsername !== user.username) {
        const existing = await User.findOne({ username: cleanUsername });
        if (!existing) {
          user.username = cleanUsername;
        }
      }
    }
    const cleanBio = asPlainString(body.bio, 500);
    if (cleanBio !== null) user.bio = cleanBio;
    const cleanAvatar = asPlainString(body.avatar, 2048);
    if (cleanAvatar !== null) user.avatar = cleanAvatar;
    const cleanTz = asPlainString(body.timezone, 100);
    if (cleanTz !== null && cleanTz.length > 0) user.timezone = cleanTz;
    const cleanEdu = asPlainString(body.educationLevel, 100);
    if (cleanEdu !== null) user.educationLevel = cleanEdu;
    const cleanExam = asPlainString(body.targetExam, 120);
    if (cleanExam !== null) user.targetExam = cleanExam;
    if (body.dailyGoalMinutes !== undefined) {
      const mins = Number(body.dailyGoalMinutes);
      if (!Number.isNaN(mins) && mins >= 10 && mins <= 720) {
        user.dailyGoalMinutes = mins;
      }
    }

    let onboardingBonusAwarded = 0;
    if (body.onboardingCompleted === true && !user.onboardingCompleted) {
      await ensureUserReferralAndCredits(user);
      const shouldAwardBonus = !body.skipOnboardingBonus;
      const bonusUpdate = shouldAwardBonus
        ? {
            $set: { onboardingCompleted: true },
            $inc: {
              aiCredits: REWARDS.ONBOARDING_BONUS,
              totalCreditsEarned: REWARDS.ONBOARDING_BONUS,
            },
          }
        : { $set: { onboardingCompleted: true } };

      const atomicUser = await User.findOneAndUpdate(
        { _id: user._id, onboardingCompleted: false },
        bonusUpdate,
        { new: true }
      );

      user.onboardingCompleted = true;
      if (atomicUser && shouldAwardBonus) {
        user.aiCredits = atomicUser.aiCredits;
        user.totalCreditsEarned = atomicUser.totalCreditsEarned;
        onboardingBonusAwarded = REWARDS.ONBOARDING_BONUS;
        await CreditTransaction.create({
          userId: user._id,
          amount: REWARDS.ONBOARDING_BONUS,
          type: "onboarding",
          reason: "Completed FocusDesk onboarding setup",
        });
      }
    } else if (body.onboardingCompleted !== undefined) {
      user.onboardingCompleted = Boolean(body.onboardingCompleted);
    }

    if (body.theme !== undefined && typeof body.theme === "object" && body.theme !== null) {
      const existingTheme = user.theme && typeof (user.theme as any).toObject === "function"
        ? (user.theme as any).toObject()
        : user.theme || {};
      const nextTheme: Record<string, any> = { ...existingTheme };
      const strFields = ["preset", "backgroundColor", "textColor", "accentColor", "borderColor", "cardColor", "fontChoice", "timerFontSize"] as const;
      for (const k of strFields) {
        const val = asPlainString(body.theme[k], 64);
        if (val !== null) nextTheme[k] = val;
      }
      if (body.theme.borderRadius !== undefined) {
        const br = Number(body.theme.borderRadius);
        if (!Number.isNaN(br)) nextTheme.borderRadius = Math.max(0, Math.min(32, br));
      }
      if (body.theme.clockFormat === "12h" || body.theme.clockFormat === "24h") {
        nextTheme.clockFormat = body.theme.clockFormat;
      }
      if (body.theme.digitStyle === "normal" || body.theme.digitStyle === "flip") {
        nextTheme.digitStyle = body.theme.digitStyle;
      }
      for (const boolKey of ["showSeconds", "snowfallEnabled", "christmasMode", "newYearMode"] as const) {
        if (typeof body.theme[boolKey] === "boolean") {
          nextTheme[boolKey] = body.theme[boolKey];
        }
      }
      user.theme = nextTheme as any;
      user.markModified("theme");
    }

    if (body.wallpaper !== undefined && typeof body.wallpaper === "object" && body.wallpaper !== null) {
      const existingWallpaper = user.wallpaper && typeof (user.wallpaper as any).toObject === "function"
        ? (user.wallpaper as any).toObject()
        : user.wallpaper || {};
      const nextWallpaper: Record<string, any> = { ...existingWallpaper };
      if (["color", "gradient", "preset", "image", "video", "youtube"].includes(body.wallpaper.type)) {
        nextWallpaper.type = body.wallpaper.type;
      }
      if (typeof body.wallpaper.url === "string") {
        const trimmedUrl = body.wallpaper.url.trim();
        const lowerUrl = trimmedUrl.toLowerCase();
        if (
          !lowerUrl.startsWith("javascript:") &&
          !lowerUrl.startsWith("vbscript:") &&
          !lowerUrl.startsWith("data:text/") &&
          !lowerUrl.startsWith("data:image/svg")
        ) {
          nextWallpaper.url = trimmedUrl.slice(0, 2000000);
        }
      }
      if (body.wallpaper.overlayOpacity !== undefined) {
        const op = Number(body.wallpaper.overlayOpacity);
        if (!Number.isNaN(op)) nextWallpaper.overlayOpacity = Math.max(0, Math.min(1, op));
      }
      if (body.wallpaper.blurAmount !== undefined) {
        const bl = Number(body.wallpaper.blurAmount);
        if (!Number.isNaN(bl)) nextWallpaper.blurAmount = Math.max(0, Math.min(30, bl));
      }
      user.wallpaper = nextWallpaper as any;
      user.markModified("wallpaper");
    }

    if (body.settings !== undefined && typeof body.settings === "object" && body.settings !== null && !Array.isArray(body.settings)) {
      const existingSettings =
        user.settings && typeof (user.settings as any).toObject === "function"
          ? (user.settings as any).toObject()
          : user.settings || {};
      const cleanSettings = stripUnsafeKeys(body.settings);
      const nextSound: Record<string, any> = { ...(existingSettings.sound || {}) };
      if (cleanSettings.sound && typeof cleanSettings.sound === "object") {
        if (typeof cleanSettings.sound.enabled === "boolean") nextSound.enabled = cleanSettings.sound.enabled;
        if (typeof cleanSettings.sound.soundType === "string") nextSound.soundType = cleanSettings.sound.soundType.slice(0, 40);
        if (typeof cleanSettings.sound.volume === "number" && Number.isFinite(cleanSettings.sound.volume)) {
          nextSound.volume = Math.max(0, Math.min(1, cleanSettings.sound.volume));
        }
        if (typeof cleanSettings.sound.customSoundName === "string") {
          nextSound.customSoundName = cleanSettings.sound.customSoundName.slice(0, 120);
        }
        if (typeof cleanSettings.sound.customSoundUrl === "string") {
          const sUrl = cleanSettings.sound.customSoundUrl.trim();
          const sLower = sUrl.toLowerCase();
          if (!sLower.startsWith("javascript:") && !sLower.startsWith("vbscript:") && !sLower.startsWith("data:text/")) {
            nextSound.customSoundUrl = sUrl.slice(0, 2000000);
          }
        }
      }
      const nextPomo: Record<string, any> = { ...(existingSettings.pomodoro || {}) };
      if (cleanSettings.pomodoro && typeof cleanSettings.pomodoro === "object") {
        for (const [k, min, max] of [
          ["focusMinutes", 1, 180],
          ["shortBreakMinutes", 1, 60],
          ["longBreakMinutes", 1, 90],
          ["sessionsBeforeLongBreak", 1, 12],
        ] as const) {
          const v = Number(cleanSettings.pomodoro[k]);
          if (Number.isFinite(v)) nextPomo[k] = Math.max(min, Math.min(max, Math.round(v)));
        }
        if (typeof cleanSettings.pomodoro.autoStartBreaks === "boolean") {
          nextPomo.autoStartBreaks = cleanSettings.pomodoro.autoStartBreaks;
        }
        if (typeof cleanSettings.pomodoro.autoStartFocus === "boolean") {
          nextPomo.autoStartFocus = cleanSettings.pomodoro.autoStartFocus;
        }
      }
      const dm = Number(cleanSettings.dailyMinimumMinutes);
      user.settings = {
        ...existingSettings,
        pomodoro: nextPomo,
        sound: nextSound,
        dailyMinimumMinutes: Number.isFinite(dm)
          ? Math.max(1, Math.min(720, Math.round(dm)))
          : existingSettings.dailyMinimumMinutes ?? 15,
      } as any;
      user.markModified("settings");
    }

    await user.save();

    const uid = user._id.toString();
    const invalidations: Promise<void>[] = [
      invalidateCacheKeysAsync(
        Array.from(
          new Set([
            `userProfile:${uid}`,
            `leaderboard:user:${uid}`,
            previousUsername ? `publicProfile:${previousUsername}` : "",
            user.username ? `publicProfile:${user.username}` : "",
          ].filter(Boolean))
        )
      ),
      invalidateCachePrefixAsync(`analytics:${uid}:`),
      invalidateCachePrefixAsync(`weeklyReport:${uid}:`),
    ];
    if (
      cleanName !== null ||
      typeof body.username === "string" ||
      cleanAvatar !== null ||
      cleanTz !== null
    ) {
      invalidations.push(invalidateCachePrefixAsync("leaderboard:"));
    }
    await Promise.all(invalidations);

    const userData = user.toObject();
    delete userData.passwordHash;
    return NextResponse.json({
      ...userData,
      onboardingBonusAwarded,
    });
  } catch (error: any) {
    console.error("PATCH /api/user error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const uid = user._id.toString();
    const uname = user.username;

    // Best-effort revoke Google Drive OAuth token before deleting account
    try {
      const { accessToken } = await refreshGoogleDriveAccessToken(uid);
      await fetch(
        `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(accessToken)}`,
        { method: "POST", signal: AbortSignal.timeout(5000) }
      );
    } catch {
      // not connected or already expired
    }

    // Clean up Study Group memberships & transfer/delete owned groups
    const memberships = await GroupMember.find({ userId: uid }).lean();
    const affectedGroupIds = memberships.map((m: any) => m.groupId.toString());
    const dmConvos = await DirectConversation.find({ participants: uid }, { _id: 1 }).lean();
    const dmIds = dmConvos.map((c: any) => c._id);

    await GroupMember.deleteMany({ userId: uid });
    for (const gid of affectedGroupIds) {
      const remaining = await GroupMember.find({ groupId: gid }).sort({ joinedAt: 1 });
      if (remaining.length === 0) {
        await Promise.all([
          StudyGroup.findByIdAndDelete(gid),
          GroupMessage.deleteMany({ groupId: gid }),
          ChatAttachment.deleteMany({ scope: "group", scopeId: gid }),
        ]);
      } else {
        const g = await StudyGroup.findById(gid);
        if (g) {
          if (g.ownerId.toString() === uid) {
            remaining[0].role = "owner";
            await remaining[0].save();
            g.ownerId = remaining[0].userId;
          }
          g.memberCount = remaining.length;
          await g.save();
        }
      }
    }

    await Promise.all([
      User.findByIdAndDelete(uid),
      User.updateMany({ referredBy: uid }, { $set: { referredBy: null } }),
      StudySession.deleteMany({ userId: uid }),
      Task.deleteMany({ userId: uid }),
      Subject.deleteMany({ userId: uid }),
      Habit.deleteMany({ userId: uid }),
      HabitLog.deleteMany({ userId: uid }),
      Goal.deleteMany({ userId: uid }),
      PlannerItem.deleteMany({ userId: uid }),
      Exam.deleteMany({ userId: uid }),
      CreditTransaction.deleteMany({ userId: uid }),
      StudyNote.deleteMany({ userId: uid }),
      Flashcard.deleteMany({ userId: uid }),
      AIHistory.deleteMany({ userId: uid }),
      GroupMessage.deleteMany({ senderId: uid }),
      ChatAttachment.deleteMany({ uploaderId: uid }),
      ...(dmIds.length > 0
        ? [
            DirectMessage.deleteMany({ conversationId: { $in: dmIds } }),
            ChatAttachment.deleteMany({ scope: "dm", scopeId: { $in: dmIds } }),
            DirectConversation.deleteMany({ _id: { $in: dmIds } }),
          ]
        : []),
      invalidateCacheKeysAsync([
        `userProfile:${uid}`,
        `referrals:${uid}`,
        `leaderboard:user:${uid}`,
        uname ? `publicProfile:${uname}` : "",
        ...affectedGroupIds.map((gid) => `groupLeaderboard:${gid}`),
      ].filter(Boolean)),
      invalidateCachePrefixAsync(`analytics:${uid}:`),
      invalidateCachePrefixAsync(`weeklyReport:${uid}:`),
      invalidateCachePrefixAsync("leaderboard:"),
    ]);

    const res = NextResponse.json({ message: "Account deleted successfully" });
    // Clear NextAuth session cookies so the browser cannot reuse the deleted account's JWT
    const secure = process.env.NODE_ENV === "production";
    res.cookies.set(
      secure ? "__Secure-authjs.session-token" : "authjs.session-token",
      "",
      { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 0 }
    );
    return res;
  } catch (error: any) {
    console.error("DELETE /api/user error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
