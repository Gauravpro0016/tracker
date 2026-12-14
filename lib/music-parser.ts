export type MusicType = "spotify" | "audio" | "ambient" | "none";

export interface ParsedMusic {
  type: "spotify" | "audio";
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
  mediaType?: "playlist";
  thumbnail?: string;
  uri?: string;
  embedUrl: string;
  originalUrl: string;
  iconName: string;
  badge: string;
}

export const SPOTIFY_PRESETS: MusicPreset[] = [
  {
    id: "37i9dQZF1DX8Uebhn9wzrS",
    title: "Chill Lofi Study Beats",
    subtitle: "The definitive lofi focus playlist",
    type: "spotify",
    mediaType: "playlist",
    uri: "spotify:playlist:37i9dQZF1DX8Uebhn9wzrS",
    thumbnail: "https://i.scdn.co/image/ab67706f000000021498ddc160581579f9b55979",
    embedUrl: "https://open.spotify.com/embed/playlist/37i9dQZF1DX8Uebhn9wzrS?utm_source=generator&theme=0",
    originalUrl: "https://open.spotify.com/playlist/37i9dQZF1DX8Uebhn9wzrS",
    iconName: "Disc3",
    badge: "Spotify Official",
  },
  {
    id: "37i9dQZF1DWZeKCadgRdKQ",
    title: "Deep Focus",
    subtitle: "Calm instrumental post-rock",
    type: "spotify",
    mediaType: "playlist",
    uri: "spotify:playlist:37i9dQZF1DWZeKCadgRdKQ",
    thumbnail: "https://i.scdn.co/image/ab67706f000000026020f2f6476db518ef747da4",
    embedUrl: "https://open.spotify.com/embed/playlist/37i9dQZF1DWZeKCadgRdKQ?utm_source=generator&theme=0",
    originalUrl: "https://open.spotify.com/playlist/37i9dQZF1DWZeKCadgRdKQ",
    iconName: "Brain",
    badge: "Instrumental",
  },
  {
    id: "37i9dQZF1DX4sWSpwq3LiO",
    title: "Peaceful Piano",
    subtitle: "Soft and tranquil piano works",
    type: "spotify",
    mediaType: "playlist",
    uri: "spotify:playlist:37i9dQZF1DX4sWSpwq3LiO",
    thumbnail: "https://i.scdn.co/image/ab67706f0000000270e1fb7db7b45809d6a80377",
    embedUrl: "https://open.spotify.com/embed/playlist/37i9dQZF1DX4sWSpwq3LiO?utm_source=generator&theme=0",
    originalUrl: "https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO",
    iconName: "Music",
    badge: "Acoustic",
  },
  {
    id: "37i9dQZF1DXbITWG1ZJKYt",
    title: "Jazz Classics",
    subtitle: "Relaxed vintage coffee shop jazz",
    type: "spotify",
    mediaType: "playlist",
    uri: "spotify:playlist:37i9dQZF1DXbITWG1ZJKYt",
    thumbnail: "https://i.scdn.co/image/ab67706f00000002d6717501a3dc7fdef7aa1694",
    embedUrl: "https://open.spotify.com/embed/playlist/37i9dQZF1DXbITWG1ZJKYt?utm_source=generator&theme=0",
    originalUrl: "https://open.spotify.com/playlist/37i9dQZF1DXbITWG1ZJKYt",
    iconName: "Coffee",
    badge: "Jazz",
  },
  {
    id: "37i9dQZF1DX9sIqqvKsjG8",
    title: "Instrumental Study",
    subtitle: "Focus-enhancing instrumental tracks",
    type: "spotify",
    mediaType: "playlist",
    uri: "spotify:playlist:37i9dQZF1DX9sIqqvKsjG8",
    thumbnail: "https://i.scdn.co/image/ab67706f000000026cb530ab9aafafdaab62f4bb",
    embedUrl: "https://open.spotify.com/embed/playlist/37i9dQZF1DX9sIqqvKsjG8?utm_source=generator&theme=0",
    originalUrl: "https://open.spotify.com/playlist/37i9dQZF1DX9sIqqvKsjG8",
    iconName: "BookOpen",
    badge: "Study",
  },
  {
    id: "37i9dQZF1DX0SM0LYsmbMT",
    title: "Jazz Vibes",
    subtitle: "Warm hip-hop & jazz instrumentals",
    type: "spotify",
    mediaType: "playlist",
    uri: "spotify:playlist:37i9dQZF1DX0SM0LYsmbMT",
    thumbnail: "https://i.scdn.co/image/ab67706f00000002b1275110babf9cdaaea44cef",
    embedUrl: "https://open.spotify.com/embed/playlist/37i9dQZF1DX0SM0LYsmbMT?utm_source=generator&theme=0",
    originalUrl: "https://open.spotify.com/playlist/37i9dQZF1DX0SM0LYsmbMT",
    iconName: "Headphones",
    badge: "Vibes",
  },
  {
    id: "37i9dQZF1DWZqd5JICZI0u",
    title: "Peaceful Meditation",
    subtitle: "Quiet ambient mindfulness soundscape",
    type: "spotify",
    mediaType: "playlist",
    uri: "spotify:playlist:37i9dQZF1DWZqd5JICZI0u",
    thumbnail: "https://i.scdn.co/image/ab67706f0000000208dc478ff3e930553f46b9eb",
    embedUrl: "https://open.spotify.com/embed/playlist/37i9dQZF1DWZqd5JICZI0u?utm_source=generator&theme=0",
    originalUrl: "https://open.spotify.com/playlist/37i9dQZF1DWZqd5JICZI0u",
    iconName: "Waves",
    badge: "Ambient",
  },
  {
    id: "37i9dQZF1DX3rxVfibe1L0",
    title: "Mood Booster",
    subtitle: "Feel-good energy between study blocks",
    type: "spotify",
    mediaType: "playlist",
    uri: "spotify:playlist:37i9dQZF1DX3rxVfibe1L0",
    thumbnail: "https://i.scdn.co/image/ab67706f000000028191cc41d8585df6170b3e5e",
    embedUrl: "https://open.spotify.com/embed/playlist/37i9dQZF1DX3rxVfibe1L0?utm_source=generator&theme=0",
    originalUrl: "https://open.spotify.com/playlist/37i9dQZF1DX3rxVfibe1L0",
    iconName: "Sparkles",
    badge: "Upbeat",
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

