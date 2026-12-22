import React from 'react';

interface StarPoint {
  x: number;
  y: number;
  r: number;
  opacity: number;
}

// Deterministic static starfield (zero runtime loop, zero battery drain)
const STARS: StarPoint[] = [
  { x: 4, y: 7, r: 0.9, opacity: 0.42 },
  { x: 11, y: 18, r: 0.7, opacity: 0.25 },
  { x: 18, y: 6, r: 1.1, opacity: 0.5 },
  { x: 24, y: 29, r: 0.8, opacity: 0.28 },
  { x: 31, y: 12, r: 0.6, opacity: 0.22 },
  { x: 37, y: 41, r: 0.9, opacity: 0.32 },
  { x: 43, y: 8, r: 1.2, opacity: 0.48 },
  { x: 49, y: 24, r: 0.7, opacity: 0.19 },
  { x: 56, y: 14, r: 0.8, opacity: 0.38 },
  { x: 63, y: 31, r: 1.0, opacity: 0.26 },
  { x: 69, y: 5, r: 0.7, opacity: 0.36 },
  { x: 76, y: 19, r: 1.1, opacity: 0.45 },
  { x: 82, y: 36, r: 0.8, opacity: 0.21 },
  { x: 89, y: 11, r: 0.9, opacity: 0.4 },
  { x: 94, y: 26, r: 1.2, opacity: 0.34 },
  { x: 7, y: 48, r: 0.7, opacity: 0.24 },
  { x: 15, y: 62, r: 1.0, opacity: 0.35 },
  { x: 22, y: 53, r: 0.6, opacity: 0.18 },
  { x: 29, y: 74, r: 0.9, opacity: 0.3 },
  { x: 35, y: 88, r: 1.1, opacity: 0.22 },
  { x: 44, y: 64, r: 0.7, opacity: 0.28 },
  { x: 51, y: 79, r: 0.9, opacity: 0.36 },
  { x: 58, y: 56, r: 0.8, opacity: 0.2 },
  { x: 66, y: 69, r: 1.2, opacity: 0.44 },
  { x: 73, y: 84, r: 0.7, opacity: 0.26 },
  { x: 80, y: 58, r: 0.9, opacity: 0.32 },
  { x: 87, y: 72, r: 1.0, opacity: 0.41 },
  { x: 95, y: 64, r: 0.7, opacity: 0.23 },
  { x: 6, y: 86, r: 0.8, opacity: 0.29 },
  { x: 19, y: 92, r: 1.0, opacity: 0.38 },
  { x: 47, y: 94, r: 0.7, opacity: 0.17 },
  { x: 62, y: 91, r: 0.9, opacity: 0.31 },
  { x: 91, y: 89, r: 0.8, opacity: 0.27 },
  { x: 13, y: 35, r: 0.6, opacity: 0.16 },
  { x: 53, y: 42, r: 1.0, opacity: 0.24 },
  { x: 72, y: 46, r: 0.6, opacity: 0.18 },
  { x: 85, y: 49, r: 0.7, opacity: 0.21 },
  { x: 39, y: 17, r: 0.8, opacity: 0.3 },
];

export const SpaceBackground: React.FC = React.memo(function SpaceBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Distant subtle nebula glows */}
      <div
        className="absolute -top-40 -left-32 h-[540px] w-[540px] rounded-full opacity-[0.16] blur-[110px]"
        style={{ background: 'radial-gradient(circle, #1E2952 0%, transparent 70%)' }}
      />
      <div
        className="absolute top-[18%] -right-40 h-[620px] w-[620px] rounded-full opacity-[0.15] blur-[120px]"
        style={{ background: 'radial-gradient(circle, #0C2D48 0%, transparent 72%)' }}
      />
      <div
        className="absolute -bottom-48 left-[28%] h-[520px] w-[520px] rounded-full opacity-[0.14] blur-[120px]"
        style={{ background: 'radial-gradient(circle, #162447 0%, transparent 70%)' }}
      />

      {/* Crisp static SVG starfield */}
      <svg
        className="h-full w-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        {STARS.map((star, index) => (
          <circle
            key={index}
            cx={star.x}
            cy={star.y}
            r={star.r * 0.14}
            fill="#E2E8F0"
            fillOpacity={star.opacity}
          />
        ))}
      </svg>
    </div>
  );
});
