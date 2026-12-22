import React from 'react';
import { BookOpen, FileText, Home, Star } from 'lucide-react';
import type { ActiveTab } from '../types/exam';

interface NavigationProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
}

/**
 * Mobile-only fixed bottom monochrome glass dock (4 clear destinations).
 */
export const Navigation: React.FC<NavigationProps> = ({ activeTab, onSelectTab }) => {
  if (activeTab === 'home') {
    return null;
  }

  const tabs: Array<{
    id: ActiveTab;
    label: string;
    icon: React.FC<{ className?: string; 'aria-hidden'?: boolean }>;
  }> = [
    { id: 'home', label: 'Главная', icon: Home },
    { id: 'topics', label: 'Теория', icon: BookOpen },
    { id: 'questions', label: 'Билеты', icon: FileText },
    { id: 'priority', label: 'Доп.', icon: Star },
  ];

  return (
    <nav
      aria-label="Мобильная навигация"
      className="obs-dock-glass mobile-nav-scrim fixed right-0 bottom-0 left-0 z-40 border-t border-white/[0.10] lg:hidden"
    >
      <div className="grid h-[58px] grid-cols-4">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors active:scale-[0.96] ${
                isActive ? 'text-[#FAFAFA]' : 'text-[#A1A1AA]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[2px] w-8 rounded-full bg-[#FAFAFA]"
                />
              )}
              <Icon className="h-[18px] w-[18px]" aria-hidden={true} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
