import React, { useEffect, useMemo, useRef, useState } from 'react';
import { WINTER_SEASON_CONFIG } from '../config/season';
import type { ThemeMode } from '../hooks/useTheme';

interface SeasonalOverlayProps {
  enabled: boolean;
  theme: ThemeMode;
  animationEnabled?: boolean;
  showGarland?: boolean;
}

interface SnowflakeCrystal {
  x: number;
  y: number;
  z: number; // 0.2 (far) .. 1.0 (near)
  size: number; // 6..18px on screen
  speedY: number;
  swayAmp: number;
  swaySpeed: number;
  swayPhase: number;
  rotation: number;
  rotSpeed: number;
  alpha: number;
  spriteIdx: number;
}

interface BulbPoint {
  x: number;
  y: number;
  angle: number; // degrees for teardrop orientation perpendicular to wire
  color: string;
  dur: string;
  delay: string;
}

const SPRITE_SIZE = 48;

/**
 * Generates 4 distinct 6-ray crystalline snowflake sprites onto offscreen canvases.
 */
function createSnowflakeSprites(isLight: boolean): HTMLCanvasElement[] {
  const sprites: HTMLCanvasElement[] = [];
  const primaryStroke = isLight ? '#3B82F6' : '#F8FAFC';
  const secondaryStroke = isLight ? '#64748B' : '#E2E8F0';
  const glowColor = isLight ? 'rgba(255, 255, 255, 0.92)' : 'rgba(186, 230, 253, 0.55)';
  const coreColor = isLight ? '#FFFFFF' : '#FFFFFF';

  for (let variant = 0; variant < 4; variant += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_SIZE;
    canvas.height = SPRITE_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    const c = SPRITE_SIZE / 2;
    const armLen = variant === 3 ? 17.5 : 19;

    // Soft icy center glow
    const glow = ctx.createRadialGradient(c, c, 0, c, c, 15);
    glow.addColorStop(0, glowColor);
    glow.addColorStop(0.45, isLight ? 'rgba(186, 230, 253, 0.38)' : 'rgba(186, 230, 253, 0.16)');
    glow.addColorStop(1, 'rgba(186, 230, 253, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c, c, 15, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(c, c);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let ray = 0; ray < 6; ray += 1) {
      ctx.save();
      ctx.rotate((ray * Math.PI) / 3);

      // Main ray spine
      ctx.strokeStyle = variant % 2 === 0 ? primaryStroke : secondaryStroke;
      ctx.lineWidth = isLight ? 1.55 : 1.45;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -armLen);
      ctx.stroke();

      // Side crystal branches per variant
      ctx.strokeStyle = primaryStroke;
      ctx.lineWidth = isLight ? 1.25 : 1.15;

      if (variant === 0) {
        // Classic fern crystal (two chevrons)
        for (const [dist, len] of [
          [7.5, 4.6],
          [13, 4.2],
        ]) {
          ctx.beginPath();
          ctx.moveTo(0, -dist);
          ctx.lineTo(-len, -(dist + len * 0.8));
          ctx.moveTo(0, -dist);
          ctx.lineTo(len, -(dist + len * 0.8));
          ctx.stroke();
        }
      } else if (variant === 1) {
        // Star crystal with crisp inner hexagon tips
        for (const [dist, len] of [
          [6.5, 3.8],
          [11.5, 5.2],
          [15.5, 2.8],
        ]) {
          ctx.beginPath();
          ctx.moveTo(0, -dist);
          ctx.lineTo(-len, -(dist + len * 0.65));
          ctx.moveTo(0, -dist);
          ctx.lineTo(len, -(dist + len * 0.65));
          ctx.stroke();
        }
      } else if (variant === 2) {
        // Delicate diamond-tipped crystal
        ctx.beginPath();
        ctx.moveTo(0, -9.5);
        ctx.lineTo(-4.8, -13.5);
        ctx.moveTo(0, -9.5);
        ctx.lineTo(4.8, -13.5);
        ctx.stroke();

        ctx.fillStyle = primaryStroke;
        ctx.beginPath();
        ctx.moveTo(0, -19.5);
        ctx.lineTo(-2.2, -16.8);
        ctx.lineTo(0, -14.2);
        ctx.lineTo(2.2, -16.8);
        ctx.closePath();
        ctx.fill();
      } else {
        // Minimalist geometric plate crystal
        ctx.beginPath();
        ctx.moveTo(-3.4, -7.2);
        ctx.lineTo(0, -9.2);
        ctx.lineTo(3.4, -7.2);
        ctx.moveTo(0, -12.4);
        ctx.lineTo(-4.1, -15.5);
        ctx.moveTo(0, -12.4);
        ctx.lineTo(4.1, -15.5);
        ctx.stroke();
      }

      ctx.restore();
    }

    // Crisp white specular core dot
    ctx.fillStyle = coreColor;
    ctx.beginPath();
    ctx.arc(0, 0, isLight ? 2.1 : 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    sprites.push(canvas);
  }

  return sprites;
}

