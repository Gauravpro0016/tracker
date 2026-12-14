import crypto from "crypto";
import connectToDatabase from "@/lib/mongodb";
import User, { IUser } from "@/models/User";

export function isSpotifyConfigured(): boolean {
  return Boolean(
    (process.env.SPOTIFY_CLIENT_ID || "").trim() &&
      (process.env.SPOTIFY_CLIENT_SECRET || "").trim()
  );
}

export function getRequestOrigin(req: {
  headers: Headers;
  nextUrl: { origin: string };
}): string {
  const forwardedHost = req.headers.get("x-forwarded-host");
  if (forwardedHost) {
    const forwardedProto = req.headers.get("x-forwarded-proto") || "https";
    return `${forwardedProto}://${forwardedHost}`;
  }
  return req.nextUrl.origin || process.env.NEXTAUTH_URL || "http://localhost:3000";
}

export function generateAlexaLinkCode(): string {
  return `FD-ALX-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
}

export async function ensureUserAlexaLinkCode(user: IUser): Promise<string> {
  if (user.integrations?.alexa?.linkCode) {
    return user.integrations.alexa.linkCode;
  }

  await connectToDatabase();
  const code = generateAlexaLinkCode();
  await User.findByIdAndUpdate(user._id, {
    $set: {
      "integrations.alexa.enabled": true,
      "integrations.alexa.linkCode": code,
    },
  });
  return code;
}

/**
 * Loads user with Spotify OAuth tokens and refreshes accessToken if expired.
 */
export async function getValidSpotifyAccessToken(userId: string): Promise<{
  accessToken: string | null;
  product?: string;
  error?: string;
}> {
  await connectToDatabase();
  const user = await User.findById(userId).select(
    "+integrations.spotify.accessToken +integrations.spotify.refreshToken"
  );

  const sp = user?.integrations?.spotify;
  if (!user || !sp?.connected || !sp.accessToken) {
    return { accessToken: null, error: "Spotify account is not connected" };
  }

  const expiresAt = sp.expiresAt ? new Date(sp.expiresAt).getTime() : 0;
  const isExpired = !expiresAt || Date.now() > expiresAt - 60 * 1000;

  if (!isExpired) {
    return { accessToken: sp.accessToken, product: sp.product || "free" };
  }

  if (!sp.refreshToken || !isSpotifyConfigured()) {
    return { accessToken: sp.accessToken, product: sp.product || "free" };
  }

  try {
    const clientId = (process.env.SPOTIFY_CLIENT_ID || "").trim();
    const clientSecret = (process.env.SPOTIFY_CLIENT_SECRET || "").trim();
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");

    const res = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: sp.refreshToken,
      }),
    });

    if (!res.ok) {
      return { accessToken: null, error: "Spotify session expired. Please reconnect Spotify." };
    }

    const data = await res.json();
    const nextExpires = new Date(Date.now() + (data.expires_in || 3600) * 1000);

    await User.findByIdAndUpdate(user._id, {
      $set: {
        "integrations.spotify.accessToken": data.access_token,
        ...(data.refresh_token ? { "integrations.spotify.refreshToken": data.refresh_token } : {}),
        "integrations.spotify.expiresAt": nextExpires,
      },
    });

    return { accessToken: data.access_token, product: sp.product || "free" };
  } catch (err) {
    console.error("[Spotify Token Refresh Error]:", err);
    return { accessToken: null, error: "Failed to refresh Spotify token" };
  }
}
