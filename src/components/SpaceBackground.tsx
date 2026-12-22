import React, { useEffect, useMemo, useRef } from 'react';

interface StarPoint {
  id: number;
  cx: number;
  cy: number;
  r: number;
  color: string;
  minOpacity: number;
  maxOpacity: number;
  duration: number;
  delay: number;
}

interface BrightStar {
  id: number;
  cx: number;
  cy: number;
  r: number;
  color: string;
}

// Deterministic pseudo-random generator so SSR/reload frames remain stable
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

const SPECTRAL_COLORS = ['#DCEEFF', '#DCEEFF', '#F8FAFC', '#F8FAFC', '#E0F2FE', '#FDE68A'];

const BRIGHT_STARS: BrightStar[] = [
  { id: 1, cx: 14, cy: 17, r: 1.9, color: '#DCEEFF' },
  { id: 2, cx: 81, cy: 13, r: 2.1, color: '#F8FAFC' },
  { id: 3, cx: 63, cy: 38, r: 1.6, color: '#FDE68A' },
  { id: 4, cx: 26, cy: 62, r: 1.8, color: '#E0F2FE' },
  { id: 5, cx: 89, cy: 69, r: 1.7, color: '#DCEEFF' },
  { id: 6, cx: 47, cy: 84, r: 1.5, color: '#F8FAFC' },
];

