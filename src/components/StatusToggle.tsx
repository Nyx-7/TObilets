import React, { useRef } from 'react';
import type { QuestionStatus } from '../types/exam';

interface StatusToggleProps {
  status: QuestionStatus;
  onCycle: () => void;
  ariaLabel: string;
}

const STATUS_TITLES: Record<QuestionStatus, string> = {
  none: 'Не учил (нажмите: Повторить)',
  learning: 'Повторить (нажмите: Знаю отлично)',
  mastered: 'Знаю отлично (нажмите: Сбросить)',
};

/**
 * Compact 3-state orbital toggle button:
 * - none: empty circle (#94A3B8)
 * - learning: amber (#F59E0B) half-filled arc
 * - mastered: emerald (#10B981) animated SVG tick
 */
export const StatusToggle: React.FC<StatusToggleProps> = ({
  status,
  onCycle,
  ariaLabel,
}) => {
  const lockedRef = useRef(false);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (lockedRef.current) return;
    lockedRef.current = true;
    onCycle();
    window.setTimeout(() => {
      lockedRef.current = false;
    }, 150);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={ariaLabel}
      title={STATUS_TITLES[status]}
      className={`status-toggle-btn inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
        status === 'mastered'
          ? 'text-emerald-400 hover:bg-emerald-500/12'
          : status === 'learning'
            ? 'text-amber-400 hover:bg-amber-500/12'
            : 'text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#E6ECF5]'
      }`}
    >
      <span
        className={`inline-flex h-6 w-6 items-center justify-center rounded-full border transition-colors ${
          status === 'mastered'
            ? 'border-emerald-400/60 bg-emerald-500/18'
            : status === 'learning'
              ? 'border-amber-400/60 bg-amber-500/14'
              : 'border-white/20 bg-transparent'
        }`}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
          {/* Half-filled orbital arc for 'learning' */}
          {status === 'learning' && (
            <path
              d="M12 5a7 7 0 0 1 0 14Z"
              fill="currentColor"
              opacity="0.95"
            />
          )}
          {/* Animated tick for 'mastered' */}
          <path
            d="M6.5 12.5l3.6 3.6 7.4-7.8"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="status-tick-path"
            data-checked={status === 'mastered' ? 'true' : 'false'}
          />
        </svg>
      </span>
    </button>
  );
};
