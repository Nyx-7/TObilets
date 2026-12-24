import React from 'react';
import { Cloud, FileText, Home, Search } from 'lucide-react';
import type { ActiveTab } from '../types/exam';
import { BookshelfIcon, OpenBookIcon } from './AnimatedIcons';

interface NavigationProps {
  activeTab: ActiveTab;
  availableTabs?: { topics: boolean; questions: boolean; priority: boolean };
  onSelectTab: (tab: ActiveTab) => void;
  onOpenSearch?: () => void;
  onOpenSync?: () => void;
}

const GRID_COLS_CLASS: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
};

/**
 * Mobile-only fixed bottom monochrome glass dock (adaptive per route).
 * Uses a single shared GPU sliding top indicator bar so switching tabs
 * glides smoothly while the dock stays locked during View Transitions.
 */
export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  availableTabs = { topics: true, questions: true, priority: true },
  onSelectTab,
  onOpenSearch,
  onOpenSync,
}) => {
  if (activeTab === 'home') {
    return null;
  }

  if (activeTab === 'disciplines') {
    const items = [
      { key: 'home', label: 'Главная', icon: Home, active: false, onClick: () => onSelectTab('home') },
      {
        key: 'disciplines',
        label: 'Дисциплины',
        icon: BookshelfIcon,
        active: true,
        onClick: () => onSelectTab('disciplines'),
      },
      {
        key: 'search',
        label: 'Поиск',
        icon: Search,
        active: false,
        onClick: () => onOpenSearch?.(),
      },
      {
        key: 'sync',
        label: 'Синхр.',
        icon: Cloud,
        active: false,
        onClick: () => onOpenSync?.(),
      },
    ];
    const activeIndex = Math.max(0, items.findIndex((item) => item.active));

    return (
      <nav
        aria-label="Мобильная навигация"
        className="vt-layer-dock obs-dock-glass mobile-nav-scrim fixed right-0 bottom-0 left-0 z-40 border-t border-white/[0.10] md:hidden"
      >
        <div className="relative grid h-[58px] grid-cols-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 flex justify-center transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
            style={{
              width: `${100 / items.length}%`,
              transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
            }}
          >
            <span className="h-[2px] w-8 rounded-full bg-[#FAFAFA]" />
          </div>
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                aria-current={item.active ? 'page' : undefined}
                className={`group relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors active:scale-[0.96] ${
                  item.active ? 'text-[#FAFAFA]' : 'text-[#A1A1AA]'
                }`}
              >
                <Icon
                  className="h-[18px] w-[18px] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-[1.5px] group-active:scale-90"
                  aria-hidden={true}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    );
  }

  const allTabs: Array<{
    id: ActiveTab;
    label: string;
    icon: React.FC<{ className?: string; active?: boolean; 'aria-hidden'?: boolean }>;
  }> = [
    { id: 'home', label: 'Главная', icon: Home },
    { id: 'disciplines', label: 'Дисциплины', icon: BookshelfIcon },
    { id: 'topics', label: 'Теория', icon: OpenBookIcon },
    { id: 'questions', label: 'Билеты', icon: FileText },
  ];

  const tabs = allTabs.filter((tab) => {
    if (tab.id === 'topics' || tab.id === 'questions') {
      return availableTabs[tab.id];
    }
    return true;
  });

  const gridColsClass = GRID_COLS_CLASS[tabs.length] ?? 'grid-cols-5';
  const activeIndex = tabs.findIndex((tab) => tab.id === activeTab);

  return (
    <nav
      aria-label="Мобильная навигация"
      className="vt-layer-dock obs-dock-glass mobile-nav-scrim fixed right-0 bottom-0 left-0 z-40 border-t border-white/[0.10] lg:hidden"
    >
      <div className={`relative grid h-[58px] ${gridColsClass}`}>
        {activeIndex >= 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 flex justify-center transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
            style={{
              width: `${100 / tabs.length}%`,
              transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
            }}
          >
            <span className="h-[2px] w-8 rounded-full bg-[#FAFAFA]" />
          </div>
        )}
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`group relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors active:scale-[0.96] sm:text-[11px] ${
                isActive ? 'text-[#FAFAFA]' : 'text-[#A1A1AA]'
              }`}
            >
              <Icon
                className="h-[18px] w-[18px] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-[1.5px] group-active:scale-90"
                aria-hidden={true}
              />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
