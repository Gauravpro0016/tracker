"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  X,
  Volume2,
  VolumeX,
  ExternalLink,
  ChevronUp,
  ChevronDown,
  Music,
  Youtube,
} from "lucide-react";
import { useMusicStore } from "@/store/musicStore";
import { useTimerStore } from "@/store/timerStore";

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

export function SpotifyIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.498 17.306c-.215.353-.674.464-1.026.25-2.812-1.718-6.352-2.107-10.523-1.155-.403.092-.806-.16-.898-.563-.092-.403.16-.806.563-.898 4.568-1.044 8.484-.598 11.634 1.34.352.215.464.674.25 1.026zm1.467-3.26c-.27.441-.849.58-1.29.31-3.218-1.977-8.125-2.55-11.932-1.393-.497.151-1.025-.132-1.176-.629-.151-.497.132-1.025.629-1.176 4.353-1.321 9.774-.683 13.459 1.58.441.27.58.849.31 1.29zm.126-3.41c-3.858-2.291-10.223-2.502-13.889-1.389-.59.18-1.22-.16-1.4-.75-.18-.59.16-1.22.75-1.4 4.218-1.28 11.248-1.037 15.688 1.6c.53.315.704 1.006.39 1.536-.314.53-1.005.704-1.535.39z" />
    </svg>
  );
}

