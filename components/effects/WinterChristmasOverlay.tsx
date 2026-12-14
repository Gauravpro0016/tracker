"use client";

import React, { useEffect, useRef, useState } from "react";
import { useThemeStore } from "@/store/themeStore";

interface Snowflake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  speedX: number;
  opacity: number;
  swayOffset: number;
}

const LIGHT_COLORS = [
  "#ef4444", // crimson
  "#22c55e", // pine green
  "#facc15", // warm gold
  "#38bdf8", // winter ice
];

export default function WinterChristmasOverlay() {
  const snowfallEnabled = Boolean(useThemeStore((s) => s.theme.snowfallEnabled));
  const christmasMode = Boolean(useThemeStore((s) => s.theme.christmasMode));
  const [mounted, setMounted] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || !snowfallEnabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const flakeCount = width < 640 ? 40 : 72;
    const flakes: Snowflake[] = Array.from({ length: flakeCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.1 + Math.random() * 2.4,
      speedY: 0.45 + Math.random() * 1.15,
      speedX: (Math.random() - 0.5) * 0.4,
      opacity: 0.25 + Math.random() * 0.55,
      swayOffset: Math.random() * Math.PI * 2,
    }));

    let tick = 0;
    const render = () => {
      if (document.hidden) {
        animationId = requestAnimationFrame(render);
        return;
      }

      tick += 0.015;
      ctx.clearRect(0, 0, width, height);

      for (const f of flakes) {
        f.y += f.speedY;
        f.x += f.speedX + Math.sin(tick + f.swayOffset) * 0.32;

        if (f.y > height + 6) {
          f.y = -6;
          f.x = Math.random() * width;
        }
        if (f.x > width + 6) f.x = -6;
        if (f.x < -6) f.x = width + 6;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(240, 249, 255, ${f.opacity})`;
        ctx.fill();
      }

      animationId = requestAnimationFrame(render);
    };

    animationId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener("resize", resize);
    };
  }, [mounted, snowfallEnabled]);

  if (!mounted || (!snowfallEnabled && !christmasMode)) {
    return null;
  }

  const bulbCount = 26;

  return (
    <>
      {/* Subtle festive top/bottom seasonal ambient glow when Christmas mode is on */}
      {christmasMode && (
        <div
          className="fixed inset-0 pointer-events-none z-[1] select-none"
          aria-hidden="true"
          style={{
            background:
              "radial-gradient(circle at 20% 0%, rgba(220, 38, 38, 0.10), transparent 42%), radial-gradient(circle at 80% 0%, rgba(22, 163, 74, 0.11), transparent 42%)",
          }}
        />
      )}

      {/* Subtle twinkling holiday lights along very top edge */}
      {christmasMode && (
        <div
          className="fixed top-0 left-0 right-0 h-5 pointer-events-none z-[45] overflow-hidden select-none"
          aria-hidden="true"
        >
          <div className="w-full h-1.5 border-b border-emerald-900/50" />
          <div className="flex items-start justify-between px-3 -mt-0.5">
            {Array.from({ length: bulbCount }).map((_, idx) => {
              const color = LIGHT_COLORS[idx % LIGHT_COLORS.length];
              return (
                <span
                  key={idx}
                  className="festive-bulb inline-block w-2 h-2.5 rounded-full"
                  style={{
                    backgroundColor: color,
                    boxShadow: `0 0 8px ${color}`,
                    animationDelay: `${(idx % 5) * 0.4}s`,
                  }}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* Smooth 60fps canvas snowfall */}
      {snowfallEnabled && (
        <canvas
          ref={canvasRef}
          className="fixed inset-0 pointer-events-none z-[45] select-none"
          aria-hidden="true"
        />
      )}
    </>
  );
}
