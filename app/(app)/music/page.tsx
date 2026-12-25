"use client";

import React, { useState, Suspense } from "react";
import {
  Play,
  Pause,
  Search,
  Music,
  CloudRain,
  Waves,
  Headphones,
  Loader2,
  Link2,
  Youtube,
} from "lucide-react";
import { toast } from "sonner";
import { useMusicStore } from "@/store/musicStore";
import {
  SPOTIFY_PRESETS,
  YOUTUBE_PRESETS,
  parseMusicUrl,
  ParsedMusic,
} from "@/lib/music-parser";
import { ambientSound } from "@/lib/ambient";
import { SpotifyIcon } from "@/components/music/UnifiedMediaController";

function MusicHubContent() {
  const { currentTrack, isPlaying, playTrack, playPreset, togglePlay } = useMusicStore();

  const [activeTab, setActiveTab] = useState<"youtube" | "spotify" | "ambient">("youtube");
  const [searchQuery, setSearchQuery] = useState("");
  const [customUrl, setCustomUrl] = useState("");
  const [searchResults, setSearchResults] = useState<ParsedMusic[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [resolvingLink, setResolvingLink] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    setSearching(true);
    setHasSearched(true);
    try {
      const res = await fetch(`/api/music/search?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.resolvedLink) {
          playTrack(data.resolvedLink);
          toast.success(`Playing ${data.resolvedLink.title}`);
          setSearchQuery("");
          setHasSearched(false);
          return;
        }
        const combined = [...(data.playlists || []), ...(data.tracks || [])];
        setSearchResults(combined);
        if (combined.length === 0) {
          toast.info("No matching tracks or playlists found.");
        }
      } else {
        toast.error("Search failed. Please try again.");
      }
    } finally {
      setSearching(false);
    }
  };

  const handlePlayUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = customUrl.trim();
    if (!raw) return;

    const parsed = parseMusicUrl(raw);
    if (!parsed) {
      toast.error("Enter a valid YouTube video/playlist or Spotify link.");
      return;
    }

    setResolvingLink(true);
    try {
      const res = await fetch(`/api/music/search?q=${encodeURIComponent(raw)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.resolvedLink) {
          playTrack(data.resolvedLink);
          toast.success(`Playing ${data.resolvedLink.title}`);
          setCustomUrl("");
          return;
        }
      }
      playTrack(parsed);
      toast.success(`Playing ${parsed.title}`);
      setCustomUrl("");
    } finally {
      setResolvingLink(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-28 animate-fade-in text-white">
      {/* Page Header */}
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">
          <Headphones className="w-3.5 h-3.5" />
          <span>Study Audio Workspace</span>
        </div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
          YouTube, Spotify &amp; Study Audio
        </h1>
        <p className="text-xs text-neutral-400">
          Paste any YouTube video or playlist link, play curated Spotify focus playlists, search tracks, or run ambient soundscapes — no music login required.
        </p>
      </div>

      {/* Paste Link + Search Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0a0a0d] border border-white/[0.08] grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Paste YouTube / Spotify URL */}
        <form onSubmit={handlePlayUrl} className="flex items-center gap-2">
          <div className="relative flex-1">
            <Link2 className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-3" />
            <input
              type="text"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="Paste YouTube video / playlist or Spotify URL..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.08] text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-white/30"
            />
          </div>
          <button
            type="submit"
            disabled={!customUrl.trim() || resolvingLink}
            className="px-4 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold text-xs disabled:opacity-40 shrink-0 transition-colors"
          >
            {resolvingLink ? "Loading..." : "Play Link"}
          </button>
        </form>

        {/* Search Catalog */}
        <form onSubmit={handleSearch} className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search songs, artists, lofi, piano, jazz..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-black/60 border border-white/[0.08] text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-white/30"
            />
          </div>
          <button
            type="submit"
            disabled={searching || !searchQuery.trim()}
            className="px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-white font-semibold text-xs disabled:opacity-40 shrink-0 transition-colors"
          >
            {searching ? "..." : "Search"}
          </button>
        </form>
      </div>

      {/* Category Tabs */}
      <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#0a0a0d] border border-white/[0.08] w-fit flex-wrap">
        <button
          type="button"
          onClick={() => setActiveTab("youtube")}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
            activeTab === "youtube"
              ? "bg-white text-black font-semibold"
              : "text-neutral-400 hover:text-white"
          }`}
        >
          <Youtube className="w-3.5 h-3.5 text-rose-500" />
          <span>YouTube Streams</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("spotify")}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
            activeTab === "spotify"
              ? "bg-white text-black font-semibold"
              : "text-neutral-400 hover:text-white"
          }`}
        >
          <SpotifyIcon className="w-3.5 h-3.5 text-emerald-400" />
          <span>Spotify Playlists</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("ambient")}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
            activeTab === "ambient"
              ? "bg-white text-black font-semibold"
              : "text-neutral-400 hover:text-white"
          }`}
        >
          <CloudRain className="w-3.5 h-3.5" />
          <span>Ambient Sounds</span>
        </button>
      </div>

      {/* Search Results */}
      {hasSearched && (
        <div className="p-5 rounded-2xl bg-[#0a0a0d] border border-white/[0.08] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
              Search Results ({searchResults.length})
            </h3>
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
            <p className="text-xs text-neutral-500 py-4">
              No tracks matched &ldquo;{searchQuery}&rdquo;. Try another keyword or paste a YouTube/Spotify link above.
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
                      } else {
                        playTrack(
                          item,
                          searchResults.filter((r) => r.mediaType !== "playlist")
                        );
                        toast.success(`Playing ${item.title}`);
                      }
                    }}
                    className={`p-3 rounded-xl border text-left flex items-center gap-3 transition-colors ${
                      isActive
                        ? "bg-white/[0.09] border-white/25"
                        : "bg-black/40 hover:bg-white/[0.05] border-white/[0.07]"
                    }`}
                  >
                    <div className="w-10 h-10 rounded-lg bg-neutral-900 overflow-hidden shrink-0 flex items-center justify-center">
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
                      <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                      <p className="text-[11px] text-neutral-400 truncate">{item.subtitle}</p>
                    </div>
                    {isActive && isPlaying ? (
                      <Pause className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Play className="w-4 h-4 text-neutral-300 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* YOUTUBE TAB */}
      {activeTab === "youtube" && (
        <div className="p-5 rounded-2xl bg-[#0a0a0d] border border-white/[0.08] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Youtube className="w-4 h-4 text-rose-500" />
              <span>YouTube Focus Streams &amp; Playlists</span>
            </h3>
            <span className="text-[11px] text-neutral-500">
              Supports any YouTube video, live stream, or <code className="text-neutral-300">playlist?list=</code> link above
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {YOUTUBE_PRESETS.map((preset) => {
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
                  className={`p-3 rounded-xl border text-left flex items-center gap-3 transition-colors ${
                    isActive
                      ? "bg-white/[0.09] border-white/25"
                      : "bg-black/40 hover:bg-white/[0.05] border-white/[0.07]"
                  }`}
                >
                  <div className="w-12 h-12 rounded-lg bg-neutral-900 overflow-hidden shrink-0 flex items-center justify-center">
                    {preset.thumbnail ? (
                      <img
                        src={preset.thumbnail}
                        alt={preset.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Youtube className="w-5 h-5 text-rose-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-white truncate">{preset.title}</p>
                    <p className="text-[11px] text-neutral-400 truncate">{preset.subtitle}</p>
                  </div>
                  {isActive && isPlaying ? (
                    <Pause className="w-4 h-4 text-rose-400 shrink-0" />
                  ) : (
                    <Play className="w-4 h-4 text-neutral-300 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* SPOTIFY PLAYLISTS TAB */}
      {activeTab === "spotify" && (
        <div className="p-5 rounded-2xl bg-[#0a0a0d] border border-white/[0.08] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <SpotifyIcon className="w-4 h-4 text-emerald-400" />
              <span>Spotify Study Playlists ({SPOTIFY_PRESETS.length})</span>
            </h3>
            <span className="text-[11px] text-neutral-500">
              Click to stream or paste any Spotify playlist/track URL above
            </span>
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
                  className={`p-3 rounded-xl border text-left flex items-center gap-3 transition-colors ${
                    isActive
                      ? "bg-white/[0.09] border-white/25"
                      : "bg-black/40 hover:bg-white/[0.05] border-white/[0.07]"
                  }`}
                >
                  <div className="w-12 h-12 rounded-lg bg-neutral-900 overflow-hidden shrink-0 flex items-center justify-center">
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
                    <p className="text-xs font-semibold text-white truncate">{preset.title}</p>
                    <p className="text-[11px] text-neutral-400 truncate">{preset.subtitle}</p>
                  </div>
                  {isActive && isPlaying ? (
                    <Pause className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Play className="w-4 h-4 text-neutral-300 shrink-0" />
                  )}
                </button>
              );
            })}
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
                className="p-5 rounded-2xl bg-[#0a0a0d] hover:bg-white/[0.04] border border-white/[0.08] text-left flex items-center gap-3.5 transition-colors"
              >
                <div className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-white shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{item.label}</p>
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
            className="sm:col-span-3 p-3 rounded-xl bg-[#0a0a0d] hover:bg-white/[0.05] border border-white/[0.08] text-xs font-medium text-neutral-300 transition-colors"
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
