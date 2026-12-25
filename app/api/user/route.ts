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
import { ensureUserReferralAndCredits, REWARDS } from "@/lib/credits";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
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

    const body = await req.json();

    if (body.name !== undefined) user.name = body.name.trim();
    if (body.username !== undefined) {
      const cleanUsername = body.username.toLowerCase().trim();
      if (cleanUsername && cleanUsername !== user.username) {
        const existing = await User.findOne({ username: cleanUsername });
        if (!existing) {
          user.username = cleanUsername;
        }
      }
    }
    if (body.bio !== undefined) user.bio = body.bio;
    if (body.avatar !== undefined) user.avatar = body.avatar;
    if (body.timezone !== undefined) user.timezone = body.timezone;
    if (body.educationLevel !== undefined) user.educationLevel = body.educationLevel;
    if (body.targetExam !== undefined) user.targetExam = body.targetExam;
    if (body.dailyGoalMinutes !== undefined) {
      const mins = Number(body.dailyGoalMinutes);
      if (!Number.isNaN(mins) && mins >= 10 && mins <= 720) {
        user.dailyGoalMinutes = mins;
      }
    }

    let onboardingBonusAwarded = 0;
    if (body.onboardingCompleted === true && !user.onboardingCompleted) {
      user.onboardingCompleted = true;
      await ensureUserReferralAndCredits(user);
      if (!body.skipOnboardingBonus) {
        user.aiCredits = (user.aiCredits ?? 0) + REWARDS.ONBOARDING_BONUS;
        user.totalCreditsEarned = (user.totalCreditsEarned ?? 0) + REWARDS.ONBOARDING_BONUS;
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

    if (body.theme !== undefined) {
      const existingTheme = user.theme && typeof (user.theme as any).toObject === "function"
        ? (user.theme as any).toObject()
        : user.theme || {};
      user.theme = { ...existingTheme, ...body.theme };
      user.markModified("theme");
    }

    if (body.wallpaper !== undefined) {
      const existingWallpaper = user.wallpaper && typeof (user.wallpaper as any).toObject === "function"
        ? (user.wallpaper as any).toObject()
        : user.wallpaper || {};
      user.wallpaper = { ...existingWallpaper, ...body.wallpaper };
      user.markModified("wallpaper");
    }

    if (body.settings !== undefined) {
      user.settings = {
        ...(user.settings || {}),
        ...body.settings,
        pomodoro: {
          ...(user.settings?.pomodoro || {}),
          ...(body.settings?.pomodoro || {}),
        },
        sound: {
          ...(user.settings?.sound || {}),
          ...(body.settings?.sound || {}),
        },
      };
      user.markModified("settings");
    }

    await user.save();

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

    await Promise.all([
      User.findByIdAndDelete(uid),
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
    ]);

    return NextResponse.json({ message: "Account deleted successfully" });
  } catch (error: any) {
    console.error("DELETE /api/user error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
