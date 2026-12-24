import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ClipboardCheck,
  Clock,
  FileText,
  FlaskConical,
  HelpCircle,
  History,
  Search,
  Star,
  X,
} from 'lucide-react';
import type { DisciplineMeta, DisciplineSection } from '../types/exam';
import type { RecentStudyItem } from '../utils/recentHistory';
import {
  getAvailableMaterialTypes,
  searchMultiDisciplines,
  type SearchableDisciplineEntry,
  type SearchMaterialType,
  type SearchTypeFilter,
} from '../utils/search';
import { getDisciplineDefaultSection } from '../data/disciplines';
import { BookshelfIcon, OpenBookIcon } from './AnimatedIcons';
import { HighlightedText } from './ContentRenderer';
import { useModalHistoryBack } from '../hooks/useModalHistoryBack';
import { useSwipeSheet } from '../hooks/useSwipeSheet';

interface SearchOverlayProps {
  isOpen: boolean;
  entries: SearchableDisciplineEntry[];
  disciplines: DisciplineMeta[];
  loadingEntries: boolean;
  defaultDisciplineScope: string | null;
  recentSearches: string[];
  recentItems: RecentStudyItem[];
  onRecordSearch: (query: string) => void;
  onClose: () => void;
  onSelectResult: (
    disciplineId: string,
    kind: 'topic' | 'question',
    itemId: string,
    highlightQuery: string,
  ) => void;
  onOpenDiscipline: (disciplineId: string, section: DisciplineSection) => void;
  onNavigatePath: (path: string) => void;
  triggerRef: React.RefObject<HTMLElement | null>;
}

const TYPE_FILTERS: Array<{ id: SearchTypeFilter; label: string }> = [
  { id: 'all', label: 'Всё' },
  { id: 'theme', label: 'Темы' },
  { id: 'lecture', label: 'Лекции' },
  { id: 'practice', label: 'ПР' },
  { id: 'lab', label: 'ЛР' },
  { id: 'independent', label: 'СР' },
  { id: 'cheatsheet', label: 'Шпаргалки' },
  { id: 'ticket', label: 'Билеты' },
];

const MaterialIcon: React.FC<{
  type: SearchMaterialType;
  className?: string;
  active?: boolean;
}> = ({
  type,
  className = 'h-4 w-4 shrink-0 text-[#A1A1AA]',
  active = false,
}) => {
  switch (type) {
    case 'practice':
      return <ClipboardCheck className={className} aria-hidden="true" />;
    case 'lab':
      return <FlaskConical className={className} aria-hidden="true" />;
    case 'independent':
      return <HelpCircle className={className} aria-hidden="true" />;
    case 'cheatsheet':
      return <Star className={className} aria-hidden="true" />;
    case 'ticket':
      return <FileText className={className} aria-hidden="true" />;
    case 'theme':
    case 'lecture':
    default:
      return <OpenBookIcon active={active} className={className} aria-hidden={true} />;
  }
};

