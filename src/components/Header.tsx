import React, { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Maximize2,
  Minimize2,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import type { ActiveTab, FontSizeOption, SyncState } from '../types/exam';
import { BrandLogo } from './BrandLogo';
import { InstallPwaButton } from './InstallPwaButton';

interface HeaderProps {
  activeTab: ActiveTab;
  activeDisciplineCode: string | null;
  onSelectTab: (tab: ActiveTab) => void;
  masteredCount: number;
  learningCount: number;
  totalQuestions: number;
  fontSize: FontSizeOption;
  onDecreaseFont: () => void;
  onIncreaseFont: () => void;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  syncId: string | null;
  syncState: SyncState;
  hasPendingUpdate: boolean;
  onOpenSearch: (triggerEl: HTMLButtonElement | null) => void;
  onOpenSync: (triggerEl: HTMLButtonElement | null) => void;
}

const DESKTOP_TABS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'home', label: 'Главная' },
  { id: 'questions', label: 'Билеты' },
  { id: 'topics', label: 'Темы' },
  { id: 'priority', label: 'Доп. вопросы' },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  activeDisciplineCode,
  onSelectTab,
  masteredCount,
  learningCount,
  totalQuestions,
  fontSize,
  onDecreaseFont,
  onIncreaseFont,
  focusMode,
  onToggleFocusMode,
  syncId,
  syncState,
  hasPendingUpdate,
  onOpenSearch,
  onOpenSync,
}) => {
  const searchBtnRef = useRef<HTMLButtonElement>(null);
  const syncBtnRef = useRef<HTMLButtonElement>(null);
  const settingsWrapRef = useRef<HTMLDivElement>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const masteredRatio = totalQuestions > 0 ? Math.min(1, masteredCount / totalQuestions) : 0;
  const learningRatio =
    totalQuestions > 0 ? Math.min(1 - masteredRatio, learningCount / totalQuestions) : 0;
  const activeTabIndex = Math.max(
    0,
    DESKTOP_TABS.findIndex((t) => t.id === activeTab),
  );

  useEffect(() => {
    if (!settingsOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (settingsWrapRef.current && !settingsWrapRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [settingsOpen]);

  const syncDotClass =
    syncState === 'error'
      ? 'bg-rose-400'
      : hasPendingUpdate || syncState === 'conflict'
        ? 'bg-amber-400'
        : syncId && syncState !== 'unconfigured'
          ? 'bg-emerald-400'
          : 'bg-slate-500';

  const shortSyncLabel = syncId
    ? syncId.length > 10
      ? `${syncId.slice(0, 7)}…`
      : syncId
    : 'Синхр.';

  return (
    <header className="obs-glass sticky top-0 z-40 h-[52px] border-b border-white/[0.08] lg:h-14">
      <div className="mx-auto flex h-full w-full max-w-[2000px] items-center justify-between gap-2 px-3 sm:px-5 2xl:px-8">
        {/* Left: ORBITA BrandLogo + sliding desktop tabs */}
        <div className="flex min-w-0 items-center gap-3 lg:gap-5">
          <BrandLogo
            disciplineCode={activeTab === 'home' ? null : activeDisciplineCode}
            onClick={() => onSelectTab('home')}
          />

          <nav aria-label="Основные разделы" className="hidden items-center lg:flex">
            <div
              role="tablist"
              aria-label="Разделы приложения"
              className="relative grid grid-cols-4 rounded-xl border border-white/[0.08] bg-white/[0.03] p-0.5"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-[10px] border border-sky-300/20 bg-white/[0.1] shadow-[inset_0_1px_0_rgba(186,230,253,0.22)] transition-transform duration-200"
                style={{
                  width: 'calc((100% - 4px) / 4)',
                  transform: `translateX(${activeTabIndex * 100}%)`,
                  transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              />
              {DESKTOP_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onSelectTab(tab.id)}
                    className={`relative z-10 inline-flex h-8 items-center justify-center rounded-[10px] px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97] ${
                      isActive ? 'text-[#F8FAFC]' : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </nav>
        </div>

        {/* Right: Dual-color progress gauge + streamlined controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {totalQuestions > 0 && (
            <div
              className="flex items-center gap-2 pr-0.5 sm:pr-1"
              title={`Знаю отлично: ${masteredCount} · Повторить: ${learningCount} · Всего: ${totalQuestions}`}
              aria-label={`Знаю ${masteredCount}, повторить ${learningCount} из ${totalQuestions}`}
            >
              <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-white/[0.09] md:flex xl:w-24">
                <div
                  className="h-full bg-emerald-400 transition-[width] duration-300"
                  style={{ width: `${masteredRatio * 100}%` }}
                />
                <div
                  className="h-full bg-amber-400 transition-[width] duration-300"
                  style={{ width: `${learningRatio * 100}%` }}
                />
              </div>
              <span className="font-mono text-xs font-medium tabular-nums text-[#E2E8F0]">
                <span className="text-emerald-400">{masteredCount}</span>
                <span className="text-[#94A3B8]">/{totalQuestions}</span>
              </span>
            </div>
          )}

          {/* Search trigger */}
          <button
            ref={searchBtnRef}
            type="button"
            onClick={() => onOpenSearch(searchBtnRef.current)}
            aria-label="Открыть поиск (Ctrl+K)"
            title="Поиск по билетам и конспектам (Ctrl+K или /)"
            className="inline-flex h-9 min-w-[36px] items-center justify-center gap-2 rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 text-xs text-[#94A3B8] transition-colors hover:border-sky-300/30 hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97] xl:min-w-[144px] xl:justify-between"
          >
            <span className="inline-flex items-center gap-1.5">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Поиск</span>
            </span>
            <kbd className="hidden rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#94A3B8] xl:inline">
              Ctrl K
            </kbd>
          </button>

          {/* Cloud sync button */}
          <button
            ref={syncBtnRef}
            type="button"
            onClick={() => onOpenSync(syncBtnRef.current)}
            aria-label={syncId ? `Синхронизация подключена: ${syncId}` : 'Синхронизация прогресса'}
            title={
              syncState === 'error'
                ? 'Ошибка синхронизации — нажмите для повтора'
                : hasPendingUpdate
                  ? 'Есть обновлённые данные с другого устройства'
                  : syncId
                    ? `Синхронизация: ${syncId}`
                    : 'Синхронизация и перенос прогресса'
            }
            className="inline-flex h-9 min-w-[36px] items-center justify-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-sky-300/30 hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97]"
          >
            <span className="relative inline-flex items-center">
              {syncState === 'error' ? (
                <CloudOff className="h-4 w-4 text-rose-400" aria-hidden="true" />
              ) : (
                <Cloud className="h-4 w-4 text-[#CBD5E1]" aria-hidden="true" />
              )}
              <span
                className={`absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-[#070B16] ${syncDotClass}`}
                aria-hidden="true"
              />
            </span>
            <span
              className={`hidden font-mono text-[11px] xl:inline ${
                syncId && syncState !== 'error' ? 'text-emerald-300' : 'text-[#E2E8F0]'
              }`}
            >
              {syncId ? shortSyncLabel : 'Синхр.'}
            </span>
          </button>

          {/* PWA install button (icon-only below xl:) */}
          <div className="hidden sm:block">
            <InstallPwaButton />
          </div>

          {/* Reading settings popover (A-/A+ & Focus Mode) */}
          <div ref={settingsWrapRef} className="relative">
            <button
              type="button"
              onClick={() => setSettingsOpen((prev) => !prev)}
              aria-expanded={settingsOpen}
              aria-label="Настройки чтения"
              title="Настройки чтения (размер шрифта и режим фокуса)"
              className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97] ${
                settingsOpen || focusMode
                  ? 'border-sky-400/35 bg-sky-400/12 text-sky-200'
                  : 'border-white/[0.09] bg-white/[0.03] text-[#CBD5E1] hover:border-white/25 hover:text-[#F8FAFC]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>

            {settingsOpen && (
              <div
                role="menu"
                aria-label="Параметры чтения"
                className="obs-glass-strong animate-surface-in absolute top-11 right-0 z-50 w-60 rounded-xl border border-white/[0.12] p-3.5 shadow-2xl"
              >
                <div className="mb-2 text-[11px] font-medium tracking-wider text-[#94A3B8] uppercase">
                  Размер текста
                </div>
                <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] p-1">
                  <button
                    type="button"
                    onClick={onDecreaseFont}
                    disabled={fontSize === 'sm'}
                    aria-label="Уменьшить шрифт"
                    className="inline-flex h-9 flex-1 items-center justify-center rounded-md text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-white/[0.08] disabled:opacity-35"
                  >
                    A−
                  </button>
                  <span className="font-mono text-[11px] text-[#94A3B8] uppercase">
                    {fontSize}
                  </span>
                  <button
                    type="button"
                    onClick={onIncreaseFont}
                    disabled={fontSize === 'lg'}
                    aria-label="Увеличить шрифт"
                    className="inline-flex h-9 flex-1 items-center justify-center rounded-md text-sm font-semibold text-[#E2E8F0] transition-colors hover:bg-white/[0.08] disabled:opacity-35"
                  >
                    A+
                  </button>
                </div>

                {activeTab === 'questions' && (
                  <div className="mt-3 hidden border-t border-white/[0.08] pt-3 lg:block">
                    <button
                      type="button"
                      onClick={() => {
                        onToggleFocusMode();
                        setSettingsOpen(false);
                      }}
                      className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg px-2.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-white/[0.06]"
                    >
                      <span className="inline-flex items-center gap-2">
                        {focusMode ? (
                          <Minimize2 className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                        ) : (
                          <Maximize2 className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
                        )}
                        <span>{focusMode ? 'Выйти из фокуса' : 'Режим фокуса'}</span>
                      </span>
                      <kbd className="rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#94A3B8]">
                        F
                      </kbd>
                    </button>
                  </div>
                )}

                <div className="mt-3 border-t border-white/[0.08] pt-3 sm:hidden">
                  <InstallPwaButton />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
