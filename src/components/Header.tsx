import React from 'react';
import { Dices, Search, Zap } from 'lucide-react';
import type { FontSizeOption } from '../types/exam';
import { computeCompletionPercent } from '../utils/examHelpers';

interface HeaderProps {
  learnedCount: number;
  totalQuestions: number;
  fontSize: FontSizeOption;
  onDecreaseFont: () => void;
  onIncreaseFont: () => void;
  onOpenSearch: (triggerEl: HTMLButtonElement | null) => void;
  onOpenQuiz: (triggerEl: HTMLButtonElement | null) => void;
}

export const Header: React.FC<HeaderProps> = ({
  learnedCount,
  totalQuestions,
  fontSize,
  onDecreaseFont,
  onIncreaseFont,
  onOpenSearch,
  onOpenQuiz,
}) => {
  const percent = computeCompletionPercent(learnedCount, totalQuestions);
  const searchBtnRef = React.useRef<HTMLButtonElement>(null);
  const quizBtnRef = React.useRef<HTMLButtonElement>(null);

  return (
    <header className="space-glass sticky top-0 z-30 border-b border-white/[0.08]">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:h-16 sm:gap-4 sm:px-5 lg:px-6">
        {/* Brand */}
        <div className="flex min-w-0 shrink-0 items-center gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-400/25 bg-sky-400/10 text-sky-300 sm:h-9 sm:w-9"
            aria-hidden="true"
          >
            <Zap className="h-4 w-4 sm:h-[18px] sm:w-[18px]" strokeWidth={2} />
          </div>
          <div className="flex min-w-0 items-baseline gap-2.5">
            <span className="font-semibold tracking-tight text-[#F1F5F9] whitespace-nowrap text-sm sm:text-base">
              МДК 01.01
            </span>
            <span className="hidden text-xs text-[#7C8BA1] whitespace-nowrap xl:inline">
              ТО электрооборудования
            </span>
          </div>
        </div>

        {/* Center/Right actions */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5 lg:gap-3">
          {/* Progress bar */}
          <div
            className="hidden items-center gap-2.5 md:flex"
            aria-label={`Прогресс подготовки: ${learnedCount} из ${totalQuestions} билетов (${percent}%)`}
          >
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/[0.08] lg:w-28">
              <div
                className="h-full rounded-full bg-emerald-400 transition-transform duration-300 ease-out origin-left"
                style={{ transform: `scaleX(${totalQuestions > 0 ? Math.min(1, learnedCount / totalQuestions) : 0})` }}
              />
            </div>
            <span className="font-mono text-xs tabular-nums text-[#CBD5E1] whitespace-nowrap">
              {learnedCount}/{totalQuestions}
              <span className="ml-1.5 text-[#7C8BA1]">{percent}%</span>
            </span>
          </div>

          {/* Mobile compact progress */}
          <span
            className="font-mono text-[11px] tabular-nums text-emerald-300 whitespace-nowrap md:hidden"
            aria-label={`Выучено ${learnedCount} из ${totalQuestions}`}
          >
            {learnedCount}/{totalQuestions}
          </span>

          {/* Search trigger */}
          <button
            ref={searchBtnRef}
            type="button"
            onClick={() => onOpenSearch(searchBtnRef.current)}
            aria-label="Открыть глобальный поиск (Ctrl+K)"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 text-sm text-[#CBD5E1] transition-colors hover:border-sky-400/30 hover:bg-white/[0.06] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97] sm:min-h-[38px] sm:min-w-0 sm:px-3"
          >
            <Search className="h-4 w-4 text-[#7C8BA1]" aria-hidden="true" />
            <span className="hidden text-xs text-[#7C8BA1] whitespace-nowrap sm:inline">Поиск...</span>
            <kbd className="hidden rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#7C8BA1] lg:inline">
              Ctrl K
            </kbd>
          </button>

          {/* Random ticket quiz */}
          <button
            ref={quizBtnRef}
            type="button"
            onClick={() => onOpenQuiz(quizBtnRef.current)}
            aria-label="Случайный билет"
            title="Случайный билет"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-lg border border-sky-400/25 bg-sky-400/10 px-2.5 text-sm font-medium text-sky-300 transition-colors hover:border-sky-400/40 hover:bg-sky-400/15 hover:text-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97] sm:min-h-[38px] sm:min-w-0 sm:px-3"
          >
            <Dices className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden whitespace-nowrap text-xs lg:inline">Случайный билет</span>
          </button>

          {/* Font size A- / A+ */}
          <div
            className="hidden items-center overflow-hidden rounded-lg border border-white/[0.09] bg-white/[0.03] sm:flex"
            role="group"
            aria-label="Размер шрифта текста"
          >
            <button
              type="button"
              onClick={onDecreaseFont}
              disabled={fontSize === 'sm'}
              aria-label="Уменьшить шрифт"
              className="inline-flex h-[36px] min-w-[36px] items-center justify-center text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.06] hover:text-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400/60"
            >
              A−
            </button>
            <span className="h-4 w-px bg-white/[0.08]" aria-hidden="true" />
            <button
              type="button"
              onClick={onIncreaseFont}
              disabled={fontSize === 'lg'}
              aria-label="Увеличить шрифт"
              className="inline-flex h-[36px] min-w-[36px] items-center justify-center text-xs font-semibold text-[#CBD5E1] transition-colors hover:bg-white/[0.06] hover:text-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400/60"
            >
              A+
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