export const SearchOverlay: React.FC<SearchOverlayProps> = ({
  isOpen,
  entries,
  disciplines,
  loadingEntries,
  defaultDisciplineScope,
  recentSearches,
  recentItems,
  onRecordSearch,
  onClose,
  onSelectResult,
  onOpenDiscipline,
  onNavigatePath,
  triggerRef,
}) => {
  const [query, setQuery] = useState<string>('');
  const [disciplineScope, setDisciplineScope] = useState<string | null>(defaultDisciplineScope);
  const [typeFilter, setTypeFilter] = useState<SearchTypeFilter>('all');
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [scopeMenuOpen, setScopeMenuOpen] = useState<boolean>(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const scopeWrapRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef<boolean>(false);
  const onCloseRef = useRef(onClose);
  const onRecordSearchRef = useRef(onRecordSearch);
  const onSelectResultRef = useRef(onSelectResult);
  onCloseRef.current = onClose;
  onRecordSearchRef.current = onRecordSearch;
  onSelectResultRef.current = onSelectResult;

  useModalHistoryBack(isOpen, onClose, 'search');

  const isMobileViewport =
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : false;
  const sheet = useSwipeSheet({
    isOpen,
    onClose,
    enabled: isOpen && isMobileViewport,
  });

  const activeDisciplines = useMemo(
    () => disciplines.filter((d) => d.status === 'active'),
    [disciplines],
  );

  // Reset scope on open
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setDisciplineScope(defaultDisciplineScope);
      setTypeFilter('all');
      setActiveIndex(0);
      setScopeMenuOpen(false);
    }
  }, [isOpen, defaultDisciplineScope]);

  // Body scroll lock & focus restoration
  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      const frame = requestAnimationFrame(() => inputRef.current?.focus());
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      return () => {
        cancelAnimationFrame(frame);
        document.body.style.overflow = prevOverflow;
      };
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [isOpen, triggerRef]);

  useEffect(() => {
    if (!scopeMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (scopeWrapRef.current && !scopeWrapRef.current.contains(e.target as Node)) {
        setScopeMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [scopeMenuOpen]);

  const availableCounts = useMemo(
    () => getAvailableMaterialTypes(entries, disciplineScope),
    [entries, disciplineScope],
  );

  const visibleTypeFilters = useMemo(
    () =>
      TYPE_FILTERS.filter(
        (f) => f.id === 'all' || availableCounts[f.id] > 0 || f.id === typeFilter,
      ),
    [availableCounts, typeFilter],
  );

  const searchResponse = useMemo(
    () =>
      searchMultiDisciplines(entries, query, {
        disciplineId: disciplineScope,
        type: typeFilter,
      }),
    [entries, query, disciplineScope, typeFilter],
  );

  const results = searchResponse.items;
  const trimmedQuery = query.trim();

  // Keep activeIndex in bounds
  useEffect(() => {
    setActiveIndex(0);
  }, [trimmedQuery, disciplineScope, typeFilter]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (scopeMenuOpen) {
          setScopeMenuOpen(false);
        } else {
          onCloseRef.current();
        }
        return;
      }

      if (!trimmedQuery || results.length === 0) return;

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1) % results.length);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
      } else if (event.key === 'Enter') {
        const picked = results[activeIndex];
        if (picked) {
          event.preventDefault();
          onRecordSearchRef.current(trimmedQuery);
          onSelectResultRef.current(picked.disciplineId, picked.kind, picked.id, trimmedQuery);
          onCloseRef.current();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, scopeMenuOpen, trimmedQuery, results, activeIndex]);

  // Scroll highlighted item into view
  useEffect(() => {
    if (!listRef.current || results.length === 0) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-result-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, results.length]);

  if (!isOpen) {
    return null;
  }

  const selectedScopeLabel = disciplineScope
    ? activeDisciplines.find((d) => d.id === disciplineScope)?.code ?? 'Дисциплина'
    : 'Все дисциплины';

  const handleClear = () => {
    setQuery('');
    inputRef.current?.focus();
  };

  const quickRecentItems = recentItems.slice(0, 3);

  return (
    <div
      ref={sheet.backdropRef}
      className="animate-backdrop-in fixed inset-0 z-50 flex items-start justify-center bg-black/42 px-3 pt-[10vh] pb-6 backdrop-blur-[10px] sm:px-6 sm:pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Поиск по дисциплинам, лекциям, практикам и билетам"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          sheet.handleAnimatedClose();
        }
      }}
    >
      <div
        ref={sheet.sheetRef}
        className="animate-palette-in flex max-h-[76vh] w-[min(680px,calc(100vw-24px))] flex-col rounded-2xl border border-white/[0.16] bg-[#0B0B10]/68 shadow-[0_24px_80px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-2xl backdrop-saturate-150"
      >
        {/* Mobile grab handle + input row (swipe down here to dismiss) */}
        <div {...sheet.dragHandleProps} className="group/handle shrink-0">
          <div className="flex justify-center pt-2 pb-0.5 sm:hidden" aria-hidden="true">
            <span className="h-1 w-9 rounded-full bg-white/20 transition-colors group-active/handle:bg-white/40" />
          </div>
          <div className="group/input flex h-12 items-center gap-3 rounded-t-2xl border-b border-white/[0.08] px-4 sm:h-14">
            <Search
              className="h-[18px] w-[18px] shrink-0 text-[#A1A1AA] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-focus-within/input:scale-110 group-focus-within/input:rotate-[12deg] group-focus-within/input:text-[#FAFAFA]"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Поиск по дисциплинам, лекциям, практикам и билетам..."
              aria-label="Поисковый запрос"
              className="min-w-0 flex-1 bg-transparent text-sm text-[#FAFAFA] placeholder-[#71717A] focus:outline-none sm:text-base"
            />
            {loadingEntries && (
              <span
                aria-label="Загрузка базы"
                className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-white/15 border-t-[#FAFAFA]"
              />
            )}
            {query && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Очистить поиск"
                className="group inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA]"
              >
                <X
                  className="h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90"
                  aria-hidden="true"
                />
              </button>
            )}
            <button
              type="button"
              onClick={sheet.handleAnimatedClose}
              aria-label="Закрыть поиск"
              title="Закрыть (Esc)"
              className="group inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-[#A1A1AA] transition-all duration-200 hover:scale-105 hover:border-white/[0.22] hover:bg-white/[0.10] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-95"
            >
              <X
                className="h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {/* Single-row filter bar: discipline scope + material type chips */}
        <div className="flex items-center gap-2 border-b border-white/[0.08] bg-white/[0.025] px-3 py-2 sm:px-4">
          {/* Discipline scope dropdown chip */}
          <div ref={scopeWrapRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setScopeMenuOpen((prev) => !prev)}
              aria-expanded={scopeMenuOpen}
              aria-haspopup="listbox"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.12] bg-white/[0.05] px-2.5 text-[11px] font-medium whitespace-nowrap text-[#E4E4E7] transition-colors hover:border-white/[0.22] hover:text-[#FAFAFA]"
            >
              <span>{selectedScopeLabel}</span>
              <ChevronDown
                className={`h-3 w-3 text-[#71717A] transition-transform ${
                  scopeMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {scopeMenuOpen && (
              <div
                role="listbox"
                aria-label="Область поиска по дисциплине"
                className="animate-surface-in space-scroll absolute top-[calc(100%+6px)] left-0 z-30 max-h-[50vh] min-w-[210px] overflow-y-auto rounded-xl border border-white/[0.15] bg-[#0B0B10]/94 p-1 shadow-2xl backdrop-blur-2xl backdrop-saturate-150"
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={disciplineScope === null}
                  onClick={() => {
                    setDisciplineScope(null);
                    setScopeMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                    disciplineScope === null
                      ? 'bg-white/[0.10] text-[#FAFAFA]'
                      : 'text-[#D4D4D8] hover:bg-white/[0.05]'
                  }`}
                >
                  <span>Все дисциплины</span>
                </button>
                {activeDisciplines.map((disc) => {
                  const selected = disciplineScope === disc.id;
                  return (
                    <button
                      key={disc.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        setDisciplineScope(disc.id);
                        setScopeMenuOpen(false);
                      }}
                      className={`flex w-full flex-col rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                        selected
                          ? 'bg-white/[0.10] text-[#FAFAFA]'
                          : 'text-[#D4D4D8] hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="font-mono text-[11px] font-medium">{disc.code}</span>
                      <span className="truncate text-[11px] text-[#A1A1AA]">{disc.shortTitle}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <span aria-hidden="true" className="h-3.5 w-px shrink-0 bg-white/[0.12]" />

          {/* Material type chips (horizontal scroll without scrollbar on narrow screens) */}
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
            {visibleTypeFilters.map((item) => {
              const active = typeFilter === item.id;
              const matchCount = trimmedQuery ? searchResponse.typeCounts[item.id] : null;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTypeFilter(item.id);
                    inputRef.current?.focus();
                  }}
                  className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'border-white/[0.24] bg-[#FAFAFA] text-[#09090B]'
                      : 'border-transparent text-[#A1A1AA] hover:bg-white/[0.06] hover:text-[#FAFAFA]'
                  }`}
                >
                  <span>{item.label}</span>
                  {matchCount !== null && matchCount > 0 && (
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        active ? 'text-[#09090B]/70' : 'text-[#71717A]'
                      }`}
                    >
                      {matchCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Results / Smart empty state */}
        <div ref={listRef} className="space-scroll flex-1 overflow-y-auto p-2 sm:p-3">
          {!trimmedQuery ? (
            <div className="space-y-5 px-1 py-2">
              {recentSearches.length > 0 && (
                <section>
                  <div className="mb-2 flex items-center gap-1.5 px-2 font-mono text-[10px] font-medium tracking-wider text-[#71717A] uppercase">
                    <History className="h-3 w-3" aria-hidden="true" />
                    <span>Недавний поиск</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 px-2">
                    {recentSearches.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          setQuery(item);
                          inputRef.current?.focus();
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 text-xs text-[#D4D4D8] transition-colors hover:border-white/[0.20] hover:bg-white/[0.07] hover:text-[#FAFAFA]"
                      >
                        <span>{item}</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {quickRecentItems.length > 0 && (
                <section>
                  <div className="mb-1.5 flex items-center gap-1.5 px-2 font-mono text-[10px] font-medium tracking-wider text-[#71717A] uppercase">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    <span>Недавние материалы</span>
                  </div>
                  <ul className="space-y-0.5">
                    {quickRecentItems.map((item) => (
                      <li key={item.path}>
                        <button
                          type="button"
                          onClick={() => {
                            onNavigatePath(item.path);
                            onClose();
                          }}
                          className="group flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/[0.055]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            {item.section === 'tickets' ? (
                              <FileText className="h-4 w-4 shrink-0 text-[#71717A]" aria-hidden="true" />
                            ) : (
                              <OpenBookIcon
                                className="h-4 w-4 shrink-0 text-[#71717A] transition-colors group-hover:text-[#FAFAFA]"
                                aria-hidden={true}
                              />
                            )}
                            <span className="truncate text-sm text-[#E4E4E7] group-hover:text-[#FAFAFA]">
                              {item.title}
                            </span>
                          </div>
                          <span className="shrink-0 rounded-md bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] text-[#A1A1AA]">
                            {item.disciplineCode} · {item.section === 'tickets' ? 'Билет' : 'Теория'}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section>
                <div className="mb-1.5 flex items-center gap-1.5 px-2 font-mono text-[10px] font-medium tracking-wider text-[#71717A] uppercase">
                  <BookshelfIcon className="h-3 w-3 shrink-0" aria-hidden={true} />
                  <span>Быстрый переход</span>
                </div>
                <ul className="space-y-0.5">
                  {activeDisciplines.map((disc) => (
                    <li key={disc.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenDiscipline(disc.id, getDisciplineDefaultSection(disc));
                          onClose();
                        }}
                        className="group flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/[0.055]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-medium text-[#FAFAFA]">
                              {disc.code}
                            </span>
                            <span className="truncate text-sm text-[#D4D4D8] group-hover:text-[#FAFAFA]">
                              {disc.title}
                            </span>
                          </div>
                        </div>
                        <ArrowRight
                          className="h-3.5 w-3.5 shrink-0 text-[#71717A] transition-transform group-hover:translate-x-0.5 group-hover:text-[#FAFAFA]"
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          ) : loadingEntries && entries.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-12 text-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/15 border-t-[#FAFAFA]" />
              <p className="text-xs text-[#A1A1AA]">Загрузка индекса дисциплин...</p>
            </div>
          ) : results.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-[#FAFAFA]">
                Ничего не найдено по запросу «{trimmedQuery}»
              </p>
              <p className="mt-1 text-xs text-[#A1A1AA]">
                Попробуйте изменить фильтр, сократить слово или ввести номер билета.
              </p>
            </div>
          ) : (
            <ul className="space-y-0.5" role="listbox" aria-label="Результаты поиска">
              {results.map((item, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <li key={item.key}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-result-index={idx}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        onRecordSearch(trimmedQuery);
                        onSelectResult(item.disciplineId, item.kind, item.id, trimmedQuery);
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                        isSelected
                          ? 'bg-white/[0.09] text-[#FAFAFA]'
                          : 'text-[#E4E4E7] hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <MaterialIcon
                          type={item.materialType}
                          active={isSelected}
                          className={`mt-0.5 h-4 w-4 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            isSelected
                              ? item.materialType === 'lecture'
                                ? 'scale-105 text-[#FAFAFA]'
                                : 'scale-110 -rotate-[6deg] text-[#FAFAFA]'
                              : 'text-[#71717A]'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-[#FAFAFA]">
                            <HighlightedText text={item.title} query={trimmedQuery} />
                          </p>
                          <p className="mt-0.5 truncate text-xs text-[#A1A1AA]">
                            <HighlightedText text={item.snippet} query={trimmedQuery} />
                          </p>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] whitespace-nowrap ${
                          isSelected
                            ? 'bg-white/[0.12] text-[#FAFAFA]'
                            : 'bg-white/[0.045] text-[#A1A1AA]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Palette footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 rounded-b-2xl border-t border-white/[0.08] bg-white/[0.02] px-4 py-2 text-[11px] text-[#71717A]">
          <span className="truncate font-mono text-[10px]">
            ↑↓ Выбор · Enter Открыть · Esc Закрыть
          </span>
          {trimmedQuery && (
            <span className="shrink-0 font-mono text-[10px] text-[#A1A1AA] tabular-nums">
              {results.length}{' '}
              {results.length === 1 ? 'результат' : results.length < 5 && results.length > 0 ? 'результата' : 'результатов'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
