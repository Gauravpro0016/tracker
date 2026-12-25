import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import Subject from "@/models/Subject";
import CreditTransaction from "@/models/CreditTransaction";
import { registerSchema } from "@/lib/validators";
import {
  generateUniqueReferralCode,
  applyReferralCode,
  REWARDS,
} from "@/lib/credits";
import {
  enforceRateLimit,
  rateLimitResponse,
  isHoneypotTriggered,
} from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "auth:register",
      limit: 6,
      windowMs: 15 * 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(rate, "Too many signup attempts. Please wait a few minutes.");
    }

    const body = await req.json().catch(() => ({}));
    if (isHoneypotTriggered(body)) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation error", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { name, username, email, password } = parsed.data;
    const rawReferralCode = typeof body.referralCode === "string" ? body.referralCode.trim() : "";

    await connectToDatabase();

    const existingEmail = await User.findOne({ email: email.toLowerCase() });
    if (existingEmail) {
      return NextResponse.json(
        { error: "An account with this email already exists" },
        { status: 409 }
      );
    }

    const existingUsername = await User.findOne({ username: username.toLowerCase() });
    if (existingUsername) {
      return NextResponse.json(
        { error: "This username is already taken" },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const referralCode = await generateUniqueReferralCode(username);

    const user = await User.create({
      name,
      username: username.toLowerCase(),
      email: email.toLowerCase(),
      passwordHash,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      onboardingCompleted: false,
      dailyGoalMinutes: 120,
      referralCode,
      aiCredits: REWARDS.STARTER_CREDITS,
      totalCreditsEarned: REWARDS.STARTER_CREDITS,
      theme: {
        preset: "black-white",
        backgroundColor: "#000000",
        textColor: "#ffffff",
        accentColor: "#ffffff",
        borderColor: "#262626",
        cardColor: "#0a0a0a",
        fontChoice: "Inter",
        timerFontSize: "7rem",
        borderRadius: 12,
        showSeconds: true,
        clockFormat: "24h",
        digitStyle: "normal",
      },
      wallpaper: {
        type: "preset",
        url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1920&q=80",
        overlayOpacity: 0.5,
        blurAmount: 0,
      },
      settings: {
        pomodoro: {
          focusMinutes: 25,
          shortBreakMinutes: 5,
          longBreakMinutes: 15,
          sessionsBeforeLongBreak: 4,
          autoStartBreaks: false,
          autoStartFocus: false,
        },
        sound: {
          enabled: true,
          soundType: "bell",
          volume: 0.7,
        },
        dailyMinimumMinutes: 15,
      },
    });

    await CreditTransaction.create({
      userId: user._id,
      amount: REWARDS.STARTER_CREDITS,
      type: "starter",
      reason: "Welcome starter AI Credits",
    });

    // Apply referral reward if signed up via referral link or code
    let referralApplied = false;
    let referralError: string | undefined;
    if (rawReferralCode) {
      const refResult = await applyReferralCode(user._id, rawReferralCode);
      referralApplied = refResult.applied;
      if (!refResult.applied) {
        referralError = refResult.error;
      }
    }

    // Create default subjects
    await Subject.insertMany([
      { userId: user._id, name: "Deep Work", color: "#ffffff", icon: "zap" },
      { userId: user._id, name: "Coding", color: "#3b82f6", icon: "code" },
      { userId: user._id, name: "Reading", color: "#10b981", icon: "book" },
      { userId: user._id, name: "Mathematics", color: "#f59e0b", icon: "sigma" },
    ]);

    const freshUser = await User.findById(user._id).lean();

    return NextResponse.json(
      {
        message: "User registered successfully",
        referralApplied,
        referralError,
        user: {
          id: user._id.toString(),
          name: user.name,
          username: user.username,
          email: user.email,
          referralCode: user.referralCode,
          aiCredits: freshUser?.aiCredits ?? user.aiCredits,
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("Register error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to register user" },
      { status: 500 }
    );
  }
}