export const SpaceBackground: React.FC = () => {
  const nebulaLayerRef = useRef<HTMLDivElement>(null);
  const starLayerRef = useRef<HTMLDivElement>(null);

  const { dustStars, midStars } = useMemo(() => {
    const rng = mulberry32(20260101);
    const dust: StarPoint[] = [];
    const mid: StarPoint[] = [];

    // Layer 1: ~124 distant dust micro-stars
    for (let i = 0; i < 124; i += 1) {
      dust.push({
        id: i,
        cx: rng() * 100,
        cy: rng() * 100,
        r: 0.45 + rng() * 0.4,
        color: rng() > 0.72 ? '#DCEEFF' : '#F8FAFC',
        minOpacity: 0.14 + rng() * 0.14,
        maxOpacity: 0.24 + rng() * 0.12,
        duration: 6 + rng() * 4,
        delay: rng() * 6,
      });
    }

    // Layer 2: ~72 medium twinkling spectral stars
    for (let i = 0; i < 72; i += 1) {
      const minOp = 0.24 + rng() * 0.2;
      mid.push({
        id: 200 + i,
        cx: rng() * 100,
        cy: rng() * 100,
        r: 0.85 + rng() * 0.5,
        color: SPECTRAL_COLORS[Math.floor(rng() * SPECTRAL_COLORS.length)],
        minOpacity: minOp,
        maxOpacity: Math.min(0.95, minOp + 0.35 + rng() * 0.22),
        duration: 3.5 + rng() * 3.5,
        delay: rng() * 7,
      });
    }

    return { dustStars: dust, midStars: mid };
  }, []);

  // Desktop-only optical micro-parallax (6–12px lerp via rAF)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hoverQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!hoverQuery.matches || motionQuery.matches) {
      return;
    }

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let rafId = 0;
    let active = false;

    const tick = () => {
      curX += (targetX - curX) * 0.06;
      curY += (targetY - curY) * 0.06;
      if (nebulaLayerRef.current) {
        nebulaLayerRef.current.style.transform = `translate3d(${(curX * 12).toFixed(2)}px, ${(curY * 10).toFixed(2)}px, 0)`;
      }
      if (starLayerRef.current) {
        starLayerRef.current.style.transform = `translate3d(${(curX * 6).toFixed(2)}px, ${(curY * 5).toFixed(2)}px, 0)`;
      }
      if (Math.abs(targetX - curX) > 0.002 || Math.abs(targetY - curY) > 0.002) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        active = false;
      }
    };

    const onMove = (e: PointerEvent) => {
      targetX = (e.clientX / window.innerWidth - 0.5) * -1;
      targetY = (e.clientY / window.innerHeight - 0.5) * -1;
      if (!active) {
        active = true;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#02040A]"
    >
      {/* 1. Deep space vertical gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, #02040A 0%, #030711 52%, #050914 100%)',
        }}
      />

      {/* 2. Atmospheric Limb arc along top edge */}
      <div
        className="absolute -top-[42vh] left-1/2 h-[66vh] w-[165vw] -translate-x-1/2 rounded-[100%]"
        style={{
          background:
            'radial-gradient(ellipse at 50% 62%, rgba(125, 211, 252, 0.14) 0%, rgba(30, 58, 138, 0.16) 28%, rgba(2, 4, 10, 0) 64%)',
          opacity: 0.9,
        }}
      />
      <div
        className="absolute -top-[58vh] left-1/2 h-[64vh] w-[140vw] -translate-x-1/2 rounded-[100%]"
        style={{
          boxShadow: 'inset 0 -1px 28px rgba(125, 211, 252, 0.14), 0 0 80px rgba(30, 58, 138, 0.24)',
          borderBottom: '1px solid rgba(125, 211, 252, 0.22)',
          opacity: 0.55,
        }}
      />

      {/* 3. Breathing deep nebulas (GPU transform + opacity) */}
      <div ref={nebulaLayerRef} className="absolute inset-[-32px] will-change-transform">
        <div
          className="nebula-a absolute top-[6%] -left-[10%] h-[52vw] max-h-[680px] w-[52vw] max-w-[680px] rounded-full blur-[130px]"
          style={{ background: 'radial-gradient(circle, #0B1E3D 0%, rgba(11,30,61,0) 70%)' }}
        />
        <div
          className="nebula-b absolute top-[24%] -right-[8%] h-[48vw] max-h-[640px] w-[48vw] max-w-[640px] rounded-full blur-[130px]"
          style={{ background: 'radial-gradient(circle, #171C3F 0%, rgba(23,28,63,0) 72%)' }}
        />
        <div
          className="nebula-c absolute -bottom-[14%] left-[26%] h-[44vw] max-h-[560px] w-[56vw] max-w-[780px] rounded-full blur-[130px]"
          style={{ background: 'radial-gradient(circle, #0C334A 0%, rgba(12,51,74,0) 72%)' }}
        />
      </div>

      {/* Faint observatory telemetry grid */}
      <div
        className="absolute inset-0 opacity-[0.024]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(186,230,253,0.9) 1px, transparent 1px), linear-gradient(to bottom, rgba(186,230,253,0.9) 1px, transparent 1px)',
          backgroundSize: '88px 88px',
          maskImage: 'radial-gradient(ellipse at 50% 35%, #000 18%, transparent 78%)',
          WebkitMaskImage: 'radial-gradient(ellipse at 50% 35%, #000 18%, transparent 78%)',
        }}
      />

      {/* 4. 3-layer starfield (~202 stars) */}
      <div ref={starLayerRef} className="absolute inset-[-18px] will-change-transform">
        {/* Layer 1: distant dust with ultra-slow drift */}
        <svg
          className="stars-dust-layer absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="xMidYMid slice"
        >
          {dustStars.map((star) => (
            <circle
              key={star.id}
              cx={star.cx}
              cy={star.cy}
              r={star.r * 0.14}
              fill={star.color}
              opacity={star.minOpacity + 0.08}
            />
          ))}
        </svg>

        {/* Layer 2: medium spectral twinkling stars */}
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="xMidYMid slice"
        >
          {midStars.map((star) => (
            <circle
              key={star.id}
              cx={star.cx}
              cy={star.cy}
              r={star.r * 0.14}
              fill={star.color}
              className="star-twinkle"
              style={
                {
                  '--star-min': String(star.minOpacity),
                  '--star-max': String(star.maxOpacity),
                  '--twinkle-dur': `${star.duration.toFixed(1)}s`,
                  '--twinkle-delay': `${star.delay.toFixed(1)}s`,
                  transformOrigin: `${star.cx}px ${star.cy}px`,
                } as React.CSSProperties
              }
            />
          ))}
        </svg>

        {/* Layer 3: bright landmark stars with subtle 4-ray diffraction cross */}
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="xMidYMid slice"
        >
          {BRIGHT_STARS.map((star) => (
            <g key={star.id} opacity="0.86">
              <line
                x1={star.cx - 0.9}
                y1={star.cy}
                x2={star.cx + 0.9}
                y2={star.cy}
                stroke={star.color}
                strokeWidth="0.06"
                opacity="0.55"
              />
              <line
                x1={star.cx}
                y1={star.cy - 0.9}
                x2={star.cx}
                y2={star.cy + 0.9}
                stroke={star.color}
                strokeWidth="0.06"
                opacity="0.55"
              />
              <circle cx={star.cx} cy={star.cy} r={star.r * 0.16} fill={star.color} />
            </g>
          ))}
        </svg>
      </div>

      {/* Delicate single shooting star every ~16s */}
      <div
        className="shooting-star absolute top-[14%] left-[12%] h-[1.5px] w-28 rounded-full opacity-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(125,211,252,0) 0%, rgba(186,230,253,0.75) 75%, #F8FAFC 100%)',
          boxShadow: '0 0 8px rgba(125,211,252,0.55)',
        }}
      />
    </div>
  );
};
