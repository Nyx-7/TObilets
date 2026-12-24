import React from 'react';
import { FileText, Home } from 'lucide-react';
import type { ActiveTab } from '../types/exam';
import { BookshelfIcon, OpenBookIcon } from './AnimatedIcons';

interface NavigationProps {
  activeTab: ActiveTab;
  isInDiscipline?: boolean;
  availableTabs?: { topics: boolean; questions: boolean; priority: boolean };
  onSelectTab: (tab: ActiveTab) => void;
}

/**
 * Persistent mobile-only fixed bottom monochrome glass dock (lg:hidden).
 * Uses 4 permanent flex slots that smoothly morph between:
 * - /disciplines: Главная | Дисциплины (2)
 * - discipline without theory (e.g. ОП.9): Главная | Дисциплины | Билеты (3)
 * - discipline with theory (e.g. МДК 01.01): Главная | Дисциплины | Теория | Билеты (4)
 */
export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  isInDiscipline = false,
  availableTabs = { topics: true, questions: true, priority: true },
  onSelectTab,
}) => {
  if (activeTab === 'home') {
    return null;
  }

  const slots: Array<{
    id: ActiveTab;
    label: string;
    icon: React.FC<{ className?: string; active?: boolean; 'aria-hidden'?: boolean }>;
    visible: boolean;
  }> = [
    { id: 'home', label: 'Главная', icon: Home, visible: true },
    { id: 'disciplines', label: 'Дисциплины', icon: BookshelfIcon, visible: true },
    {
      id: 'topics',
      label: 'Теория',
      icon: OpenBookIcon,
      visible: isInDiscipline && availableTabs.topics,
    },
    {
      id: 'questions',
      label: 'Билеты',
      icon: FileText,
      visible: isInDiscipline && availableTabs.questions,
    },
  ];

  const visibleSlots = slots.filter((slot) => slot.visible);
  const visibleCount = Math.max(1, visibleSlots.length);
  const activeVisibleIndex = visibleSlots.findIndex((slot) => slot.id === activeTab);

  return (
    <nav
      aria-label="Мобильная навигация"
      className="obs-dock-glass mobile-nav-scrim fixed right-0 bottom-0 left-0 z-40 border-t border-white/[0.10] lg:hidden"
    >
      <div className="relative flex h-[58px] items-stretch">
        {activeVisibleIndex >= 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 flex justify-center transition-[transform,width] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
            style={{
              width: `${100 / visibleCount}%`,
              transform: `translate3d(${activeVisibleIndex * 100}%, 0, 0)`,
            }}
          >
            <span className="h-[2px] w-8 rounded-full bg-[#FAFAFA]" />
          </div>
        )}

        {slots.map((slot) => {
          const Icon = slot.icon;
          const isActive = slot.visible && activeTab === slot.id;
          return (
            <div
              key={slot.id}
              data-visible={slot.visible ? 'true' : 'false'}
              aria-hidden={!slot.visible}
              className="dock-slot"
            >
              <button
                type="button"
                onClick={() => onSelectTab(slot.id)}
                tabIndex={slot.visible ? 0 : -1}
                aria-hidden={!slot.visible || undefined}
                aria-current={isActive ? 'page' : undefined}
                className={`group relative flex min-h-[44px] w-full flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium whitespace-nowrap transition-colors active:scale-[0.96] sm:text-[11px] ${
                  isActive ? 'text-[#FAFAFA]' : 'text-[#A1A1AA]'
                }`}
              >
                <Icon
                  className="h-[18px] w-[18px] shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-[1.5px] group-active:scale-90"
                  aria-hidden={true}
                />
                <span>{slot.label}</span>
              </button>
            </div>
          );
        })}
      </div>
    </nav>
  );
};
