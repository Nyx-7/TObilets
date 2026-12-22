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
        <svg viewBox="0 0 128 128" className="h-full w-full drop-shadow-[0_2px_10px_rgba(30,164,255,0.22)]" fill="none">
          <defs>
            <linearGradient id="bl-navy" x1="30" y1="18" x2="98" y2="112" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3B6CC2" />
              <stop offset="55%" stopColor="#193A73" />
              <stop offset="100%" stopColor="#0E224A" />
            </linearGradient>
            <linearGradient id="bl-inner" x1="64" y1="34" x2="64" y2="106" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E6F8FF" stopOpacity="0.96" />
              <stop offset="42%" stopColor="#6CD4FF" stopOpacity="0.68" />
              <stop offset="80%" stopColor="#104C9C" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#0A1E40" stopOpacity="0.98" />
            </linearGradient>
            <linearGradient id="bl-wing-l" x1="16" y1="60" x2="62" y2="86" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#26B3FF" />
              <stop offset="100%" stopColor="#0E5BC4" />
            </linearGradient>
            <linearGradient id="bl-wing-r" x1="112" y1="60" x2="66" y2="86" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#26B3FF" />
              <stop offset="100%" stopColor="#0E5BC4" />
            </linearGradient>
            <linearGradient id="bl-db-top" x1="42" y1="74" x2="86" y2="86" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#86EBFF" />
              <stop offset="100%" stopColor="#1E90FF" />
            </linearGradient>
            <linearGradient id="bl-db-body" x1="42" y1="80" x2="86" y2="108" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#26AEFF" />
              <stop offset="36%" stopColor="#1272E0" />
              <stop offset="80%" stopColor="#0C47A6" />
              <stop offset="100%" stopColor="#0A2F76" />
            </linearGradient>
          </defs>

          {/* Conical flask */}
          <path
            d="M50 38 H78 C81 38 82.5 41.8 80.2 44.2 L78 46.5 V56 L104 97.5 C108.2 104.2 103.5 113 95.6 113 H32.4 C24.5 113 19.8 104.2 24 97.5 L50 56 V46.5 L47.8 44.2 C45.5 41.8 47 38 50 38 Z"
            fill="url(#bl-inner)"
            stroke="#1D417B"
            strokeWidth="3.6"
            strokeLinejoin="round"
          />
          <path
            d="M52.8 41.5 H75.2 L74.2 57.2 L99.4 98 C102.2 102.6 99 108.8 93.6 108.8 H34.4 C29 108.8 25.8 102.6 28.6 98 L53.8 57.2 Z"
            fill="none"
            stroke="#E8F6FF"
            strokeOpacity="0.78"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path
            d="M27.5 96 L44.5 70 L83.5 70 L100.5 96 C103 100.5 100.2 107.2 94.6 107.2 H33.4 C27.8 107.2 25 100.5 27.5 96 Z"
            fill="#0B254F"
            fillOpacity="0.92"
          />

          {/* Open book wings & crisp white pages */}
          <path
            d="M64 81 C54 69 36 66 18 67.5 L26 60 C41 60.5 55 66 64 78 Z"
            fill="url(#bl-wing-l)"
            stroke="#EAF6FF"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M64 78 C54 66 39 60.5 25 59.5 L22.5 54.5 C38 55 54 62 64 75 Z"
            fill="#FAFAFA"
            stroke="#0D6FE8"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M64 81 C74 69 92 66 110 67.5 L102 60 C87 60.5 73 66 64 78 Z"
            fill="url(#bl-wing-r)"
            stroke="#EAF6FF"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M64 78 C74 66 89 60.5 103 59.5 L105.5 54.5 C90 55 74 62 64 75 Z"
            fill="#FAFAFA"
            stroke="#0D6FE8"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Circuit lines & nodes */}
          <g stroke="#6FE7FF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <line x1="64" y1="81" x2="64" y2="57" />
            <polyline points="59.5,81 59.5,73.5 54.5,69.5" />
            <polyline points="68.5,81 68.5,73.5 73.5,69.5" />
            <polyline points="64,66.5 68.8,62.5 68.8,59" />
          </g>
          <circle cx="54.5" cy="69.5" r="2.3" fill="#0B254F" stroke="#7CEEFF" strokeWidth="1.6" />
          <circle cx="73.5" cy="69.5" r="2.3" fill="#0B254F" stroke="#7CEEFF" strokeWidth="1.6" />
          <circle cx="68.8" cy="59" r="2" fill="#7CEEFF" />
          <circle cx="64" cy="79" r="2.7" fill="#B5F6FF" />

          {/* Sparkle & bubbles */}
          <path
            d="M64 47.5 L65.9 52.6 L71 54.5 L65.9 56.4 L64 61.5 L62.1 56.4 L57 54.5 L62.1 52.6 Z"
            fill="#7CEEFF"
          />
          <circle cx="68.5" cy="45.5" r="2.4" fill="#3BCBFF" />
          <circle cx="60.5" cy="43.5" r="1.4" fill="#8AEBFF" />

          {/* 3-tier database cylinder */}
          <path d="M40 97.5 V105 C40 109.6 50.7 113 64 113 C77.3 113 88 109.6 88 105 V97.5 Z" fill="url(#bl-db-body)" />
          <path d="M40 97.5 C40 101.8 50.7 105 64 105 C77.3 105 88 101.8 88 97.5" fill="none" stroke="#96F0FF" strokeWidth="1.7" />
          <path d="M40 88.5 V95.8 C40 100.2 50.7 103.5 64 103.5 C77.3 103.5 88 100.2 88 95.8 V88.5 Z" fill="url(#bl-db-body)" />
          <path d="M40 88.5 C40 92.8 50.7 96 64 96 C77.3 96 88 92.8 88 88.5" fill="none" stroke="#96F0FF" strokeWidth="1.7" />
          <path d="M40 79.5 V86.8 C40 91.2 50.7 94.5 64 94.5 C77.3 94.5 88 91.2 88 86.8 V79.5 Z" fill="url(#bl-db-body)" />
          <ellipse cx="64" cy="79.5" rx="24" ry="7.2" fill="url(#bl-db-top)" stroke="#CEF8FF" strokeWidth="1.4" />
          <ellipse cx="64" cy="79.5" rx="18" ry="4.4" fill="#0B3E8E" fillOpacity="0.72" />
          <path d="M48 84 V109.5" stroke="#A6F1FF" strokeOpacity="0.34" strokeWidth="4" strokeLinecap="round" />
          <g fill="#B5F6FF">
            <circle cx="81.5" cy="87.8" r="1.5" />
            <circle cx="77" cy="89.1" r="1.2" fillOpacity="0.8" />
            <circle cx="81.5" cy="96.8" r="1.5" />
            <circle cx="77" cy="98.1" r="1.2" fillOpacity="0.8" />
            <circle cx="81.5" cy="105.8" r="1.5" />
            <circle cx="77" cy="107.1" r="1.2" fillOpacity="0.8" />
          </g>

          {/* Graduation cap */}
          <path
            d="M49 27.5 V35.2 C49 38.4 55.7 41.2 64 41.2 C72.3 41.2 79 38.4 79 35.2 V27.5 Z"
            fill="url(#bl-navy)"
            stroke="#EAF4FF"
            strokeWidth="1.3"
          />
          <polygon
            points="64,14 96,24.5 64,34.5 32,24.5"
            fill="url(#bl-navy)"
            stroke="#EAF4FF"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <ellipse cx="64" cy="24.2" rx="2.8" ry="1.6" fill="#EAF4FF" />
          <path d="M64 24.2 L86.5 27.5 V43" fill="none" stroke="#EAF4FF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="86.5" cy="43.5" r="2.2" fill="#93C5FD" />
          <path d="M84.8 45.2 L83.5 54 H89.5 L88.2 45.2 Z" fill="url(#bl-navy)" stroke="#EAF4FF" strokeWidth="1.1" strokeLinejoin="round" />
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
