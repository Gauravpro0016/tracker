"use client";

import React, { useState, useEffect } from "react";
import { useThemeStore, BUILT_IN_WALLPAPERS } from "@/store/themeStore";

export default function WallpaperBackground() {
  const { wallpaper, theme } = useThemeStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const resolveWallpaperUrl = (url?: string) => {
    if (!url) return BUILT_IN_WALLPAPERS[0].url;
    const match = BUILT_IN_WALLPAPERS.find((w) => w.id === url || w.url === url);
    return match ? match.url : url;
  };

  const getYouTubeEmbedUrl = (url: string) => {
    try {
      let videoId = "";
      if (url.includes("youtu.be/")) {
        videoId = url.split("youtu.be/")[1]?.split("?")[0];
      } else if (url.includes("watch?v=")) {
        videoId = url.split("watch?v=")[1]?.split("&")[0];
      } else if (url.includes("embed/")) {
        videoId = url.split("embed/")[1]?.split("?")[0];
      }
      return videoId
        ? `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&controls=0&loop=1&playlist=${videoId}&playsinline=1`
        : "";
    } catch {
      return "";
    }
  };

  if (!mounted) {
    return <div className="fixed inset-0 pointer-events-none -z-10 bg-black select-none print:hidden" />;
  }

  const resolvedImageUrl = resolveWallpaperUrl(wallpaper.url);
  const blurVal = wallpaper.blurAmount || 0;
  const overlayVal = wallpaper.overlayOpacity !== undefined ? wallpaper.overlayOpacity : 0.5;

  return (
    <div className="fixed inset-0 pointer-events-none -z-10 overflow-hidden select-none print:hidden">
      {/* Background Media */}
      {wallpaper.type === "preset" || wallpaper.type === "image" ? (
        resolvedImageUrl ? (
          <div
            className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-all duration-700"
            style={{
              backgroundImage: `url(${resolvedImageUrl})`,
              filter: `blur(${blurVal}px)`,
              transform: blurVal > 0 ? "scale(1.05)" : "none",
            }}
          />
        ) : null
      ) : wallpaper.type === "video" ? (
        wallpaper.url ? (
          <video
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 w-full h-full object-cover transition-all duration-700"
            style={{
              filter: `blur(${blurVal}px)`,
              transform: blurVal > 0 ? "scale(1.05)" : "none",
            }}
          >
            <source src={wallpaper.url} type="video/mp4" />
          </video>
        ) : null
      ) : wallpaper.type === "youtube" ? (
        wallpaper.url ? (
          <iframe
            src={getYouTubeEmbedUrl(wallpaper.url)}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none border-0"
            allow="autoplay; encrypted-media"
            style={{
              filter: `blur(${blurVal}px)`,
              transform: "scale(1.25)",
            }}
          />
        ) : null
      ) : wallpaper.type === "gradient" ? (
        <div
          className="absolute inset-0 transition-all duration-700"
          style={{
            background: wallpaper.url || "linear-gradient(135deg, #0a0a0a 0%, #171717 100%)",
            filter: `blur(${blurVal}px)`,
          }}
        />
      ) : null}

      {/* Theme Base / Dark Overlay Layer */}
      <div
        className="absolute inset-0 transition-all duration-300"
        style={{
          backgroundColor: theme?.backgroundColor || "#000000",
          opacity: wallpaper.type === "color" ? 1 : overlayVal,
        }}
      />
    </div>
  );
}
