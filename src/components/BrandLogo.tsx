import React from 'react';

interface BrandLogoProps {
  disciplineCode?: string | null;
  onClick?: () => void;
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  disciplineCode,
  onClick,
  compact = false,
}) => {
  const content = (
    <>
      <span
        className="relative flex h-7 w-7 shrink-0 items-center justify-center sm:h-8 sm:w-8"
        aria-hidden="true"
      >
        <svg viewBox="0 0 40 40" className="h-full w-full overflow-visible" fill="none">
          <defs>
            <linearGradient id="brand-orb-grad" x1="5" y1="32" x2="35" y2="8" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#BAE6FD" />
              <stop offset="55%" stopColor="#7DD3FC" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>
            <radialGradient id="brand-core-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="48%" stopColor="#7DD3FC" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse
            cx="20"
            cy="20"
            rx="16.5"
            ry="7.6"
            transform="rotate(-36 20 20)"
            stroke="url(#brand-orb-grad)"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="20" cy="20" r="7.5" fill="url(#brand-core-glow)" />
          <path
            d="M20 12.8 L21.5 18.5 L27.2 20 L21.5 21.5 L20 27.2 L18.5 21.5 L12.8 20 L18.5 18.5 Z"
            fill="#F8FAFC"
          />
          <circle cx="29.4" cy="11.2" r="2.5" fill="#38BDF8" stroke="#02040A" strokeWidth="1.2" />
        </svg>
      </span>
      <span className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <span className="font-display text-[15px] font-bold tracking-[0.06em] text-[#F8FAFC] sm:text-base">
          ORBITA
        </span>
        {disciplineCode && !compact && (
          <>
            <span aria-hidden="true" className="hidden text-white/20 sm:inline">
              /
            </span>
            <span className="hidden rounded border border-white/[0.1] bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] font-medium whitespace-nowrap text-[#E2E8F0] sm:inline-flex">
              {disciplineCode}
            </span>
          </>
        )}
      </span>
    </>
  );

  if (!onClick) {
    return <div className="flex items-center gap-2">{content}</div>;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="ORBITA — на главную"
      title="На главную страницу"
      className="group flex shrink-0 items-center gap-2 rounded-lg py-1 pr-1.5 text-left transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.98]"
    >
      {content}
    </button>
  );
};
