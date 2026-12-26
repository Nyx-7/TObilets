import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  FileText,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  ActiveTab,
  DisciplineMeta,
  DisciplineSection,
  SyncState,
} from '../types/exam';
import type { ThemeMode, ThemePreference } from '../hooks/useTheme';
import { APP_NAME } from '../config/brand';
import { BookshelfIcon, OpenBookIcon } from './AnimatedIcons';
import { DisciplinesMenu } from './DisciplinesMenu';
import { InstallPwaButton } from './InstallPwaButton';
import { SettingsPopover } from './SettingsPopover';

interface HeaderProps {
  activeTab: ActiveTab;
  disciplines: DisciplineMeta[];
  activeDisciplineId: string | null;
  activeDisciplineCode: string | null;
  disciplinesMenuOpen: boolean;
  onToggleDisciplinesMenu: () => void;
  onCloseDisciplinesMenu: () => void;
  onSelectDiscipline: (disciplineId: string, section: DisciplineSection) => void;
  onOpenCatalog: () => void;
  onSelectTab: (tab: ActiveTab) => void;
  totalQuestions: number;
  totalTopics: number;
  availableTabs?: { topics: boolean; questions: boolean; priority: boolean };
  syncId: string | null;
  syncState: SyncState;
  hasPendingUpdate: boolean;
  bgAnimationEnabled: boolean;
  onToggleBgAnimation: (enabled: boolean) => void;
  theme: ThemeMode;
  themePreference: ThemePreference;
  onChangeThemePreference: (next: ThemePreference) => void;
  winterAvailable: boolean;
  winterEnabled: boolean;
  onToggleWinter: (next: boolean) => void;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  onOpenAbout: () => void;
  readingProgress?: number | null;
  onOpenSearch: (triggerEl: HTMLButtonElement | null) => void;
  onOpenSync: (triggerEl: HTMLButtonElement | null) => void;
}

const DISCIPLINE_TABS: Array<{
  id: 'topics' | 'questions';
  label: string;
  icon: React.FC<{ className?: string; active?: boolean; 'aria-hidden'?: boolean }>;
}> = [
  { id: 'topics', label: 'Теория', icon: OpenBookIcon },
  { id: 'questions', label: 'Билеты', icon: FileText },
];

