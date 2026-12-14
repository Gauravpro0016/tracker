import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import { getValidSpotifyAccessToken } from "@/lib/integrations";
import { SPOTIFY_PRESETS, parseMusicUrl, ParsedMusic } from "@/lib/music-parser";

export const dynamic = "force-dynamic";

function presetToTrack(p: (typeof SPOTIFY_PRESETS)[number]): ParsedMusic {
  return {
    type: "spotify",
    id: p.id,
    mediaType: p.mediaType || "playlist",
    uri: p.uri,
    title: p.title,
    subtitle: p.subtitle,
    thumbnail: p.thumbnail,
    embedUrl: p.embedUrl,
    originalUrl: p.originalUrl,
  };
}

async function searchFallbackCatalog(query: string): Promise<{
  tracks: ParsedMusic[];
  playlists: ParsedMusic[];
}> {
  const qLower = query.toLowerCase();

  // 1. Direct Spotify URL entered into search bar -> resolve via public Spotify oEmbed
  const parsedUrl = parseMusicUrl(query);
  if (parsedUrl) {
    try {
      const oe = await fetch(
        `https://open.spotify.com/oembed?url=${encodeURIComponent(parsedUrl.originalUrl)}`
      );
      if (oe.ok) {
        const meta = await oe.json();
        parsedUrl.title = meta.title || parsedUrl.title;
        parsedUrl.thumbnail = meta.thumbnail_url || "";
        parsedUrl.subtitle = "Spotify";
      }
    } catch {
      // keep default metadata
    }
    return parsedUrl.mediaType === "playlist"
      ? { tracks: [], playlists: [parsedUrl] }
      : { tracks: [parsedUrl], playlists: [] };
  }

  // 2. Filter curated Spotify study playlists
  const playlists = SPOTIFY_PRESETS.filter(
    (p) =>
      p.title.toLowerCase().includes(qLower) ||
      p.subtitle.toLowerCase().includes(qLower) ||
      p.badge.toLowerCase().includes(qLower)
  ).map(presetToTrack);

  // 3. Query public iTunes catalog for playable tracks & artwork
  let tracks: ParsedMusic[] = [];
  try {
    const itRes = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&limit=12`
    );
    if (itRes.ok) {
      const itJson = await itRes.json();
      tracks = (itJson.results || [])
        .filter((r: any) => r.trackId && r.previewUrl)
        .map((r: any) => ({
          type: "audio" as const,
          id: String(r.trackId),
          mediaType: "track" as const,
          title: r.trackName || "Unknown Track",
          subtitle: `${r.artistName || "Artist"} • Preview`,
          thumbnail: (r.artworkUrl100 || "").replace("100x100bb", "300x300bb"),
          embedUrl: r.previewUrl,
          originalUrl: r.trackViewUrl || r.previewUrl,
        }));
    }
  } catch (err) {
    console.warn("Catalog fallback search error:", err);
  }

  return { tracks, playlists };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();
    const playlistId = (searchParams.get("playlistId") || "").trim();

    const session = await auth();
    const user = session?.user ? await getAuthenticatedUser(session) : null;
    const tokenInfo = user
      ? await getValidSpotifyAccessToken(user._id.toString())
      : { accessToken: null, product: "free" };

    // Handle Search (works with Spotify API when allowed, or seamlessly falls back!)
    if (q) {
      let spotifyApiError: string | undefined;

      if (tokenInfo.accessToken) {
        const searchRes = await fetch(
          `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track,playlist&limit=10`,
          { headers: { Authorization: `Bearer ${tokenInfo.accessToken}` } }
        );
        if (searchRes.ok) {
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

          return NextResponse.json({
            tracks,
            playlists,
            product: tokenInfo.product,
            source: "spotify",
          });
        } else {
          spotifyApiError = await searchRes.text().catch(() => `HTTP ${searchRes.status}`);
        }
      }

      const fallback = await searchFallbackCatalog(q);
      return NextResponse.json({
        tracks: fallback.tracks,
        playlists: fallback.playlists,
        product: tokenInfo.product || "free",
        source: "catalog",
        spotifyApiError,
      });
    }

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!tokenInfo.accessToken) {
      return NextResponse.json(
        { error: tokenInfo.error || "Spotify not connected" },
        { status: 400 }
      );
    }

    const headers = { Authorization: `Bearer ${tokenInfo.accessToken}` };

    if (playlistId) {
      const tracksRes = await fetch(
        `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}/tracks?limit=25`,
        { headers }
      );
      if (!tracksRes.ok) {
        const errMsg = await tracksRes.text().catch(() => "Failed to load playlist tracks");
        return NextResponse.json({ error: errMsg }, { status: 400 });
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

    const [playlistsRes, savedTracksRes] = await Promise.all([
      fetch("https://api.spotify.com/v1/me/playlists?limit=20", { headers }),
      fetch("https://api.spotify.com/v1/me/tracks?limit=20", { headers }),
    ]);

    let spotifyApiError: string | undefined;
    if (!playlistsRes.ok) {
      spotifyApiError = await playlistsRes.text().catch(() => `HTTP ${playlistsRes.status}`);
    } else if (!savedTracksRes.ok) {
      spotifyApiError = await savedTracksRes.text().catch(() => `HTTP ${savedTracksRes.status}`);
    }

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
      spotifyApiError,
      product: tokenInfo.product,
      sdkAccessToken: tokenInfo.product === "premium" ? tokenInfo.accessToken : null,
    });
  } catch (error) {
    console.error("GET /api/integrations/spotify/library error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
