import React, { useEffect, useMemo, useRef, useState } from 'react';
import { WINTER_SEASON_CONFIG } from '../config/season';
import type { ThemeMode } from '../hooks/useTheme';

interface SeasonalOverlayProps {
  enabled: boolean;
  theme: ThemeMode;
  animationEnabled?: boolean;
  showGarland?: boolean;
}

interface Snowflake3D {
  x: number;
  y: number;
  z: number; // 0.15 (far) .. 1.0 (near)
  radius: number;
  speedY: number;
  swayAmp: number;
  swaySpeed: number;
  swayPhase: number;
  alpha: number;
  isWarmTint: boolean;
}

function buildSnowflakes(width: number, height: number): Snowflake3D[] {
  const count = width < 768 ? 32 : width < 1440 ? 52 : 68;
  const flakes: Snowflake3D[] = [];
  for (let i = 0; i < count; i += 1) {
    const z = 0.2 + Math.random() * 0.8;
    flakes.push({
      x: Math.random() * width,
      y: Math.random() * height,
      z,
      radius: 0.9 + z * 2.1,
      speedY: 14 + z * 34,
      swayAmp: 8 + z * 22,
      swaySpeed: 0.45 + Math.random() * 0.75,
      swayPhase: Math.random() * Math.PI * 2,
      alpha: 0.22 + z * 0.52,
      isWarmTint: Math.random() < 0.15,
    });
  }
  return flakes;
}

const DARK_BULB_COLORS = ['#FDE68A', '#F8FAFC', '#BAE6FD'];
const LIGHT_BULB_COLORS = ['#D97706', '#0284C7', '#94A3B8'];

