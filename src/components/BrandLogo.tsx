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
        className="flex h-6 w-6 shrink-0 items-center justify-center sm:h-[26px] sm:w-[26px]"
        aria-hidden="true"
      >
        <svg viewBox="0 0 28 28" className="h-full w-full" fill="none">
          <rect
            x="2"
            y="2.5"
            width="24"
            height="23"
            rx="4"
            fill="#09090B"
            stroke="#FAFAFA"
            strokeWidth="1.6"
          />
          <line x1="9" y1="2.5" x2="9" y2="25.5" stroke="#FAFAFA" strokeWidth="1.4" strokeOpacity="0.85" />
          <line x1="13" y1="10" x2="21" y2="10" stroke="#A1A1AA" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="13" y1="14.5" x2="21" y2="14.5" stroke="#A1A1AA" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="13" y1="19" x2="18.2" y2="19" stroke="#71717A" strokeWidth="1.5" strokeLinecap="round" />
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
