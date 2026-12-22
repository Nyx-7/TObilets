import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Cloud,
  CloudOff,
  FileText,
  Home,
  Maximize2,
  Minimize2,
  Search,
  SlidersHorizontal,
  Star,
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
  totalTopics: number;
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

const DESKTOP_TABS: Array<{
  id: ActiveTab;
  label: string;
  icon: React.FC<{ className?: string; 'aria-hidden'?: boolean }>;
}> = [
  { id: 'home', label: 'Главная', icon: Home },
  { id: 'topics', label: 'Теория', icon: BookOpen },
  { id: 'questions', label: 'Билеты', icon: FileText },
  { id: 'priority', label: 'Доп. вопросы', icon: Star },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  activeDisciplineCode,
  onSelectTab,
  masteredCount,
  learningCount,
  totalQuestions,
  totalTopics,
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
      ? 'bg-[#F87171]'
      : hasPendingUpdate || syncState === 'conflict'
        ? 'bg-[#EAB308]'
        : syncId && syncState !== 'unconfigured'
          ? 'bg-[#34D399]'
          : 'bg-[#71717A]';

  const shortSyncLabel = syncId
    ? syncId.length > 10
      ? `${syncId.slice(0, 7)}…`
      : syncId
    : 'Синхр.';

  return (
    <header className="obs-glass sticky top-0 z-40 h-[52px] border-b border-white/[0.08] lg:h-14">
      <div className="mx-auto flex h-full w-full max-w-[2000px] items-center justify-between gap-2 px-3 sm:px-5 2xl:px-8">
        {/* Left: minimalist BrandLogo + monochrome desktop tabs */}
        <div className="flex min-w-0 items-center gap-3 lg:gap-5">
          <BrandLogo
            disciplineCode={activeTab === 'home' ? null : activeDisciplineCode}
            onClick={() => onSelectTab('home')}
          />

          <nav aria-label="Основные разделы" className="hidden items-center lg:flex">
            <div
              role="tablist"
              aria-label="Разделы приложения"
              className="flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-white/[0.025] p-0.5"
            >
              {DESKTOP_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                const Icon = tab.icon;
                const count =
                  tab.id === 'topics' && totalTopics > 0
                    ? totalTopics
                    : tab.id === 'questions' && totalQuestions > 0
                      ? totalQuestions
                      : null;

                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onSelectTab(tab.id)}
                    className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98] xl:px-3 ${
                      isActive
                        ? 'border-white/[0.16] bg-white/[0.10] text-[#FAFAFA]'
                        : 'border-transparent bg-transparent text-[#A1A1AA] hover:bg-white/[0.05] hover:text-[#FAFAFA]'
                    }`}
                  >
                    <Icon className="h-[15px] w-[15px] shrink-0" aria-hidden={true} />
                    <span>{tab.label}</span>
                    {count !== null && (
                      <span
                        className={`hidden font-mono text-[10px] tabular-nums xl:inline ${
                          isActive ? 'text-[#D4D4D8]' : 'text-[#71717A]'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
        </div>

        {/* Right: compact dual-color progress gauge + monochrome controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {totalQuestions > 0 && (
            <div
              className="flex items-center gap-2 pr-0.5 sm:pr-1"
              title={`Знаю отлично: ${masteredCount} · Повторить: ${learningCount} · Всего: ${totalQuestions}`}
              aria-label={`Знаю ${masteredCount}, повторить ${learningCount} из ${totalQuestions}`}
            >
              <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-white/[0.09] md:flex xl:w-24">
                <div
                  className="h-full bg-[#34D399] transition-[width] duration-300"
                  style={{ width: `${masteredRatio * 100}%` }}
                />
                <div
                  className="h-full bg-[#EAB308] transition-[width] duration-300"
                  style={{ width: `${learningRatio * 100}%` }}
                />
              </div>
              <span className="font-mono text-xs font-medium tabular-nums text-[#D4D4D8]">
                <span className="text-[#34D399]">{masteredCount}</span>
                <span className="text-[#71717A]">/{totalQuestions}</span>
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
            className="inline-flex h-9 min-w-[36px] items-center justify-center gap-2 rounded-md border border-white/[0.11] bg-white/[0.03] px-2.5 text-xs text-[#A1A1AA] transition-colors hover:border-white/[0.20] hover:bg-white/[0.06] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98] xl:min-w-[140px] xl:justify-between"
          >
            <span className="inline-flex items-center gap-1.5">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Поиск</span>
            </span>
            <kbd className="hidden rounded border border-white/[0.11] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#71717A] xl:inline">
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
                ? 'Ошибка синхронизации - нажмите для повтора'
                : hasPendingUpdate
                  ? 'Есть обновлённые данные с другого устройства'
                  : syncId
                    ? `Синхронизация: ${syncId}`
                    : 'Синхронизация и перенос прогресса'
            }
            className="inline-flex h-9 min-w-[36px] items-center justify-center gap-1.5 rounded-md border border-white/[0.11] bg-white/[0.03] px-2.5 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-white/[0.20] hover:bg-white/[0.06] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98]"
          >
            <span className="relative inline-flex items-center">
              {syncState === 'error' ? (
                <CloudOff className="h-4 w-4 text-[#F87171]" aria-hidden="true" />
              ) : (
                <Cloud className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />
              )}
              <span
                className={`absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-[#050507] ${syncDotClass}`}
                aria-hidden="true"
              />
            </span>
            <span
              className={`hidden font-mono text-[11px] xl:inline ${
                syncId && syncState !== 'error' ? 'text-[#34D399]' : 'text-[#D4D4D8]'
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
              className={`inline-flex h-9 w-9 items-center justify-center rounded-md border text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98] ${
                settingsOpen || focusMode
                  ? 'border-white/[0.20] bg-white/[0.10] text-[#FAFAFA]'
                  : 'border-white/[0.11] bg-white/[0.03] text-[#A1A1AA] hover:border-white/[0.20] hover:bg-white/[0.06] hover:text-[#FAFAFA]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>

            {settingsOpen && (
              <div
                role="menu"
                aria-label="Параметры чтения"
                className="obs-glass-strong animate-surface-in absolute top-11 right-0 z-50 w-60 rounded-lg border border-white/[0.11] p-3.5"
              >
                <div className="mb-2 text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
                  Размер текста
                </div>
                <div className="flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] p-1">
                  <button
                    type="button"
                    onClick={onDecreaseFont}
                    disabled={fontSize === 'sm'}
                    aria-label="Уменьшить шрифт"
                    className="inline-flex h-9 flex-1 items-center justify-center rounded text-xs font-medium text-[#D4D4D8] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA] disabled:opacity-35"
                  >
                    A-
                  </button>
                  <span className="font-mono text-[11px] text-[#71717A] uppercase">
                    {fontSize}
                  </span>
                  <button
                    type="button"
                    onClick={onIncreaseFont}
                    disabled={fontSize === 'lg'}
                    aria-label="Увеличить шрифт"
                    className="inline-flex h-9 flex-1 items-center justify-center rounded text-sm font-semibold text-[#D4D4D8] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA] disabled:opacity-35"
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
                      className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-md px-2.5 text-xs font-medium text-[#D4D4D8] transition-colors hover:bg-white/[0.06] hover:text-[#FAFAFA]"
                    >
                      <span className="inline-flex items-center gap-2">
                        {focusMode ? (
                          <Minimize2 className="h-3.5 w-3.5 text-[#FAFAFA]" aria-hidden="true" />
                        ) : (
                          <Maximize2 className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
                        )}
                        <span>{focusMode ? 'Выйти из фокуса' : 'Режим фокуса'}</span>
                      </span>
                      <kbd className="rounded border border-white/[0.11] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#71717A]">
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
