import React, { useEffect, useRef } from 'react';

interface Star {
  x: number;
  y: number;
  r: number;
  baseAlpha: number;
  color: string;
  speed: number;
  parallax: number;
  twinkle: boolean;
  twinklePeriod: number;
  twinklePhase: number;
  bright: boolean;
}

// Deterministic pseudo-random generator for stable star placement
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickStarColor(rng: () => number): string {
  const roll = rng();
  if (roll < 0.75) return rng() < 0.5 ? '#FFFFFF' : '#F4F4F5';
  if (roll < 0.90) return '#E2E8F0';
  return '#F5F5F0';
}

function buildStars(width: number, height: number): Star[] {
  const count = width >= 1600 ? 320 : width >= 768 ? 220 : 120;
  const rng = mulberry32(19042026);
  const stars: Star[] = [];

  for (let i = 0; i < count; i += 1) {
    const tierRoll = rng();
    let r: number;
    let baseAlpha: number;
    let speed: number;
    let parallax: number;
    let bright = false;
    let twinkle = false;

    if (tierRoll < 0.80) {
      // 80% distant micro-dust
      r = 0.35 + rng() * 0.30;
      baseAlpha = 0.12 + rng() * 0.18;
      speed = 0.006;
      parallax = 0.35;
    } else if (tierRoll < 0.97) {
      // 17% medium stars
      r = 0.70 + rng() * 0.30;
      baseAlpha = 0.32 + rng() * 0.26;
      speed = 0.014;
      parallax = 0.65;
      twinkle = rng() < 0.72; // ~12% of total stars
    } else {
      // 3% slightly brighter stars (max 1.35px, delicate glow only)
      r = 1.10 + rng() * 0.25;
      baseAlpha = 0.65 + rng() * 0.20;
      speed = 0.024;
      parallax = 1.0;
      bright = true;
      twinkle = true;
    }

    stars.push({
      x: rng() * width,
      y: rng() * height,
      r,
      baseAlpha,
      color: pickStarColor(rng),
      speed,
      parallax,
      twinkle,
      twinklePeriod: 4 + rng() * 5,
      twinklePhase: rng() * Math.PI * 2,
      bright,
    });
  }

  return stars;
}

export const SpaceBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let stars: Star[] = buildStars(width, height);

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let rafId = 0;
    let lastTime = performance.now();
    let hidden = document.hidden;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = buildStars(width, height);
    };

    const drawFrame = (nowSec: number, dtScale: number, advanceDrift: boolean) => {
      ctx.clearRect(0, 0, width, height);

      if (advanceDrift) {
        const lerp = Math.min(1, 0.03 * dtScale);
        curX += (targetX - curX) * lerp;
        curY += (targetY - curY) * lerp;
      }

      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        if (advanceDrift) {
          s.y -= s.speed * dtScale;
          if (s.y < -4) {
            s.y = height + 4;
          }
        }

        const px = s.x + curX * 5 * s.parallax;
        const py = s.y + curY * 5 * s.parallax;
        const alpha =
          s.twinkle && advanceDrift
            ? s.baseAlpha * (0.82 + 0.18 * Math.sin((nowSec * Math.PI * 2) / s.twinklePeriod + s.twinklePhase))
            : s.baseAlpha;

        ctx.fillStyle = s.color;
        if (s.bright) {
          ctx.globalAlpha = alpha * 0.08;
          ctx.beginPath();
          ctx.arc(px, py, s.r * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.globalAlpha = alpha;
        if (s.r <= 0.7) {
          const size = s.r * 1.9;
          ctx.fillRect(px - size * 0.5, py - size * 0.5, size, size);
        } else {
          ctx.beginPath();
          ctx.arc(px, py, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      if (hidden || motionQuery.matches) {
        rafId = 0;
        return;
      }
      const elapsed = now - lastTime;
      if (elapsed >= 32) {
        const dtScale = Math.min(4, elapsed / 16.6667);
        lastTime = now;
        drawFrame(now * 0.001, dtScale, true);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (motionQuery.matches) {
        drawFrame(0, 1, false);
        return;
      }
      if (!rafId && !hidden) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (hidden && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!hidden) {
        startLoop();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!finePointer.matches || motionQuery.matches) return;
      targetX = (e.clientX / width - 0.5) * -2;
      targetY = (e.clientY / height - 0.5) * -2;
    };

    const onResize = () => {
      resize();
      drawFrame(performance.now() * 0.001, 1, !motionQuery.matches);
    };

    const onMotionChange = () => {
      if (motionQuery.matches) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        curX = 0;
        curY = 0;
        drawFrame(0, 1, false);
      } else {
        startLoop();
      }
    };

    resize();
    drawFrame(0, 1, false);
    startLoop();

    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    if (finePointer.matches) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }
    motionQuery.addEventListener('change', onMotionChange);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onPointerMove);
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, []);

  const grainRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = grainRef.current;
    if (!el) return;
    // Generate a 128x128 monochrome grain tile once (zero per-frame feTurbulence cost)
    const size = 128;
    const tile = document.createElement('canvas');
    tile.width = size;
    tile.height = size;
    const gctx = tile.getContext('2d');
    if (!gctx) return;
    const img = gctx.createImageData(size, size);
    const data = img.data;
    const rng = mulberry32(42019);
    for (let i = 0; i < data.length; i += 4) {
      const v = Math.floor(rng() * 255);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    gctx.putImageData(img, 0, 0);
    el.style.backgroundImage = `url(${tile.toDataURL('image/png')})`;
    el.style.backgroundRepeat = 'repeat';
    el.style.backgroundSize = `${size}px ${size}px`;
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#050507]"
    >
      {/* Layer 1: restrained monochrome top depth gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 50% -10%, rgba(255, 255, 255, 0.035) 0%, rgba(160, 170, 195, 0.012) 45%, transparent 75%)',
        }}
      />

      {/* Layer 2: DPR-aware realistic monochrome starfield */}
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Layer 3: cached subtle matte film grain to prevent gradient banding */}
      <div ref={grainRef} className="absolute inset-0 opacity-[0.022]" />
    </div>
  );
};
