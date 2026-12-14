import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { getRequestOrigin } from "@/lib/integrations";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const origin = getRequestOrigin(req);
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const oauthError = searchParams.get("error");
  const storedState = req.cookies.get("spotify_oauth_state")?.value;

  if (oauthError || !code) {
    return NextResponse.redirect(`${origin}/music?error=spotify_denied`);
  }

  if (!state || !storedState || state !== storedState) {
    return NextResponse.redirect(`${origin}/music?error=spotify_state_mismatch`);
  }

  const session = await auth();
  const user = await getAuthenticatedUser(session);
  if (!user) {
    return NextResponse.redirect(`${origin}/login?callbackUrl=/music`);
  }

  try {
    const clientId = (process.env.SPOTIFY_CLIENT_ID || "").trim();
    const clientSecret = (process.env.SPOTIFY_CLIENT_SECRET || "").trim();
    const redirectUri = `${origin}/api/integrations/spotify/callback`;
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");

    const tokenRes = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${origin}/music?error=spotify_token_failed`);
    }

    const tokenData = await tokenRes.json();
    const meRes = await fetch("https://api.spotify.com/v1/me", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    const profile = meRes.ok ? await meRes.json() : {};
    const expiresAt = new Date(Date.now() + (tokenData.expires_in || 3600) * 1000);

    await connectToDatabase();
    await User.findByIdAndUpdate(user._id, {
      $set: {
        "integrations.spotify": {
          connected: true,
          accountId: profile.id || "",
          displayName: profile.display_name || profile.id || "Spotify User",
          email: profile.email || "",
          avatar: profile.images?.[0]?.url || "",
          product: profile.product || "free",
          accessToken: tokenData.access_token,
          refreshToken: tokenData.refresh_token || "",
          expiresAt,
        },
      },
    });

    const response = NextResponse.redirect(`${origin}/music?connected=spotify`);
    response.cookies.delete("spotify_oauth_state");
    return response;
  } catch (err) {
    console.error("Spotify callback error:", err);
    return NextResponse.redirect(`${origin}/music?error=spotify_callback_failed`);
  }
}
