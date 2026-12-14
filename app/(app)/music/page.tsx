"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Play,
  Pause,
  Search,
  LogOut,
  LogIn,
  Music,
  CloudRain,
  Waves,
  Headphones,
  Loader2,
  ListMusic,
  Heart,
  Link2,
  ArrowLeft,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { useMusicStore } from "@/store/musicStore";
import { SPOTIFY_PRESETS, ParsedMusic } from "@/lib/music-parser";
import { ambientSound } from "@/lib/ambient";
import { SpotifyIcon } from "@/components/music/UnifiedMediaController";

function MusicHubContent() {
  const { data: session } = useSession();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const { currentTrack, isPlaying, playTrack, playPreset, playFromUrl, togglePlay } =
    useMusicStore();

  const [activeTab, setActiveTab] = useState<"spotify" | "ambient">("spotify");
  const [searchQuery, setSearchQuery] = useState("");
  const [customUrl, setCustomUrl] = useState("");
  const [selectedPlaylist, setSelectedPlaylist] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<ParsedMusic[]>([]);
  const [playlistLoading, setPlaylistLoading] = useState(false);

  const [searchResults, setSearchResults] = useState<ParsedMusic[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    const connected = searchParams.get("connected");
    const error = searchParams.get("error");
    if (connected === "spotify") {
      toast.success("Spotify account connected!");
      setActiveTab("spotify");
    } else if (error) {
      if (error === "spotify_not_configured") {
        toast.error(
          "Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in .env.local to connect Spotify OAuth."
        );
      } else {
        toast.error(`Connection failed: ${error.replace(/_/g, " ")}`);
      }
    }
  }, [searchParams]);

  const { data: statusData, refetch: refetchStatus } = useQuery({
    queryKey: ["integrationsStatus", session?.user?.email],
    queryFn: async () => {
      const res = await fetch("/api/integrations/status");
      if (!res.ok) return null;
      return res.json();
    },
  });

  const spotifyConnected = Boolean(statusData?.spotify?.connected);

  // Fetch personal Spotify library when connected (always handles 403 errors gracefully)
  const { data: spotifyLibrary, isLoading: spotifyLibLoading } = useQuery({
    queryKey: ["spotifyLibrary", spotifyConnected],
    enabled: Boolean(session?.user && spotifyConnected),
    queryFn: async () => {
      const res = await fetch("/api/integrations/spotify/library");
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        return { playlists: [], likedTracks: [], spotifyApiError: data?.error };
      }
      return data;
    },
  });

  const handleDisconnect = async () => {
    const res = await fetch("/api/integrations/spotify/connect", { method: "DELETE" });
    if (res.ok) {
      toast.success("Spotify disconnected");
      refetchStatus();
      queryClient.invalidateQueries({ queryKey: ["spotifyLibrary"] });
    }
  };

  const handleOpenPlaylist = async (playlist: ParsedMusic) => {
    // Curated playlists load directly in the Spotify embed player when Web API playlist tracks require Premium Dev Mode
    setSelectedPlaylist({ id: playlist.id, title: playlist.title });
    setPlaylistLoading(true);
    try {
      const res = await fetch(
        `/api/integrations/spotify/library?playlistId=${encodeURIComponent(playlist.id)}`
      );
      if (res.ok) {
        const data = await res.json();
        setPlaylistTracks(data.tracks || []);
      } else {
        setPlaylistTracks([]);
        setSelectedPlaylist(null);
        playTrack(playlist);
        toast.success(`Playing ${playlist.title} in player`);
      }
    } finally {
      setPlaylistLoading(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    setSearching(true);
    setHasSearched(true);
    setSelectedPlaylist(null);
    try {
      const res = await fetch(
        `/api/integrations/spotify/library?q=${encodeURIComponent(q)}`
      );
      if (res.ok) {
        const data = await res.json();
        const combined = [...(data.playlists || []), ...(data.tracks || [])];
        setSearchResults(combined);
        if (combined.length === 0) {
          toast.info("No matching tracks or playlists found. Try another keyword.");
        }
      } else {
        toast.error("Search failed. Please try again.");
      }
    } finally {
      setSearching(false);
    }
  };

  const handlePlayUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customUrl.trim()) return;
    if (playFromUrl(customUrl)) {
      toast.success("Loaded Spotify track into player!");
      setCustomUrl("");
    } else {
      toast.error("Please enter a valid Spotify link or URI.");
    }
  };

  const hasPersonalPlaylists = (spotifyLibrary?.playlists?.length || 0) > 0;
  const hasPersonalLikes = (spotifyLibrary?.likedTracks?.length || 0) > 0;

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-28 animate-fade-in text-white">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400 mb-1">
            <Headphones className="w-3.5 h-3.5" />
            <span>Study Audio Workspace</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            Spotify Music &amp; Study Playlists
          </h1>
          <p className="text-xs text-neutral-400">
            Search music, stream curated Spotify focus playlists, or connect your Spotify account.
          </p>
        </div>
      </div>

      {/* Spotify Account Card */}
      <div className="p-5 rounded-3xl bg-neutral-950/80 border border-neutral-800 flex flex-col justify-between gap-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0 overflow-hidden">
              {spotifyConnected && statusData?.spotify?.avatar ? (
                <img
                  src={statusData.spotify.avatar}
                  alt={statusData.spotify.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <SpotifyIcon className="w-6 h-6" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-white">Spotify Account</h2>
                {spotifyConnected && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                    Connected
                  </span>
                )}
              </div>
              <p className="text-xs text-neutral-400 truncate">
                {spotifyConnected
                  ? `${statusData?.spotify?.displayName} (${statusData?.spotify?.product || "free"})`
                  : "Log in to connect your Spotify profile & personal playlists"}
              </p>
            </div>
          </div>

          {session?.user ? (
            spotifyConnected ? (
              <button
                type="button"
                onClick={handleDisconnect}
                className="px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold text-neutral-300 hover:text-rose-400 flex items-center gap-1.5 shrink-0 w-fit"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            ) : (
              <a
                href="/api/integrations/spotify/connect"
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs flex items-center gap-1.5 shrink-0 transition-colors w-fit"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login with Spotify</span>
              </a>
            )
          ) : (
            <Link
              href="/login?callbackUrl=/music"
              className="px-4 py-2 rounded-xl bg-white text-black font-bold text-xs shrink-0 w-fit"
            >
              Sign In First
            </Link>
          )}
        </div>

        {statusData && !statusData.spotifyConfigured && (
          <div className="p-3 rounded-2xl bg-amber-950/20 border border-amber-800/40 text-[11px] text-amber-200/90 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              Add <code className="text-amber-300">SPOTIFY_CLIENT_ID</code> and{" "}
              <code className="text-amber-300">SPOTIFY_CLIENT_SECRET</code> in{" "}
              <code className="text-amber-300">.env.local</code> to enable Spotify OAuth login. Redirect URI:{" "}
              <code className="text-white">/api/integrations/spotify/callback</code>
            </span>
          </div>
        )}

        {spotifyConnected && spotifyLibrary?.spotifyApiError && (
          <div className="p-3 rounded-2xl bg-amber-950/20 border border-amber-800/40 text-[11px] text-amber-200/90 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>Spotify Private Library API Notice:</strong> Spotify returned{" "}
              <code className="text-amber-300">{spotifyLibrary.spotifyApiError}</code>.
              Curated Spotify playlists and music search below continue working normally!
            </span>
          </div>
        )}
      </div>

      {/* Navigation Tabs + Music Search / Direct Link */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 p-1 rounded-2xl bg-neutral-950 border border-neutral-800 w-fit">
          <button
            type="button"
            onClick={() => {
              setActiveTab("spotify");
              setSelectedPlaylist(null);
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
              activeTab === "spotify"
                ? "bg-emerald-500 text-black"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <SpotifyIcon className="w-3.5 h-3.5" />
            <span>Music &amp; Playlists</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("ambient")}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
              activeTab === "ambient"
                ? "bg-white text-black"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <CloudRain className="w-3.5 h-3.5" />
            <span>Ambient Sounds</span>
          </button>
        </div>

        {/* Search & Paste Link */}
        {activeTab !== "ambient" && (
          <div className="flex flex-col sm:flex-row gap-2 flex-1 max-w-2xl">
            <form onSubmit={handleSearch} className="flex-1 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search songs, artists, lofi, piano, or paste Spotify link..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-white"
                />
              </div>
              <button
                type="submit"
                disabled={searching || !searchQuery.trim()}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs disabled:opacity-50"
              >
                {searching ? "..." : "Search"}
              </button>
            </form>

            <form onSubmit={handlePlayUrl} className="flex items-center gap-1.5">
              <div className="relative flex-1 sm:flex-initial">
                <Link2 className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder="Spotify URL..."
                  className="w-full sm:w-44 pl-8 pr-2.5 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-white"
                />
              </div>
              <button
                type="submit"
                disabled={!customUrl.trim()}
                className="px-3 py-2 rounded-xl bg-white text-black font-bold text-xs hover:bg-neutral-200 disabled:opacity-40 shrink-0"
              >
                Play
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Playlist Drill-down View */}
      {selectedPlaylist && (
        <div className="p-5 rounded-3xl bg-neutral-950/80 border border-neutral-800 space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedPlaylist(null)}
                className="p-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <h3 className="text-sm font-bold">{selectedPlaylist.title}</h3>
                <p className="text-[11px] text-neutral-400">
                  {playlistTracks.length} tracks loaded
                </p>
              </div>
            </div>
          </div>

          {playlistLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-neutral-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading tracks...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-96 overflow-y-auto pr-1">
              {playlistTracks.map((t) => {
                const isActive = currentTrack?.id === t.id && currentTrack?.type === t.type;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      if (isActive) {
                        togglePlay();
                      } else {
                        playTrack(t, playlistTracks);
                        toast.success(`Playing ${t.title}`);
                      }
                    }}
                    className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all ${
                      isActive
                        ? "bg-neutral-800 border-white"
                        : "bg-neutral-900/60 border-neutral-800 hover:bg-neutral-900"
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-neutral-800 overflow-hidden shrink-0 flex items-center justify-center">
                      {t.thumbnail ? (
                        <img src={t.thumbnail} alt={t.title} className="w-full h-full object-cover" />
                      ) : (
                        <Music className="w-4 h-4 text-neutral-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white truncate">{t.title}</p>
                      <p className="text-[11px] text-neutral-400 truncate">{t.subtitle}</p>
                    </div>
                    {isActive && isPlaying ? (
                      <Pause className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Play className="w-4 h-4 text-neutral-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Search Results */}
      {hasSearched && activeTab !== "ambient" && !selectedPlaylist && (
        <div className="p-5 rounded-3xl bg-neutral-950/80 border border-neutral-800 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Search Results ({searchResults.length})</h3>
            <button
              type="button"
              onClick={() => {
                setSearchResults([]);
                setHasSearched(false);
              }}
              className="text-xs text-neutral-400 hover:text-white"
            >
              Clear
            </button>
          </div>

          {searching ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-neutral-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Searching music catalog...</span>
            </div>
          ) : searchResults.length === 0 ? (
            <p className="text-xs text-neutral-400 py-4">
              No tracks or playlists matched &ldquo;{searchQuery}&rdquo;. Try searching e.g. &ldquo;lofi&rdquo;, &ldquo;piano&rdquo;, &ldquo;jazz&rdquo;, or an artist name.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {searchResults.map((item) => {
                const isActive =
                  currentTrack?.id === item.id && currentTrack?.type === item.type;
                return (
                  <button
                    key={`${item.type}-${item.id}`}
                    type="button"
                    onClick={() => {
                      if (isActive) {
                        togglePlay();
                      } else if (item.mediaType === "playlist") {
                        playTrack(item);
                        toast.success(`Playing ${item.title}`);
                      } else {
                        playTrack(
                          item,
                          searchResults.filter((r) => r.mediaType !== "playlist")
                        );
                        toast.success(`Playing ${item.title}`);
                      }
                    }}
                    className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all ${
                      isActive
                        ? "bg-neutral-800 border-white"
                        : "bg-neutral-900/60 hover:bg-neutral-900 border-neutral-800"
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-neutral-800 overflow-hidden shrink-0 flex items-center justify-center">
                      {item.thumbnail ? (
                        <img
                          src={item.thumbnail}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Music className="w-4 h-4 text-neutral-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white truncate">{item.title}</p>
                      <p className="text-[11px] text-neutral-400 truncate">{item.subtitle}</p>
                    </div>
                    {isActive && isPlaying ? (
                      <Pause className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Play className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SPOTIFY & PLAYLISTS TAB */}
      {activeTab === "spotify" && !selectedPlaylist && (
        <div className="space-y-6">
          {spotifyConnected && spotifyLibLoading && (
            <div className="p-8 rounded-3xl bg-neutral-950/70 border border-neutral-800 flex items-center justify-center gap-2 text-xs text-neutral-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading your Spotify playlists &amp; liked tracks...</span>
            </div>
          )}

          {/* User's Personal Spotify Playlists (when returned by API) */}
          {hasPersonalPlaylists && (
            <div className="p-5 rounded-3xl bg-neutral-950/70 border border-neutral-800 space-y-3">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <ListMusic className="w-4 h-4 text-emerald-400" />
                <span>Your Spotify Playlists ({spotifyLibrary.playlists.length})</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {spotifyLibrary.playlists.map((pl: ParsedMusic) => (
                  <div
                    key={pl.id}
                    className="p-3 rounded-2xl bg-neutral-900/60 border border-neutral-800 flex items-center gap-3 justify-between"
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenPlaylist(pl)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <div className="w-11 h-11 rounded-xl bg-neutral-800 overflow-hidden shrink-0 flex items-center justify-center">
                        {pl.thumbnail ? (
                          <img
                            src={pl.thumbnail}
                            alt={pl.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <SpotifyIcon className="w-5 h-5 text-emerald-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{pl.title}</p>
                        <p className="text-[11px] text-neutral-400 truncate">{pl.subtitle}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playTrack(pl);
                        toast.success(`Playing ${pl.title}`);
                      }}
                      className="p-2 rounded-xl bg-emerald-500 text-black hover:bg-emerald-400 shrink-0"
                      title="Play playlist"
                    >
                      <Play className="w-3.5 h-3.5 fill-black" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* User's Liked Tracks */}
          {hasPersonalLikes && (
            <div className="p-5 rounded-3xl bg-neutral-950/70 border border-neutral-800 space-y-3">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Heart className="w-4 h-4 text-emerald-400" />
                <span>Liked Songs</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {spotifyLibrary.likedTracks.map((t: ParsedMusic) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      playTrack(t, spotifyLibrary.likedTracks);
                      toast.success(`Playing ${t.title}`);
                    }}
                    className="p-3 rounded-2xl bg-neutral-900/60 hover:bg-neutral-900 border border-neutral-800 text-left flex items-center gap-3"
                  >
                    <div className="w-10 h-10 rounded-xl bg-neutral-800 overflow-hidden shrink-0">
                      {t.thumbnail && (
                        <img src={t.thumbnail} alt={t.title} className="w-full h-full object-cover" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white truncate">{t.title}</p>
                      <p className="text-[11px] text-neutral-400 truncate">{t.subtitle}</p>
                    </div>
                    <Play className="w-4 h-4 text-emerald-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Always-visible Curated Spotify Study Playlists */}
          <div className="p-5 rounded-3xl bg-neutral-950/70 border border-neutral-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <SpotifyIcon className="w-4 h-4 text-emerald-400" />
                <span>Spotify Study Playlists ({SPOTIFY_PRESETS.length})</span>
              </h3>
              <span className="text-[11px] text-neutral-500">Click any playlist to stream</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {SPOTIFY_PRESETS.map((preset) => {
                const isActive = currentTrack?.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      if (isActive) {
                        togglePlay();
                      } else {
                        playPreset(preset);
                        toast.success(`Playing ${preset.title}`);
                      }
                    }}
                    className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all ${
                      isActive
                        ? "bg-neutral-800 border-white shadow-lg"
                        : "bg-neutral-900/60 hover:bg-neutral-900 border-neutral-800"
                    }`}
                  >
                    <div className="w-12 h-12 rounded-xl bg-neutral-800 overflow-hidden shrink-0 flex items-center justify-center">
                      {preset.thumbnail ? (
                        <img
                          src={preset.thumbnail}
                          alt={preset.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <SpotifyIcon className="w-5 h-5 text-emerald-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white truncate">{preset.title}</p>
                      <p className="text-[11px] text-neutral-400 truncate">{preset.subtitle}</p>
                    </div>
                    {isActive && isPlaying ? (
                      <Pause className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Play className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* AMBIENT SOUNDS TAB */}
      {activeTab === "ambient" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { id: "rain" as const, label: "Heavy Rain", desc: "Soft procedural rainfall", icon: CloudRain },
            { id: "whitenoise" as const, label: "White Noise", desc: "Pure focus masking", icon: Waves },
            { id: "lofi" as const, label: "Lo-Fi Drone", desc: "Warm harmonic chords", icon: Headphones },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  ambientSound.play(item.id);
                  toast.success(`Playing ${item.label}`);
                }}
                className="p-5 rounded-3xl bg-neutral-950/70 hover:bg-neutral-900 border border-neutral-800 text-left flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center text-white shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-white">{item.label}</p>
                  <p className="text-xs text-neutral-400">{item.desc}</p>
                </div>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              ambientSound.play("none");
              toast.success("Stopped ambient sound");
            }}
            className="sm:col-span-3 p-3 rounded-2xl bg-neutral-900/60 hover:bg-neutral-900 border border-neutral-800 text-xs font-semibold text-neutral-300"
          >
            Stop Ambient Sound
          </button>
        </div>
      )}
    </div>
  );
}

export default function MusicPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto py-12 text-center text-neutral-500">
          Loading Music Hub...
        </div>
      }
    >
      <MusicHubContent />
    </Suspense>
  );
}
