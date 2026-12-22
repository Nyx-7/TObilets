import React, { useEffect, useRef } from 'react';

interface Star {
  x: number;
  y: number;
  r: number;
  baseAlpha: number;
  color: string;
  driftX: number;
  driftY: number;
  scrollFactor: number;
  mouseFactor: number;
  twinkle: boolean;
  twinklePeriod: number;
  twinklePhase: number;
  bright: boolean;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  maxLife: number;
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
  if (roll < 0.62) return rng() < 0.5 ? '#FFFFFF' : '#F4F4F5';
  if (roll < 0.85) return '#CFE5FF';
  if (roll < 0.94) return '#9FD4FF';
  return '#FFF6E8';
}

function wrap(value: number, max: number): number {
  const mod = value % max;
  return mod < 0 ? mod + max : mod;
}

function buildStars(width: number, height: number): Star[] {
  const count = width >= 2000 ? 380 : width >= 1400 ? 300 : width >= 768 ? 220 : 130;
  const rng = mulberry32(19042026);
  const stars: Star[] = [];

  for (let i = 0; i < count; i += 1) {
    const tierRoll = rng();
    let r: number;
    let baseAlpha: number;
    let driftX: number;
    let driftY: number;
    let scrollFactor: number;
    let mouseFactor: number;
    let bright = false;
    let twinkle = false;

    if (tierRoll < 0.60) {
      // Distant cosmic dust
      r = 0.45 + rng() * 0.35;
      baseAlpha = 0.16 + rng() * 0.20;
      driftX = -0.05 - rng() * 0.04;
      driftY = -0.08 - rng() * 0.05;
      scrollFactor = 0.14;
      mouseFactor = 0.28;
      twinkle = rng() < 0.14;
    } else if (tierRoll < 0.86) {
      // Mid-depth field stars
      r = 0.8 + rng() * 0.45;
      baseAlpha = 0.36 + rng() * 0.26;
      driftX = -0.10 - rng() * 0.08;
      driftY = -0.16 - rng() * 0.10;
      scrollFactor = 0.34;
      mouseFactor = 0.6;
      twinkle = rng() < 0.42;
    } else if (tierRoll < 0.96) {
      // Foreground crisp stars
      r = 1.2 + rng() * 0.45;
      baseAlpha = 0.6 + rng() * 0.26;
      driftX = -0.17 - rng() * 0.10;
      driftY = -0.26 - rng() * 0.14;
      scrollFactor = 0.62;
      mouseFactor = 0.95;
      twinkle = rng() < 0.65;
    } else {
      // Rare luminous stars with soft halo
      r = 1.55 + rng() * 0.55;
      baseAlpha = 0.78 + rng() * 0.2;
      driftX = -0.24 - rng() * 0.12;
      driftY = -0.34 - rng() * 0.16;
      scrollFactor = 0.9;
      mouseFactor = 1.3;
      bright = true;
      twinkle = true;
    }

    stars.push({
      x: rng() * width,
      y: rng() * height,
      r,
      baseAlpha,
      color: pickStarColor(rng),
      driftX,
      driftY,
      scrollFactor,
      mouseFactor,
      twinkle,
      twinklePeriod: 2.2 + rng() * 4.2,
      twinklePhase: rng() * Math.PI * 2,
      bright,
    });
  }

  return stars;
}

