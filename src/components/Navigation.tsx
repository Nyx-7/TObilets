import React from 'react';
import { FileText, Home } from 'lucide-react';
import type { ActiveTab } from '../types/exam';
import { BookshelfIcon, OpenBookIcon } from './AnimatedIcons';

interface NavigationProps {
  activeTab: ActiveTab;
  availableTabs?: { topics: boolean; questions: boolean; priority: boolean };
  onSelectTab: (tab: ActiveTab) => void;
}

const GRID_COLS_CLASS: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
};

/**
 * Unified mobile-only fixed bottom monochrome glass dock (lg:hidden).
 * Keeps the exact same tab positions on /disciplines and inside any discipline
 * so only the active color and sliding top indicator bar move between screens.
 */
export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  availableTabs = { topics: true, questions: true, priority: true },
  onSelectTab,
}) => {
  if (activeTab === 'home') {
    return null;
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

  const gridColsClass = GRID_COLS_CLASS[tabs.length] ?? 'grid-cols-4';
  const activeIndex = tabs.findIndex((tab) => tab.id === activeTab);

  return (
    <nav
      aria-label="Мобильная навигация"
      className="obs-dock-glass mobile-nav-scrim fixed right-0 bottom-0 left-0 z-40 border-t border-white/[0.10] lg:hidden"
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
