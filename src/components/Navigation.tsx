import React from 'react';
import { Cloud, FileText, Home, Search, Star } from 'lucide-react';
import type { ActiveTab } from '../types/exam';
import { BookshelfIcon, OpenBookIcon } from './AnimatedIcons';

interface NavigationProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenSearch?: () => void;
  onOpenSync?: () => void;
}

/**
 * Mobile-only fixed bottom monochrome glass dock (adaptive per route).
 */
export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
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

    return (
      <nav
        aria-label="Мобильная навигация"
        className="obs-dock-glass mobile-nav-scrim fixed right-0 bottom-0 left-0 z-40 border-t border-white/[0.10] md:hidden"
      >
        <div className="grid h-[58px] grid-cols-4">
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
                {item.active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 h-[2px] w-8 rounded-full bg-[#FAFAFA]"
                  />
                )}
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

  const tabs: Array<{
    id: ActiveTab;
    label: string;
    icon: React.FC<{ className?: string; active?: boolean; 'aria-hidden'?: boolean }>;
  }> = [
    { id: 'home', label: 'Главная', icon: Home },
    { id: 'disciplines', label: 'Предметы', icon: BookshelfIcon },
    { id: 'topics', label: 'Теория', icon: OpenBookIcon },
    { id: 'questions', label: 'Билеты', icon: FileText },
    { id: 'priority', label: 'Доп.', icon: Star },
  ];

  return (
    <nav
      aria-label="Мобильная навигация"
      className="obs-dock-glass mobile-nav-scrim fixed right-0 bottom-0 left-0 z-40 border-t border-white/[0.10] lg:hidden"
    >
      <div className="grid h-[58px] grid-cols-5">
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
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[2px] w-8 rounded-full bg-[#FAFAFA]"
                />
              )}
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
