import React, { useRef, useState } from 'react';
import { ArrowRight, Download, Search, Snowflake, X } from 'lucide-react';
import type { DisciplineMeta, DisciplineSection, SyncState } from '../types/exam';
import type { RecentStudyItem } from '../utils/recentHistory';
import { getDisciplineDefaultSection } from '../data/disciplines';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { BookshelfIcon } from './AnimatedIcons';
import { Footer } from './Footer';

const INSTALL_HINT_KEY = 'studium_install_hint_dismissed';

interface HomeViewProps {
  defaultDiscipline: DisciplineMeta;
  lastStudyRoute: string | null;
  recentItems: RecentStudyItem[];
  syncId: string | null;
  syncState: SyncState;
  bgAnimationEnabled?: boolean;
  winterEnabled?: boolean;
  onNavigatePath: (path: string) => void;
  onOpenDiscipline: (disciplineId: string, section: DisciplineSection) => void;
  onOpenCatalog: () => void;
  onOpenSearch: (triggerEl: HTMLButtonElement | null) => void;
  onOpenSync: () => void;
  onOpenAbout: () => void;
  welcomeOpen?: boolean;
}

export const HomeView: React.FC<HomeViewProps> = ({
  defaultDiscipline,
  lastStudyRoute,
  recentItems,
  syncId,
  syncState,
  bgAnimationEnabled = true,
  winterEnabled = false,
  onNavigatePath,
  onOpenDiscipline,
  onOpenCatalog,
  onOpenSearch,
  onOpenSync,
  onOpenAbout,
  welcomeOpen = false,
}) => {
  const searchBtnRef = useRef<HTMLButtonElement>(null);
  const { isInstalled, isIOS, isMobile, triggerInstall } = usePwaInstall();
  const [hintDismissed, setHintDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(INSTALL_HINT_KEY) === '1';
    } catch {
      return false;
    }
  });
  const visibleRecent = recentItems.slice(0, 2);
  const showInstallHint = !isInstalled && !welcomeOpen && !hintDismissed;

  const dismissInstallHint = () => {
    setHintDismissed(true);
    try {
      window.localStorage.setItem(INSTALL_HINT_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="flex w-full flex-1 flex-col justify-between">
      {/* Centered cinematic single-screen menu sized to fit 100dvh on mobile without scroll */}
      <div className="flex flex-1 flex-col items-center px-4 sm:px-6">
        <div className="min-h-[16px] flex-[0.65] sm:flex-1" aria-hidden="true" />
        <div className="mx-auto w-full max-w-[680px] text-center">
          <p className="inline-flex items-center justify-center gap-1.5 font-mono text-[11px] font-medium tracking-[0.22em] text-[#71717A] uppercase">
            <span>Учебная база знаний</span>
            {winterEnabled && (
              <Snowflake
                className="h-3 w-3 shrink-0 opacity-75"
                aria-hidden="true"
              />
            )}
          </p>

          <h1 className="font-display mt-3 text-[32px] leading-[1.12] font-semibold tracking-[-0.03em] text-[#FAFAFA] sm:mt-4 sm:text-5xl lg:text-6xl text-balance">
            Конспекты и знания в одном месте
          </h1>

          <p className="mx-auto mt-3.5 max-w-md text-[14px] leading-relaxed text-[#A1A1AA] sm:mt-4 sm:text-base">
            Структурированная теория, практики и подготовка к экзаменам с синхронизацией и
            офлайн-доступом.
          </p>

          {/* Interactive glass global search trigger */}
          <div className="mx-auto mt-7 max-w-lg sm:mt-8">
            <button
              ref={searchBtnRef}
              type="button"
              onClick={() => onOpenSearch(searchBtnRef.current)}
              aria-label="Поиск по темам, терминам и билетам (Ctrl+K)"
              className="group flex h-12 w-full items-center justify-between gap-3 rounded-xl border border-white/[0.11] bg-white/[0.04] px-4 text-sm text-[#A1A1AA] backdrop-blur-md transition-colors hover:border-white/[0.20] hover:bg-white/[0.07] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.99]"
            >
              <span className="inline-flex min-w-0 items-center gap-2.5 sm:gap-3">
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

          {/* Two clean action buttons: side-by-side in 1 row on mobile */}
          <div className="mt-4 grid grid-cols-2 items-center justify-center gap-3 sm:mt-5 sm:flex sm:flex-row sm:gap-3">
            <button
              type="button"
              onClick={onOpenCatalog}
              className="group inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#FAFAFA] px-3 py-2.5 text-[13px] font-medium text-[#09090B] transition-colors hover:bg-[#E4E4E7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 active:scale-[0.98] sm:w-auto sm:px-5 sm:text-sm"
            >
              <BookshelfIcon className="h-4 w-4 shrink-0" aria-hidden={true} />
              <span className="truncate">Библиотека</span>
            </button>

            {lastStudyRoute ? (
              <button
                type="button"
                onClick={() => onNavigatePath(lastStudyRoute)}
                className="group inline-flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3 py-2.5 text-[13px] font-medium text-[#FAFAFA] backdrop-blur-md transition-colors hover:border-white/[0.22] hover:bg-white/[0.10] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98] sm:w-auto sm:gap-2 sm:px-5 sm:text-sm"
              >
                <span className="truncate">Продолжить</span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  onOpenDiscipline(defaultDiscipline.id, getDisciplineDefaultSection(defaultDiscipline))
                }
                className="group inline-flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3 py-2.5 text-[13px] font-medium text-[#FAFAFA] backdrop-blur-md transition-colors hover:border-white/[0.22] hover:bg-white/[0.10] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98] sm:w-auto sm:gap-2 sm:px-5 sm:text-sm"
              >
                <span className="truncate">{defaultDiscipline.code}</span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          {/* Subtle recent history capsule (1 item on mobile, up to 2 on sm+) */}
          {visibleRecent.length > 0 && (
            <div className="mt-6 flex justify-center sm:mt-7">
              <div className="inline-flex max-w-full flex-nowrap items-center justify-center gap-x-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3.5 py-1.5 text-xs text-[#A1A1AA] backdrop-blur-md sm:flex-wrap sm:gap-y-1.5">
                <span className="shrink-0 text-[#71717A]">Недавнее:</span>
                {visibleRecent.map((item, idx) => (
                  <React.Fragment key={item.path}>
                    {idx > 0 && (
                      <span aria-hidden="true" className="hidden text-white/15 sm:inline">
                        ·
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigatePath(item.path)}
                      className={`group max-w-[210px] items-center gap-1 truncate text-[#D4D4D8] transition-colors hover:text-[#FAFAFA] sm:max-w-[260px] ${
                        idx > 0 ? 'hidden sm:inline-flex' : 'inline-flex'
                      }`}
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

          {/* Subtle dismissible PWA install capsule */}
          {showInstallHint && (
            <div className="mt-3.5 flex justify-center sm:mt-4">
              <div className="inline-flex max-w-full items-center gap-1 rounded-full border border-white/[0.10] bg-white/[0.035] p-1 pl-3 text-xs text-[#D4D4D8] backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => void triggerInstall(true)}
                  className="group inline-flex min-w-0 items-center gap-2 py-0.5 text-left transition-colors hover:text-[#FAFAFA]"
                >
                  <Download
                    className="h-3.5 w-3.5 shrink-0 text-[#A1A1AA] transition-transform duration-300 group-hover:translate-y-[1px] group-hover:text-[#FAFAFA]"
                    aria-hidden="true"
                  />
                  <span className="truncate whitespace-nowrap">
                    <span className="sm:hidden">Установить для офлайна</span>
                    <span className="hidden sm:inline">
                      {isIOS
                        ? 'Добавить Studium на экран «Домой»'
                        : isMobile
                          ? 'Установить Studium на телефон для офлайна'
                          : 'Установить Studium как приложение'}
                    </span>
                  </span>
                  <span className="hidden shrink-0 rounded-full bg-white/[0.08] px-2 py-0.5 font-medium text-[#FAFAFA] sm:inline">
                    Установить
                  </span>
                </button>
                <button
                  type="button"
                  onClick={dismissInstallHint}
                  aria-label="Скрыть подсказку установки"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#71717A] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="min-h-[20px] flex-[1.15] sm:flex-1" aria-hidden="true" />
      </div>

      <Footer
        syncId={syncId}
        syncState={syncState}
        bgAnimationEnabled={bgAnimationEnabled}
        onOpenAbout={onOpenAbout}
        onOpenSync={onOpenSync}
      />
    </div>
  );
};
