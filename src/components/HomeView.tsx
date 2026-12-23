import React, { useRef } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import type { DisciplineMeta, DisciplineSection, SyncState } from '../types/exam';
import type { RecentStudyItem } from '../utils/recentHistory';
import { getDisciplineDefaultSection } from '../data/disciplines';
import { BookshelfIcon } from './AnimatedIcons';
import { Footer } from './Footer';

interface HomeViewProps {
  defaultDiscipline: DisciplineMeta;
  lastStudyRoute: string | null;
  recentItems: RecentStudyItem[];
  syncId: string | null;
  syncState: SyncState;
  onNavigatePath: (path: string) => void;
  onOpenDiscipline: (disciplineId: string, section: DisciplineSection) => void;
  onOpenCatalog: () => void;
  onOpenSearch: (triggerEl: HTMLButtonElement | null) => void;
  onOpenSync: () => void;
  onOpenWelcome: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  defaultDiscipline,
  lastStudyRoute,
  recentItems,
  syncId,
  syncState,
  onNavigatePath,
  onOpenDiscipline,
  onOpenCatalog,
  onOpenSearch,
  onOpenSync,
  onOpenWelcome,
}) => {
  const searchBtnRef = useRef<HTMLButtonElement>(null);
  const visibleRecent = recentItems.slice(0, 2);

  return (
    <div className="animate-page-in flex min-h-[calc(100vh-68px)] w-full flex-col justify-between">
      {/* Centered cinematic single-screen menu with generous cosmic air */}
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-12 sm:px-6 lg:py-16">
        <div className="mx-auto w-full max-w-[680px] text-center">
          <p className="font-mono text-[11px] font-medium tracking-[0.22em] text-[#71717A] uppercase">
            Учебная база знаний
          </p>

          <h1 className="font-display mt-4 text-4xl leading-[1.08] font-semibold tracking-[-0.03em] text-[#FAFAFA] sm:text-5xl lg:text-6xl text-balance">
            Конспекты и знания в одном месте
          </h1>

          <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
            Структурированная теория, практики и подготовка к экзаменам с синхронизацией и
            офлайн-доступом.
          </p>

          {/* Interactive glass global search trigger */}
          <div className="mx-auto mt-8 max-w-lg">
            <button
              ref={searchBtnRef}
              type="button"
              onClick={() => onOpenSearch(searchBtnRef.current)}
              aria-label="Поиск по темам, терминам и билетам (Ctrl+K)"
              className="group flex h-12 w-full items-center justify-between gap-3 rounded-xl border border-white/[0.11] bg-white/[0.04] px-4 text-sm text-[#A1A1AA] backdrop-blur-md transition-colors hover:border-white/[0.20] hover:bg-white/[0.07] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.99]"
            >
              <span className="inline-flex min-w-0 items-center gap-3">
                <Search
                  className="h-4 w-4 shrink-0 text-[#71717A] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:rotate-[12deg] group-hover:text-[#D4D4D8]"
                  aria-hidden="true"
                />
                <span className="truncate">Поиск по темам, терминам и билетам...</span>
              </span>
              <kbd className="hidden shrink-0 rounded border border-white/[0.12] bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-[#71717A] sm:inline">
                Ctrl K
              </kbd>
            </button>
          </div>

          {/* Two clean action buttons */}
          <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onOpenCatalog}
              className="group inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#FAFAFA] px-5 py-2.5 text-sm font-medium text-[#09090B] transition-colors hover:bg-[#E4E4E7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 active:scale-[0.98] sm:w-auto"
            >
              <BookshelfIcon className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span>Дисциплины</span>
            </button>

            {lastStudyRoute ? (
              <button
                type="button"
                onClick={() => onNavigatePath(lastStudyRoute)}
                className="group inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.05] px-5 py-2.5 text-sm font-medium text-[#FAFAFA] backdrop-blur-md transition-colors hover:border-white/[0.22] hover:bg-white/[0.10] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98] sm:w-auto"
              >
                <span>Продолжить</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  onOpenDiscipline(defaultDiscipline.id, getDisciplineDefaultSection(defaultDiscipline))
                }
                className="group inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.05] px-5 py-2.5 text-sm font-medium text-[#FAFAFA] backdrop-blur-md transition-colors hover:border-white/[0.22] hover:bg-white/[0.10] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98] sm:w-auto"
              >
                <span>Открыть {defaultDiscipline.code}</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          {/* Subtle single-row recent history capsule */}
          {visibleRecent.length > 0 && (
            <div className="mt-7 flex justify-center">
              <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3.5 py-1.5 text-xs text-[#A1A1AA] backdrop-blur-md">
                <span className="shrink-0 text-[#71717A]">Недавнее:</span>
                {visibleRecent.map((item, idx) => (
                  <React.Fragment key={item.path}>
                    {idx > 0 && (
                      <span aria-hidden="true" className="text-white/15">
                        ·
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigatePath(item.path)}
                      className="group inline-flex max-w-[260px] items-center gap-1 truncate text-[#D4D4D8] transition-colors hover:text-[#FAFAFA]"
                    >
                      <span className="truncate">
                        {item.disciplineCode} · {item.title}
                      </span>
                      <ArrowRight
                        className="h-3 w-3 shrink-0 text-[#71717A] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-[#FAFAFA]"
                        aria-hidden="true"
                      />
                    </button>
                  </React.Fragment>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <Footer
        syncId={syncId}
        syncState={syncState}
        onOpenWelcome={onOpenWelcome}
        onOpenSync={onOpenSync}
      />
    </div>
  );
};