const FolioMark: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg
    viewBox="0 0 128 128"
    width={size}
    height={size}
    className="shrink-0 overflow-visible transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
    fill="none"
    aria-hidden="true"
  >
    {/* Back sheet fans subtly down-left on hover */}
    <g
      stroke="#09090B"
      strokeWidth="2.4"
      strokeLinejoin="round"
      strokeLinecap="square"
      className="origin-[52px_60px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-x-[5px] group-hover:translate-y-[3px] group-hover:-rotate-[6deg]"
    >
      <polygon points="28,28 74,10 74,84 28,102" fill="#A1A1AA" />
      <line x1="35" y1="25.2" x2="35" y2="99.2" />
      <line x1="67" y1="12.7" x2="67" y2="86.7" />
      <line x1="28" y1="40.5" x2="74" y2="22.5" />
      <line x1="28" y1="89.5" x2="74" y2="71.5" />
    </g>
    {/* Soft drop shadow between sheets */}
    <polygon
      points="44,44 80,30 80,98 44,112"
      fill="#050507"
      fillOpacity="0.45"
      className="transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-x-[1px] group-hover:translate-y-[2px]"
    />
    {/* Front sheet lifts and tilts subtly up-right on hover */}
    <g
      stroke="#09090B"
      strokeWidth="2.4"
      strokeLinejoin="round"
      strokeLinecap="square"
      className="origin-[72px_74px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-[5px] group-hover:-translate-y-[4px] group-hover:rotate-[5deg]"
    >
      <polygon points="46,44 80,30.7 98,40.2 98,100 46,120.4" fill="#FAFAFA" />
      <line x1="53.5" y1="41" x2="53.5" y2="117.4" />
      <line x1="90.5" y1="36.2" x2="90.5" y2="102.9" />
      <line x1="46" y1="57.6" x2="98" y2="37.2" />
      <line x1="46" y1="107.2" x2="98" y2="86.8" />
      <polygon points="80,30.7 80,47.2 98,40.2" fill="#D4D4D8" />
    </g>
  </svg>
);

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  disciplines,
  activeDisciplineId,
  activeDisciplineCode,
  disciplinesMenuOpen,
  onToggleDisciplinesMenu,
  onCloseDisciplinesMenu,
  onSelectDiscipline,
  onOpenCatalog,
  onSelectTab,
  totalQuestions,
  totalTopics,
  availableTabs = { topics: true, questions: true, priority: true },
  syncId,
  syncState,
  hasPendingUpdate,
  bgAnimationEnabled,
  onToggleBgAnimation,
  theme,
  themePreference,
  onChangeThemePreference,
  winterAvailable,
  winterEnabled,
  onToggleWinter,
  focusMode,
  onToggleFocusMode,
  onOpenAbout,
  readingProgress = null,
  onOpenSearch,
  onOpenSync,
}) => {
  const searchBtnRef = useRef<HTMLButtonElement>(null);
  const mobileSearchBtnRef = useRef<HTMLButtonElement>(null);
  const disciplinesBtnRef = useRef<HTMLButtonElement>(null);
  const settingsBtnRef = useRef<HTMLButtonElement>(null);
  const mobileSettingsBtnRef = useRef<HTMLButtonElement>(null);
  const activeSettingsAnchorRef = useRef<HTMLElement | null>(null);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  const isFloatingBar = activeTab === 'home' || activeTab === 'disciplines';
  const showFocusMode = activeTab === 'topics' || activeTab === 'questions';

  const showSyncBadge =
    syncState === 'error' ||
    hasPendingUpdate ||
    syncState === 'conflict' ||
    Boolean(syncId && syncState !== 'unconfigured');

  const syncDotClass =
    syncState === 'error'
      ? 'bg-[#F87171]'
      : hasPendingUpdate || syncState === 'conflict'
        ? 'bg-[#EAB308]'
        : 'bg-[#34D399]';

  const renderWordmark = (pill = false) => (
    <button
      type="button"
      onClick={() => {
        setSettingsOpen(false);
        onCloseDisciplinesMenu();
        onSelectTab('home');
      }}
      aria-label={`${APP_NAME} - на главную`}
      title="На главную страницу"
      className={`group inline-flex h-8 shrink-0 items-center gap-2 text-left transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98] ${
        pill ? 'rounded-full px-3' : 'rounded-lg px-2'
      }`}
    >
      <FolioMark size={18} />
      <span className="font-display text-[13px] font-semibold tracking-[0.22em] text-[#FAFAFA] uppercase">
        {APP_NAME}
      </span>
    </button>
  );

  const toggleSettingsFrom = (btnRef: React.RefObject<HTMLButtonElement | null>) => {
    activeSettingsAnchorRef.current = btnRef.current;
    onCloseDisciplinesMenu();
    setSettingsOpen((prev) => !prev);
  };

  const settingsButton = (btnRef: React.RefObject<HTMLButtonElement | null>, pill = false) => (
    <button
      ref={btnRef}
      type="button"
      onClick={() => toggleSettingsFrom(btnRef)}
      aria-expanded={settingsOpen}
      aria-haspopup="dialog"
      aria-label={syncId ? `Настройки и синхронизация (${syncId})` : 'Настройки и синхронизация'}
      title="Настройки и синхронизация"
      className={`group relative inline-flex h-8 w-8 shrink-0 items-center justify-center border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.97] ${
        pill ? 'rounded-full' : 'rounded-lg'
      } ${
        settingsOpen
          ? 'border-white/[0.22] bg-white/[0.10] text-[#FAFAFA]'
          : 'border-transparent text-[#A1A1AA] hover:border-white/[0.12] hover:bg-white/[0.06] hover:text-[#FAFAFA]'
      }`}
    >
      <SlidersHorizontal
        className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:rotate-[16deg]"
        aria-hidden="true"
      />
      {showSyncBadge && (
        <span
          className={`absolute ${pill ? 'top-1 right-1' : 'top-0.5 right-0.5'} h-1.5 w-1.5 rounded-full ring-2 ring-[#0B0B0F] ${syncDotClass}`}
          aria-hidden="true"
        />
      )}
    </button>
  );

  const closeSettings = React.useCallback(() => {
    setSettingsOpen(false);
  }, []);

  const handleOpenSyncFromSettings = React.useCallback(() => {
    onOpenSync(activeSettingsAnchorRef.current as HTMLButtonElement | null);
  }, [onOpenSync]);

  // Mounted ONCE so desktop and mobile headers never spawn duplicate portals or competing pointerdown listeners
  const settingsPopoverElement = (
    <SettingsPopover
      isOpen={settingsOpen}
      onClose={closeSettings}
      anchorRef={activeSettingsAnchorRef}
      syncId={syncId}
      syncState={syncState}
      hasPendingUpdate={hasPendingUpdate}
      onOpenSync={handleOpenSyncFromSettings}
      bgAnimationEnabled={bgAnimationEnabled}
      onToggleBgAnimation={onToggleBgAnimation}
      theme={theme}
      themePreference={themePreference}
      onChangeThemePreference={onChangeThemePreference}
      winterAvailable={winterAvailable}
      winterEnabled={winterEnabled}
      onToggleWinter={onToggleWinter}
      showFocusMode={showFocusMode}
      focusMode={focusMode}
      onToggleFocusMode={onToggleFocusMode}
      onOpenAbout={onOpenAbout}
    />
  );

  if (isFloatingBar) {
    return (
      <>
        {/* Desktop Floating Glass Capsule (md+) */}
        <header className="sticky top-3 z-40 mx-auto hidden h-11 max-w-[calc(100%-24px)] items-center gap-1 self-center rounded-full border border-white/[0.11] bg-[#09090D]/78 p-1.5 shadow-[0_8px_32px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.10)] backdrop-blur-2xl md:inline-flex">
          {/* 1) Библиотека */}
          <div className="relative flex items-center">
            <button
              ref={disciplinesBtnRef}
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                onToggleDisciplinesMenu();
              }}
              aria-expanded={disciplinesMenuOpen}
              aria-haspopup="dialog"
              aria-label="Открыть меню Библиотеки"
              className={`group inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98] ${
                disciplinesMenuOpen || activeTab === 'disciplines'
                  ? 'border-white/[0.18] bg-white/[0.09] text-[#FAFAFA]'
                  : 'border-transparent text-[#D4D4D8] hover:border-white/[0.12] hover:bg-white/[0.06] hover:text-[#FAFAFA]'
              }`}
            >
              <BookshelfIcon
                active={disciplinesMenuOpen}
                className={`h-3.5 w-3.5 shrink-0 transition-colors duration-300 ${
                  disciplinesMenuOpen || activeTab === 'disciplines'
                    ? 'text-[#FAFAFA]'
                    : 'text-[#A1A1AA] group-hover:text-[#FAFAFA]'
                }`}
                aria-hidden={true}
              />
              <span>Библиотека</span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-[#71717A] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  disciplinesMenuOpen ? 'rotate-180 text-[#FAFAFA]' : 'group-hover:translate-y-[1px]'
                }`}
                aria-hidden="true"
              />
            </button>

            <DisciplinesMenu
              isOpen={disciplinesMenuOpen}
              disciplines={disciplines}
              activeDisciplineId={null}
              onSelectDiscipline={onSelectDiscipline}
              onOpenCatalog={onOpenCatalog}
              onClose={onCloseDisciplinesMenu}
              anchorRef={disciplinesBtnRef}
            />
          </div>

          {/* 2) Left divider */}
          <span aria-hidden="true" className="mx-1.5 h-4 w-px shrink-0 bg-white/[0.10]" />

          {/* 3) Center brand */}
          {renderWordmark(true)}

          {/* 4) Right divider */}
          <span aria-hidden="true" className="mx-1.5 h-4 w-px shrink-0 bg-white/[0.10]" />

          {/* 5) Поиск (no Ctrl K badge) */}
          <button
            ref={searchBtnRef}
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              onCloseDisciplinesMenu();
              onOpenSearch(searchBtnRef.current);
            }}
            aria-label="Открыть поиск (Ctrl+K)"
            title="Поиск по материалам (Ctrl+K)"
            className="group inline-flex h-8 items-center gap-1.5 rounded-full border border-transparent px-3 text-xs font-medium whitespace-nowrap text-[#D4D4D8] transition-colors hover:border-white/[0.12] hover:bg-white/[0.06] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98]"
          >
            <Search
              className="h-3.5 w-3.5 shrink-0 text-[#A1A1AA] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:rotate-[12deg] group-hover:text-[#FAFAFA]"
              aria-hidden="true"
            />
            <span>Поиск</span>
          </button>

          {/* 6) Round Settings button (concentric with capsule edge) */}
          {settingsButton(settingsBtnRef, true)}
        </header>

        {/* Mobile compact top strip (< md) */}
        <header
          className={`sticky top-0 z-40 grid h-[52px] w-full grid-cols-[1fr_auto_1fr] items-center px-3 md:hidden ${
            activeTab === 'home'
              ? 'border-b border-transparent bg-transparent'
              : 'border-b border-white/[0.08] bg-[#07070A]/45 backdrop-blur-md'
          }`}
        >
          <div className="flex items-center justify-start">
            <button
              ref={mobileSearchBtnRef}
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                onOpenSearch(mobileSearchBtnRef.current);
              }}
              aria-label="Открыть поиск"
              className="group inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/[0.06] hover:text-[#FAFAFA] active:scale-[0.96]"
            >
              <Search
                className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:rotate-[12deg]"
                aria-hidden="true"
              />
            </button>
          </div>
          <div className="flex items-center justify-center">{renderWordmark(false)}</div>
          <div className="flex items-center justify-end">
            {settingsButton(mobileSettingsBtnRef, false)}
          </div>
        </header>

        {settingsPopoverElement}
      </>
    );
  }

  return (
    <header className="sticky top-0 z-40 h-[52px] w-full border-b border-white/[0.08] bg-[#07070A]/82 backdrop-blur-xl md:h-[56px]">
      <div className="flex h-full w-full items-center justify-between gap-2 px-3 sm:px-5 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-4 lg:px-6 xl:px-8">
        {/* Left: STUDIUM | Disciplines · Code */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
          {renderWordmark(false)}
          <span aria-hidden="true" className="hidden h-3.5 w-px bg-white/[0.14] sm:inline-block" />

          <div className="relative hidden sm:block">
            <button
              ref={disciplinesBtnRef}
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                onToggleDisciplinesMenu();
              }}
              aria-expanded={disciplinesMenuOpen}
              aria-haspopup="dialog"
              aria-label="Открыть меню Библиотеки"
              className={`group inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98] ${
                disciplinesMenuOpen
                  ? 'border-white/[0.22] bg-white/[0.09] text-[#FAFAFA]'
                  : 'border-transparent text-[#D4D4D8] hover:border-white/[0.12] hover:bg-white/[0.06] hover:text-[#FAFAFA]'
              }`}
            >
              <BookshelfIcon
                active={disciplinesMenuOpen}
                className={`h-3.5 w-3.5 shrink-0 transition-colors duration-300 ${
                  disciplinesMenuOpen
                    ? 'text-[#FAFAFA]'
                    : 'text-[#A1A1AA] group-hover:text-[#FAFAFA]'
                }`}
                aria-hidden={true}
              />
              <span className="hidden xl:inline">Библиотека</span>
              {activeDisciplineCode && (
                <>
                  <span aria-hidden="true" className="hidden text-white/20 xl:inline">
                    ·
                  </span>
                  <span className="font-mono text-[11px] text-[#FAFAFA]">
                    {activeDisciplineCode}
                  </span>
                </>
              )}
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-[#71717A] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  disciplinesMenuOpen ? 'rotate-180 text-[#FAFAFA]' : 'group-hover:translate-y-[1px]'
                }`}
                aria-hidden="true"
              />
            </button>

            <DisciplinesMenu
              isOpen={disciplinesMenuOpen}
              disciplines={disciplines}
              activeDisciplineId={activeDisciplineId}
              onSelectDiscipline={onSelectDiscipline}
              onOpenCatalog={onOpenCatalog}
              onClose={onCloseDisciplinesMenu}
              anchorRef={disciplinesBtnRef}
            />
          </div>
        </div>

        {/* Center: Glass segmented control for discipline sections (lg+) */}
        <nav aria-label="Разделы дисциплины" className="hidden items-center justify-center lg:flex">
          <div
            role="tablist"
            aria-label="Разделы дисциплины"
            className="flex items-center gap-0.5 rounded-xl border border-white/[0.09] bg-white/[0.03] p-0.5"
          >
            {DISCIPLINE_TABS.filter((tab) => availableTabs[tab.id]).map((tab) => {
              const isActive = activeTab === tab.id;
              const Icon = tab.icon;
              const count =
                tab.id === 'topics' && totalTopics > 0
                  ? totalTopics
                  : tab.id === 'questions' && totalQuestions > 0
                    ? totalQuestions
                    : null;
              const iconAnimClass =
                tab.id === 'topics'
                  ? 'group-hover:scale-105'
                  : 'group-hover:-translate-y-[1.5px] group-hover:scale-110';

              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelectTab(tab.id)}
                  className={`group inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98] ${
                    isActive
                      ? 'bg-white/[0.11] text-[#FAFAFA] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                      : 'text-[#A1A1AA] hover:bg-white/[0.04] hover:text-[#FAFAFA]'
                  }`}
                >
                  <Icon
                    className={`h-[14px] w-[14px] shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${iconAnimClass}`}
                    aria-hidden={true}
                  />
                  <span>{tab.label}</span>
                  {count !== null && (
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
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

        {/* Right: Search Ctrl K, Sync, Settings, Install */}
        <div className="flex shrink-0 items-center justify-end gap-1 sm:gap-1.5">
          <button
            ref={searchBtnRef}
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              onCloseDisciplinesMenu();
              onOpenSearch(searchBtnRef.current);
            }}
            aria-label="Открыть поиск (Ctrl+K)"
            title="Поиск по материалам (Ctrl+K или /)"
            className="group hidden h-8 items-center gap-2 rounded-lg border border-white/[0.10] bg-white/[0.035] px-2.5 text-xs text-[#A1A1AA] transition-colors hover:border-white/[0.20] hover:bg-white/[0.07] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98] md:inline-flex"
          >
            <Search
              className="h-3.5 w-3.5 shrink-0 text-[#71717A] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:rotate-[12deg] group-hover:text-[#FAFAFA]"
              aria-hidden="true"
            />
            <span className="hidden xl:inline">Поиск</span>
            <kbd className="rounded border border-white/[0.11] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] leading-none text-[#71717A]">
              Ctrl K
            </kbd>
          </button>

          <button
            ref={mobileSearchBtnRef}
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              onOpenSearch(mobileSearchBtnRef.current);
            }}
            aria-label="Открыть поиск"
            className="group inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/[0.06] hover:text-[#FAFAFA] md:hidden"
          >
            <Search
              className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:rotate-[12deg]"
              aria-hidden="true"
            />
          </button>

          {settingsButton(settingsBtnRef)}
          <div className="hidden md:block">
            <InstallPwaButton />
          </div>
        </div>
      </div>

      {settingsPopoverElement}

      {/* Seamless reading progress line locked to bottom edge of navbar */}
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
