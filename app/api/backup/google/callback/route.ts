import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { encryptServerSecret, verifyOAuthState } from "@/lib/group-crypto";
import { getGoogleDriveRedirectUri } from "@/lib/google-drive-backup";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const backUrl = (status: string) => {
    const res = NextResponse.redirect(
      new URL(`/profile?tab=backup&drive=${encodeURIComponent(status)}`, origin)
    );
    // Always clear single-use OAuth nonce cookie on callback completion
    res.cookies.set("fd_drive_oauth_nonce", "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/backup/google/callback",
      maxAge: 0,
    });
    return res;
  };

  try {
    const errorParam = req.nextUrl.searchParams.get("error");
    if (errorParam) return backUrl("cancelled");

    const code = req.nextUrl.searchParams.get("code") || "";
    const state = req.nextUrl.searchParams.get("state") || "";
    const expectedNonce = req.cookies.get("fd_drive_oauth_nonce")?.value || "";
    if (!code || !state || !expectedNonce) return backUrl("invalid_callback");

    const stateUserId = verifyOAuthState(state, expectedNonce);
    if (!stateUserId) return backUrl("expired_state");

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user || user._id.toString() !== stateUserId) {
      return backUrl("unauthorized");
    }

    const redirectUri = getGoogleDriveRedirectUri(origin);
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(15000),
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID || "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    const tokenJson = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenJson.access_token) {
      console.error("Google Drive token exchange failed:", tokenJson?.error || tokenRes.status);
      return backUrl("token_error");
    }

    if (!tokenJson.refresh_token) {
      return backUrl("no_refresh_token");
    }

    let driveEmail = "";
    try {
      const infoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        signal: AbortSignal.timeout(10000),
      });
      if (infoRes.ok) {
        const info = await infoRes.json();
        driveEmail = typeof info?.email === "string" ? info.email : "";
      }
    } catch {
      // non-fatal
    }

    const wrapped = encryptServerSecret(tokenJson.refresh_token);

    await connectToDatabase();
    await User.findByIdAndUpdate(user._id, {
      $set: {
        "googleDriveBackup.connected": true,
        "googleDriveBackup.email": driveEmail,
        "googleDriveBackup.wrappedRefreshToken": wrapped.ciphertext,
        "googleDriveBackup.tokenIv": wrapped.iv,
        "googleDriveBackup.tokenTag": wrapped.authTag,
      },
    });

    return backUrl("connected");
  } catch (error) {
    console.error("GET /api/backup/google/callback error:", error);
    return backUrl("error");
  }
}
