import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Cloud,
  CloudOff,
  FileText,
  Library,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
} from 'lucide-react';
import type {
  ActiveTab,
  DisciplineMeta,
  DisciplineSection,
  FontSizeOption,
  SyncState,
} from '../types/exam';
import { BrandLogo } from './BrandLogo';
import { DisciplinesMenu } from './DisciplinesMenu';
import { FontSizeControl } from './FontSizeControl';
import { InstallPwaButton } from './InstallPwaButton';

interface HeaderProps {
  activeTab: ActiveTab;
  disciplines: DisciplineMeta[];
  activeDisciplineId: string | null;
  activeDisciplineCode: string | null;
  disciplinesMenuOpen: boolean;
  onToggleDisciplinesMenu: () => void;
  onCloseDisciplinesMenu: () => void;
  onSelectDiscipline: (disciplineId: string, section: DisciplineSection) => void;
  onSelectTab: (tab: ActiveTab) => void;
  totalQuestions: number;
  totalTopics: number;
  syncId: string | null;
  syncState: SyncState;
  hasPendingUpdate: boolean;
  fontSize: FontSizeOption;
  onDecreaseFont: () => void;
  onIncreaseFont: () => void;
  bgAnimationEnabled: boolean;
  onToggleBgAnimation: (enabled: boolean) => void;
  readingProgress?: number | null;
  onOpenSearch: (triggerEl: HTMLButtonElement | null) => void;
  onOpenSync: (triggerEl: HTMLButtonElement | null) => void;
}

