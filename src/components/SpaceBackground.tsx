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
  twinkleAmp: number;
  twinklePeriod: number;
  twinklePhase: number;
  isSuperBright: boolean;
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
  const count = width >= 1800 ? 440 : width >= 1200 ? 325 : width >= 768 ? 230 : 195;
  const rng = mulberry32(20261224);
  const stars: Star3D[] = [];

  for (let i = 0; i < count; i += 1) {
    const tier = rng();
    const isSuperBright = tier > 0.95;
    const isBright = tier > 0.86;
    const twinkle = isBright || rng() < 0.21; // ~32% of all stars softly twinkle
    stars.push({
      x: (rng() - 0.5) * 2.6,
      y: (rng() - 0.5) * 2.0,
      z: 0.08 + rng() * 0.92,
      baseRadius: isSuperBright
        ? 1.05 + rng() * 0.28
        : isBright
          ? 0.82 + rng() * 0.28
          : 0.42 + rng() * 0.45,
      baseAlpha: isSuperBright
        ? 0.84 + rng() * 0.16
        : isBright
          ? 0.68 + rng() * 0.24
          : 0.22 + rng() * 0.44,
      color: pickStarColor(rng),
      twinkle,
      twinkleAmp: isSuperBright ? 0.24 + rng() * 0.11 : isBright ? 0.26 + rng() * 0.09 : 0.2 + rng() * 0.12,
      twinklePeriod: 2.4 + rng() * 4.6,
      twinklePhase: rng() * Math.PI * 2,
      isSuperBright,
    });
  }

  return stars;
}

function pickLightStarColor(rng: () => number): string {
  const r = rng();
  if (r < 0.48) return '#1E293B';
  if (r < 0.72) return '#2563EB';
  if (r < 0.90) return '#4F46E5';
  return '#B45309';
}

