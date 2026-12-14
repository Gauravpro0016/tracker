export type MusicType = "spotify" | "ambient" | "none";

export interface ParsedMusic {
  type: "spotify";
  id: string;
  mediaType?: "track" | "playlist" | "album" | "artist" | "episode";
  title: string;
  subtitle?: string;
  thumbnail?: string;
  uri?: string;
  embedUrl: string;
  originalUrl: string;
}

export interface MusicPreset {
  id: string;
  title: string;
  subtitle: string;
  type: "spotify";
  embedUrl: string;
  originalUrl: string;
  iconName: string;
  badge: string;
}

export const SPOTIFY_PRESETS: MusicPreset[] = [
  {
    id: "sp-lofi-beats",
    title: "Lofi Beats",
    subtitle: "The definitive study playlist",
    type: "spotify",
    embedUrl: "https://open.spotify.com/embed/playlist/37i9dQZF1DX8Uebhn9wzrS?utm_source=generator&theme=0",
    originalUrl: "https://open.spotify.com/playlist/37i9dQZF1DX8Uebhn9wzrS",
    iconName: "Disc3",
    badge: "Spotify Official",
  },
  {
    id: "sp-deep-focus",
    title: "Deep Focus",
    subtitle: "Calm instrumental post-rock",
    type: "spotify",
    embedUrl: "https://open.spotify.com/embed/playlist/37i9dQZF1DWZeKCadgRdKQ?utm_source=generator&theme=0",
    originalUrl: "https://open.spotify.com/playlist/37i9dQZF1DWZeKCadgRdKQ",
    iconName: "Brain",
    badge: "Instrumental",
  },
  {
    id: "sp-peaceful-piano",
    title: "Peaceful Piano",
    subtitle: "Soft and tranquil piano works",
    type: "spotify",
    embedUrl: "https://open.spotify.com/embed/playlist/37i9dQZF1DX4sWSpwq3LiO?utm_source=generator&theme=0",
    originalUrl: "https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO",
    iconName: "Music",
    badge: "Acoustic",
  },
  {
    id: "sp-jazz-vibes",
    title: "Jazz in the Background",
    subtitle: "Relaxed vintage coffee shop jazz",
    type: "spotify",
    embedUrl: "https://open.spotify.com/embed/playlist/37i9dQZF1DXbITWG1ZJKYt?utm_source=generator&theme=0",
    originalUrl: "https://open.spotify.com/playlist/37i9dQZF1DXbITWG1ZJKYt",
    iconName: "Coffee",
    badge: "Jazz",
  },
];

/**
 * High-speed URL parser for Spotify links (0ms local regex).
 * Supports standard web URLs and spotify: URIs.
 */
export function parseMusicUrl(rawUrl: string): ParsedMusic | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const url = rawUrl.trim();

  // 1. Spotify web URL
  // Matches: open.spotify.com/(track|playlist|album|artist|episode)/[id]
  const spotifyWebMatch = url.match(
    /open\.spotify\.com\/(track|playlist|album|artist|episode)\/([a-zA-Z0-9]+)/i
  );
  if (spotifyWebMatch) {
    const mediaType = spotifyWebMatch[1] as ParsedMusic["mediaType"];
    const id = spotifyWebMatch[2];
    const embedUrl = `https://open.spotify.com/embed/${mediaType}/${id}?utm_source=generator&theme=0`;
    const title = `Spotify ${mediaType ? mediaType.charAt(0).toUpperCase() + mediaType.slice(1) : "Playlist"}`;
    return {
      type: "spotify",
      id,
      mediaType,
      title,
      embedUrl,
      originalUrl: url,
    };
  }

  // Matches: spotify:(track|playlist|album|artist):[id]
  const spotifyUriMatch = url.match(
    /spotify:(track|playlist|album|artist):([a-zA-Z0-9]+)/i
  );
  if (spotifyUriMatch) {
    const mediaType = spotifyUriMatch[1] as ParsedMusic["mediaType"];
    const id = spotifyUriMatch[2];
    const embedUrl = `https://open.spotify.com/embed/${mediaType}/${id}?utm_source=generator&theme=0`;
    const title = `Spotify ${mediaType ? mediaType.charAt(0).toUpperCase() + mediaType.slice(1) : "Playlist"}`;
    return {
      type: "spotify",
      id,
      mediaType,
      title,
      embedUrl,
      originalUrl: `https://open.spotify.com/${mediaType}/${id}`,
    };
  }

  return null;
}

