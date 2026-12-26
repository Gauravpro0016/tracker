import { NextRequest, NextResponse } from "next/server";
import {
  SPOTIFY_PRESETS,
  YOUTUBE_PRESETS,
  parseMusicUrl,
  ParsedMusic,
} from "@/lib/music-parser";
import { getOrSetCache } from "@/lib/server-cache";

export const dynamic = "force-dynamic";

function presetToTrack(p: (typeof SPOTIFY_PRESETS)[number] | (typeof YOUTUBE_PRESETS)[number]): ParsedMusic {
  return {
    type: p.type,
    id: p.id,
    mediaType: p.mediaType || (p.type === "spotify" ? "playlist" : "video"),
    uri: p.uri,
    title: p.title,
    subtitle: p.subtitle,
    thumbnail: p.thumbnail,
    embedUrl: p.embedUrl,
    originalUrl: p.originalUrl,
  };
}

async function resolveMusicLinkMetadata(rawUrl: string): Promise<ParsedMusic | null> {
  const parsed = parseMusicUrl(rawUrl);
  if (!parsed) return null;

  try {
    if (parsed.type === "spotify") {
      const oe = await fetch(
        `https://open.spotify.com/oembed?url=${encodeURIComponent(parsed.originalUrl)}`
      );
      if (oe.ok) {
        const meta = await oe.json();
        parsed.title = meta.title || parsed.title;
        parsed.thumbnail = meta.thumbnail_url || parsed.thumbnail;
        parsed.subtitle = "Spotify";
      }
    } else if (parsed.type === "youtube") {
      const oe = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(parsed.originalUrl)}&format=json`
      );
      if (oe.ok) {
        const meta = await oe.json();
        parsed.title = meta.title || parsed.title;
        parsed.thumbnail = meta.thumbnail_url || parsed.thumbnail;
        parsed.subtitle = meta.author_name || "YouTube";
      }
    }
  } catch {
    // keep parsed fallback metadata
  }

  return parsed;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();

    if (!q) {
      return NextResponse.json({ tracks: [], playlists: [] });
    }

    const qLower = q.toLowerCase();

    // Direct Spotify or YouTube link pasted into search/link input (cached 30m)
    const parsedDirect = parseMusicUrl(q);
    if (parsedDirect) {
      const { data: resolvedPayload, cacheHit } = await getOrSetCache(
        `musicLink:${parsedDirect.type}:${parsedDirect.id}`,
        30 * 60 * 1000,
        async () => {
          const resolvedLink = (await resolveMusicLinkMetadata(q)) || parsedDirect;
          return {
            resolvedLink,
            tracks: resolvedLink.mediaType === "playlist" ? [] : [resolvedLink],
            playlists: resolvedLink.mediaType === "playlist" ? [resolvedLink] : [],
          };
        }
      );
      return NextResponse.json(resolvedPayload, { headers: { "X-Cache": cacheHit } });
    }

    // Cached search catalog query (15m)
    const { data: searchPayload, cacheHit } = await getOrSetCache(
      `musicSearch:${qLower.slice(0, 80)}`,
      15 * 60 * 1000,
      async () => {
        const playlists = [...SPOTIFY_PRESETS, ...YOUTUBE_PRESETS]
          .filter(
            (p) =>
              p.title.toLowerCase().includes(qLower) ||
              p.subtitle.toLowerCase().includes(qLower) ||
              p.badge.toLowerCase().includes(qLower) ||
              p.type.toLowerCase().includes(qLower)
          )
          .map(presetToTrack);

        let tracks: ParsedMusic[] = [];
        try {
          const itRes = await fetch(
            `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&limit=12`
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
          console.warn("Music catalog search error:", err);
        }

        return { tracks, playlists };
      }
    );

    return NextResponse.json(searchPayload, { headers: { "X-Cache": cacheHit } });
  } catch (error) {
    console.error("GET /api/music/search error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
