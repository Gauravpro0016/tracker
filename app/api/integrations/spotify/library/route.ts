import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import { getValidSpotifyAccessToken } from "@/lib/integrations";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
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

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();
    const playlistId = (searchParams.get("playlistId") || "").trim();

    const headers = { Authorization: `Bearer ${tokenInfo.accessToken}` };

    if (playlistId) {
      const tracksRes = await fetch(
        `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}/tracks?limit=25`,
        { headers }
      );
      if (!tracksRes.ok) {
        return NextResponse.json({ error: "Failed to load playlist tracks" }, { status: 400 });
      }
      const data = await tracksRes.json();
      const tracks = (data.items || [])
        .map((item: any) => item.track)
        .filter((t: any) => t && t.id)
        .map((t: any) => ({
          type: "spotify" as const,
          id: t.id,
          uri: t.uri,
          mediaType: "track" as const,
          title: t.name,
          subtitle: (t.artists || []).map((a: any) => a.name).join(", "),
          thumbnail: t.album?.images?.[0]?.url || "",
          embedUrl: `https://open.spotify.com/embed/track/${t.id}?utm_source=generator&theme=0`,
          originalUrl: t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`,
        }));
      return NextResponse.json({ tracks, product: tokenInfo.product });
    }

    if (q) {
      const searchRes = await fetch(
        `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track,playlist&limit=12`,
        { headers }
      );
      if (!searchRes.ok) {
        return NextResponse.json({ error: "Spotify search failed" }, { status: 400 });
      }
      const data = await searchRes.json();
      const tracks = (data.tracks?.items || []).map((t: any) => ({
        type: "spotify" as const,
        id: t.id,
        uri: t.uri,
        mediaType: "track" as const,
        title: t.name,
        subtitle: (t.artists || []).map((a: any) => a.name).join(", "),
        thumbnail: t.album?.images?.[0]?.url || "",
        embedUrl: `https://open.spotify.com/embed/track/${t.id}?utm_source=generator&theme=0`,
        originalUrl: t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`,
      }));
      const playlists = (data.playlists?.items || []).filter(Boolean).map((p: any) => ({
        type: "spotify" as const,
        id: p.id,
        uri: p.uri,
        mediaType: "playlist" as const,
        title: p.name,
        subtitle: `${p.tracks?.total || 0} tracks • ${p.owner?.display_name || "Spotify"}`,
        thumbnail: p.images?.[0]?.url || "",
        embedUrl: `https://open.spotify.com/embed/playlist/${p.id}?utm_source=generator&theme=0`,
        originalUrl: p.external_urls?.spotify || `https://open.spotify.com/playlist/${p.id}`,
      }));

      return NextResponse.json({ tracks, playlists, product: tokenInfo.product });
    }

    const [playlistsRes, savedTracksRes] = await Promise.all([
      fetch("https://api.spotify.com/v1/me/playlists?limit=20", { headers }),
      fetch("https://api.spotify.com/v1/me/tracks?limit=20", { headers }),
    ]);

    const playlistsJson = playlistsRes.ok ? await playlistsRes.json() : { items: [] };
    const savedJson = savedTracksRes.ok ? await savedTracksRes.json() : { items: [] };

    const playlists = (playlistsJson.items || []).filter(Boolean).map((p: any) => ({
      type: "spotify" as const,
      id: p.id,
      uri: p.uri,
      mediaType: "playlist" as const,
      title: p.name,
      subtitle: `${p.tracks?.total || 0} tracks • ${p.owner?.display_name || "You"}`,
      thumbnail: p.images?.[0]?.url || "",
      embedUrl: `https://open.spotify.com/embed/playlist/${p.id}?utm_source=generator&theme=0`,
      originalUrl: p.external_urls?.spotify || `https://open.spotify.com/playlist/${p.id}`,
    }));

    const likedTracks = (savedJson.items || [])
      .map((item: any) => item.track)
      .filter((t: any) => t && t.id)
      .map((t: any) => ({
        type: "spotify" as const,
        id: t.id,
        uri: t.uri,
        mediaType: "track" as const,
        title: t.name,
        subtitle: (t.artists || []).map((a: any) => a.name).join(", "),
        thumbnail: t.album?.images?.[0]?.url || "",
        embedUrl: `https://open.spotify.com/embed/track/${t.id}?utm_source=generator&theme=0`,
        originalUrl: t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`,
      }));

    return NextResponse.json({
      playlists,
      likedTracks,
      product: tokenInfo.product,
      sdkAccessToken: tokenInfo.product === "premium" ? tokenInfo.accessToken : null,
    });
  } catch (error) {
    console.error("GET /api/integrations/spotify/library error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
