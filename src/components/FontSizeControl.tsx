import React from 'react';
import type { FontSizeOption } from '../types/exam';

interface FontSizeControlProps {
  fontSize: FontSizeOption;
  onDecrease: () => void;
  onIncrease: () => void;
  compact?: boolean;
}

const SIZE_LABELS: Record<FontSizeOption, string> = {
  sm: 'S',
  md: 'M',
  lg: 'L',
};

/**
 * Compact monochrome text-size switcher placed directly inside reading pages.
 */
export const FontSizeControl: React.FC<FontSizeControlProps> = ({
  fontSize,
  onDecrease,
  onIncrease,
  compact = false,
}) => {
  return (
    <div
      role="group"
      aria-label="Размер текста"
      className="inline-flex shrink-0 items-center rounded-md border border-white/[0.11] bg-white/[0.03] p-0.5"
    >
      <button
        type="button"
        onClick={onDecrease}
        disabled={fontSize === 'sm'}
        aria-label="Уменьшить размер текста"
        title="Уменьшить шрифт"
        className={`inline-flex items-center justify-center rounded font-medium text-[#D4D4D8] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 disabled:cursor-not-allowed disabled:opacity-35 ${
          compact ? 'h-7 w-7 text-[11px]' : 'h-7 px-2 text-xs'
        }`}
      >
        A-
      </button>
      {!compact && (
        <span
          aria-live="polite"
          className="px-1.5 font-mono text-[10px] text-[#71717A] select-none"
        >
          {SIZE_LABELS[fontSize]}
        </span>
      )}
      <button
        type="button"
        onClick={onIncrease}
        disabled={fontSize === 'lg'}
        aria-label="Увеличить размер текста"
        title="Увеличить шрифт"
        className={`inline-flex items-center justify-center rounded font-semibold text-[#D4D4D8] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 disabled:cursor-not-allowed disabled:opacity-35 ${
          compact ? 'h-7 w-7 text-xs' : 'h-7 px-2 text-xs'
        }`}
      >
        A+
      </button>
    </div>
  );
};
