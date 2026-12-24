import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronRight, Pin, Search, X } from 'lucide-react';
import type { DisciplineMeta, DisciplineSection } from '../types/exam';
import {
  formatDisciplineStats,
  getActiveDirections,
  getDisciplineDefaultSection,
} from '../data/disciplines';
import { APP_NAME } from '../config/brand';
import { usePinnedDisciplines } from '../hooks/usePinnedDisciplines';
import { sortDisciplinesWithPins } from '../utils/pinnedDisciplines';
import { normalizeForSearch } from '../utils/search';
import { OpenBookIcon } from './AnimatedIcons';
import { Footer } from './Footer';
import type { SyncState } from '../types/exam';

interface DisciplinesViewProps {
  disciplines: DisciplineMeta[];
  syncId: string | null;
  syncState: SyncState;
  bgAnimationEnabled?: boolean;
  onGoHome: () => void;
  onOpenDiscipline: (disciplineId: string, section: DisciplineSection) => void;
  onOpenAbout: () => void;
  onOpenSync: () => void;
}

export const DisciplinesView: React.FC<DisciplinesViewProps> = ({
  disciplines,
  syncId,
  syncState,
  bgAnimationEnabled = true,
  onGoHome,
  onOpenDiscipline,
  onOpenAbout,
  onOpenSync,
}) => {
  const [query, setQuery] = useState<string>('');
  const [selectedDirection, setSelectedDirection] = useState<string>('all');
  const { pinnedIds, isPinned, togglePin } = usePinnedDisciplines();

  const activeDisciplines = useMemo(
    () => disciplines.filter((item) => item.status === 'active'),
    [disciplines],
  );

  const directions = useMemo(() => getActiveDirections(disciplines), [disciplines]);
  const showDirectionFilters = directions.length > 1;

  const filtered = useMemo(() => {
    const q = normalizeForSearch(query.trim());
    const matches = activeDisciplines.filter((item) => {
      if (selectedDirection !== 'all' && item.direction !== selectedDirection) {
        return false;
      }
      if (!q) return true;
      return (
        normalizeForSearch(item.code).includes(q) ||
        normalizeForSearch(item.title).includes(q) ||
        normalizeForSearch(item.shortTitle).includes(q) ||
        normalizeForSearch(item.description).includes(q) ||
        normalizeForSearch(item.direction).includes(q) ||
        (item.teacher ? normalizeForSearch(item.teacher).includes(q) : false)
      );
    });
    return sortDisciplinesWithPins(matches, pinnedIds);
  }, [activeDisciplines, query, selectedDirection, pinnedIds]);

  const isSingleCard = filtered.length === 1;

  return (
    <div className="flex w-full flex-1 flex-col justify-between pb-[58px] lg:pb-0">
      <div className="mx-auto w-full max-w-[1200px] flex-1 px-4 pt-6 pb-10 sm:px-6 md:pt-12 lg:pb-16">
        {/* Breadcrumbs */}
        <nav aria-label="Навигация" className="flex items-center gap-1.5 text-xs text-[#A1A1AA]">
          <button
            type="button"
            onClick={onGoHome}
            className="transition-colors hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
          >
            {APP_NAME}
          </button>
          <ChevronRight className="h-3.5 w-3.5 text-[#52525B]" aria-hidden="true" />
          <span className="text-[#FAFAFA]">Дисциплины</span>
        </nav>

        {/* Page Header */}
        <div className="mt-5 flex flex-col gap-5 border-b border-white/[0.08] pb-7 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0 max-w-2xl">
            <div className="flex items-baseline gap-2.5">
              <h1 className="font-display text-3xl font-semibold tracking-[-0.025em] text-[#FAFAFA] sm:text-4xl">
                Дисциплины
              </h1>
              {activeDisciplines.length > 2 && (
                <span className="font-mono text-xs text-[#71717A] tabular-nums">
                  {activeDisciplines.length}
                </span>
              )}
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
              Выберите дисциплину для изучения конспектов, практических и лабораторных работ, билетов и
              дополнительных вопросов.
            </p>
          </div>

          <div className="w-full md:w-[300px] shrink-0">
            <div className="flex h-10 items-center gap-2 rounded-xl border border-white/[0.11] bg-white/[0.035] px-3 backdrop-blur-md transition-colors focus-within:border-white/[0.24] focus-within:bg-white/[0.06]">
              <Search className="h-4 w-4 shrink-0 text-[#71717A]" aria-hidden="true" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Найти дисциплину..."
                aria-label="Поиск по дисциплинам"
                className="w-full min-w-0 bg-transparent text-xs text-[#FAFAFA] placeholder-[#71717A] focus:outline-none sm:text-sm"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Очистить поиск"
                  className="text-[#71717A] hover:text-[#FAFAFA]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Auto-rendered direction filter chips (only when registry has > 1 active direction) */}
        {showDirectionFilters && (
          <div
            role="group"
            aria-label="Фильтр по направлениям"
            className="no-scrollbar mt-5 flex items-center gap-2 overflow-x-auto whitespace-nowrap pb-1 sm:flex-wrap"
          >
            <button
              type="button"
              onClick={() => setSelectedDirection('all')}
              className={`inline-flex h-8 shrink-0 items-center rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                selectedDirection === 'all'
                  ? 'border-white/[0.24] bg-[#FAFAFA] text-[#09090B]'
                  : 'border-white/[0.10] bg-white/[0.03] text-[#A1A1AA] hover:border-white/[0.20] hover:text-[#FAFAFA]'
              }`}
            >
              Все
            </button>
            {directions.map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => setSelectedDirection(dir)}
                className={`inline-flex h-8 shrink-0 items-center rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedDirection === dir
                    ? 'border-white/[0.24] bg-[#FAFAFA] text-[#09090B]'
                    : 'border-white/[0.10] bg-white/[0.03] text-[#A1A1AA] hover:border-white/[0.20] hover:text-[#FAFAFA]'
                }`}
              >
                {dir}
              </button>
            ))}
          </div>
        )}

        {/* Cards grid */}
        <div className="mt-8">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B0F]/65 px-6 py-12 text-center backdrop-blur-md">
              <p className="text-sm font-medium text-[#FAFAFA]">
                По запросу «{query}» дисциплины не найдены
              </p>
              <p className="mt-1.5 text-xs text-[#A1A1AA]">
                Попробуйте изменить запрос или сбросить фильтр.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSelectedDirection('all');
                }}
                className="mt-4 inline-flex h-9 items-center justify-center rounded-lg border border-white/[0.12] bg-white/[0.05] px-4 text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.10]"
              >
                Показать все
              </button>
            </div>
          ) : (
            <div
              className={
                isSingleCard
                  ? 'max-w-[540px]'
                  : 'grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3'
              }
            >
              {filtered.map((disc) => {
                const statsLabel = formatDisciplineStats(disc.stats);
                const pinned = isPinned(disc.id);
                return (
                  <article key={disc.id} className="relative h-full">
                    <button
                      type="button"
                      onClick={() => onOpenDiscipline(disc.id, getDisciplineDefaultSection(disc))}
                      className="spotlight-card obs-surface obs-surface-interactive group flex h-full w-full flex-col rounded-2xl p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.99] sm:p-5"
                    >
                      <div className="flex items-center justify-between gap-2 pr-10">
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-white/[0.12] bg-white/[0.05] px-2.5 py-1 font-mono text-[11px] font-medium text-[#FAFAFA]">
                          <OpenBookIcon
                            className="h-3 w-3 shrink-0 text-[#A1A1AA] transition-colors duration-300 group-hover:text-[#FAFAFA]"
                            aria-hidden={true}
                          />
                          <span>{disc.code}</span>
                        </span>
                        <span className="truncate text-[11px] text-[#71717A]">{disc.direction}</span>
                      </div>

                      <h2 className="font-display mt-3.5 text-lg leading-snug font-semibold text-[#FAFAFA] sm:text-xl">
                        {disc.title}
                      </h2>

                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#A1A1AA]">
                        {disc.description}
                      </p>

                      <div className="mt-auto flex items-end justify-between gap-3 border-t border-white/[0.07] pt-4">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          {disc.teacher && (
                            <p className="truncate text-xs text-[#71717A]">
                              <span className="text-[#D4D4D8]">{disc.teacher}</span>
                            </p>
                          )}
                          {statsLabel && (
                            <p className="truncate font-mono text-[11px] text-[#A1A1AA] tabular-nums">
                              {statsLabel}
                            </p>
                          )}
                        </div>

                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#FAFAFA]">
                          <span>Открыть</span>
                          <ArrowRight
                            className="h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => togglePin(disc.id)}
                      aria-pressed={pinned}
                      aria-label={pinned ? `Открепить ${disc.shortTitle}` : `Закрепить ${disc.shortTitle}`}
                      title={pinned ? 'Открепить дисциплину' : 'Закрепить дисциплину'}
                      className={`absolute top-4 right-4 z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
                        pinned
                          ? 'border-white/[0.18] bg-white/[0.10] text-[#FAFAFA]'
                          : 'border-transparent bg-transparent text-[#52525B] hover:border-white/[0.10] hover:bg-white/[0.06] hover:text-[#D4D4D8]'
                      }`}
                    >
                      <Pin
                        className={`h-3.5 w-3.5 transition-transform duration-200 ${
                          pinned ? 'rotate-45 fill-white/25' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <Footer
        syncId={syncId}
        syncState={syncState}
        bgAnimationEnabled={bgAnimationEnabled}
        onOpenAbout={onOpenAbout}
        onOpenSync={onOpenSync}
      />
    </div>
  );
};
