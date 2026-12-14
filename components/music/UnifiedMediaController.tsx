"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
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
} from "lucide-react";
import { useMusicStore } from "@/store/musicStore";
import { useTimerStore } from "@/store/timerStore";

declare global {
  interface Window {
    Spotify: any;
    onSpotifyWebPlaybackSDKReady: () => void;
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
  const { data: session } = useSession();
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
  const [showSpotifyEmbed, setShowSpotifyEmbed] = useState(false);
  const [spotifyConnectOk, setSpotifyConnectOk] = useState(false);
  const sidebarCollapsed = useTimerStore((s) => s.sidebarCollapsed);
  const isFullscreen = useTimerStore((s) => s.isFullscreen);

  const isSpotify = currentTrack?.type === "spotify";
  const isAudio = currentTrack?.type === "audio";

  // Native HTML5 Audio engine for catalog preview tracks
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

  // Sync Spotify Web API Connect playback when Spotify track changes or play/pause toggles
  useEffect(() => {
    if (!currentTrack || !isSpotify || !session?.user) {
      setSpotifyConnectOk(false);
      return;
    }

    const triggerSpotifyApi = async () => {
      try {
        if (isPlaying) {
          const isContext =
            currentTrack.mediaType === "playlist" || currentTrack.mediaType === "album";
          const res = await fetch("/api/integrations/spotify/player", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "play",
              ...(isContext
                ? { contextUri: currentTrack.uri || `spotify:${currentTrack.mediaType}:${currentTrack.id}` }
                : { uri: currentTrack.uri || `spotify:track:${currentTrack.id}` }),
            }),
          });
          setSpotifyConnectOk(res.ok);
        } else {
          const res = await fetch("/api/integrations/spotify/player", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "pause" }),
          });
          setSpotifyConnectOk(res.ok);
        }
      } catch {
        setSpotifyConnectOk(false);
      }
    };

    triggerSpotifyApi();
  }, [currentTrack?.id, isSpotify, isPlaying, session?.user]);

  if (!currentTrack) return null;

  const positionClasses = isFullscreen
    ? "left-3 right-3 sm:left-5 sm:right-auto"
    : sidebarCollapsed
    ? "left-3 right-3 sm:left-5 sm:right-auto lg:left-[6.25rem]"
    : "left-3 right-3 sm:left-5 sm:right-auto lg:left-[17.25rem]";

  return (
    <div
      className={`fixed bottom-3 sm:bottom-5 z-30 w-auto sm:w-[360px] max-w-[calc(100vw-1.5rem)] transition-all duration-300 animate-fade-in ${positionClasses}`}
    >
      {isAudio && (
        <audio
          ref={audioRef}
          src={currentTrack.embedUrl}
          onEnded={() => {
            if (queue.length > 1) {
              playNext();
            }
          }}
        />
      )}

      {/* Inline Spotify embed fallback when Spotify Connect device isn't active */}
      {isSpotify && (!spotifyConnectOk || showSpotifyEmbed) && isPlaying && (
        <div className="mb-2 rounded-2xl overflow-hidden border border-neutral-800 bg-black shadow-2xl">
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

      <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-neutral-950/95 border border-neutral-800 shadow-2xl backdrop-blur-xl text-white text-xs">
        {/* Thumbnail / Icon */}
        <Link
          href="/music"
          className="w-8 h-8 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center shrink-0 overflow-hidden"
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
          ) : (
            <Music className="w-4 h-4 text-sky-400" />
          )}
        </Link>

        {/* Track Info */}
        <div className="min-w-0 flex-1 pr-1">
          <p className="font-bold text-white truncate text-xs leading-tight">
            {currentTrack.title}
          </p>
          <p className="text-[10px] text-neutral-400 truncate flex items-center gap-1">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                isPlaying ? "bg-emerald-400 animate-pulse" : "bg-neutral-500"
              }`}
            />
            <span className="truncate">
              {currentTrack.subtitle || (isSpotify ? "Spotify" : "Audio")}
            </span>
          </p>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-0.5 shrink-0">
          {queue.length > 1 && (
            <button
              type="button"
              onClick={playPrev}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors inline-flex"
              title="Previous track"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={togglePlay}
            className="p-1.5 rounded-xl bg-white text-black hover:bg-neutral-200 transition-colors"
            title={isPlaying ? "Pause music" : "Play music"}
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
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors inline-flex"
              title="Next track"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          )}

          {isAudio && (
            <button
              type="button"
              onClick={() => setVolume(volume > 0 ? 0 : 80)}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors inline-flex"
              title={volume > 0 ? "Mute" : "Unmute"}
            >
              {volume > 0 ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-rose-400" />
              )}
            </button>
          )}

          {isSpotify && spotifyConnectOk && (
            <button
              type="button"
              onClick={() => setShowSpotifyEmbed((s) => !s)}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors"
              title="Toggle mini embed"
            >
              {showSpotifyEmbed ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          <Link
            href="/music"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors"
            title="Open Music Hub"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>

          <button
            type="button"
            onClick={stopMusic}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-400 hover:bg-neutral-900 transition-colors"
            title="Stop & clear track"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
