export type MusicType = "spotify" | "youtube" | "audio" | "ambient" | "none";

export interface ParsedMusic {
  type: "spotify" | "youtube" | "audio";
  id: string;
  mediaType?: "track" | "playlist" | "album" | "artist" | "episode" | "video";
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
  type: "spotify" | "youtube";
  mediaType?: "playlist" | "video";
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
    badge: "Spotify",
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

export const YOUTUBE_PRESETS: MusicPreset[] = [
  {
    id: "jfKfPfyJRdk",
    title: "Lofi Girl 24/7 Radio",
    subtitle: "Beats to relax/study to",
    type: "youtube",
    mediaType: "video",
    thumbnail: "https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg",
    embedUrl: "https://www.youtube-nocookie.com/embed/jfKfPfyJRdk?autoplay=1&enablejsapi=1",
    originalUrl: "https://www.youtube.com/watch?v=jfKfPfyJRdk",
    iconName: "Headphones",
    badge: "24/7 Live",
  },
  {
    id: "4xDzrJKXOOY",
    title: "Synthwave Radio",
    subtitle: "Chill retro & cyberpunk study beats",
    type: "youtube",
    mediaType: "video",
    thumbnail: "https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg",
    embedUrl: "https://www.youtube-nocookie.com/embed/4xDzrJKXOOY?autoplay=1&enablejsapi=1",
    originalUrl: "https://www.youtube.com/watch?v=4xDzrJKXOOY",
    iconName: "Radio",
    badge: "Synthwave",
  },
  {
    id: "WPni755-Krg",
    title: "Alpha Study Waves",
    subtitle: "Binaural deep focus frequencies",
    type: "youtube",
    mediaType: "video",
    thumbnail: "https://i.ytimg.com/vi/WPni755-Krg/hqdefault.jpg",
    embedUrl: "https://www.youtube-nocookie.com/embed/WPni755-Krg?autoplay=1&enablejsapi=1",
    originalUrl: "https://www.youtube.com/watch?v=WPni755-Krg",
    iconName: "Waves",
    badge: "Focus",
  },
  {
    id: "mPZkdNFkNps",
    title: "Cozy Rain Cafe",
    subtitle: "Gentle rainfall & warm ambience",
    type: "youtube",
    mediaType: "video",
    thumbnail: "https://i.ytimg.com/vi/mPZkdNFkNps/hqdefault.jpg",
    embedUrl: "https://www.youtube-nocookie.com/embed/mPZkdNFkNps?autoplay=1&enablejsapi=1",
    originalUrl: "https://www.youtube.com/watch?v=mPZkdNFkNps",
    iconName: "CloudRain",
    badge: "Ambience",
  },
];

/**
 * Local zero-latency URL parser for Spotify & YouTube links (tracks, videos, and playlists).
 */
export function parseMusicUrl(rawUrl: string): ParsedMusic | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const url = rawUrl.trim();

  // 1. Spotify web URL
  const spotifyWebMatch = url.match(
    /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|playlist|album|artist|episode)\/([a-zA-Z0-9]+)/i
  );
  if (spotifyWebMatch) {
    const mediaType = spotifyWebMatch[1].toLowerCase() as ParsedMusic["mediaType"];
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
    const mediaType = spotifyUriMatch[1].toLowerCase() as ParsedMusic["mediaType"];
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

  // 2. YouTube parsing (supports youtube.com, music.youtube.com, m.youtube.com, youtu.be, playlists)
  const ytVideoMatch = url.match(
    /(?:(?:music\.|m\.)?youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|live|shorts)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i
  );
  const ytPlaylistMatch = url.match(/[?&]list=([a-zA-Z0-9_-]+)/i);

  if (ytVideoMatch) {
    const videoId = ytVideoMatch[1];
    const playlistId = ytPlaylistMatch ? ytPlaylistMatch[1] : null;
    let embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&enablejsapi=1`;
    if (playlistId) {
      embedUrl += `&list=${playlistId}`;
    }
    return {
      type: "youtube",
      id: videoId,
      mediaType: playlistId ? "playlist" : "video",
      title: playlistId ? "YouTube Mix / Playlist" : "YouTube Video",
      subtitle: "YouTube",
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      embedUrl,
      originalUrl: url,
    };
  }

  if (ytPlaylistMatch) {
    const playlistId = ytPlaylistMatch[1];
    const embedUrl = `https://www.youtube-nocookie.com/embed/videoseries?list=${playlistId}&autoplay=1&enablejsapi=1`;
    return {
      type: "youtube",
      id: playlistId,
      mediaType: "playlist",
      title: "YouTube Playlist",
      subtitle: "YouTube Playlist",
      embedUrl,
      originalUrl: url,
    };
  }

  return null;
}
