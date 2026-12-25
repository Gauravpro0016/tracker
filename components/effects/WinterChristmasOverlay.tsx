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
  spin: number;
  spinSpeed: number;
  crystal: boolean;
}

interface Star3D {
  x: number;
  y: number;
  z: number;
  size: number;
  twinklePhase: number;
  twinkleSpeed: number;
  color: string;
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
  isStar: boolean;
  rotation: number;
  rotSpeed: number;
}

const LIGHT_COLORS = [
  "#ef4444", // crimson
  "#22c55e", // pine green
  "#facc15", // warm gold
  "#38bdf8", // winter ice
];

const NEW_YEAR_PALETTE = [
  "#facc15", // champagne gold
  "#fef08a", // soft starlight
  "#7dd3fc", // midnight ice
  "#f9a8d4", // rose champagne
  "#ffffff", // crisp star white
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
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    // Pre-render a soft glowing sprite once to maintain 60fps
    const spriteSize = 64;
    const glowSprite = document.createElement("canvas");
    glowSprite.width = spriteSize;
    glowSprite.height = spriteSize;
    const sCtx = glowSprite.getContext("2d");
    if (sCtx) {
      const half = spriteSize / 2;
      const grad = sCtx.createRadialGradient(half, half, 1, half, half, half);
      grad.addColorStop(0, "rgba(255, 255, 255, 1)");
      grad.addColorStop(0.35, "rgba(224, 242, 254, 0.78)");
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
      hoveringInteractive: false,
      normX: 0,
      normY: 0,
      targetNormX: 0,
      targetNormY: 0,
      burstFrames: 0,
    };

    const trailSparks: TrailSpark[] = [];
    const trailHistory: Array<{ x: number; y: number; life: number }> = [];

    const spawnTrailSparks = (
      x: number,
      y: number,
      count: number,
      speedBoost = 1,
      gravityScale = 0.02
    ) => {
      for (let i = 0; i < count; i++) {
        if (trailSparks.length >= 160) trailSparks.shift();
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.35 + Math.random() * 1.4) * speedBoost;
        trailSparks.push({
          x: x + (Math.random() - 0.5) * 6,
          y: y + (Math.random() - 0.5) * 6,
          vx: Math.cos(angle) * speed + pointer.speedX * 0.03,
          vy: Math.sin(angle) * speed + pointer.speedY * 0.03 - gravityScale * 8,
          size: 1.4 + Math.random() * 2.8,
          life: 1,
          maxLife: 24 + Math.random() * 24,
          color: NEW_YEAR_PALETTE[Math.floor(Math.random() * NEW_YEAR_PALETTE.length)],
          isStar: Math.random() < 0.45,
          rotation: Math.random() * Math.PI,
          rotSpeed: (Math.random() - 0.5) * 0.12,
        });
      }
    };

    const handlePointerMove = (
      clientX: number,
      clientY: number,
      target?: EventTarget | null
    ) => {
      const firstMove = !pointer.active;
      pointer.active = true;
      pointer.speedX = firstMove ? 0 : Math.max(-35, Math.min(35, clientX - pointer.prevX));
      pointer.speedY = firstMove ? 0 : Math.max(-35, Math.min(35, clientY - pointer.prevY));

      const isInteractive =
        target instanceof Element &&
        Boolean(target.closest("a, button, [role='button'], input, select, summary"));
      pointer.hoveringInteractive = isInteractive;

      if (newYearMode && !firstMove) {
        const dx = clientX - pointer.prevX;
        const dy = clientY - pointer.prevY;
        const dist = Math.hypot(dx, dy);
        if (dist > 2) {
          trailHistory.push({ x: clientX, y: clientY, life: 1 });
          if (trailHistory.length > 20) trailHistory.shift();
          const emitCount = isInteractive ? 2 : dist > 14 ? 2 : 1;
          spawnTrailSparks(clientX, clientY, emitCount, isInteractive ? 1.25 : 0.85, 0.015);
        }
      }

      pointer.prevX = clientX;
      pointer.prevY = clientY;
      pointer.x = clientX;
      pointer.y = clientY;
      pointer.targetNormX = (clientX / Math.max(1, width) - 0.5) * 2;
      pointer.targetNormY = (clientY / Math.max(1, height) - 0.5) * 2;
    };

    const onMouseMove = (e: MouseEvent) =>
      handlePointerMove(e.clientX, e.clientY, e.target);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) {
        handlePointerMove(e.touches[0].clientX, e.touches[0].clientY, e.target);
      }
    };
    const onMouseLeave = () => {
      pointer.active = false;
      pointer.hoveringInteractive = false;
      pointer.targetNormX = 0;
      pointer.targetNormY = 0;
    };
    const onMouseDown = (e: MouseEvent) => {
      handlePointerMove(e.clientX, e.clientY, e.target);
      pointer.burstFrames = 10;
      if (newYearMode) {
        spawnTrailSparks(e.clientX, e.clientY, 16, 2.1, 0.04);
      }
    };

    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("mouseleave", onMouseLeave, { passive: true });
    window.addEventListener("mousedown", onMouseDown, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });

    const spread = () => ({
      sx: Math.max(width * 0.85, 500),
      sy: Math.max(height * 0.85, 450),
    });

    // 3D Snowflakes (when snowfallEnabled)
    const flakeCount = width < 640 ? 75 : 135;
    const createFlake = (randomY = false): Flake3D => {
      const { sx, sy } = spread();
      const z = 0.14 + Math.random() * 2.26;
      return {
        x: (Math.random() - 0.5) * sx * 2,
        y: randomY ? (Math.random() - 0.5) * sy * 2 : -sy - Math.random() * 140,
        z,
        vx: 0,
        vy: 0,
        baseRadius: 1.5 + Math.random() * 2.4,
        fallSpeed: 0.9 + Math.random() * 1.4,
        swayAmp: 0.35 + Math.random() * 0.65,
        swayPhase: Math.random() * Math.PI * 2,
        spin: Math.random() * Math.PI * 2,
        spinSpeed: (Math.random() - 0.5) * 0.025,
        crystal: z < 0.72 && Math.random() < 0.45,
      };
    };
    const flakes: Flake3D[] = snowfallEnabled
      ? Array.from({ length: flakeCount }, () => createFlake(true))
      : [];

    // 3D Interactive New Year Stars (when newYearMode)
    const starCount = width < 640 ? 52 : 95;
    const stars: Star3D[] = newYearMode
      ? Array.from({ length: starCount }, () => {
          const { sx, sy } = spread();
          return {
            x: (Math.random() - 0.5) * sx * 2,
            y: (Math.random() - 0.5) * sy * 2,
            z: 0.25 + Math.random() * 2.1,
            size: 1.2 + Math.random() * 2.4,
            twinklePhase: Math.random() * Math.PI * 2,
            twinkleSpeed: 0.025 + Math.random() * 0.045,
            color: NEW_YEAR_PALETTE[Math.floor(Math.random() * NEW_YEAR_PALETTE.length)],
          };
        })
      : [];

    const drawFourPointStar = (
      x: number,
      y: number,
      radius: number,
      rotation: number,
      color: string,
      alpha: number
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rotation);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      const inner = radius * 0.28;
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
    const fov = 420;
    const repulseRadius = width < 640 ? 110 : 155;
    const constellationRadius = width < 640 ? 115 : 165;

    const render = () => {
      if (document.hidden) {
        animationId = requestAnimationFrame(render);
        return;
      }

      tick += 0.016;
      ctx.clearRect(0, 0, width, height);

      pointer.normX += (pointer.targetNormX - pointer.normX) * 0.055;
      pointer.normY += (pointer.targetNormY - pointer.normY) * 0.055;
      pointer.speedX *= 0.88;
      pointer.speedY *= 0.88;
      if (pointer.burstFrames > 0) pointer.burstFrames -= 1;

      const cx = width / 2;
      const cy = height / 2;
      const { sx, sy } = spread();

      // 1. New Year 3D Starfield & Hover Constellations
      if (newYearMode) {
        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          s.twinklePhase += s.twinkleSpeed;
          // Subtle slow sky drift
          s.x += Math.sin(tick * 0.15 + s.twinklePhase) * 0.08;
          s.y -= 0.06 / s.z;
          if (s.y < -sy - 30) s.y = sy + 30;

          const depthScale = fov / (fov + s.z * 320);
          const camOffsetX = -pointer.normX * (135 / (s.z + 0.4));
          const camOffsetY = -pointer.normY * (85 / (s.z + 0.4));
          const drawX = cx + (s.x + camOffsetX) * depthScale;
          const drawY = cy + (s.y + camOffsetY) * depthScale;

          if (drawX < -25 || drawX > width + 25 || drawY < -25 || drawY > height + 25) {
            continue;
          }

          let hoverBoost = 0;
          if (pointer.active) {
            const dx = drawX - pointer.x;
            const dy = drawY - pointer.y;
            const dist = Math.hypot(dx, dy);
            if (dist < constellationRadius) {
              hoverBoost = 1 - dist / constellationRadius;
              // Draw delicate golden constellation thread to cursor
              ctx.beginPath();
              ctx.moveTo(drawX, drawY);
              ctx.lineTo(pointer.x, pointer.y);
              ctx.strokeStyle = pointer.hoveringInteractive
                ? `rgba(250, 204, 21, ${hoverBoost * 0.34})`
                : `rgba(186, 230, 253, ${hoverBoost * 0.22})`;
              ctx.lineWidth = 0.75;
              ctx.stroke();
            }
          }

          const twinkle = 0.45 + 0.55 * Math.sin(s.twinklePhase);
          const alpha = Math.min(0.95, (0.22 + twinkle * 0.55) * depthScale + hoverBoost * 0.45);
          const radius = s.size * depthScale * (1 + hoverBoost * 1.15);

          if (radius > 2.0 || hoverBoost > 0.25) {
            drawFourPointStar(
              drawX,
              drawY,
              radius * 2.1,
              tick * 0.35 + s.twinklePhase * 0.2,
              s.color,
              alpha
            );
          } else {
            ctx.globalAlpha = alpha;
            ctx.fillStyle = s.color;
            ctx.beginPath();
            ctx.arc(drawX, drawY, radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        }

        // 2. Smooth Luminous Ribbon Trail behind Cursor
        if (trailHistory.length > 1) {
          for (let t = trailHistory.length - 1; t >= 0; t--) {
            trailHistory[t].life -= 0.055;
            if (trailHistory[t].life <= 0) {
              trailHistory.splice(t, 1);
            }
          }
          if (trailHistory.length > 1) {
            for (let t = 1; t < trailHistory.length; t++) {
              const p0 = trailHistory[t - 1];
              const p1 = trailHistory[t];
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.strokeStyle = pointer.hoveringInteractive
                ? `rgba(250, 204, 21, ${p1.life * 0.48})`
                : `rgba(254, 240, 138, ${p1.life * 0.32})`;
              ctx.lineWidth = Math.max(0.6, p1.life * (pointer.hoveringInteractive ? 3.2 : 2.2));
              ctx.lineCap = "round";
              ctx.stroke();
            }
          }
        }

        // 3. Twinkling Stardust & Click Sparkle Particles
        for (let i = trailSparks.length - 1; i >= 0; i--) {
          const sp = trailSparks[i];
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.vx *= 0.96;
          sp.vy = sp.vy * 0.96 + 0.025;
          sp.rotation += sp.rotSpeed;
          sp.life -= 1 / sp.maxLife;

          if (sp.life <= 0) {
            trailSparks.splice(i, 1);
            continue;
          }

          if (sp.isStar) {
            drawFourPointStar(
              sp.x,
              sp.y,
              sp.size * (0.6 + sp.life * 0.9),
              sp.rotation,
              sp.color,
              sp.life * 0.9
            );
          } else {
            ctx.globalAlpha = sp.life * 0.85;
            ctx.fillStyle = sp.color;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, sp.size * sp.life, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        }
      }

      // 4. 3D Interactive Snowfall
      if (snowfallEnabled) {
        const windX = pointer.normX * 0.9 + Math.sin(tick * 0.35) * 0.28;

        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i];
          f.y += f.fallSpeed;
          f.x += windX + Math.sin(tick + f.swayPhase) * f.swayAmp;
          f.spin += f.spinSpeed;

          const depthScale = fov / (fov + f.z * 320);
          const camOffsetX = -pointer.normX * (160 / (f.z + 0.35));
          const camOffsetY = -pointer.normY * (95 / (f.z + 0.35));

          const screenX = cx + (f.x + camOffsetX) * depthScale;
          const screenY = cy + (f.y + camOffsetY) * depthScale;

          if (pointer.active) {
            const dx = screenX - pointer.x;
            const dy = screenY - pointer.y;
            const distSq = dx * dx + dy * dy;
            const effectiveRadius = repulseRadius * (pointer.burstFrames > 0 ? 1.45 : 1);

            if (distSq < effectiveRadius * effectiveRadius && distSq > 0.5) {
              const dist = Math.sqrt(distSq);
              const force = (1 - dist / effectiveRadius) * (pointer.burstFrames > 0 ? 4.8 : 1.7);
              const depthInfluence = Math.min(1.6, 0.5 + depthScale);
              const nx = dx / dist;
              const ny = dy / dist;

              f.vx +=
                (nx * force * 1.15 - ny * force * 0.45 + pointer.speedX * 0.065) * depthInfluence;
              f.vy +=
                (ny * force * 0.95 + nx * force * 0.45 + pointer.speedY * 0.05) * depthInfluence;
            }
          }

          f.x += f.vx;
          f.y += f.vy;
          f.vx *= 0.93;
          f.vy *= 0.93;

          if (f.y > sy + 90) {
            f.y = -sy - 40;
            f.x = (Math.random() - 0.5) * sx * 2;
            f.vx = 0;
            f.vy = 0;
          }
          if (f.x > sx + 140) f.x = -sx - 120;
          if (f.x < -sx - 140) f.x = sx + 120;

          const drawX = cx + (f.x + camOffsetX) * depthScale;
          const drawY = cy + (f.y + camOffsetY) * depthScale;
          if (drawX < -30 || drawX > width + 30 || drawY < -30 || drawY > height + 30) {
            continue;
          }

          const radius = Math.max(0.7, f.baseRadius * depthScale * 1.45);
          const alpha = Math.min(0.92, Math.max(0.18, depthScale * 0.95));

          ctx.globalAlpha = alpha;
          const size = radius * 3.4;
          ctx.drawImage(glowSprite, drawX - size / 2, drawY - size / 2, size, size);

          if (f.crystal && radius > 2.2) {
            ctx.save();
            ctx.translate(drawX, drawY);
            ctx.rotate(f.spin);
            ctx.strokeStyle = `rgba(240, 249, 255, ${alpha * 0.75})`;
            ctx.lineWidth = 0.85;
            const arm = radius * 1.55;
            for (let a = 0; a < 3; a++) {
              ctx.beginPath();
              ctx.moveTo(-arm, 0);
              ctx.lineTo(arm, 0);
              ctx.stroke();
              ctx.rotate(Math.PI / 3);
            }
            ctx.restore();
          }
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

  const bulbCount = 26;

  return (
    <>
      {/* Subtle festive seasonal ambient glow */}
      {(christmasMode || newYearMode) && (
        <div
          className="fixed inset-0 pointer-events-none z-[1] select-none"
          aria-hidden="true"
          style={{
            background: christmasMode
              ? "radial-gradient(circle at 20% 0%, rgba(220, 38, 38, 0.10), transparent 42%), radial-gradient(circle at 80% 0%, rgba(22, 163, 74, 0.11), transparent 42%)"
              : "radial-gradient(circle at 20% 0%, rgba(250, 204, 21, 0.07), transparent 42%), radial-gradient(circle at 80% 0%, rgba(56, 189, 248, 0.07), transparent 45%)",
          }}
        />
      )}

      {/* Subtle twinkling holiday lights along top edge */}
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

      {/* Interactive 3D Snow + New Year Starfield & Cursor Trail Canvas */}
      {(snowfallEnabled || newYearMode) && (
        <canvas
          ref={canvasRef}
          className="fixed inset-0 pointer-events-none z-[45] select-none"
          aria-hidden="true"
        />
      )}
    </>
  );
}