function buildLightStars3D(width: number): Star3D[] {
  const count = width >= 1800 ? 380 : width >= 1200 ? 310 : width >= 768 ? 270 : 260;
  const rng = mulberry32(20261229);
  const stars: Star3D[] = [];

  for (let i = 0; i < count; i += 1) {
    const tier = rng();
    const isSuperBright = tier > 0.945;
    const isBright = tier > 0.86;
    const twinkle = isBright || rng() < 0.17; // ~28% softly twinkle
    stars.push({
      x: (rng() - 0.5) * 2.6,
      y: (rng() - 0.5) * 2.0,
      z: 0.09 + rng() * 0.91,
      baseRadius: isSuperBright
        ? 1.1 + rng() * 0.3
        : isBright
          ? 0.82 + rng() * 0.3
          : 0.46 + rng() * 0.46,
      baseAlpha: isSuperBright
        ? 0.44 + rng() * 0.12
        : isBright
          ? 0.34 + rng() * 0.16
          : 0.2 + rng() * 0.22,
      color: pickLightStarColor(rng),
      twinkle,
      twinkleAmp: isSuperBright ? 0.25 + rng() * 0.1 : 0.2 + rng() * 0.14,
      twinklePeriod: 2.6 + rng() * 4.4,
      twinklePhase: rng() * Math.PI * 2,
      isSuperBright,
    });
  }

  return stars;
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

function drawFourPointGlint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  armLen: number,
  color: string,
  alpha: number,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(x - armLen, y);
  ctx.lineTo(x + armLen, y);
  ctx.moveTo(x, y - armLen);
  ctx.lineTo(x, y + armLen);
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders the Light Cosmos ("Светлый космос / Полярная туманность"):
 * Visible diagonal nebula band (azure, indigo, silver, warm gold core),
 * dense colored micro-star dust field, and delicate edge constellations.
 */
function renderLightCosmosFullRes(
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

  const rng = mulberry32(420731);
  const diag = Math.hypot(w, h);
  const angle = (-27 * Math.PI) / 180;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const nx = -uy;
  const ny = ux;
  const bulgeX = w * 0.56;
  const bulgeY = h * 0.46;
  const halfLen = diag * 0.68;
  const minSide = Math.min(w, h);

  const bandPoint = (t: number, lateral: number): { x: number; y: number } => {
    const s = (t - 0.5) * 2 * halfLen;
    const curve = Math.sin(t * Math.PI * 1.15 - 0.35) * (minSide * 0.05);
    return {
      x: bulgeX + ux * s + nx * (curve + lateral),
      y: bulgeY + uy * s + ny * (curve + lateral),
    };
  };

  // Layer A: Broad silver-pearl base band
  const baseRadius = Math.max(w, h) * 0.23;
  for (let i = 0; i < 16; i += 1) {
    const t = i / 15;
    const dist = Math.abs(t - 0.5) * 2;
    const coreWeight = Math.exp(-dist * dist * 1.9);
    const p = bandPoint(t, (rng() - 0.5) * baseRadius * 0.22);
    const r = baseRadius * (0.76 + coreWeight * 0.5 + rng() * 0.14);
    const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    const aSilver = 0.065 + coreWeight * 0.065;
    grad.addColorStop(0, `rgba(148, 163, 184, ${aSilver.toFixed(4)})`);
    grad.addColorStop(0.5, `rgba(203, 213, 225, ${(aSilver * 0.45).toFixed(4)})`);
    grad.addColorStop(1, 'rgba(203, 213, 225, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Layer B: Luminous azure sky-blue nebula clouds along upper ridge
  for (let i = 0; i < 10; i += 1) {
    const t = 0.08 + (i / 9) * 0.84 + (rng() - 0.5) * 0.05;
    const p = bandPoint(t, -minSide * (0.04 + rng() * 0.09));
    const r = baseRadius * (0.58 + rng() * 0.36);
    const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    const a = 0.075 + rng() * 0.04;
    grad.addColorStop(0, `rgba(56, 189, 248, ${a.toFixed(4)})`);
    grad.addColorStop(0.45, `rgba(125, 211, 252, ${(a * 0.42).toFixed(4)})`);
    grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Layer C: Soft indigo-violet nebula clouds along lower ridge
  for (let i = 0; i < 10; i += 1) {
    const t = 0.1 + (i / 9) * 0.82 + (rng() - 0.5) * 0.05;
    const p = bandPoint(t, minSide * (0.03 + rng() * 0.1));
    const r = baseRadius * (0.62 + rng() * 0.38);
    const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    const a = 0.068 + rng() * 0.038;
    grad.addColorStop(0, `rgba(99, 102, 241, ${a.toFixed(4)})`);
    grad.addColorStop(0.45, `rgba(129, 140, 248, ${(a * 0.42).toFixed(4)})`);
    grad.addColorStop(1, 'rgba(99, 102, 241, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Layer D: Subtle warm amber-gold galactic core glow
  const coreR = Math.max(w, h) * 0.28;
  const coreGrad = ctx.createRadialGradient(bulgeX, bulgeY, 0, bulgeX, bulgeY, coreR);
  coreGrad.addColorStop(0, 'rgba(245, 158, 11, 0.088)');
  coreGrad.addColorStop(0.42, 'rgba(251, 191, 36, 0.038)');
  coreGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(bulgeX, bulgeY, coreR, 0, Math.PI * 2);
  ctx.fill();

  // Secondary upper-left airy azure pocket so wide 1920x1080 feels balanced
  const pocketR = Math.max(w, h) * 0.26;
  const pocket = ctx.createRadialGradient(w * 0.14, h * 0.22, 0, w * 0.14, h * 0.22, pocketR);
  pocket.addColorStop(0, 'rgba(56, 189, 248, 0.068)');
  pocket.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = pocket;
  ctx.beginPath();
  ctx.arc(w * 0.14, h * 0.22, pocketR, 0, Math.PI * 2);
  ctx.fill();

  // Layer E: Fine galactic micro-star dust field (900-1400 crisp stars)
  const microCount = vw >= 1800 ? 1400 : vw >= 1200 ? 1200 : vw >= 768 ? 1000 : 900;
  const spread = minSide * 0.21;
  const dustPalette = ['#1E293B', '#3B82F6', '#6366F1', '#B45309'];
  for (let i = 0; i < microCount; i += 1) {
    const t = rng();
    const lateral = gaussianRand(rng) * spread;
    const p = bandPoint(t, lateral);
    if (p.x < -2 || p.x > w + 2 || p.y < -2 || p.y > h + 2) continue;
    const edgeFade = Math.exp(-Math.pow(lateral / (spread * 1.9), 2));
    const coreBoost = 0.72 + 0.45 * Math.exp(-Math.pow((t - 0.5) * 2.2, 2));
    const alpha = Math.min(0.34, Math.max(0.08, (0.08 + Math.pow(rng(), 1.9) * 0.26) * edgeFade * coreBoost));
    const size = 0.45 + Math.pow(rng(), 2.2) * 0.95;
    const cPick = rng();
    ctx.fillStyle = cPick < 0.48 ? dustPalette[0] : cPick < 0.74 ? dustPalette[1] : cPick < 0.92 ? dustPalette[2] : dustPalette[3];
    ctx.globalAlpha = alpha;
    if (size <= 0.75) {
      ctx.fillRect(p.x - size * 0.5, p.y - size * 0.5, size, size);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, size * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Layer F: 4 delicate constellations tucked into the corners/edges away from center text
  const constellations: Array<{
    pts: Array<[number, number]>;
    edges: Array<[number, number]>;
  }> = [
    // Top-left cluster
    {
      pts: [
        [0.06, 0.14],
        [0.11, 0.11],
        [0.16, 0.16],
        [0.13, 0.24],
        [0.08, 0.29],
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
      ],
    },
    // Top-right cluster
    {
      pts: [
        [0.82, 0.13],
        [0.88, 0.09],
        [0.93, 0.17],
        [0.87, 0.23],
        [0.95, 0.27],
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0],
        [2, 4],
      ],
    },
    // Bottom-left cluster
    {
      pts: [
        [0.05, 0.72],
        [0.10, 0.66],
        [0.15, 0.73],
        [0.12, 0.84],
        [0.19, 0.87],
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
      ],
    },
    // Bottom-right cluster
    {
      pts: [
        [0.83, 0.74],
        [0.89, 0.68],
        [0.94, 0.75],
        [0.88, 0.85],
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0],
      ],
    },
  ];

  ctx.save();
  for (let c = 0; c < constellations.length; c += 1) {
    const group = constellations[c];
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.11)';
    ctx.lineWidth = 0.75;
    for (let e = 0; e < group.edges.length; e += 1) {
      const [aIdx, bIdx] = group.edges[e];
      const ax = group.pts[aIdx][0] * w;
      const ay = group.pts[aIdx][1] * h;
      const bx = group.pts[bIdx][0] * w;
      const by = group.pts[bIdx][1] * h;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }

    for (let k = 0; k < group.pts.length; k += 1) {
      const px = group.pts[k][0] * w;
      const py = group.pts[k][1] * h;
      const isNodeAccent = k === 1 || k === 2;
      const nodeColor = c % 2 === 0 ? '#3B82F6' : '#4F46E5';
      ctx.globalAlpha = isNodeAccent ? 0.42 : 0.28;
      ctx.fillStyle = isNodeAccent ? nodeColor : '#1E293B';
      ctx.beginPath();
      ctx.arc(px, py, isNodeAccent ? 1.85 : 1.35, 0, Math.PI * 2);
      ctx.fill();
      if (isNodeAccent) {
        drawFourPointGlint(ctx, px, py, 5.2, nodeColor, 0.28);
      }
    }
  }
  ctx.restore();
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
        renderLightCosmosFullRes(mwCanvas, vw, vh, dpr);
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

  // Foreground crisp 3D Z-axis stars (dark & light cosmos) + subtle parallax
  useEffect(() => {
    const canvas = starsRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let stars: Star3D[] = isLight ? buildLightStars3D(width) : buildStars3D(width);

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
      stars = isLight ? buildLightStars3D(width) : buildStars3D(width);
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

        // Lively twinkle for ~30% of stars with varying amplitude (20-35%) and period (2.4-7s)
        const shimmer =
          s.twinkle && animate
            ? 1 -
              s.twinkleAmp * 0.5 +
              s.twinkleAmp * 0.5 * Math.sin((nowSec * Math.PI * 2) / s.twinklePeriod + s.twinklePhase)
            : 1;
        const alpha = Math.min(1, s.baseAlpha * depthFadeIn * shimmer);
        if (alpha <= 0.015) continue;

        const radius = Math.min(1.65, Math.max(0.45, s.baseRadius * (0.65 + (1 - s.z) * 0.58)));

        // Top ~5% brightest stars get a delicate soft halo + subtle 4-ray glint
        if (s.isSuperBright && depthFadeIn > 0.35) {
          const haloR = radius * (isLight ? 3.2 : 3.8);
          const haloGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, haloR);
          haloGrad.addColorStop(0, s.color);
          haloGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.globalAlpha = alpha * (isLight ? 0.22 : 0.28);
          ctx.fillStyle = haloGrad;
          ctx.beginPath();
          ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
          ctx.fill();

          drawFourPointGlint(ctx, sx, sy, radius * 3.6, s.color, alpha * (isLight ? 0.42 : 0.52));
        }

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
              backgroundColor: '#F3F6FB',
              backgroundImage:
                'radial-gradient(ellipse 78% 48% at 50% 0%, rgba(255, 255, 255, 0.92) 0%, rgba(255, 255, 255, 0) 70%), linear-gradient(155deg, #EEF2FA 0%, #F7F9FC 45%, #EAF0F9 100%)',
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
