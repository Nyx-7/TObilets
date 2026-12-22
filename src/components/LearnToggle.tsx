import React, { useRef } from 'react';

interface LearnToggleProps {
  learned: boolean;
  onToggle: () => void;
  label?: string;
  size?: 'compact' | 'full';
  ariaLabel?: string;
}

/**
 * Apple TV Plus-to-Tick morph pattern (21ar/open-ui guides/snippets/025):
 * Center anchor remains fixed while the circle shifts to emerald and
 * the SVG check path draws smoothly via stroke-dashoffset.
 */
export const LearnToggle: React.FC<LearnToggleProps> = ({
  learned,
  onToggle,
  label,
  size = 'compact',
  ariaLabel,
}) => {
  const lockRef = useRef<number>(0);

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const now = Date.now();
    if (now - lockRef.current < 160) {
      return;
    }
    lockRef.current = now;
    onToggle();
  };

  if (size === 'full') {
    return (
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={learned}
        aria-label={ariaLabel ?? (learned ? 'Снять отметку «Выучил»' : 'Отметить билет выученным')}
        className={`learn-toggle-btn inline-flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-xl border px-4 py-2 text-sm font-medium whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
          learned
            ? 'border-emerald-400/35 bg-emerald-400/12 text-emerald-300 hover:bg-emerald-400/18'
            : 'border-white/[0.12] bg-white/[0.04] text-[#CBD5E1] hover:border-sky-400/35 hover:bg-sky-400/10 hover:text-[#F1F5F9]'
        }`}
      >
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors duration-200 ${
            learned
              ? 'border-emerald-400 bg-emerald-400 text-[#05070C]'
              : 'border-white/25 bg-transparent text-[#CBD5E1]'
          }`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none">
            <g className="learn-plus-line" data-checked={learned}>
              <path d="M12 6v12M6 12h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            </g>
            <path
              className="learn-tick-path"
              data-checked={learned}
              d="M5.5 12.5l4.2 4.2L18.5 7.5"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span>{label ?? (learned ? 'Выучил' : 'Отметить выученным')}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={learned}
      aria-label={ariaLabel ?? (learned ? 'Снять отметку «Выучил»' : 'Отметить как выученный')}
      title={learned ? 'Выучено (нажмите, чтобы снять)' : 'Отметить выученным'}
      className="learn-toggle-btn inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
    >
      <span
        className={`flex h-7 w-7 items-center justify-center rounded-full border transition-colors duration-200 ${
          learned
            ? 'border-emerald-400 bg-emerald-400/95 text-[#05070C]'
            : 'border-white/20 bg-white/[0.03] text-[#7C8BA1] hover:border-emerald-400/50 hover:text-emerald-300'
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none">
          <g className="learn-plus-line" data-checked={learned}>
            <path d="M12 6.5v11M6.5 12h11" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </g>
          <path
            className="learn-tick-path"
            data-checked={learned}
            d="M5.5 12.5l4.2 4.2L18.5 7.5"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </button>
  );
};
