import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { forgotPasswordSchema } from "@/lib/validators";
import { isSmtpConfigured, sendPasswordResetEmail } from "@/lib/mailer";
import {
  enforceRateLimit,
  rateLimitResponse,
  isHoneypotTriggered,
} from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "auth:forgot",
      limit: 5,
      windowMs: 15 * 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(rate, "Too many reset requests. Please try again later.");
    }

    const body = await req.json().catch(() => ({}));
    if (isHoneypotTriggered(body)) {
      return NextResponse.json({
        success: true,
        emailSent: false,
        message:
          "If an account with that email exists, a password reset link has been sent to your email address.",
      });
    }

    const parsed = forgotPasswordSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation error", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { email } = parsed.data;
    const smtpConfigured = isSmtpConfigured();

    await connectToDatabase();
    const user = await User.findOne({ email: email.toLowerCase() });

    if (!user) {
      // Return 200 with standard response to prevent user enumeration
      return NextResponse.json({
        success: true,
        emailSent: smtpConfigured,
        smtpConfigured,
        message:
          "If an account with that email exists, a password reset link has been sent to your email address.",
      });
    }

    // Generate random 64-char hex token and store only its SHA-256 hash in MongoDB
    const resetToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(resetToken).digest("hex");
    const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour validity

    user.resetPasswordToken = tokenHash;
    user.resetPasswordExpires = expires;
    await user.save();

    const configuredBase = (process.env.NEXTAUTH_URL || "").trim().replace(/\/+$/, "");
    const origin = configuredBase || req.nextUrl.origin || "http://localhost:3000";
    const resetUrl = `${origin}/reset-password?token=${resetToken}`;

    if (smtpConfigured) {
      const delivery = await sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        resetUrl,
      });

      if (!delivery.sent) {
        return NextResponse.json(
          {
            error:
              delivery.error ||
              "Failed to send password reset email via SMTP. Please verify SMTP credentials.",
          },
          { status: 500 }
        );
      }

      console.log(
        `[AUTH] Password reset email sent via SMTP to ${user.email} (messageId: ${delivery.messageId})`
      );

      return NextResponse.json({
        success: true,
        emailSent: true,
        smtpConfigured: true,
        message:
          "If an account with that email exists, a password reset link has been sent to your email address.",
      });
    }

    // SMTP not configured fallback: do NOT expose reset link in production
    console.warn(`[AUTH][SMTP_NOT_CONFIGURED] Reset token generated for ${user.email}`);

    if (process.env.NODE_ENV !== "production") {
      return NextResponse.json({
        success: true,
        emailSent: false,
        smtpConfigured: false,
        devResetUrl: resetUrl,
        message:
          "SMTP is not configured in .env.local yet. Configure SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS to send emails.",
      });
    }

    return NextResponse.json(
      {
        error:
          "Email service is not configured on this server. Please contact support.",
      },
      { status: 503 }
    );
  } catch (error: any) {
    console.error("POST /api/auth/forgot-password error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