const DISCIPLINE_TABS: Array<{
  id: Exclude<ActiveTab, 'home'>;
  label: string;
  icon: React.FC<{ className?: string; 'aria-hidden'?: boolean }>;
}> = [
  { id: 'topics', label: 'Теория', icon: BookOpen },
  { id: 'questions', label: 'Билеты', icon: FileText },
  { id: 'priority', label: 'Доп. вопросы', icon: Star },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  disciplines,
  activeDisciplineId,
  activeDisciplineCode,
  disciplinesMenuOpen,
  onToggleDisciplinesMenu,
  onCloseDisciplinesMenu,
  onSelectDiscipline,
  onSelectTab,
  totalQuestions,
  totalTopics,
  syncId,
  syncState,
  hasPendingUpdate,
  fontSize,
  onDecreaseFont,
  onIncreaseFont,
  bgAnimationEnabled,
  onToggleBgAnimation,
  readingProgress = null,
  onOpenSearch,
  onOpenSync,
}) => {
  const searchBtnRef = useRef<HTMLButtonElement>(null);
  const mobileSearchBtnRef = useRef<HTMLButtonElement>(null);
  const syncBtnRef = useRef<HTMLButtonElement>(null);
  const disciplinesBtnRef = useRef<HTMLButtonElement>(null);
  const settingsWrapRef = useRef<HTMLDivElement>(null);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  const isHome = activeTab === 'home';

  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (settingsWrapRef.current && !settingsWrapRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSettingsOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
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
    <header className="obs-header-glass sticky top-0 z-40 h-[56px] w-full border-b border-white/[0.08]">
      <div
        className={`flex h-full w-full items-center gap-2 px-3 sm:px-5 lg:px-6 xl:px-8 2xl:px-10 ${
          isHome
            ? 'justify-between'
            : 'justify-between lg:flex lg:gap-4 min-[1680px]:grid min-[1680px]:grid-cols-[1fr_minmax(300px,440px)_1fr]'
        }`}
      >
        {/* Left: BrandLogo + Disciplines dropdown + discipline tabs */}
        <div className="flex shrink-0 items-center gap-2.5 sm:gap-3 lg:gap-4">
          <BrandLogo disciplineCode={null} onClick={() => onSelectTab('home')} />

          {/* Disciplines trigger + floating dropdown / mobile bottom-sheet */}
          <div className="relative">
            <button
              ref={disciplinesBtnRef}
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                onToggleDisciplinesMenu();
              }}
              aria-expanded={disciplinesMenuOpen}
              aria-haspopup="dialog"
              aria-label="Открыть меню дисциплин"
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98] sm:px-3 ${
                disciplinesMenuOpen
                  ? 'border-white/[0.24] bg-white/[0.10] text-[#FAFAFA]'
                  : 'border-white/[0.10] bg-white/[0.03] text-[#D4D4D8] hover:border-white/[0.20] hover:bg-white/[0.07] hover:text-[#FAFAFA]'
              }`}
            >
              <Library className="h-3.5 w-3.5 shrink-0 text-[#A1A1AA]" aria-hidden="true" />
              <span className="hidden sm:inline">Дисциплины</span>
              {!isHome && activeDisciplineCode && (
                <>
                  <span aria-hidden="true" className="hidden text-white/20 md:inline">
                    ·
                  </span>
                  <span className="hidden font-mono text-[11px] text-[#FAFAFA] md:inline">
                    {activeDisciplineCode}
                  </span>
                </>
              )}
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-[#71717A] transition-transform ${
                  disciplinesMenuOpen ? 'rotate-180 text-[#FAFAFA]' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            <DisciplinesMenu
              isOpen={disciplinesMenuOpen}
              disciplines={disciplines}
              activeDisciplineId={isHome ? null : activeDisciplineId}
              onSelectDiscipline={onSelectDiscipline}
              onClose={onCloseDisciplinesMenu}
              anchorRef={disciplinesBtnRef}
            />
          </div>

          {!isHome && (
            <nav aria-label="Разделы дисциплины" className="hidden items-center lg:flex">
              <div
                role="tablist"
                aria-label="Разделы дисциплины"
                className="flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-white/[0.025] p-0.5"
              >
                {DISCIPLINE_TABS.map((tab) => {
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
          )}
        </div>

        {/* Center: prominent centered search bar (desktop inside discipline) */}
        {!isHome && (
          <div className="hidden min-w-0 flex-1 justify-center px-2 lg:flex">
            <button
              ref={searchBtnRef}
              type="button"
              onClick={() => onOpenSearch(searchBtnRef.current)}
              aria-label="Открыть поиск (Ctrl+K)"
              title="Поиск по материалам дисциплины (Ctrl+K или /)"
              className="inline-flex h-9 w-full max-w-[440px] items-center justify-between gap-3 rounded-lg border border-white/[0.11] bg-white/[0.035] px-3 text-xs text-[#A1A1AA] transition-colors hover:border-white/[0.22] hover:bg-white/[0.065] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.99]"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <Search className="h-3.5 w-3.5 shrink-0 text-[#71717A]" aria-hidden="true" />
                <span className="truncate">Поиск по материалам...</span>
              </span>
              <kbd className="hidden shrink-0 rounded border border-white/[0.11] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#71717A] xl:inline">
                Ctrl K
              </kbd>
            </button>
          </div>
        )}

        {/* Right: compact mobile search + settings popover + sync + install */}
        <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2">
          {!isHome && (
            <button
              ref={mobileSearchBtnRef}
              type="button"
              onClick={() => onOpenSearch(mobileSearchBtnRef.current)}
              aria-label="Открыть поиск"
              title="Поиск по материалам дисциплины"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/[0.11] bg-white/[0.03] text-[#A1A1AA] transition-colors hover:border-white/[0.20] hover:bg-white/[0.06] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98] lg:hidden"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {/* Reading & Background Animation Settings Popover */}
          <div ref={settingsWrapRef} className="relative">
            <button
              type="button"
              onClick={() => {
                onCloseDisciplinesMenu();
                setSettingsOpen((prev) => !prev);
              }}
              aria-expanded={settingsOpen}
              aria-haspopup="dialog"
              aria-label="Настройки чтения и фона"
              title="Настройки чтения и фона"
              className={`inline-flex h-9 w-9 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98] ${
                settingsOpen
                  ? 'border-white/[0.24] bg-white/[0.10] text-[#FAFAFA]'
                  : 'border-white/[0.11] bg-white/[0.03] text-[#A1A1AA] hover:border-white/[0.20] hover:bg-white/[0.06] hover:text-[#FAFAFA]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>

            {settingsOpen && (
              <div
                role="dialog"
                aria-label="Настройки чтения и фона"
                className="obs-glass-strong animate-surface-in absolute top-[calc(100%+8px)] right-0 z-50 w-[264px] rounded-xl border border-white/[0.12] p-3.5"
              >
                <p className="mb-3 font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
                  Настройки
                </p>

                <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
                  <span className="text-xs font-medium text-[#E4E4E7]">Размер текста</span>
                  <FontSizeControl
                    fontSize={fontSize}
                    onDecrease={onDecreaseFont}
                    onIncrease={onIncreaseFont}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 pt-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E4E4E7]">
                    <Sparkles className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
                    <span>Анимация фона</span>
                  </span>
                  <div
                    role="group"
                    aria-label="Анимация фона"
                    className="inline-flex shrink-0 items-center rounded-md border border-white/[0.11] bg-white/[0.03] p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleBgAnimation(true)}
                      aria-pressed={bgAnimationEnabled}
                      className={`h-7 rounded px-2.5 text-[11px] font-medium transition-colors ${
                        bgAnimationEnabled
                          ? 'bg-[#FAFAFA] text-[#09090B]'
                          : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                      }`}
                    >
                      Вкл
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleBgAnimation(false)}
                      aria-pressed={!bgAnimationEnabled}
                      className={`h-7 rounded px-2.5 text-[11px] font-medium transition-colors ${
                        !bgAnimationEnabled
                          ? 'bg-[#FAFAFA] text-[#09090B]'
                          : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                      }`}
                    >
                      Выкл
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-[11px] leading-snug text-[#71717A]">
                  Работает независимо от системных эффектов Windows.
                </p>
              </div>
            )}
          </div>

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
                className={`absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-[#040407] ${syncDotClass}`}
                aria-hidden="true"
              />
            </span>
            <span
              className={`hidden font-mono text-[11px] sm:inline ${
                syncId && syncState !== 'error' ? 'text-[#34D399]' : 'text-[#D4D4D8]'
              }`}
            >
              {syncId ? shortSyncLabel : 'Синхр.'}
            </span>
          </button>

          {/* PWA install button (icon-only below xl:) */}
          <InstallPwaButton />
        </div>
      </div>

      {/* Seamless reading progress line locked to the bottom edge of the navbar */}
      {typeof readingProgress === 'number' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-0 left-0 h-[2px] bg-white/[0.04]"
        >
          <div
            className="h-full origin-left bg-[#FAFAFA]/85 will-change-transform"
            style={{
              transform: `scaleX(${Math.max(0, Math.min(1, readingProgress)).toFixed(4)})`,
            }}
          />
        </div>
      )}
    </header>
  );
};
