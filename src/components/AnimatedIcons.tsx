import React from 'react';

interface AnimatedIconProps {
  className?: string;
  active?: boolean;
  'aria-hidden'?: boolean;
}

/**
 * Custom animated shelf of 4 books (matches Lucide Library stroke geometry).
 * On parent `group:hover` or `active`, individual books fan/spread apart realistically.
 */
export const BookshelfIcon: React.FC<AnimatedIconProps> = ({
  className = 'h-4 w-4 shrink-0',
  active = false,
  'aria-hidden': ariaHidden = true,
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden={ariaHidden}
    className={`overflow-visible ${className}`}
  >
    {/* Leftmost tall book spreads outward-left */}
    <path
      d="M4 4v16"
      className={`origin-[4px_20px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        active
          ? '-translate-x-[1.8px] -rotate-[7deg]'
          : 'group-hover:-translate-x-[1.8px] group-hover:-rotate-[7deg]'
      }`}
    />
    {/* Second shorter book nudges left and lifts slightly */}
    <path
      d="M8 8v12"
      className={`origin-[8px_20px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        active
          ? '-translate-x-[0.8px] -translate-y-[0.8px] -rotate-[2.5deg]'
          : 'group-hover:-translate-x-[0.8px] group-hover:-translate-y-[0.8px] group-hover:-rotate-[2.5deg]'
      }`}
    />
    {/* Third mid book nudges right and rises subtly */}
    <path
      d="M12 6v14"
      className={`origin-[12px_20px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        active
          ? 'translate-x-[0.7px] -translate-y-[1px] rotate-[2deg]'
          : 'group-hover:translate-x-[0.7px] group-hover:-translate-y-[1px] group-hover:rotate-[2deg]'
      }`}
    />
    {/* Rightmost leaning book fans outward-right */}
    <path
      d="m16 6 4 14"
      className={`origin-[19px_20px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        active
          ? 'translate-x-[1.9px] -translate-y-[0.4px] rotate-[8deg]'
          : 'group-hover:translate-x-[1.9px] group-hover:-translate-y-[0.4px] group-hover:rotate-[8deg]'
      }`}
    />
  </svg>
);

/**
 * Custom animated open book (matches Lucide BookOpen geometry).
 * On parent `group:hover` or `active`, left and right pages gently open wider around the spine.
 */
export const OpenBookIcon: React.FC<AnimatedIconProps> = ({
  className = 'h-4 w-4 shrink-0',
  active = false,
  'aria-hidden': ariaHidden = true,
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden={ariaHidden}
    className={`overflow-visible ${className}`}
  >
    {/* Center binding spine */}
    <path d="M12 7v14" />
    {/* Left page spreads left */}
    <path
      d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3z"
      className={`origin-[12px_18px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        active
          ? '-translate-x-[0.5px] -rotate-[6deg]'
          : 'group-hover:-translate-x-[0.5px] group-hover:-rotate-[6deg]'
      }`}
    />
    {/* Right page spreads right */}
    <path
      d="M21 18a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1h-5a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3z"
      className={`origin-[12px_18px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        active
          ? 'translate-x-[0.5px] rotate-[6deg]'
          : 'group-hover:translate-x-[0.5px] group-hover:rotate-[6deg]'
      }`}
    />
  </svg>
);