export const SpaceBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glowARef = useRef<HTMLDivElement>(null);
  const glowBRef = useRef<HTMLDivElement>(null);
  const grainRef = useRef<HTMLDivElement>(null);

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
    let meteors: ShootingStar[] = [];
    let nextMeteorAt = performance.now() + 2600 + Math.random() * 2800;

    let targetMouseX = 0;
    let targetMouseY = 0;
    let curMouseX = 0;
    let curMouseY = 0;

    let targetScrollY = window.scrollY;
    let curScrollY = window.scrollY;
    let scrollVelocity = 0;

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

    const spawnMeteor = () => {
      const startX = width * (0.35 + Math.random() * 0.7);
      const startY = Math.random() * height * 0.42;
      const speed = 7 + Math.random() * 4.5;
      meteors.push({
        x: startX,
        y: startY,
        vx: -speed * 1.15,
        vy: speed * 0.58,
        length: 85 + Math.random() * 95,
        life: 0,
        maxLife: 42 + Math.random() * 28,
      });
    };

    const updateAmbientClouds = (nowSec: number, scrollY: number) => {
      const driftA = Math.sin(nowSec * 0.14) * 28;
      const driftB = Math.cos(nowSec * 0.11) * 32;
      const scrollShiftA = -((scrollY * 0.06) % 240);
      const scrollShiftB = (scrollY * 0.04) % 200;
      if (glowARef.current) {
        glowARef.current.style.transform = `translate3d(${driftA.toFixed(1)}px, ${(scrollShiftA + Math.cos(nowSec * 0.1) * 18).toFixed(1)}px, 0)`;
      }
      if (glowBRef.current) {
        glowBRef.current.style.transform = `translate3d(${driftB.toFixed(1)}px, ${(scrollShiftB + Math.sin(nowSec * 0.09) * 20).toFixed(1)}px, 0)`;
      }
    };

    const drawFrame = (nowMs: number, dtScale: number, animate: boolean) => {
      const nowSec = nowMs * 0.001;
      ctx.clearRect(0, 0, width, height);

      if (animate) {
        const mouseLerp = Math.min(1, 0.06 * dtScale);
        curMouseX += (targetMouseX - curMouseX) * mouseLerp;
        curMouseY += (targetMouseY - curMouseY) * mouseLerp;

        const prevScroll = curScrollY;
        const scrollLerp = Math.min(1, 0.14 * dtScale);
        curScrollY += (targetScrollY - curScrollY) * scrollLerp;
        scrollVelocity = (curScrollY - prevScroll) / Math.max(0.5, dtScale);

        updateAmbientClouds(nowSec, curScrollY);
      }

      const wrapW = width + 32;
      const wrapH = height + 40;
      const absVel = animate ? Math.min(28, Math.abs(scrollVelocity)) : 0;

      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        if (animate) {
          s.x = wrap(s.x + s.driftX * dtScale, wrapW);
          s.y = wrap(s.y + s.driftY * dtScale, wrapH);
        }

        const px = wrap(s.x - 16 + curMouseX * 26 * s.mouseFactor, wrapW) - 16;
        const py =
          wrap(
            s.y - 20 - curScrollY * s.scrollFactor * 0.42 + curMouseY * 22 * s.mouseFactor,
            wrapH,
          ) - 20;

        const twinkleWave =
          s.twinkle && animate
            ? 0.62 + 0.38 * Math.sin((nowSec * Math.PI * 2) / s.twinklePeriod + s.twinklePhase)
            : 1;
        const alpha = Math.min(1, s.baseAlpha * twinkleWave);

        ctx.fillStyle = s.color;

        if (s.bright) {
          ctx.globalAlpha = alpha * 0.16;
          ctx.beginPath();
          ctx.arc(px, py, s.r * 3.4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Subtle vertical glide streak during fast scrolling
        if (absVel > 2.2 && s.scrollFactor >= 0.34) {
          const streak = Math.min(16, absVel * s.scrollFactor * 0.72);
          ctx.strokeStyle = s.color;
          ctx.globalAlpha = alpha * 0.55;
          ctx.lineWidth = Math.max(0.8, s.r * 0.9);
          ctx.beginPath();
          ctx.moveTo(px, py - streak);
          ctx.lineTo(px, py + streak * 0.4);
          ctx.stroke();
        }

        ctx.globalAlpha = alpha;
        if (s.r <= 0.75) {
          const size = s.r * 2.0;
          ctx.fillRect(px - size * 0.5, py - size * 0.5, size, size);
        } else {
          ctx.beginPath();
          ctx.arc(px, py, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Occasional delicate shooting stars
      if (animate) {
        if (nowMs >= nextMeteorAt && meteors.length < 2) {
          spawnMeteor();
          nextMeteorAt = nowMs + 4200 + Math.random() * 5200;
        }

        for (let i = meteors.length - 1; i >= 0; i -= 1) {
          const m = meteors[i];
          m.x += m.vx * dtScale;
          m.y += m.vy * dtScale;
          m.life += dtScale;

          const progress = m.life / m.maxLife;
          if (progress >= 1 || m.x < -m.length - 60 || m.y > height + m.length + 60) {
            meteors.splice(i, 1);
            continue;
          }

          const fade = Math.sin(progress * Math.PI);
          const mag = Math.hypot(m.vx, m.vy) || 1;
          const tailX = m.x - (m.vx / mag) * m.length;
          const tailY = m.y - (m.vy / mag) * m.length;

          const grad = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
          grad.addColorStop(0, `rgba(224, 244, 255, ${(0.85 * fade).toFixed(3)})`);
          grad.addColorStop(0.35, `rgba(125, 211, 252, ${(0.35 * fade).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(125, 211, 252, 0)');

          ctx.globalAlpha = 1;
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(tailX, tailY);
          ctx.stroke();

          ctx.fillStyle = `rgba(255, 255, 255, ${(0.9 * fade).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, 1.5, 0, Math.PI * 2);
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
      if (elapsed >= 20) {
        const dtScale = Math.min(3.5, elapsed / 16.6667);
        lastTime = now;
        drawFrame(now, dtScale, true);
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

    const onScroll = () => {
      targetScrollY = window.scrollY;
      if (motionQuery.matches) {
        curScrollY = targetScrollY;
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
      targetMouseX = (e.clientX / width - 0.5) * -2;
      targetMouseY = (e.clientY / height - 0.5) * -2;
    };

    const onResize = () => {
      resize();
      drawFrame(performance.now(), 1, !motionQuery.matches);
    };

    const onMotionChange = () => {
      if (motionQuery.matches) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        curMouseX = 0;
        curMouseY = 0;
        meteors = [];
        drawFrame(0, 1, false);
      } else {
        startLoop();
      }
    };

    resize();
    drawFrame(performance.now(), 1, false);
    startLoop();

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    if (finePointer.matches) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }
    motionQuery.addEventListener('change', onMotionChange);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onPointerMove);
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, []);

  useEffect(() => {
    const el = grainRef.current;
    if (!el) return;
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
      {/* Layer 1: subtle living deep-space glow clouds reacting to drift & scroll */}
      <div
        ref={glowARef}
        className="absolute -top-[18%] left-[12%] h-[62vh] w-[58vw] rounded-full will-change-transform"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(30, 88, 168, 0.085) 0%, rgba(18, 42, 88, 0.03) 45%, transparent 74%)',
        }}
      />
      <div
        ref={glowBRef}
        className="absolute right-[6%] -bottom-[14%] h-[56vh] w-[54vw] rounded-full will-change-transform"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(56, 130, 210, 0.055) 0%, rgba(255, 255, 255, 0.015) 48%, transparent 74%)',
        }}
      />

      {/* Layer 2: DPR-aware animated starfield with scroll parallax & shooting stars */}
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Layer 3: cached subtle matte film grain to prevent gradient banding */}
      <div ref={grainRef} className="absolute inset-0 opacity-[0.02]" />
    </div>
  );
};
