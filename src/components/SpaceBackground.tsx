import React, { useEffect, useRef } from 'react';

interface SpaceBackgroundProps {
  animationEnabled?: boolean;
  impulseKey?: string;
}

interface Star3D {
  x: number;
  y: number;
  z: number;
  baseRadius: number;
  baseAlpha: number;
  color: string;
  twinkle: boolean;
  twinklePeriod: number;
  twinklePhase: number;
}

// Deterministic pseudo-random generator for clean, uniform star distribution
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

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Restrained near-monochrome star colors: 80% pure white, 12% cool silver, 8% slightly warm
function pickStarColor(rng: () => number): string {
  const r = rng();
  if (r < 0.80) return '#FFFFFF';
  if (r < 0.92) return '#E2E8F0';
  return '#F5F5F0';
}

function buildStars3D(width: number): Star3D[] {
  const count = width >= 1800 ? 420 : width >= 1200 ? 310 : width >= 768 ? 220 : 140;
  const rng = mulberry32(20261224);
  const stars: Star3D[] = [];

  for (let i = 0; i < count; i += 1) {
    const isBright = rng() > 0.90;
    stars.push({
      x: (rng() - 0.5) * 2.6,
      y: (rng() - 0.5) * 2.0,
      z: 0.08 + rng() * 0.92,
      baseRadius: isBright ? 0.85 + rng() * 0.30 : 0.45 + rng() * 0.45,
      baseAlpha: isBright ? 0.72 + rng() * 0.24 : 0.22 + rng() * 0.44,
      color: pickStarColor(rng),
      // Only the brightest 10% gently modulate opacity by at most 10-12%
      twinkle: isBright,
      twinklePeriod: 4.5 + rng() * 4.5,
      twinklePhase: rng() * Math.PI * 2,
    });
  }

  return stars;
}

export const SpaceBackground: React.FC<SpaceBackgroundProps> = ({
  animationEnabled = true,
  impulseKey = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationEnabledRef = useRef<boolean>(animationEnabled);
  const impulseBoostRef = useRef<number>(0);

  useEffect(() => {
    animationEnabledRef.current = animationEnabled;
  }, [animationEnabled]);

  useEffect(() => {
    if (!impulseKey || !animationEnabledRef.current) return;
    impulseBoostRef.current = 0.35;
  }, [impulseKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let stars: Star3D[] = buildStars3D(width);

    let targetCamX = 0;
    let targetCamY = 0;
    let camX = 0;
    let camY = 0;

    let targetScrollY = window.scrollY;
    let curScrollY = window.scrollY;

    let rafId = 0;
    let lastTime = performance.now();
    let hidden = document.hidden;
    let respawnSeed = 918273;

    const nextRand = mulberry32(respawnSeed);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = buildStars3D(width);
    };

    const renderFrame = (nowMs: number, dt: number, animate: boolean) => {
      const nowSec = nowMs * 0.001;
      ctx.clearRect(0, 0, width, height);

      if (animate) {
        // Gentle vanishing-point shift following cursor (lerp 0.035 per 60Hz frame)
        const mouseLerp = 1 - Math.pow(1 - 0.035, dt * 60);
        camX += (targetCamX - camX) * mouseLerp;
        camY += (targetCamY - camY) * mouseLerp;

        const scrollLerp = 1 - Math.pow(1 - 0.12, dt * 60);
        curScrollY += (targetScrollY - curScrollY) * scrollLerp;

        if (impulseBoostRef.current > 0) {
          impulseBoostRef.current = Math.max(0, impulseBoostRef.current - dt);
        }
      }

      const centerX = width * 0.5;
      const centerY = height * 0.5;
      const fov = Math.min(width, height) * 0.58;
      const scrollNorm = (curScrollY % 4000) / 1000;

      // Calm, meditative straight-line Z-axis cruise (no wandering, no warp streaks)
      const impulse =
        impulseBoostRef.current > 0
          ? Math.sin((impulseBoostRef.current / 0.35) * Math.PI) * 0.09
          : 0;
      const speedZ = 0.022 + impulse;

      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        if (animate) {
          s.z -= speedZ * dt;
          if (s.z <= 0.06) {
            s.z = 1.0;
            s.x = (nextRand() - 0.5) * 2.6;
            s.y = (nextRand() - 0.5) * 2.0;
          }
        }

        const scale = fov / s.z;
        const depthFadeIn = smoothstep(1.0, 0.72, s.z);
        const scrollShiftY = scrollNorm * 0.055 * (1.1 - s.z);

        const sx = centerX + (s.x - camX * 0.14) * scale;
        let sy = centerY + (s.y - camY * 0.12 - scrollShiftY) * scale;

        if (sy < -10) {
          sy += height + 20;
        } else if (sy > height + 10) {
          sy -= height + 20;
        }

        if (sx < -4 || sx > width + 4) {
          continue;
        }

        // Ultra-subtle shimmer (max 10-12%) only for top 10% brightest stars
        const shimmer =
          s.twinkle && animate
            ? 0.89 + 0.11 * Math.sin((nowSec * Math.PI * 2) / s.twinklePeriod + s.twinklePhase)
            : 1;
        const alpha = Math.min(1, s.baseAlpha * depthFadeIn * shimmer);
        if (alpha <= 0.015) continue;

        // Crisp microscopic radius strictly capped at 1.4px (no halos, no fireflies)
        const radius = Math.min(1.4, Math.max(0.45, s.baseRadius * (0.65 + (1 - s.z) * 0.55)));

        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        if (radius <= 0.72) {
          const size = radius * 1.6;
          ctx.fillRect(sx - size * 0.5, sy - size * 0.5, size, size);
        } else {
          ctx.beginPath();
          ctx.arc(sx, sy, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      if (hidden) {
        rafId = 0;
        return;
      }
      const rawDt = (now - lastTime) * 0.001;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      if (animationEnabledRef.current) {
        renderFrame(now, dt, true);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const onScroll = () => {
      targetScrollY = window.scrollY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!finePointer.matches || !animationEnabledRef.current) return;
      targetCamX = (e.clientX / width - 0.5) * 2;
      targetCamY = (e.clientY / height - 0.5) * 2;
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (hidden && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!hidden && !rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onResize = () => {
      resize();
      renderFrame(performance.now(), 0.016, false);
    };

    resize();
    renderFrame(performance.now(), 0.016, false);
    if (!hidden) {
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    if (finePointer.matches) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#040406]"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 75% 45% at 50% 0%, rgba(255, 255, 255, 0.025) 0%, rgba(255, 255, 255, 0) 100%)',
      }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
};
