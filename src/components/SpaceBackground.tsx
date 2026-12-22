import React, { useEffect, useRef } from 'react';

interface SpaceBackgroundProps {
  animationEnabled?: boolean;
  impulseKey?: string;
}

interface Star3D {
  x: number;
  y: number;
  z: number;
  size: number;
  baseAlpha: number;
  color: string;
  twinkle: boolean;
  twinklePeriod: number;
  twinklePhase: number;
  bright: boolean;
  isBinaryCompanion?: boolean;
  offsetX?: number;
  offsetY?: number;
  companionColor?: string;
}

interface GalaxySprite {
  canvas: HTMLCanvasElement;
  baseX: number; // normalized 0..1
  baseY: number; // normalized 0..1
  size: number; // logical px diameter
  opacity: number;
  rotation: number;
  rotSpeed: number;
  parallax: number;
  scrollParallax: number;
}

interface ClusterSprite {
  canvas: HTMLCanvasElement;
  baseX: number;
  baseY: number;
  size: number;
  opacity: number;
  parallax: number;
  scrollParallax: number;
}

interface MicroMeteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  maxLife: number;
}

// Deterministic pseudo-random generator for stable deep-field sky layout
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

function gaussianRandom(rng: () => number): number {
  const u1 = Math.max(1e-6, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Scientifically grounded blackbody star tints
function pickStarColor(rng: () => number): string {
  const r = rng();
  if (r < 0.65) {
    return rng() < 0.55 ? '#F8FAFC' : '#E2E8F0';
  }
  if (r < 0.85) {
    return rng() < 0.5 ? '#FDE68A' : '#F5E6D3';
  }
  if (r < 0.95) {
    return '#BAE6FD';
  }
  return '#FED7AA';
}

function createStarHaloSprite(): HTMLCanvasElement {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const half = size / 2;
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  g.addColorStop(0.14, 'rgba(241, 245, 249, 0.42)');
  g.addColorStop(0.38, 'rgba(226, 232, 240, 0.10)');
  g.addColorStop(1, 'rgba(226, 232, 240, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function createMilkyWayBandSprite(): HTMLCanvasElement {
  const w = 640;
  const h = 360;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const rng = mulberry32(99017);

  // Faint slate-silver dust band along diagonal axis
  for (let i = 0; i < 42; i += 1) {
    const t = i / 41;
    const x = t * w + (rng() - 0.5) * 90;
    const y = h * 0.5 + (t - 0.5) * -90 + gaussianRandom(rng) * 32;
    const rx = 55 + rng() * 95;
    const ry = 22 + rng() * 44;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
    const cool = rng() < 0.65;
    const alpha = 0.018 + rng() * 0.022;
    if (cool) {
      g.addColorStop(0, `rgba(170, 186, 208, ${alpha.toFixed(4)})`);
      g.addColorStop(0.55, `rgba(110, 124, 146, ${(alpha * 0.45).toFixed(4)})`);
    } else {
      g.addColorStop(0, `rgba(210, 204, 194, ${(alpha * 0.85).toFixed(4)})`);
      g.addColorStop(0.55, `rgba(130, 136, 150, ${(alpha * 0.35).toFixed(4)})`);
    }
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.translate(-x, -y);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Ultra-faint unresolved background stars along the dust band
  for (let i = 0; i < 480; i += 1) {
    const t = rng();
    const x = t * w;
    const y = h * 0.5 + (t - 0.5) * -90 + gaussianRandom(rng) * 38;
    const alpha = 0.08 + rng() * 0.22;
    ctx.fillStyle = rng() < 0.72 ? '#E2E8F0' : '#F5E6D3';
    ctx.globalAlpha = alpha;
    const r = 0.35 + rng() * 0.45;
    ctx.fillRect(x, y, r * 1.6, r * 1.6);
  }
  ctx.globalAlpha = 1;
  return c;
}

function createSpiralGalaxySprite(options: {
  seed: number;
  size: number;
  arms: number;
  spin: number;
  particles: number;
  inclination: number; // scaleY 0.28..0.55
  tilt: number; // radians
  tint: 'cool' | 'warm' | 'balanced';
}): HTMLCanvasElement {
  const { seed, size, arms, spin, particles, inclination, tilt, tint } = options;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const rng = mulberry32(seed);
  const half = size * 0.5;
  const maxR = size * 0.46;

  ctx.save();
  ctx.translate(half, half);
  ctx.rotate(tilt);
  ctx.scale(1, inclination);

  // Subtle dusty galactic disk base
  const diskGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, maxR * 0.92);
  diskGrad.addColorStop(0, 'rgba(255, 248, 235, 0.26)');
  diskGrad.addColorStop(0.2, 'rgba(215, 200, 180, 0.12)');
  diskGrad.addColorStop(0.55, tint === 'warm' ? 'rgba(190, 180, 168, 0.045)' : 'rgba(166, 186, 212, 0.045)');
  diskGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = diskGrad;
  ctx.beginPath();
  ctx.arc(0, 0, maxR * 0.92, 0, Math.PI * 2);
  ctx.fill();

  // Logarithmic spiral arms with micro-particles and faint dust wisps
  for (let i = 0; i < particles; i += 1) {
    const branch = i % arms;
    const branchAngle = (branch / arms) * Math.PI * 2;
    // Concentrate density toward core while keeping clear outer spiral arms
    const radiusNorm = Math.pow(rng(), 1.38);
    const radius = radiusNorm * maxR;
    const scatterScale = (0.11 + radiusNorm * 0.34) * (rng() < 0.18 ? 1.7 : 1.0);
    const angle = branchAngle + radiusNorm * spin + gaussianRandom(rng) * scatterScale;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;

    const falloff = Math.max(0.06, 1 - radiusNorm * 0.92);

    if (i % 14 === 0 && radiusNorm > 0.15) {
      // Soft translucent dust clump inside arm
      const puffR = 4 + rng() * 11;
      const puff = ctx.createRadialGradient(x, y, 0, x, y, puffR);
      const isOuter = radiusNorm > 0.45 && tint !== 'warm';
      puff.addColorStop(
        0,
        isOuter
          ? `rgba(191, 219, 254, ${(0.045 * falloff).toFixed(4)})`
          : `rgba(254, 243, 199, ${(0.04 * falloff).toFixed(4)})`,
      );
      puff.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = puff;
      ctx.beginPath();
      ctx.arc(x, y, puffR, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    // Individual star micro-dot along arm
    let color: string;
    if (radiusNorm < 0.24) {
      color = rng() < 0.72 ? '#FEF3C7' : '#FFFBEB';
    } else if (tint === 'warm') {
      color = rng() < 0.6 ? '#F5E6D3' : '#CBD5E1';
    } else if (tint === 'cool') {
      color = rng() < 0.62 ? '#BFDBFE' : '#CBD5E1';
    } else {
      color = rng() < 0.45 ? '#BFDBFE' : rng() < 0.75 ? '#CBD5E1' : '#FEF3C7';
    }

    const r = (0.45 + Math.pow(rng(), 2.2) * 1.15) * (radiusNorm < 0.2 ? 1.1 : 0.95);
    ctx.globalAlpha = (0.16 + rng() * 0.54) * falloff;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Warm layered galactic bulge (nucleus)
  ctx.globalAlpha = 1;
  const bulgeOuter = ctx.createRadialGradient(0, 0, 0, 0, 0, maxR * 0.34);
  bulgeOuter.addColorStop(0, 'rgba(255, 248, 235, 0.58)');
  bulgeOuter.addColorStop(0.28, 'rgba(235, 220, 198, 0.24)');
  bulgeOuter.addColorStop(0.62, 'rgba(215, 200, 180, 0.08)');
  bulgeOuter.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bulgeOuter;
  ctx.beginPath();
  ctx.arc(0, 0, maxR * 0.34, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  return c;
}

function createStarClusterSprite(seed: number, size: number, starCount: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const rng = mulberry32(seed);
  const half = size * 0.5;
  const hazeR = size * 0.42;

  const haze = ctx.createRadialGradient(half, half, 0, half, half, hazeR);
  haze.addColorStop(0, 'rgba(226, 232, 240, 0.065)');
  haze.addColorStop(0.45, 'rgba(186, 230, 253, 0.025)');
  haze.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = haze;
  ctx.beginPath();
  ctx.arc(half, half, hazeR, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < starCount; i += 1) {
    const dist = Math.abs(gaussianRandom(rng)) * size * 0.14;
    const angle = rng() * Math.PI * 2;
    const x = half + Math.cos(angle) * dist;
    const y = half + Math.sin(angle) * dist;
    const r = 0.4 + Math.pow(rng(), 2.4) * 1.15;
    ctx.globalAlpha = 0.25 + Math.pow(rng(), 1.4) * 0.65;
    ctx.fillStyle = rng() < 0.58 ? '#F8FAFC' : rng() < 0.85 ? '#BAE6FD' : '#FDE68A';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return c;
}

function buildStars3D(width: number): Star3D[] {
  const count = width >= 1600 ? 550 : width >= 768 ? 360 : 200;
  const rng = mulberry32(20261223);
  const stars: Star3D[] = [];

  for (let i = 0; i < count; i += 1) {
    const brightRoll = rng();
    const bright = brightRoll > 0.90;
    const isBinary = i < 3;
    stars.push({
      x: (rng() - 0.5) * 2.8,
      y: (rng() - 0.5) * 2.2,
      z: 0.05 + rng() * 0.95,
      size: bright ? 1.15 + rng() * 0.48 : 0.4 + rng() * 0.78,
      baseAlpha: bright ? 0.76 + rng() * 0.22 : 0.24 + rng() * 0.52,
      color: pickStarColor(rng),
      twinkle: bright || rng() < 0.34,
      twinklePeriod: 2.6 + rng() * 5.2,
      twinklePhase: rng() * Math.PI * 2,
      bright,
      isBinaryCompanion: isBinary,
      offsetX: isBinary ? 0.008 + rng() * 0.006 : undefined,
      offsetY: isBinary ? (rng() - 0.5) * 0.008 : undefined,
      companionColor: isBinary ? (rng() < 0.5 ? '#BAE6FD' : '#FDE68A') : undefined,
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

  // Sync toggle cleanly without recreating offscreen sprites or resetting starfield
  useEffect(() => {
    animationEnabledRef.current = animationEnabled;
  }, [animationEnabled]);

  // Brief subtle 0.4s forward impulse when changing pages / tickets
  useEffect(() => {
    if (!impulseKey || !animationEnabledRef.current) return;
    impulseBoostRef.current = 0.42;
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

    // Pre-rendered offscreen deep-field assets (drawn once, zero per-frame generation cost)
    const haloSprite = createStarHaloSprite();
    const milkyWaySprite = createMilkyWayBandSprite();

    const galaxyPool: GalaxySprite[] = [
      {
        canvas: createSpiralGalaxySprite({
          seed: 31415,
          size: 380,
          arms: 2,
          spin: 4.1,
          particles: 2100,
          inclination: 0.34,
          tilt: -0.42,
          tint: 'balanced',
        }),
        baseX: 0.78,
        baseY: 0.24,
        size: 310,
        opacity: 0.40,
        rotation: 0,
        rotSpeed: 0.0028,
        parallax: 14,
        scrollParallax: 0.032,
      },
      {
        canvas: createSpiralGalaxySprite({
          seed: 27182,
          size: 320,
          arms: 3,
          spin: 3.4,
          particles: 1650,
          inclination: 0.52,
          tilt: 0.35,
          tint: 'cool',
        }),
        baseX: 0.19,
        baseY: 0.71,
        size: 230,
        opacity: 0.33,
        rotation: 0,
        rotSpeed: -0.0021,
        parallax: 10,
        scrollParallax: 0.022,
      },
      {
        canvas: createSpiralGalaxySprite({
          seed: 16180,
          size: 280,
          arms: 2,
          spin: 4.8,
          particles: 1300,
          inclination: 0.28,
          tilt: 0.74,
          tint: 'warm',
        }),
        baseX: 0.56,
        baseY: 0.80,
        size: 165,
        opacity: 0.29,
        rotation: 0,
        rotSpeed: 0.0017,
        parallax: 7,
        scrollParallax: 0.015,
      },
    ];

    const clusterPool: ClusterSprite[] = [
      {
        canvas: createStarClusterSprite(77123, 220, 48),
        baseX: 0.26,
        baseY: 0.26,
        size: 170,
        opacity: 0.58,
        parallax: 16,
        scrollParallax: 0.038,
      },
      {
        canvas: createStarClusterSprite(88451, 180, 36),
        baseX: 0.84,
        baseY: 0.68,
        size: 135,
        opacity: 0.52,
        parallax: 12,
        scrollParallax: 0.028,
      },
    ];

    let activeGalaxies = width >= 768 ? galaxyPool : galaxyPool.slice(0, 2);
    let activeClusters = width >= 768 ? clusterPool : clusterPool.slice(0, 1);

    let meteor: MicroMeteor | null = null;
    let nextMeteorAt = performance.now() + 26000 + Math.random() * 14000;

    let targetCamX = 0;
    let targetCamY = 0;
    let camX = 0;
    let camY = 0;

    let targetScrollY = window.scrollY;
    let curScrollY = window.scrollY;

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
      stars = buildStars3D(width);
      activeGalaxies = width >= 768 ? galaxyPool : galaxyPool.slice(0, 2);
      activeClusters = width >= 768 ? clusterPool : clusterPool.slice(0, 1);
    };

    const spawnMicroMeteor = () => {
      const fromRight = Math.random() < 0.5;
      const startX = fromRight
        ? width * (0.68 + Math.random() * 0.28)
        : width * (0.04 + Math.random() * 0.24);
      const startY = height * (0.06 + Math.random() * 0.28);
      const speed = 150 + Math.random() * 55; // px/s
      meteor = {
        x: startX,
        y: startY,
        vx: fromRight ? -speed * 1.1 : speed * 1.05,
        vy: speed * 0.52,
        length: 62 + Math.random() * 38,
        life: 0,
        maxLife: 0.5,
      };
    };

    const renderScene = (nowMs: number, dt: number, animate: boolean) => {
      const nowSec = nowMs * 0.001;
      ctx.clearRect(0, 0, width, height);

      if (animate) {
        // Gentle vanishing-point drift tracking mouse (lerp ~0.035 per 60Hz frame)
        const mouseLerp = 1 - Math.pow(1 - 0.035, dt * 60);
        camX += (targetCamX - camX) * mouseLerp;
        camY += (targetCamY - camY) * mouseLerp;

        const scrollLerp = 1 - Math.pow(1 - 0.11, dt * 60);
        curScrollY += (targetScrollY - curScrollY) * scrollLerp;

        if (impulseBoostRef.current > 0) {
          impulseBoostRef.current = Math.max(0, impulseBoostRef.current - dt);
        }
      }

      const scaleFactor = width >= 1800 ? 1.18 : width >= 1200 ? 1.0 : 0.78;
      const centerX = width * 0.5;
      const centerY = height * 0.5;
      const fov = Math.min(width, height) * 0.62;
      const normScroll = (curScrollY % 4000) / 1000;

      // 1. Subtle diagonal deep Milky Way dust band (slate-silver, ultra restrained)
      ctx.save();
      ctx.globalAlpha = 0.11;
      const bandShiftX = -camX * 6;
      const bandShiftY = -camY * 5 - (curScrollY * 0.008) % 60;
      ctx.translate(centerX + bandShiftX, centerY + bandShiftY);
      ctx.rotate(-0.34);
      const bandW = Math.hypot(width, height) * 1.15;
      const bandH = bandW * 0.52;
      ctx.drawImage(milkyWaySprite, -bandW * 0.5, -bandH * 0.5, bandW, bandH);
      ctx.restore();

      // 2. Distant procedural spiral galaxies (slow rotation + faint parallax)
      for (let i = 0; i < activeGalaxies.length; i += 1) {
        const g = activeGalaxies[i];
        if (animate) {
          g.rotation += g.rotSpeed * dt;
        }
        const gx = width * g.baseX - camX * g.parallax;
        const gy =
          height * g.baseY - camY * g.parallax - ((curScrollY * g.scrollParallax) % (height * 0.25));
        const drawSize = g.size * scaleFactor;
        ctx.save();
        ctx.globalAlpha = g.opacity;
        ctx.translate(gx, gy);
        ctx.rotate(g.rotation);
        ctx.drawImage(g.canvas, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
        ctx.restore();
      }

      // 3. Distant open / globular star clusters
      for (let i = 0; i < activeClusters.length; i += 1) {
        const cl = activeClusters[i];
        const cx = width * cl.baseX - camX * cl.parallax;
        const cy =
          height * cl.baseY - camY * cl.parallax - ((curScrollY * cl.scrollParallax) % (height * 0.28));
        const drawSize = cl.size * scaleFactor;
        ctx.save();
        ctx.globalAlpha = cl.opacity;
        ctx.drawImage(cl.canvas, cx - drawSize * 0.5, cy - drawSize * 0.5, drawSize, drawSize);
        ctx.restore();
      }

      // 4. True 3D starfield cruise along Z-axis (0.05..1.0)
      const impulseFactor =
        impulseBoostRef.current > 0
          ? Math.sin((impulseBoostRef.current / 0.42) * Math.PI) * 0.14
          : 0;
      const cruiseSpeed = 0.026 + impulseFactor;

      const rngRespawn = mulberry32(Math.floor(nowMs) + 73);

      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        if (animate) {
          s.z -= cruiseSpeed * dt;
          if (s.z <= 0.05) {
            s.z = 1.0;
            s.x = (rngRespawn() - 0.5) * 2.8;
            s.y = (rngRespawn() - 0.5) * 2.2;
          }
        }

        const scale = fov / s.z;
        const depthFade = smoothstep(1.0, 0.72, s.z);
        const nearBoost = 0.52 + 0.48 * (1 - s.z);
        const scrollShiftY = normScroll * 0.095 * (1.15 - s.z);

        let screenX = centerX + (s.x - camX * 0.18) * scale;
        let screenY = centerY + (s.y - camY * 0.15 - scrollShiftY) * scale;

        // Soft vertical wrap so scroll keeps full starfield density evenly distributed
        if (screenY < -40) {
          screenY += height + 80;
        } else if (screenY > height + 40) {
          screenY -= height + 80;
        }

        if (screenX < -24 || screenX > width + 24) {
          continue;
        }

        const twinkleWave =
          s.twinkle && animate
            ? 0.72 + 0.28 * Math.sin((nowSec * Math.PI * 2) / s.twinklePeriod + s.twinklePhase)
            : 1;
        const alpha = Math.min(1, s.baseAlpha * depthFade * nearBoost * twinkleWave);
        if (alpha <= 0.02) continue;

        // Realistic crisp radius (strictly restrained so stars look photographic)
        const radius = Math.min(2.15, Math.max(0.38, s.size * (0.42 + (1 - s.z) * 0.85)));

        // Soft Gaussian optical halo ONLY for closest brightest stars (no thick crosses)
        if (s.bright && s.z < 0.42) {
          const haloSize = radius * 9.5;
          ctx.globalAlpha = alpha * 0.34;
          ctx.drawImage(haloSprite, screenX - haloSize * 0.5, screenY - haloSize * 0.5, haloSize, haloSize);
        }

        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        if (radius <= 0.72) {
          const sz = radius * 1.95;
          ctx.fillRect(screenX - sz * 0.5, screenY - sz * 0.5, sz, sz);
        } else {
          ctx.beginPath();
          ctx.arc(screenX, screenY, radius, 0, Math.PI * 2);
          ctx.fill();
        }

        // Subtle binary star pair
        if (s.isBinaryCompanion && s.offsetX !== undefined && s.offsetY !== undefined) {
          const bx = screenX + s.offsetX * scale;
          const by = screenY + s.offsetY * scale;
          const br = Math.max(0.35, radius * 0.68);
          ctx.globalAlpha = alpha * 0.85;
          ctx.fillStyle = s.companionColor ?? '#BAE6FD';
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 5. Ultra-rare peripheral micro-meteor (at most once every 25-40s)
      if (animate) {
        if (!meteor && nowMs >= nextMeteorAt) {
          spawnMicroMeteor();
          nextMeteorAt = nowMs + 25000 + Math.random() * 15000;
        }
        if (meteor) {
          meteor.x += meteor.vx * dt;
          meteor.y += meteor.vy * dt;
          meteor.life += dt;
          const progress = meteor.life / meteor.maxLife;
          if (progress >= 1) {
            meteor = null;
          } else {
            const fade = Math.sin(progress * Math.PI) * 0.35;
            const mag = Math.hypot(meteor.vx, meteor.vy) || 1;
            const tailX = meteor.x - (meteor.vx / mag) * meteor.length;
            const tailY = meteor.y - (meteor.vy / mag) * meteor.length;
            const grad = ctx.createLinearGradient(meteor.x, meteor.y, tailX, tailY);
            grad.addColorStop(0, `rgba(241, 245, 249, ${fade.toFixed(3)})`);
            grad.addColorStop(1, 'rgba(241, 245, 249, 0)');
            ctx.globalAlpha = 1;
            ctx.strokeStyle = grad;
            ctx.lineWidth = 1;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(meteor.x, meteor.y);
            ctx.lineTo(tailX, tailY);
            ctx.stroke();
          }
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
        renderScene(now, dt, true);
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
      renderScene(performance.now(), 0.016, false);
    };

    resize();
    renderScene(performance.now(), 0.016, false);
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
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#040407]"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
};
