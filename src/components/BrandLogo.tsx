import React from 'react';
import { APP_NAME } from '../config/brand';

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
        className="flex h-8 w-8 shrink-0 items-center justify-center sm:h-9 sm:w-9"
        aria-hidden="true"
      >
        <svg viewBox="0 0 128 128" className="h-full w-full" fill="none">
          {/* Back angled folio sheet */}
          <g stroke="#09090B" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="square">
            <polygon points="28,28 74,10 74,84 28,102" fill="#A1A1AA" />
            <line x1="35" y1="25.2" x2="35" y2="99.2" />
            <line x1="67" y1="12.7" x2="67" y2="86.7" />
            <line x1="28" y1="40.5" x2="74" y2="22.5" />
            <line x1="28" y1="89.5" x2="74" y2="71.5" />
          </g>

          {/* Subtle separation shadow */}
          <polygon points="44,44 80,30 80,98 44,112" fill="#050507" fillOpacity="0.45" />

          {/* Front angled folio sheet with folded top-right corner */}
          <g stroke="#09090B" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="square">
            <polygon points="46,44 80,30.7 98,40.2 98,100 46,120.4" fill="#FAFAFA" />
            <line x1="53.5" y1="41" x2="53.5" y2="117.4" />
            <line x1="90.5" y1="36.2" x2="90.5" y2="102.9" />
            <line x1="46" y1="57.6" x2="98" y2="37.2" />
            <line x1="46" y1="107.2" x2="98" y2="86.8" />
            <polygon points="80,30.7 80,47.2 98,40.2" fill="#D4D4D8" />
          </g>
        </svg>
      </span>
      <span className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <span className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[#FAFAFA] sm:text-base">
          {APP_NAME}
        </span>
        {disciplineCode && !compact && (
          <>
            <span aria-hidden="true" className="hidden text-white/20 sm:inline">
              /
            </span>
            <span className="hidden rounded border border-white/[0.11] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] font-medium whitespace-nowrap text-[#D4D4D8] sm:inline-flex">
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
      aria-label={`${APP_NAME} - на главную`}
      title="На главную страницу"
      className="group flex shrink-0 items-center gap-2 rounded-md py-1 pr-1.5 text-left transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98]"
    >
      {content}
    </button>
  );
};
