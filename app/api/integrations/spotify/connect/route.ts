import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { isSpotifyConfigured } from "@/lib/integrations";

export const dynamic = "force-dynamic";

const SPOTIFY_SCOPES = [
  "user-read-private",
  "user-read-email",
  "playlist-read-private",
  "playlist-read-collaborative",
  "user-library-read",
  "user-read-playback-state",
  "user-modify-playback-state",
  "streaming",
].join(" ");

export async function GET(req: NextRequest) {
  const session = await auth();
  const user = await getAuthenticatedUser(session);
  if (!user) {
    return NextResponse.redirect(new URL("/login?callbackUrl=/music", req.nextUrl.origin));
  }

  if (!isSpotifyConfigured()) {
    return NextResponse.redirect(
      new URL("/music?error=spotify_not_configured", req.nextUrl.origin)
    );
  }

  const origin = req.nextUrl.origin || process.env.NEXTAUTH_URL || "http://localhost:3000";
  const redirectUri = `${origin}/api/integrations/spotify/callback`;
  const state = crypto.randomBytes(16).toString("hex");

  const params = new URLSearchParams({
    response_type: "code",
    client_id: (process.env.SPOTIFY_CLIENT_ID || "").trim(),
    scope: SPOTIFY_SCOPES,
    redirect_uri: redirectUri,
    state,
    show_dialog: "true",
  });

  const response = NextResponse.redirect(
    `https://accounts.spotify.com/authorize?${params.toString()}`
  );
  response.cookies.set("spotify_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
    secure: process.env.NODE_ENV === "production",
  });

  return response;
}

export async function DELETE() {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();
    await User.findByIdAndUpdate(user._id, {
      $set: {
        "integrations.spotify": {
          connected: false,
          accountId: "",
          displayName: "",
          email: "",
          avatar: "",
          product: "",
          accessToken: "",
          refreshToken: "",
          expiresAt: null,
        },
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/integrations/spotify/connect error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
