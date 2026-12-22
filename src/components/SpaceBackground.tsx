import React from 'react';

interface StarSpec {
  x: number;
  y: number;
  r: number;
  color: string;
  opacity: number;
  cross?: boolean;
}

// Deterministic pseudo-random generator (mulberry32) so the starfield never flickers or shifts
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STARS: StarSpec[] = (() => {
  const rng = createRng(1012026);
  const items: StarSpec[] = [];

  // Layer 1: far star dust (150 stars)
  for (let i = 0; i < 150; i += 1) {
    items.push({
      x: Math.round(rng() * 19200) / 10,
      y: Math.round(rng() * 10800) / 10,
      r: 0.4 + Math.round(rng() * 2) * 0.08,
      color: '#CBD5E1',
      opacity: 0.14 + Math.round(rng() * 16) / 100,
    });
  }

  // Layer 2: mid spectral field (72 stars)
  const spectralPalette = ['#DCEEFF', '#DCEEFF', '#F8FAFC', '#F8FAFC', '#F8FAFC', '#FDE68A'];
  for (let i = 0; i < 72; i += 1) {
    const color = spectralPalette[Math.floor(rng() * spectralPalette.length)];
    items.push({
      x: Math.round(rng() * 19200) / 10,
      y: Math.round(rng() * 10800) / 10,
      r: 0.7 + Math.round(rng() * 4) * 0.1,
      color,
      opacity: 0.28 + Math.round(rng() * 38) / 100,
    });
  }

  // Layer 3: 5 bright anchor stars with razor-thin optical diffraction crosses
  const anchors: StarSpec[] = [
    { x: 248, y: 184, r: 1.45, color: '#E0F2FE', opacity: 0.85, cross: true },
    { x: 1584, y: 148, r: 1.35, color: '#F8FAFC', opacity: 0.78, cross: true },
    { x: 968, y: 312, r: 1.15, color: '#FDE68A', opacity: 0.62, cross: true },
    { x: 1320, y: 690, r: 1.25, color: '#DCEEFF', opacity: 0.7, cross: true },
    { x: 386, y: 842, r: 1.2, color: '#F8FAFC', opacity: 0.66, cross: true },
  ];
  items.push(...anchors);

  return items;
})();

/**
 * Lightweight, zero-animation atmospheric orbital observatory backdrop.
 * Layers: deep cosmic void -> planetary atmospheric limb -> 227 spectral stars -> subtle telemetry grid.
 */
export const SpaceBackground: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#03050A]"
    >
      {/* Subtle deep-space gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 55% at 50% -18%, rgba(29, 78, 216, 0.22) 0%, rgba(14, 34, 82, 0.10) 42%, rgba(3, 5, 10, 0) 74%), linear-gradient(180deg, #03050A 0%, #040711 54%, #060A14 100%)',
        }}
      />

      {/* Planetary Atmospheric Limb arc right beneath the top command bar */}
      <svg
        className="absolute top-0 left-0 h-[340px] w-full"
        viewBox="0 0 1920 340"
        preserveAspectRatio="xMidYMin slice"
      >
        <defs>
          <linearGradient id="atm-limb-stroke" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0" />
            <stop offset="22%" stopColor="#1D4ED8" stopOpacity="0.28" />
            <stop offset="50%" stopColor="#38BDF8" stopOpacity="0.62" />
            <stop offset="78%" stopColor="#1D4ED8" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="atm-limb-halo" cx="50%" cy="-20%" r="72%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.22" />
            <stop offset="35%" stopColor="#1D4ED8" stopOpacity="0.11" />
            <stop offset="100%" stopColor="#03050A" stopOpacity="0" />
          </radialGradient>
          <filter id="atm-blur" x="-10%" y="-60%" width="120%" height="260%">
            <feGaussianBlur stdDeviation="16" />
          </filter>
        </defs>
        <path
          d="M -120 112 Q 960 12 2040 112 L 2040 240 L -120 240 Z"
          fill="url(#atm-limb-halo)"
          opacity="0.6"
        />
        <path
          d="M -80 104 Q 960 6 2000 104"
          stroke="url(#atm-limb-stroke)"
          strokeWidth="12"
          fill="none"
          filter="url(#atm-blur)"
          opacity="0.28"
        />
        <path
          d="M -40 102 Q 960 8 1960 102"
          stroke="url(#atm-limb-stroke)"
          strokeWidth="1.2"
          fill="none"
          opacity="0.45"
        />
      </svg>

      {/* Subtle telemetry coordinate grid */}
      <svg
        className="absolute inset-0 h-full w-full"
        style={{ opacity: 0.025 }}
      >
        <defs>
          <pattern
            id="obs-telemetry-grid"
            width="96"
            height="96"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 96 0 L 96 4 M 96 0 L 92 0 M 0 96 L 0 92 M 0 96 L 4 96"
              stroke="#E2E8F0"
              strokeWidth="0.8"
              fill="none"
            />
            <circle cx="48" cy="48" r="0.6" fill="#CBD5E1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#obs-telemetry-grid)" />
      </svg>

      {/* Spectral starfield (3 depth layers + diffraction crosses) */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1920 1080"
        preserveAspectRatio="xMidYMid slice"
      >
        {STARS.map((star, idx) =>
          star.cross ? (
            <g key={idx} opacity={star.opacity}>
              <line
                x1={star.x - 10}
                y1={star.y}
                x2={star.x + 10}
                y2={star.y}
                stroke={star.color}
                strokeWidth="0.55"
                strokeOpacity="0.55"
              />
              <line
                x1={star.x}
                y1={star.y - 10}
                x2={star.x}
                y2={star.y + 10}
                stroke={star.color}
                strokeWidth="0.55"
                strokeOpacity="0.55"
              />
              <circle cx={star.x} cy={star.y} r={star.r * 2.5} fill={star.color} opacity="0.14" />
              <circle cx={star.x} cy={star.y} r={star.r} fill={star.color} />
            </g>
          ) : (
            <circle
              key={idx}
              cx={star.x}
              cy={star.y}
              r={star.r}
              fill={star.color}
              opacity={star.opacity}
            />
          ),
        )}
      </svg>
    </div>
  );
};
