"use client";

import React, { useEffect, useRef, useState } from "react";
import { useThemeStore } from "@/store/themeStore";

interface Flake3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  baseRadius: number;
  fallSpeed: number;
  swayAmp: number;
  swayPhase: number;
}

interface Star3D {
  x: number;
  y: number;
  z: number;
  size: number;
  twinklePhase: number;
  twinkleSpeed: number;
  color: string;
  sparkle: boolean;
}

interface TrailSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

const LIGHT_COLORS = [
  "#f87171", // soft crimson
  "#4ade80", // pine green
  "#fde047", // warm champagne gold
  "#7dd3fc", // ice blue
];

const NEW_YEAR_PALETTE = [
  "#fde047", // champagne gold
  "#fef9c3", // starlight
  "#bae6fd", // midnight ice
  "#ffffff", // pure white
];

export default function WinterChristmasOverlay() {
  const snowfallEnabled = Boolean(useThemeStore((s) => s.theme.snowfallEnabled));
  const christmasMode = Boolean(useThemeStore((s) => s.theme.christmasMode));
  const newYearMode = Boolean(useThemeStore((s) => s.theme.newYearMode));
  const [mounted, setMounted] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || (!snowfallEnabled && !newYearMode)) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    // Pre-render a crisp subtle snow sprite once for 60fps performance
    const spriteSize = 32;
    const glowSprite = document.createElement("canvas");
    glowSprite.width = spriteSize;
    glowSprite.height = spriteSize;
    const sCtx = glowSprite.getContext("2d");
    if (sCtx) {
      const half = spriteSize / 2;
      const grad = sCtx.createRadialGradient(half, half, 0.5, half, half, half);
      grad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      grad.addColorStop(0.45, "rgba(224, 242, 254, 0.45)");
      grad.addColorStop(1, "rgba(186, 230, 253, 0)");
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, spriteSize, spriteSize);
    }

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

    const pointer = {
      x: width / 2,
      y: height / 2,
      prevX: width / 2,
      prevY: height / 2,
      speedX: 0,
      speedY: 0,
      active: false,
      normX: 0,
      normY: 0,
      targetNormX: 0,
      targetNormY: 0,
    };

    const trailSparks: TrailSpark[] = [];

    const spawnTrailSparks = (x: number, y: number, count: number, boost = 1) => {
      for (let i = 0; i < count; i++) {
        if (trailSparks.length >= 28) trailSparks.shift();
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.25 + Math.random() * 0.7) * boost;
        trailSparks.push({
          x: x + (Math.random() - 0.5) * 4,
          y: y + (Math.random() - 0.5) * 4,
          vx: Math.cos(angle) * speed + pointer.speedX * 0.02,
          vy: Math.sin(angle) * speed + pointer.speedY * 0.02 - 0.15,
          size: 0.9 + Math.random() * 1.1,
          life: 1,
          maxLife: 16 + Math.random() * 12,
          color: NEW_YEAR_PALETTE[Math.floor(Math.random() * NEW_YEAR_PALETTE.length)],
        });
      }
    };

    const handlePointerMove = (clientX: number, clientY: number) => {
      const firstMove = !pointer.active;
      pointer.active = true;
      pointer.speedX = firstMove ? 0 : Math.max(-20, Math.min(20, clientX - pointer.prevX));
      pointer.speedY = firstMove ? 0 : Math.max(-20, Math.min(20, clientY - pointer.prevY));

      if (newYearMode && !firstMove) {
        const dist = Math.hypot(clientX - pointer.prevX, clientY - pointer.prevY);
        if (dist > 10) {
          spawnTrailSparks(clientX, clientY, 1, 0.8);
        }
      }

      pointer.prevX = clientX;
      pointer.prevY = clientY;
      pointer.x = clientX;
      pointer.y = clientY;
      pointer.targetNormX = (clientX / Math.max(1, width) - 0.5) * 2;
      pointer.targetNormY = (clientY / Math.max(1, height) - 0.5) * 2;
    };

    const onMouseMove = (e: MouseEvent) => handlePointerMove(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) {
        handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };
    const onMouseLeave = () => {
      pointer.active = false;
      pointer.targetNormX = 0;
      pointer.targetNormY = 0;
    };
    const onMouseDown = (e: MouseEvent) => {
      handlePointerMove(e.clientX, e.clientY);
      if (newYearMode) {
        spawnTrailSparks(e.clientX, e.clientY, 6, 1.35);
      }
    };

    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("mouseleave", onMouseLeave, { passive: true });
    window.addEventListener("mousedown", onMouseDown, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });

    const spread = () => ({
      sx: Math.max(width * 0.8, 460),
      sy: Math.max(height * 0.8, 420),
    });

    // Clean, lightweight 3D Snowflakes
    const flakeCount = width < 640 ? 38 : 68;
    const createFlake = (randomY = false): Flake3D => {
      const { sx, sy } = spread();
      const z = 0.25 + Math.random() * 2.1;
      return {
        x: (Math.random() - 0.5) * sx * 2,
        y: randomY ? (Math.random() - 0.5) * sy * 2 : -sy - Math.random() * 100,
        z,
        vx: 0,
        vy: 0,
        baseRadius: 0.9 + Math.random() * 1.1,
        fallSpeed: 0.65 + Math.random() * 0.95,
        swayAmp: 0.22 + Math.random() * 0.4,
        swayPhase: Math.random() * Math.PI * 2,
      };
    };
    const flakes: Flake3D[] = snowfallEnabled
      ? Array.from({ length: flakeCount }, () => createFlake(true))
      : [];

    // Minimalist New Year Micro-Stars
    const starCount = width < 640 ? 24 : 42;
    const stars: Star3D[] = newYearMode
      ? Array.from({ length: starCount }, (_, idx) => {
          const { sx, sy } = spread();
          return {
            x: (Math.random() - 0.5) * sx * 2,
            y: (Math.random() - 0.5) * sy * 2,
            z: 0.4 + Math.random() * 2.0,
            size: 0.7 + Math.random() * 1.1,
            twinklePhase: Math.random() * Math.PI * 2,
            twinkleSpeed: 0.018 + Math.random() * 0.025,
            color: NEW_YEAR_PALETTE[Math.floor(Math.random() * NEW_YEAR_PALETTE.length)],
            sparkle: idx % 7 === 0,
          };
        })
      : [];

    const drawSubtleStar = (
      x: number,
      y: number,
      radius: number,
      color: string,
      alpha: number
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      const inner = radius * 0.24;
      for (let p = 0; p < 8; p++) {
        const r = p % 2 === 0 ? radius : inner;
        const a = (p * Math.PI) / 4;
        if (p === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    let tick = 0;
    const fov = 440;
    const repulseRadius = width < 640 ? 85 : 115;

    const render = () => {
      if (document.hidden) {
        animationId = requestAnimationFrame(render);
        return;
      }

      tick += 0.016;
      ctx.clearRect(0, 0, width, height);

      pointer.normX += (pointer.targetNormX - pointer.normX) * 0.045;
      pointer.normY += (pointer.targetNormY - pointer.normY) * 0.045;
      pointer.speedX *= 0.85;
      pointer.speedY *= 0.85;

      const cx = width / 2;
      const cy = height / 2;
      const { sx, sy } = spread();

      // 1. Refined New Year Starfield & Micro-Stardust Cursor Shimmer
      if (newYearMode) {
        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          s.twinklePhase += s.twinkleSpeed;
          s.y -= 0.04 / s.z;
          if (s.y < -sy - 20) s.y = sy + 20;

          const depthScale = fov / (fov + s.z * 320);
          const camOffsetX = -pointer.normX * (70 / (s.z + 0.5));
          const camOffsetY = -pointer.normY * (45 / (s.z + 0.5));
          const drawX = cx + (s.x + camOffsetX) * depthScale;
          const drawY = cy + (s.y + camOffsetY) * depthScale;

          if (drawX < -20 || drawX > width + 20 || drawY < -20 || drawY > height + 20) {
            continue;
          }

          const twinkle = 0.4 + 0.6 * Math.sin(s.twinklePhase);
          const alpha = Math.min(0.7, (0.14 + twinkle * 0.42) * depthScale);
          const radius = s.size * depthScale;

          if (s.sparkle && twinkle > 0.72) {
            drawSubtleStar(drawX, drawY, radius * 2.3, s.color, alpha);
          } else {
            ctx.globalAlpha = alpha;
            ctx.fillStyle = s.color;
            ctx.beginPath();
            ctx.arc(drawX, drawY, radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        }

        // Subtle fading micro-sparks (no cluttered webs or thick lines)
        for (let i = trailSparks.length - 1; i >= 0; i--) {
          const sp = trailSparks[i];
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.vx *= 0.95;
          sp.vy = sp.vy * 0.95 + 0.015;
          sp.life -= 1 / sp.maxLife;

          if (sp.life <= 0) {
            trailSparks.splice(i, 1);
            continue;
          }

          ctx.globalAlpha = sp.life * 0.65;
          ctx.fillStyle = sp.color;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size * sp.life, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      // 2. Crisp Lightweight Snowfall
      if (snowfallEnabled) {
        const windX = pointer.normX * 0.55 + Math.sin(tick * 0.3) * 0.18;

        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i];
          f.y += f.fallSpeed;
          f.x += windX + Math.sin(tick + f.swayPhase) * f.swayAmp;

          const depthScale = fov / (fov + f.z * 320);
          const camOffsetX = -pointer.normX * (90 / (f.z + 0.5));
          const camOffsetY = -pointer.normY * (50 / (f.z + 0.5));

          const screenX = cx + (f.x + camOffsetX) * depthScale;
          const screenY = cy + (f.y + camOffsetY) * depthScale;

          if (pointer.active) {
            const dx = screenX - pointer.x;
            const dy = screenY - pointer.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < repulseRadius * repulseRadius && distSq > 0.5) {
              const dist = Math.sqrt(distSq);
              const force = (1 - dist / repulseRadius) * 0.95;
              const nx = dx / dist;
              const ny = dy / dist;
              f.vx += nx * force + pointer.speedX * 0.03;
              f.vy += ny * force + pointer.speedY * 0.025;
            }
          }

          f.x += f.vx;
          f.y += f.vy;
          f.vx *= 0.92;
          f.vy *= 0.92;

          if (f.y > sy + 60) {
            f.y = -sy - 30;
            f.x = (Math.random() - 0.5) * sx * 2;
            f.vx = 0;
            f.vy = 0;
          }
          if (f.x > sx + 100) f.x = -sx - 80;
          if (f.x < -sx - 100) f.x = sx + 80;

          const drawX = cx + (f.x + camOffsetX) * depthScale;
          const drawY = cy + (f.y + camOffsetY) * depthScale;
          if (drawX < -20 || drawX > width + 20 || drawY < -20 || drawY > height + 20) {
            continue;
          }

          const radius = Math.max(0.65, f.baseRadius * depthScale * 1.25);
          const alpha = Math.min(0.75, Math.max(0.14, depthScale * 0.78));

          ctx.globalAlpha = alpha;
          const size = radius * 2.5;
          ctx.drawImage(glowSprite, drawX - size / 2, drawY - size / 2, size, size);
        }
      }

      ctx.globalAlpha = 1;
      animationId = requestAnimationFrame(render);
    };

    animationId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseleave", onMouseLeave);
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("touchmove", onTouchMove);
    };
  }, [mounted, snowfallEnabled, newYearMode]);

  if (!mounted || (!snowfallEnabled && !christmasMode && !newYearMode)) {
    return null;
  }

  const bulbCount = 12;

  return (
    <>
      {/* Whisper-subtle seasonal ambient wash */}
      {(christmasMode || newYearMode) && (
        <div
          className="fixed inset-0 pointer-events-none z-[1] select-none"
          aria-hidden="true"
          style={{
            background: christmasMode
              ? "radial-gradient(circle at 22% 0%, rgba(220, 38, 38, 0.045), transparent 40%), radial-gradient(circle at 78% 0%, rgba(22, 163, 74, 0.05), transparent 40%)"
              : "radial-gradient(circle at 22% 0%, rgba(250, 204, 21, 0.04), transparent 38%), radial-gradient(circle at 78% 0%, rgba(56, 189, 248, 0.04), transparent 40%)",
          }}
        />
      )}

      {/* Minimalist micro-LED holiday strand tucked softly along the top edge */}
      {christmasMode && (
        <div
          className="fixed top-0 left-0 right-0 h-2 pointer-events-none z-[20] overflow-hidden select-none"
          aria-hidden="true"
        >
          <div className="max-w-7xl mx-auto flex items-center justify-around px-6">
            {Array.from({ length: bulbCount }).map((_, idx) => {
              const color = LIGHT_COLORS[idx % LIGHT_COLORS.length];
              return (
                <span
                  key={idx}
                  className={`festive-bulb inline-block w-1.5 h-1.5 rounded-full ${
                    idx % 2 === 1 ? "hidden sm:inline-block" : ""
                  }`}
                  style={{
                    backgroundColor: color,
                    boxShadow: `0 0 6px ${color}`,
                    animationDelay: `${(idx % 4) * 0.5}s`,
                  }}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* Minimal 3D Snowfall + Starfield & Cursor Shimmer Canvas */}
      {(snowfallEnabled || newYearMode) && (
        <canvas
          ref={canvasRef}
          className="fixed inset-0 pointer-events-none z-[20] select-none"
          aria-hidden="true"
        />
      )}
    </>
  );
}
