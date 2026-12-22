import React from 'react';
import { BookOpen, FileText, Search, Star } from 'lucide-react';
import type { ActiveTab } from '../types/exam';

interface NavigationProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenSearch: () => void;
}

/**
 * Mobile-only fixed bottom navigation bar (desktop tabs live inside the 56px Header).
 */
export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  onSelectTab,
  onOpenSearch,
}) => {
  const tabs: Array<{
    id: ActiveTab;
    label: string;
    icon: React.FC<{ className?: string; 'aria-hidden'?: boolean }>;
  }> = [
    { id: 'questions', label: 'Билеты', icon: FileText },
    { id: 'topics', label: 'Темы', icon: BookOpen },
    { id: 'priority', label: 'Приоритет', icon: Star },
  ];

  return (
    <nav
      aria-label="Мобильная навигация"
      className="obs-glass-strong mobile-nav-scrim fixed right-0 bottom-0 left-0 z-40 border-t border-white/[0.08] lg:hidden"
    >
      <div className="grid h-[60px] grid-cols-4">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors active:scale-[0.96] ${
                isActive
                  ? tab.id === 'priority'
                    ? 'text-amber-300'
                    : 'text-sky-300'
                  : 'text-[#94A3B8]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className={`absolute top-0 h-0.5 w-8 rounded-full ${
                    tab.id === 'priority' ? 'bg-amber-400' : 'bg-sky-400'
                  }`}
                />
              )}
              <Icon className="h-[18px] w-[18px]" aria-hidden={true} />
              <span>{tab.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Открыть поиск"
          className="flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] font-medium text-[#94A3B8] transition-colors active:scale-[0.96] active:text-sky-300"
        >
          <Search className="h-[18px] w-[18px]" aria-hidden={true} />
          <span>Поиск</span>
        </button>
      </div>
    </nav>
  );
};