function buildSnowflakes(width: number, height: number): SnowflakeCrystal[] {
  const count = width < 768 ? 26 : width < 1440 ? 42 : 55;
  const flakes: SnowflakeCrystal[] = [];
  for (let i = 0; i < count; i += 1) {
    const z = 0.2 + Math.random() * 0.8;
    flakes.push({
      x: Math.random() * width,
      y: Math.random() * height,
      z,
      size: 6 + z * 12,
      speedY: 16 + z * 34,
      swayAmp: 10 + z * 24,
      swaySpeed: 0.45 + Math.random() * 0.75,
      swayPhase: Math.random() * Math.PI * 2,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() < 0.5 ? -1 : 1) * (0.18 + Math.random() * 0.36),
      alpha: 0.46 + z * 0.46,
      spriteIdx: Math.floor(Math.random() * 4),
    });
  }
  return flakes;
}

const DARK_BULB_COLORS = ['#FDE68A', '#FBBF24', '#F8FAFC', '#7DD3FC'];
const LIGHT_BULB_COLORS = ['#D97706', '#F59E0B', '#0284C7', '#6366F1'];

function buildEdgePathAndBulbs(
  points: Array<{ x: number; y: number }>,
  sagNormal: { x: number; y: number },
  sagAmount: number,
  bulbsPerSeg: number,
  palette: string[],
  startIndex: number,
): { path: string; bulbs: BulbPoint[]; nextIndex: number } {
  let d = '';
  const bulbs: BulbPoint[] = [];
  let idx = startIndex;

  for (let s = 0; s < points.length - 1; s += 1) {
    const p0 = points[s];
    const p2 = points[s + 1];
    const cx = (p0.x + p2.x) * 0.5 + sagNormal.x * sagAmount * 2;
    const cy = (p0.y + p2.y) * 0.5 + sagNormal.y * sagAmount * 2;
    if (s === 0) {
      d += `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)}`;
    }
    d += ` Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;

    for (let b = 0; b < bulbsPerSeg; b += 1) {
      const t = (b + 0.5) / bulbsPerSeg;
      const omt = 1 - t;
      const x = omt * omt * p0.x + 2 * omt * t * cx + t * t * p2.x;
      const y = omt * omt * p0.y + 2 * omt * t * cy + t * t * p2.y;
      const baseAngle = Math.atan2(sagNormal.y, sagNormal.x) * (180 / Math.PI) - 90;
      const phaseOffset = idx * 0.16;
      bulbs.push({
        x,
        y,
        angle: baseAngle,
        color: palette[idx % palette.length],
        dur: `${(2.8 + ((idx * 5) % 9) * 0.2).toFixed(2)}s`,
        delay: `${(phaseOffset % 3.2).toFixed(2)}s`,
      });
      idx += 1;
    }
  }

  return { path: d, bulbs, nextIndex: idx };
}

function makeLinearStops(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  segments: number,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    pts.push({
      x: startX + (endX - startX) * t,
      y: startY + (endY - startY) * t,
    });
  }
  return pts;
}

const PerimeterGarland: React.FC<{ theme: ThemeMode; animated: boolean }> = ({
  theme,
  animated,
}) => {
  const [viewport, setViewport] = useState<{ width: number; height: number }>(() =>
    typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1280, height: 720 },
  );

  useEffect(() => {
    const onResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    onResize();
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isLight = theme === 'light';
  const palette = isLight ? LIGHT_BULB_COLORS : DARK_BULB_COLORS;
  const wireColor = isLight ? 'rgba(51, 65, 85, 0.28)' : 'rgba(226, 232, 240, 0.22)';
  const socketColor = isLight ? '#334155' : '#1E293B';

  const { width, height } = viewport;
  const isCompact = width < 480;
  const bulbR = isCompact ? 2.5 : 3.0;
  const haloR = isCompact ? 12 : 15;

  const { paths, bulbs } = useMemo(() => {
    const padX = isCompact ? 2 : 3;
    const padY = isCompact ? 1.5 : 2;
    const topSegs = isCompact ? 4 : width < 1100 ? 6 : 8;
    const sideSegs = isCompact ? 3 : height < 800 ? 4 : 5;
    const topSag = isCompact ? 3.5 : 4.5;
    const bottomSag = isCompact ? 3.5 : 4.5;
    const sideSag = isCompact ? 4 : 6;
    const topBulbsPerSeg = isCompact ? 2 : 3;
    const sideBulbsPerSeg = isCompact ? 2 : 3;

    const topEdge = buildEdgePathAndBulbs(
      makeLinearStops(padX, padY, width - padX, padY, topSegs),
      { x: 0, y: 1 },
      topSag,
      topBulbsPerSeg,
      palette,
      0,
    );

    const rightEdge = buildEdgePathAndBulbs(
      makeLinearStops(width - padX, padY, width - padX, height - padY, sideSegs),
      { x: -1, y: 0 },
      sideSag,
      sideBulbsPerSeg,
      palette,
      topEdge.nextIndex,
    );

    const bottomEdge = buildEdgePathAndBulbs(
      makeLinearStops(width - padX, height - padY, padX, height - padY, topSegs),
      { x: 0, y: -1 },
      bottomSag,
      topBulbsPerSeg,
      palette,
      rightEdge.nextIndex,
    );

    const leftEdge = buildEdgePathAndBulbs(
      makeLinearStops(padX, height - padY, padX, padY, sideSegs),
      { x: 1, y: 0 },
      sideSag,
      sideBulbsPerSeg,
      palette,
      bottomEdge.nextIndex,
    );

    return {
      paths: [topEdge.path, rightEdge.path, bottomEdge.path, leftEdge.path],
      bulbs: [...topEdge.bulbs, ...rightEdge.bulbs, ...bottomEdge.bulbs, ...leftEdge.bulbs],
    };
  }, [width, height, isCompact, palette]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[45] overflow-hidden select-none"
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid slice"
        className="block h-full w-full"
        fill="none"
      >
        <defs>
          {palette.map((hex, i) => (
            <radialGradient
              key={hex}
              id={`winter-halo-${theme}-${i}`}
              cx="50%"
              cy="50%"
              r="50%"
            >
              <stop offset="0%" stopColor={hex} stopOpacity={isLight ? '0.46' : '0.62'} />
              <stop offset="35%" stopColor={hex} stopOpacity={isLight ? '0.2' : '0.28'} />
              <stop offset="100%" stopColor={hex} stopOpacity="0" />
            </radialGradient>
          ))}
        </defs>

        {paths.map((d, idx) => (
          <path key={idx} d={d} stroke={wireColor} strokeWidth="1" strokeLinecap="round" />
        ))}

        {bulbs.map((b, idx) => {
          const colorIdx = idx % palette.length;
          const animStyle = {
            '--bulb-dur': b.dur,
            '--bulb-delay': b.delay,
          } as React.CSSProperties;

          return (
            <g key={idx} transform={`translate(${b.x.toFixed(1)}, ${b.y.toFixed(1)}) rotate(${b.angle.toFixed(1)})`}>
              {/* Soft multi-stop radial glow halo */}
              <circle
                cx="0"
                cy={bulbR + 1.5}
                r={haloR}
                fill={`url(#winter-halo-${theme}-${colorIdx})`}
                className={animated ? 'winter-bulb' : undefined}
                style={animStyle}
              />
              {/* Tiny socket cap */}
              <rect
                x="-1.25"
                y="-1.2"
                width="2.5"
                height="3"
                rx="0.6"
                fill={socketColor}
              />
              {/* Round/teardrop bulb glass */}
              <circle
                cx="0"
                cy={bulbR + 1.5}
                r={bulbR}
                fill={b.color}
                className={animated ? 'winter-bulb' : undefined}
                style={animStyle}
              />
              {/* Bright white inner highlight core */}
              <circle
                cx={-bulbR * 0.22}
                cy={bulbR + 1.1}
                r={isCompact ? 1.0 : 1.25}
                fill="#FFFFFF"
                opacity="0.92"
              />
            </g>
          );
        })}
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
  const animRef = useRef<boolean>(animationEnabled);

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

    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const isLight = theme === 'light';
    const sprites = createSnowflakeSprites(isLight);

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

      if (moving) {
        const lerp = 1 - Math.pow(1 - 0.04, dt * 60);
        mouseWind += (mouseWindTarget - mouseWind) * lerp;
      }

      for (let i = 0; i < flakes.length; i += 1) {
        const f = flakes[i];
        if (moving) {
          f.y += f.speedY * dt;
          f.x +=
            (Math.sin(nowSec * f.swaySpeed + f.swayPhase) * f.swayAmp +
              mouseWind * f.z * 28) *
            dt;
          f.rotation += f.rotSpeed * dt;

          if (f.y > height + f.size) {
            f.y = -f.size;
            f.x = Math.random() * width;
          }
          if (f.x > width + f.size) f.x = -f.size;
          else if (f.x < -f.size) f.x = width + f.size;
        }

        const sprite = sprites[f.spriteIdx];
        if (!sprite) continue;

        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rotation);
        ctx.globalAlpha = isLight ? f.alpha * 0.88 : f.alpha;
        const half = f.size * 0.5;
        ctx.drawImage(sprite, -half, -half, f.size, f.size);
        ctx.restore();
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
      const moving = animRef.current;
      drawFrame(now * 0.001, dt, moving);
      if (moving) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!finePointer.matches || !animRef.current) return;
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
      } else if (!hidden && animRef.current && !rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    resize();
    drawFrame(performance.now() * 0.001, 0.016, false);
    if (!hidden && animRef.current) {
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
      {shouldShowGarland && <PerimeterGarland theme={theme} animated={animationEnabled} />}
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