export default function UnifiedMediaController() {
  const {
    currentTrack,
    isPlaying,
    volume,
    queue,
    togglePlay,
    playNext,
    playPrev,
    setVolume,
    stopMusic,
  } = useMusicStore();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<any>(null);

  const [ytApiReady, setYtApiReady] = useState(false);
  const [showEmbed, setShowEmbed] = useState(true);

  const sidebarCollapsed = useTimerStore((s) => s.sidebarCollapsed);
  const isFullscreen = useTimerStore((s) => s.isFullscreen);

  const isSpotify = currentTrack?.type === "spotify";
  const isYouTube = currentTrack?.type === "youtube";
  const isAudio = currentTrack?.type === "audio";

  // Load YouTube IFrame Player API lazily when a YouTube track/playlist is selected
  useEffect(() => {
    if (!isYouTube || typeof window === "undefined") return;
    if (window.YT && window.YT.Player) {
      setYtApiReady(true);
      return;
    }

    const existingScript = document.getElementById("youtube-iframe-api");
    if (!existingScript) {
      const tag = document.createElement("script");
      tag.id = "youtube-iframe-api";
      tag.src = "https://www.youtube.com/iframe_api";
      document.body.appendChild(tag);
    }

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevReady) prevReady();
      setYtApiReady(true);
    };
  }, [isYouTube]);

  // Initialize / switch YouTube video or playlist in player
  useEffect(() => {
    if (!currentTrack || !isYouTube || !ytApiReady || !ytContainerRef.current) return;

    const listMatch = currentTrack.embedUrl.match(/[?&]list=([a-zA-Z0-9_-]+)/);
    const playlistId = listMatch?.[1] || (currentTrack.mediaType === "playlist" ? currentTrack.id : undefined);
    const isPurePlaylist = currentTrack.embedUrl.includes("videoseries") || (currentTrack.mediaType === "playlist" && currentTrack.id === playlistId);
    const videoId = isPurePlaylist ? undefined : currentTrack.id;

    if (ytPlayerRef.current && typeof ytPlayerRef.current.destroy === "function") {
      try {
        ytPlayerRef.current.destroy();
      } catch {
        // ignore
      }
      ytPlayerRef.current = null;
    }

    const mountEl = document.createElement("div");
    mountEl.style.width = "100%";
    mountEl.style.height = "100%";
    ytContainerRef.current.innerHTML = "";
    ytContainerRef.current.appendChild(mountEl);

    ytPlayerRef.current = new window.YT.Player(mountEl, {
      width: "100%",
      height: "180",
      videoId,
      playerVars: {
        autoplay: 1,
        controls: 1,
        enablejsapi: 1,
        rel: 0,
        ...(playlistId ? { listType: "playlist", list: playlistId } : {}),
      },
      events: {
        onReady: (e: any) => {
          e.target.setVolume(volume);
          if (isPlaying) e.target.playVideo();
          else e.target.pauseVideo();
        },
        onStateChange: (e: any) => {
          if (e.data === window.YT?.PlayerState?.ENDED && !playlistId && queue.length > 1) {
            playNext();
          }
        },
      },
    });

    return () => {
      if (ytPlayerRef.current && typeof ytPlayerRef.current.destroy === "function") {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
      }
    };
  }, [currentTrack?.id, currentTrack?.embedUrl, isYouTube, ytApiReady]);

  // Sync YouTube play/pause & volume reactively
  useEffect(() => {
    if (!isYouTube) return;
    const player = ytPlayerRef.current;
    if (!player) return;

    try {
      if (typeof player.setVolume === "function") {
        player.setVolume(volume);
      }
      if (isPlaying && typeof player.playVideo === "function") {
        player.playVideo();
      } else if (!isPlaying && typeof player.pauseVideo === "function") {
        player.pauseVideo();
      }
    } catch {
      // player initializing
    }
  }, [isYouTube, isPlaying, volume]);

  // Native HTML5 Audio engine for catalog tracks
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !isAudio || !currentTrack) return;

    audio.volume = Math.max(0, Math.min(1, volume / 100));
    if (isPlaying) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [currentTrack?.id, currentTrack?.embedUrl, isAudio, isPlaying, volume]);

  if (!currentTrack) return null;

  const positionClasses = isFullscreen
    ? "z-[60] left-3 right-3 sm:left-5 sm:right-auto"
    : sidebarCollapsed
    ? "z-30 left-3 right-3 sm:left-5 sm:right-auto lg:left-[6.25rem]"
    : "z-30 left-3 right-3 sm:left-5 sm:right-auto lg:left-[17.25rem]";

  return (
    <div
      className={`fixed bottom-3 sm:bottom-5 print:hidden w-auto sm:w-[360px] max-w-[calc(100vw-1.5rem)] transition-all duration-300 animate-fade-in ${positionClasses}`}
    >
      {isAudio && (
        <audio
          ref={audioRef}
          src={currentTrack.embedUrl}
          onEnded={() => {
            if (queue.length > 1) playNext();
          }}
        />
      )}

      {/* YouTube Video / Playlist Player Container (stays mounted so collapsing keeps audio playing!) */}
      {isYouTube && (
        <div
          ref={ytContainerRef}
          className={
            showEmbed
              ? "mb-2 rounded-2xl overflow-hidden border border-white/[0.1] bg-black shadow-2xl h-[180px] w-full"
              : "w-px h-px opacity-0 pointer-events-none overflow-hidden fixed bottom-0 left-0"
          }
        />
      )}

      {/* Spotify Embed Player */}
      {isSpotify && showEmbed && isPlaying && (
        <div className="mb-2 rounded-2xl overflow-hidden border border-white/[0.1] bg-black shadow-2xl">
          <iframe
            key={currentTrack.embedUrl}
            src={currentTrack.embedUrl}
            width="100%"
            height="152"
            frameBorder="0"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            title="Spotify Audio"
          />
        </div>
      )}

      <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#0a0a0d]/95 border border-white/[0.1] shadow-2xl backdrop-blur-xl text-white text-xs">
        <Link
          href="/music"
          className="w-8 h-8 rounded-xl bg-neutral-900 border border-white/[0.08] flex items-center justify-center shrink-0 overflow-hidden"
          title="Open Music Hub"
        >
          {currentTrack.thumbnail ? (
            <img
              src={currentTrack.thumbnail}
              alt={currentTrack.title}
              className="w-full h-full object-cover"
            />
          ) : isSpotify ? (
            <SpotifyIcon className="w-4 h-4 text-emerald-400" />
          ) : isYouTube ? (
            <Youtube className="w-4 h-4 text-rose-500" />
          ) : (
            <Music className="w-4 h-4 text-sky-400" />
          )}
        </Link>

        <div className="min-w-0 flex-1 pr-1">
          <p className="font-semibold text-white truncate text-xs leading-tight">
            {currentTrack.title}
          </p>
          <p className="text-[10px] text-neutral-400 truncate flex items-center gap-1">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                isPlaying ? "bg-emerald-400 animate-pulse" : "bg-neutral-500"
              }`}
            />
            <span className="truncate">
              {currentTrack.subtitle || (isSpotify ? "Spotify" : isYouTube ? "YouTube" : "Audio")}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {queue.length > 1 && (
            <button
              type="button"
              onClick={playPrev}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors inline-flex"
              title="Previous track"
              aria-label="Previous track"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={togglePlay}
            className="p-1.5 rounded-xl bg-white text-black hover:bg-neutral-200 transition-colors"
            title={isPlaying ? "Pause" : "Play"}
            aria-label={isPlaying ? "Pause music" : "Play music"}
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-black" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-black" />
            )}
          </button>

          {queue.length > 1 && (
            <button
              type="button"
              onClick={playNext}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors inline-flex"
              title="Next track"
              aria-label="Next track"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          )}

          {(isAudio || isYouTube) && (
            <button
              type="button"
              onClick={() => setVolume(volume > 0 ? 0 : 80)}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors inline-flex"
              title={volume > 0 ? "Mute" : "Unmute"}
              aria-label={volume > 0 ? "Mute audio" : "Unmute audio"}
            >
              {volume > 0 ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-rose-400" />
              )}
            </button>
          )}

          {(isSpotify || isYouTube) && (
            <button
              type="button"
              onClick={() => setShowEmbed((s) => !s)}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors"
              title={showEmbed ? "Minimize video/embed (audio keeps playing)" : "Show player embed"}
              aria-label={showEmbed ? "Minimize embedded player" : "Expand embedded player"}
            >
              {showEmbed ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          <Link
            href="/music"
            className="hidden sm:inline-flex p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors"
            title="Open Music Hub"
            aria-label="Open Music Hub"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>

          <button
            type="button"
            onClick={stopMusic}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-400 hover:bg-white/[0.06] transition-colors"
            title="Stop & clear track"
            aria-label="Stop music and close player"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
