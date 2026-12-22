import React from 'react';
import { BookOpen, FileText, Star } from 'lucide-react';
import type { ActiveTab } from '../types/exam';

interface NavigationProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  questionsCount: number;
  topicsCount: number;
  priorityCount: number;
}

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  onSelectTab,
  questionsCount,
  topicsCount,
  priorityCount,
}) => {
  const items: Array<{
    id: ActiveTab;
    label: string;
    shortLabel: string;
    count: number;
    icon: React.FC<{ className?: string; 'aria-hidden'?: boolean }>;
    isPriority?: boolean;
  }> = [
    {
      id: 'questions',
      label: 'Билеты',
      shortLabel: 'Билеты',
      count: questionsCount,
      icon: FileText,
    },
    {
      id: 'topics',
      label: 'Темы и практики',
      shortLabel: 'Темы',
      count: topicsCount,
      icon: BookOpen,
    },
    {
      id: 'priority',
      label: 'Доп. вопросы',
      shortLabel: 'Доп. вопросы',
      count: priorityCount,
      icon: Star,
      isPriority: true,
    },
  ];

  return (
    <>
      {/* Desktop navigation bar (Aave Tab Scale tactile glass pills) */}
      <nav
        aria-label="Основные разделы"
        className="hidden border-b border-white/[0.06] bg-[#070B14]/70 md:block"
      >
        <div className="mx-auto flex max-w-[1440px] items-center gap-2 px-5 py-2.5 lg:px-6">
          <div role="tablist" aria-label="Вкладки подготовки" className="flex items-center gap-1.5">
            {items.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97] ${
                    isActive
                      ? item.isPriority
                        ? 'border-amber-400/35 bg-amber-400/12 text-amber-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                        : 'border-sky-400/35 bg-sky-400/12 text-[#F1F5F9] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                      : 'border-transparent text-[#7C8BA1] hover:bg-white/[0.04] hover:text-[#CBD5E1]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      item.isPriority
                        ? isActive
                          ? 'text-amber-300'
                          : 'text-amber-400/70'
                        : isActive
                          ? 'text-sky-300'
                          : 'text-[#7C8BA1]'
                    }`}
                    aria-hidden={true}
                  />
                  <span>{item.label}</span>
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      isActive
                        ? item.isPriority
                          ? 'text-amber-300/90'
                          : 'text-sky-300/90'
                        : 'text-[#7C8BA1]/80'
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Mobile fixed bottom glass navigation (<= 60px + safe-area) */}
      <nav
        aria-label="Мобильная навигация"
        className="space-glass mobile-nav-scrim fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.09] md:hidden"
      >
        <div role="tablist" aria-label="Разделы" className="grid h-[60px] grid-cols-3 items-stretch px-1">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectTab(item.id)}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400/60 active:scale-[0.97] ${
                  isActive
                    ? item.isPriority
                      ? 'text-amber-300'
                      : 'text-sky-300'
                    : 'text-[#7C8BA1]'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className={`absolute top-1 h-0.5 w-8 rounded-full ${
                      item.isPriority ? 'bg-amber-400' : 'bg-sky-400'
                    }`}
                  />
                )}
                <Icon className="h-[19px] w-[19px]" aria-hidden={true} />
                <span className="text-[11px] font-medium whitespace-nowrap">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
