import React, { useEffect, useRef } from 'react';

interface SpaceBackgroundProps {
  animationEnabled?: boolean;
  impulseKey?: string;
  isHome?: boolean;
  opacityMode?: 'home' | 'studio' | 'reading';
  theme?: 'dark' | 'light';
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

const MILKY_WAY_OVERSCAN = 28; // px total margin (14px per side) for smooth +-8px parallax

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

// Box-Muller Gaussian sample for natural band concentration
function gaussianRand(rng: () => number): number {
  const u1 = Math.max(1e-6, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(Math.PI * 2 * u2);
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

function pickDustStarColor(rng: () => number): string {
  const r = rng();
  if (r < 0.75) return '#FFFFFF';
  if (r < 0.90) return '#DCE4F0';
  return '#F5EFE4';
}

function buildStars3D(width: number): Star3D[] {
  const count = width >= 1800 ? 420 : width >= 1200 ? 310 : width >= 768 ? 220 : 190;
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

function pickDaylightDustColor(rng: () => number): string {
  const r = rng();
  if (r < 0.78) return 'rgba(15, 23, 42, 1)';
  if (r < 0.92) return 'rgba(51, 65, 85, 1)';
  return 'rgba(180, 145, 90, 1)';
}

function buildDaylightDust3D(width: number): Star3D[] {
  const count = width >= 1800 ? 220 : width >= 1200 ? 170 : width >= 768 ? 125 : 95;
  const rng = mulberry32(20261225);
  const particles: Star3D[] = [];

  for (let i = 0; i < count; i += 1) {
    const isAccent = rng() > 0.9;
    particles.push({
      x: (rng() - 0.5) * 2.5,
      y: (rng() - 0.5) * 2.0,
      z: 0.1 + rng() * 0.9,
      baseRadius: isAccent ? 0.95 + rng() * 0.35 : 0.5 + rng() * 0.45,
      baseAlpha: isAccent ? 0.22 + rng() * 0.08 : 0.12 + rng() * 0.14,
      color: pickDaylightDustColor(rng),
      twinkle: isAccent,
      twinklePeriod: 5.5 + rng() * 4.5,
      twinklePhase: rng() * Math.PI * 2,
    });
  }

  return particles;
}

/**
 * Renders one large, crystal-clear, monochrome Milky Way band 1:1 in native
 * physical pixels (zero sprite upscaling, zero pixelation on 2K monitors).
 */
function renderMilkyWayFullRes(canvas: HTMLCanvasElement, vw: number, vh: number, dpr: number): void {
  const w = vw + MILKY_WAY_OVERSCAN;
  const h = vh + MILKY_WAY_OVERSCAN;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const rng = mulberry32(420719);
  const diag = Math.hypot(w, h);

  // Diagonal axis at ~-28deg (bottom-left to top-right) passing near (62%, 44%)
  const angle = (-28 * Math.PI) / 180;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const nx = -uy;
  const ny = ux;
  const bulgeX = w * 0.62;
  const bulgeY = h * 0.44;
  const halfLen = diag * 0.66;

  // Helper returning a smooth slightly curved point along the galactic plane
  const bandPoint = (t: number, lateral: number): { x: number; y: number } => {
    const s = (t - 0.5) * 2 * halfLen;
    const curve = Math.sin(t * Math.PI * 1.15 - 0.35) * (Math.min(w, h) * 0.045);
    return {
      x: bulgeX + ux * s + nx * (curve + lateral),
      y: bulgeY + uy * s + ny * (curve + lateral),
    };
  };

  // Layer A: Ultra-smooth overlapping optical glow (warm silver-cream core -> ash -> deep slate)
  const bandNodes = 18;
  const baseRadius = Math.max(w, h) * 0.19;
  for (let i = 0; i < bandNodes; i += 1) {
    const t = i / (bandNodes - 1);
    const distFromCore = Math.abs(t - 0.5) * 2;
    const coreWeight = Math.exp(-distFromCore * distFromCore * 2.2);
    const p = bandPoint(t, (rng() - 0.5) * baseRadius * 0.24);
    const r = baseRadius * (0.72 + coreWeight * 0.58 + rng() * 0.18);

    const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    const aCore = 0.032 + coreWeight * 0.068;
    const aMid = 0.02 + coreWeight * 0.036;
    const aOuter = 0.01 + coreWeight * 0.016;
    grad.addColorStop(0, `rgba(238, 236, 232, ${aCore.toFixed(4)})`);
    grad.addColorStop(0.32, `rgba(180, 190, 210, ${aMid.toFixed(4)})`);
    grad.addColorStop(0.68, `rgba(100, 115, 145, ${aOuter.toFixed(4)})`);
    grad.addColorStop(1, 'rgba(100, 115, 145, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft wide halo around the galactic bulge itself for cinematic framing
  const coreHaloR = Math.max(w, h) * 0.34;
  const coreHalo = ctx.createRadialGradient(bulgeX, bulgeY, 0, bulgeX, bulgeY, coreHaloR);
  coreHalo.addColorStop(0, 'rgba(238, 236, 232, 0.065)');
  coreHalo.addColorStop(0.42, 'rgba(180, 190, 210, 0.028)');
  coreHalo.addColorStop(1, 'rgba(100, 115, 145, 0)');
  ctx.fillStyle = coreHalo;
  ctx.beginPath();
  ctx.arc(bulgeX, bulgeY, coreHaloR, 0, Math.PI * 2);
  ctx.fill();

  // Layer B: Organic dark dust lanes (Great Rift) cutting the glow into two natural arms
  // Carved softly with destination-out so underlying 3D stars & black sky stay pristine
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  const riftCount = 14;
  for (let i = 0; i < riftCount; i += 1) {
    const t = 0.04 + (i / (riftCount - 1)) * 0.92 + (rng() - 0.5) * 0.055;
    const wave = Math.sin(t * 9.5 + 0.7) * (Math.min(w, h) * 0.032);
    const lateral = wave + (rng() - 0.5) * (Math.min(w, h) * 0.095);
    const p = bandPoint(t, lateral);
    const rx = baseRadius * (0.44 + rng() * 0.42);
    const ry = baseRadius * (0.18 + rng() * 0.20);
    const alpha = 0.34 + rng() * 0.32;
    const rot = angle + (rng() - 0.5) * 0.38;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(rot);
    ctx.scale(1, ry / rx);
    const dustGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    dustGrad.addColorStop(0, `rgba(0, 0, 0, ${alpha.toFixed(3)})`);
    dustGrad.addColorStop(0.5, `rgba(0, 0, 0, ${(alpha * 0.44).toFixed(3)})`);
    dustGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = dustGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Soft irregular star clouds along the edges of the rift for organic astrophotography richness
  for (let i = 0; i < 10; i += 1) {
    const t = 0.14 + (i / 9) * 0.72 + (rng() - 0.5) * 0.04;
    const side = i % 2 === 0 ? 1 : -1;
    const p = bandPoint(t, side * (Math.min(w, h) * (0.045 + rng() * 0.045)));
    const r = baseRadius * (0.34 + rng() * 0.28);
    const knot = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    const a = 0.025 + rng() * 0.028;
    knot.addColorStop(0, `rgba(232, 232, 236, ${a.toFixed(4)})`);
    knot.addColorStop(0.45, `rgba(170, 180, 200, ${(a * 0.45).toFixed(4)})`);
    knot.addColorStop(1, 'rgba(100, 115, 145, 0)');
    ctx.fillStyle = knot;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle dark dust veil along the wavy center rift for natural contrast depth
  for (let i = 0; i < 7; i += 1) {
    const t = 0.16 + (i / 6) * 0.68;
    const wave = Math.sin(t * 9.5 + 0.7) * (Math.min(w, h) * 0.028);
    const p = bandPoint(t, wave + (rng() - 0.5) * 28);
    const rx = baseRadius * (0.45 + rng() * 0.28);
    const ry = baseRadius * (0.14 + rng() * 0.12);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(angle + (rng() - 0.5) * 0.28);
    ctx.scale(1, ry / rx);
    const veil = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    veil.addColorStop(0, 'rgba(4, 4, 6, 0.28)');
    veil.addColorStop(1, 'rgba(4, 4, 6, 0)');
    ctx.fillStyle = veil;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Layer C: Dense micro-star dust field (1400-2200 razor-sharp subpixel points, 1:1 native res)
  const microCount = vw >= 1800 ? 2200 : vw >= 1200 ? 1850 : vw >= 768 ? 1500 : 1100;
  const spread = Math.min(w, h) * 0.145;

  for (let i = 0; i < microCount; i += 1) {
    // Bias stars slightly closer to the galactic core bulge
    const tRaw = rng();
    const coreBias = Math.sin((tRaw - 0.5) * Math.PI) * 0.12;
    const t = Math.max(-0.08, Math.min(1.08, tRaw - coreBias));
    const lateral = gaussianRand(rng) * spread * (0.65 + (1 - Math.abs(t - 0.5)) * 0.55);
    const p = bandPoint(t, lateral);

    if (p.x < -2 || p.x > w + 2 || p.y < -2 || p.y > h + 2) continue;

    // Naturally attenuate micro-stars inside the narrow central dark rift lane
    const inRift = Math.exp(-Math.pow(lateral / (spread * 0.22), 2));
    const riftFade = 1 - inRift * (0.35 + 0.3 * Math.sin(t * 14.0 + 0.9) * Math.sin(t * 5.2));
    const edgeFade = Math.exp(-Math.pow(lateral / (spread * 1.95), 2));
    const coreBoost = 0.65 + 0.55 * Math.exp(-Math.pow((t - 0.5) * 2.4, 2));

    const alpha = Math.min(
      0.48,
      Math.max(0.06, (0.06 + Math.pow(rng(), 2.1) * 0.42) * edgeFade * coreBoost * riftFade),
    );
    const size = 0.35 + Math.pow(rng(), 2.4) * 0.85; // ~0.25-0.75px logical radius

    ctx.globalAlpha = alpha;
    ctx.fillStyle = pickDustStarColor(rng);
    if (size <= 0.72) {
      ctx.fillRect(p.x - size * 0.5, p.y - size * 0.5, size, size);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, size * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.globalAlpha = 1;
}

/**
 * Daylight astronomical atlas ("Светлый небесный атлас"):
 * Pearl-silver diagonal band, hairline celestial coordinate arcs, and fine graphite grain.
 */
function renderDaylightAtlasFullRes(
  canvas: HTMLCanvasElement,
  vw: number,
  vh: number,
  dpr: number,
): void {
  const w = vw + MILKY_WAY_OVERSCAN;
  const h = vh + MILKY_WAY_OVERSCAN;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const rng = mulberry32(420720);
  const diag = Math.hypot(w, h);
  const angle = (-28 * Math.PI) / 180;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const nx = -uy;
  const ny = ux;
  const bulgeX = w * 0.6;
  const bulgeY = h * 0.44;
  const halfLen = diag * 0.64;

  const bandPoint = (t: number, lateral: number): { x: number; y: number } => {
    const s = (t - 0.5) * 2 * halfLen;
    const curve = Math.sin(t * Math.PI * 1.1 - 0.3) * (Math.min(w, h) * 0.045);
    return {
      x: bulgeX + ux * s + nx * (curve + lateral),
      y: bulgeY + uy * s + ny * (curve + lateral),
    };
  };

  // Soft pearl-silver diagonal watercolor band
  const baseRadius = Math.max(w, h) * 0.22;
  for (let i = 0; i < 14; i += 1) {
    const t = i / 13;
    const dist = Math.abs(t - 0.5) * 2;
    const coreWeight = Math.exp(-dist * dist * 2.0);
    const p = bandPoint(t, (rng() - 0.5) * baseRadius * 0.22);
    const r = baseRadius * (0.78 + coreWeight * 0.45 + rng() * 0.16);
    const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    const a1 = 0.045 + coreWeight * 0.055;
    const a2 = 0.02 + coreWeight * 0.028;
    grad.addColorStop(0, `rgba(148, 163, 184, ${a1.toFixed(4)})`);
    grad.addColorStop(0.45, `rgba(203, 213, 225, ${a2.toFixed(4)})`);
    grad.addColorStop(1, 'rgba(203, 213, 225, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Delicate warm-ivory highlight around the upper center
  const haloR = Math.max(w, h) * 0.34;
  const halo = ctx.createRadialGradient(w * 0.52, h * 0.22, 0, w * 0.52, h * 0.22, haloR);
  halo.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
  halo.addColorStop(0.55, 'rgba(255, 255, 255, 0.18)');
  halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(w * 0.52, h * 0.22, haloR, 0, Math.PI * 2);
  ctx.fill();

  // Subtle astronomical observatory rings & meridian hairline arcs
  const atlasX = w * 0.5;
  const atlasY = h * 0.5;
  const minSide = Math.min(w, h);
  ctx.save();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.052)';
  ctx.lineWidth = 1;

  const radii = [minSide * 0.31, minSide * 0.44, minSide * 0.58];
  for (let i = 0; i < radii.length; i += 1) {
    ctx.beginPath();
    if (i === 1) ctx.setLineDash([4, 8]);
    else ctx.setLineDash([]);
    ctx.arc(atlasX, atlasY, radii[i], 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Fine radial compass ticks on the middle ring
  const tickR = radii[1];
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = (deg * Math.PI) / 180;
    const len = deg % 45 === 0 ? 7 : 3.5;
    ctx.strokeStyle = deg % 45 === 0 ? 'rgba(15, 23, 42, 0.085)' : 'rgba(15, 23, 42, 0.045)';
    ctx.beginPath();
    ctx.moveTo(atlasX + Math.cos(rad) * (tickR - len), atlasY + Math.sin(rad) * (tickR - len));
    ctx.lineTo(atlasX + Math.cos(rad) * (tickR + len), atlasY + Math.sin(rad) * (tickR + len));
    ctx.stroke();
  }

  // Diagonal ecliptic line
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.036)';
  ctx.beginPath();
  ctx.moveTo(bulgeX - ux * halfLen, bulgeY - uy * halfLen);
  ctx.lineTo(bulgeX + ux * halfLen, bulgeY + uy * halfLen);
  ctx.stroke();
  ctx.restore();

  // Crisp graphite micro-points scattered along the band (like a printed star map)
  const microCount = vw >= 1800 ? 780 : vw >= 1200 ? 620 : vw >= 768 ? 460 : 320;
  const spread = minSide * 0.19;
  for (let i = 0; i < microCount; i += 1) {
    const t = rng();
    const lateral = gaussianRand(rng) * spread;
    const p = bandPoint(t, lateral);
    if (p.x < -2 || p.x > w + 2 || p.y < -2 || p.y > h + 2) continue;
    const edgeFade = Math.exp(-Math.pow(lateral / (spread * 1.8), 2));
    const alpha = Math.min(0.22, (0.04 + Math.pow(rng(), 2.0) * 0.18) * edgeFade);
    const size = 0.45 + Math.pow(rng(), 2.2) * 0.75;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = rng() > 0.9 ? 'rgba(161, 128, 76, 1)' : 'rgba(15, 23, 42, 1)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, size * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export const SpaceBackground: React.FC<SpaceBackgroundProps> = ({
  animationEnabled = true,
  impulseKey = '',
  isHome = false,
  opacityMode,
  theme = 'dark',
}) => {
  const isLight = theme === 'light';
  const resolvedOpacityMode = opacityMode ?? (isHome ? 'home' : 'reading');
  const milkyWayOpacity = isLight
    ? resolvedOpacityMode === 'home'
      ? 0.95
      : resolvedOpacityMode === 'studio'
        ? 0.78
        : 0.56
    : resolvedOpacityMode === 'home'
      ? 0.96
      : resolvedOpacityMode === 'studio'
        ? 0.78
        : 0.42;
  const milkyWayRef = useRef<HTMLCanvasElement>(null);
  const starsRef = useRef<HTMLCanvasElement>(null);
  const animationEnabledRef = useRef<boolean>(animationEnabled);
  const impulseBoostRef = useRef<number>(0);
  const prevImpulseKeyRef = useRef<string>(impulseKey);

  useEffect(() => {
    animationEnabledRef.current = animationEnabled;
  }, [animationEnabled]);

  useEffect(() => {
    const prevKey = prevImpulseKeyRef.current;
    prevImpulseKeyRef.current = impulseKey;
    if (!impulseKey || !animationEnabledRef.current || prevKey === impulseKey) return;

    const prevParts = prevKey.split(':');
    const nextParts = impulseKey.split(':');
    const isTheoryTicketsSwitch =
      prevParts[0] === 'discipline' &&
      nextParts[0] === 'discipline' &&
      prevParts[1] === nextParts[1] &&
      (prevParts[2] === 'topics' || prevParts[2] === 'tickets') &&
      (nextParts[2] === 'topics' || nextParts[2] === 'tickets');

    if (isTheoryTicketsSwitch) return;
    impulseBoostRef.current = 0.35;
  }, [impulseKey]);

  // Full-resolution 1:1 Milky Way / Daylight Atlas canvas
  useEffect(() => {
    const mwCanvas = milkyWayRef.current;
    if (!mwCanvas) return;

    const rebuild = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (isLight) {
        renderDaylightAtlasFullRes(mwCanvas, vw, vh, dpr);
      } else {
        renderMilkyWayFullRes(mwCanvas, vw, vh, dpr);
      }
    };

    rebuild();

    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(rebuild, 200);
    };

    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
    };
  }, [isLight]);

  // Foreground crisp 3D Z-axis stars (dark) or observatory dust (light) + subtle parallax
  useEffect(() => {
    const canvas = starsRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let stars: Star3D[] = isLight ? buildDaylightDust3D(width) : buildStars3D(width);

    let targetCamX = 0;
    let targetCamY = 0;
    let camX = 0;
    let camY = 0;

    let targetScrollY = window.scrollY;
    let curScrollY = window.scrollY;

    let rafId = 0;
    let lastTime = performance.now();
    let hidden = document.hidden;
    const nextRand = mulberry32(918273);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = isLight ? buildDaylightDust3D(width) : buildStars3D(width);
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

        // Ultra-subtle parallax (+-8px) on distant Milky Way layer for rich 3D depth
        const mwCanvas = milkyWayRef.current;
        if (mwCanvas) {
          const breatheX = Math.sin(nowSec * 0.11) * 1.4;
          const breatheY = Math.cos(nowSec * 0.08) * 1.0;
          const px = -camX * 8 + breatheX;
          const py = -camY * 6 + breatheY;
          mwCanvas.style.transform = `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0)`;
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
  }, [isLight]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={
        isLight
          ? {
              backgroundColor: '#F6F7FA',
              backgroundImage:
                'radial-gradient(ellipse 80% 52% at 50% 0%, rgba(255, 255, 255, 0.92) 0%, rgba(255, 255, 255, 0) 70%), linear-gradient(180deg, #F6F7FA 0%, #EFF2F7 55%, #ECEFF5 100%)',
            }
          : {
              backgroundColor: '#040406',
              backgroundImage:
                'radial-gradient(ellipse 75% 45% at 50% 0%, rgba(255, 255, 255, 0.022) 0%, rgba(255, 255, 255, 0) 100%)',
            }
      }
    >
      {/* Distant 1:1 full-res Milky Way (dark) or Daylight Celestial Atlas (light) */}
      <canvas
        ref={milkyWayRef}
        className="absolute -top-[14px] -left-[14px] block will-change-transform"
        style={{
          opacity: milkyWayOpacity,
          transition: 'opacity 500ms ease',
        }}
      />
      {/* Foreground crisp 3D Z-axis starfield / observatory dust */}
      <canvas ref={starsRef} className="relative block h-full w-full" />
    </div>
  );
};