const MicroGarland: React.FC<{ theme: ThemeMode; animated: boolean }> = ({ theme, animated }) => {
  const [bulbCount, setBulbCount] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 14 : 22,
  );

  useEffect(() => {
    const onResize = () => {
      setBulbCount(window.innerWidth < 640 ? 14 : window.innerWidth < 1200 ? 18 : 22);
    };
    onResize();
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const palette = theme === 'light' ? LIGHT_BULB_COLORS : DARK_BULB_COLORS;
  const wireColor = theme === 'light' ? 'rgba(51, 65, 85, 0.22)' : 'rgba(226, 232, 240, 0.18)';

  const bulbs = useMemo(() => {
    const list: Array<{ x: number; y: number; color: string; dur: string; delay: string }> = [];
    const width = 1000;
    const segments = Math.max(2, Math.round(bulbCount / 5));
    const segWidth = width / segments;

    for (let i = 0; i < bulbCount; i += 1) {
      const x = ((i + 0.5) / bulbCount) * width;
      const segPos = (x % segWidth) / segWidth; // 0..1 inside sag arc
      const y = 3 + Math.sin(segPos * Math.PI) * 15;
      list.push({
        x,
        y,
        color: palette[i % palette.length],
        dur: `${(3.1 + ((i * 7) % 10) * 0.24).toFixed(2)}s`,
        delay: `${(((i * 13) % 17) * 0.22).toFixed(2)}s`,
      });
    }
    return list;
  }, [bulbCount, palette]);

  const wirePath = useMemo(() => {
    const width = 1000;
    const segments = Math.max(2, Math.round(bulbCount / 5));
    const segWidth = width / segments;
    let d = 'M 0 3';
    for (let s = 0; s < segments; s += 1) {
      const x1 = s * segWidth + segWidth * 0.5;
      const x2 = (s + 1) * segWidth;
      d += ` Q ${x1.toFixed(1)} 33 ${x2.toFixed(1)} 3`;
    }
    return d;
  }, [bulbCount]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-30 h-[28px] overflow-hidden select-none"
    >
      <svg
        viewBox="0 0 1000 28"
        preserveAspectRatio="none"
        className="h-full w-full"
        fill="none"
      >
        <path d={wirePath} stroke={wireColor} strokeWidth="1" />
        {bulbs.map((b, idx) => (
          <g key={idx}>
            <circle
              cx={b.x}
              cy={b.y}
              r="7.5"
              fill={b.color}
              opacity={theme === 'light' ? '0.18' : '0.24'}
              className={animated ? 'winter-bulb' : undefined}
              style={
                {
                  '--bulb-dur': b.dur,
                  '--bulb-delay': b.delay,
                } as React.CSSProperties
              }
            />
            <circle
              cx={b.x}
              cy={b.y}
              r="2.4"
              fill={b.color}
              className={animated ? 'winter-bulb' : undefined}
              style={
                {
                  '--bulb-dur': b.dur,
                  '--bulb-delay': b.delay,
                } as React.CSSProperties
              }
            />
          </g>
        ))}
      </svg>
    </div>
  );
};

export const SeasonalOverlay: React.FC<SeasonalOverlayProps> = ({
  enabled,
  theme,
  animationEnabled = true,
  showGarland = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<ThemeMode>(theme);
  const animRef = useRef<boolean>(animationEnabled);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    animRef.current = animationEnabled;
  }, [animationEnabled]);

  const showSnow = enabled && WINTER_SEASON_CONFIG.enableSnow;
  const shouldShowGarland = enabled && showGarland && WINTER_SEASON_CONFIG.enableGarland;

  useEffect(() => {
    if (!showSnow) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let flakes = buildSnowflakes(width, height);
    let mouseWindTarget = 0;
    let mouseWind = 0;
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
      flakes = buildSnowflakes(width, height);
    };

    const drawFrame = (nowSec: number, dt: number, moving: boolean) => {
      ctx.clearRect(0, 0, width, height);
      const isLight = themeRef.current === 'light';

      if (moving) {
        const lerp = 1 - Math.pow(1 - 0.04, dt * 60);
        mouseWind += (mouseWindTarget - mouseWind) * lerp;
      }

      for (let i = 0; i < flakes.length; i += 1) {
        const f = flakes[i];
        if (moving) {
          f.y += f.speedY * dt;
          f.x += (Math.sin(nowSec * f.swaySpeed + f.swayPhase) * f.swayAmp + mouseWind * f.z * 26) * dt;

          if (f.y > height + 8) {
            f.y = -8;
            f.x = Math.random() * width;
          }
          if (f.x > width + 10) f.x = -10;
          else if (f.x < -10) f.x = width + 10;
        }

        const r = f.radius;
        if (isLight) {
          // Soft icy pearl-slate flakes visible against alabaster sky
          ctx.fillStyle = f.isWarmTint
            ? `rgba(148, 163, 184, ${(f.alpha * 0.56).toFixed(3)})`
            : `rgba(100, 116, 139, ${(f.alpha * 0.44).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, r * 1.15, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(255, 255, 255, ${(f.alpha * 0.85).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, Math.max(0.6, r * 0.52), 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Soft silver-white flakes with delicate cool bokeh halo in dark space
          if (f.z > 0.62) {
            const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r * 2.2);
            grad.addColorStop(0, `rgba(248, 250, 252, ${(f.alpha * 0.88).toFixed(3)})`);
            grad.addColorStop(0.45, `rgba(186, 230, 253, ${(f.alpha * 0.25).toFixed(3)})`);
            grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(f.x, f.y, r * 2.2, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = f.isWarmTint
              ? `rgba(254, 243, 199, ${(f.alpha * 0.72).toFixed(3)})`
              : `rgba(241, 245, 249, ${(f.alpha * 0.75).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    };

    const tick = (now: number) => {
      if (hidden) {
        rafId = 0;
        return;
      }
      const rawDt = (now - lastTime) * 0.001;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      const moving = animRef.current && !prefersReduced;
      drawFrame(now * 0.001, dt, moving);
      if (moving) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!finePointer.matches || !animRef.current || prefersReduced) return;
      mouseWindTarget = (e.clientX / width - 0.5) * 1.4;
    };

    const onResize = () => {
      resize();
      drawFrame(performance.now() * 0.001, 0.016, false);
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (hidden && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!hidden && animRef.current && !prefersReduced && !rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    resize();
    drawFrame(performance.now() * 0.001, 0.016, false);
    if (!hidden && animRef.current && !prefersReduced) {
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    }

    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    if (finePointer.matches) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [showSnow, animationEnabled, theme]);

  if (!enabled) return null;

  return (
    <>
      {shouldShowGarland && <MicroGarland theme={theme} animated={animationEnabled} />}
      {showSnow && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[15] block h-full w-full"
        />
      )}
    </>
  );
};
