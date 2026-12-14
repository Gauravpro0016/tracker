import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import { getValidSpotifyAccessToken } from "@/lib/integrations";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const tokenInfo = await getValidSpotifyAccessToken(user._id.toString());
    if (!tokenInfo.accessToken) {
      return NextResponse.json(
        { error: tokenInfo.error || "Spotify not connected" },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { action, uri, contextUri, deviceId } = body;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${tokenInfo.accessToken}`,
      "Content-Type": "application/json",
    };

    const deviceQuery = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : "";

    if (action === "devices") {
      const res = await fetch("https://api.spotify.com/v1/me/player/devices", { headers });
      const data = res.ok ? await res.json() : { devices: [] };
      return NextResponse.json(data);
    }

    if (action === "play") {
      const payload: any = {};
      if (contextUri) payload.context_uri = contextUri;
      if (uri) payload.uris = [uri];

      const res = await fetch(`https://api.spotify.com/v1/me/player/play${deviceQuery}`, {
        method: "PUT",
        headers,
        body: Object.keys(payload).length > 0 ? JSON.stringify(payload) : undefined,
      });

      if (!res.ok && res.status !== 204) {
        const err = await res.json().catch(() => ({}));
        return NextResponse.json(
          {
            error:
              err?.error?.message ||
              "Spotify Web API playback requires Spotify Premium and an active Spotify device.",
            status: res.status,
          },
          { status: res.status }
        );
      }
      return NextResponse.json({ success: true });
    }

    if (action === "pause") {
      const res = await fetch(`https://api.spotify.com/v1/me/player/pause${deviceQuery}`, {
        method: "PUT",
        headers,
      });
      if (!res.ok && res.status !== 204) {
        return NextResponse.json({ error: "Could not pause Spotify device" }, { status: res.status });
      }
      return NextResponse.json({ success: true });
    }

    if (action === "next" || action === "previous") {
      const res = await fetch(`https://api.spotify.com/v1/me/player/${action}${deviceQuery}`, {
        method: "POST",
        headers,
      });
      if (!res.ok && res.status !== 204) {
        return NextResponse.json({ error: `Could not skip ${action}` }, { status: res.status });
      }
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (error) {
    console.error("POST /api/integrations/spotify/player error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
