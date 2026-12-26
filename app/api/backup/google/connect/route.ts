import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import { signOAuthState } from "@/lib/group-crypto";
import {
  isGoogleDriveConfigured,
  getGoogleDriveRedirectUri,
  GOOGLE_DRIVE_SCOPE,
} from "@/lib/google-drive-backup";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.redirect(new URL("/login", req.nextUrl.origin));
    }

    if (!isGoogleDriveConfigured()) {
      return NextResponse.redirect(
        new URL("/profile?tab=backup&drive=not_configured", req.nextUrl.origin)
      );
    }

    const redirectUri = getGoogleDriveRedirectUri(req.nextUrl.origin);
    const { state, nonce } = signOAuthState(user._id.toString());

    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID || "");
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", GOOGLE_DRIVE_SCOPE);
    authUrl.searchParams.set("access_type", "offline");
    authUrl.searchParams.set("prompt", "consent");
    authUrl.searchParams.set("include_granted_scopes", "true");
    authUrl.searchParams.set("state", state);

    const res = NextResponse.redirect(authUrl.toString());
    res.cookies.set("fd_drive_oauth_nonce", nonce, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/backup/google/callback",
      maxAge: 600,
    });
    return res;
  } catch (error) {
    console.error("GET /api/backup/google/connect error:", error);
    return NextResponse.redirect(
      new URL("/profile?tab=backup&drive=error", req.nextUrl.origin)
    );
  }
}
