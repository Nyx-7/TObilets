import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  List,
  Search,
  Star,
  X,
} from 'lucide-react';
import type { ExamData, FontSizeOption, TopicTypeFilter } from '../types/exam';
import {
  buildTopicToQuestionsMap,
  classifyTopicTag,
  extractTopicToc,
  filterTopics,
  formatQuestionNumber,
  getTagBadgeClass,
  groupTopicsByCategory,
} from '../utils/examHelpers';
import { ContentRenderer, HighlightedText } from './ContentRenderer';

interface TopicsViewProps {
  data: ExamData;
  disciplineCode: string;
  selectedTopicId: string | null;
  onGoHome: () => void;
  onSelectTopic: (topicId: string | null) => void;
  onOpenQuestion: (questionId: string, highlightQuery?: string) => void;
  fontSize: FontSizeOption;
  onDecreaseFont: () => void;
  onIncreaseFont: () => void;
  highlightQuery?: string;
  onClearHighlight: () => void;
}

const TYPE_FILTERS: Array<{ id: TopicTypeFilter; label: string }> = [
  { id: 'all', label: 'Все' },
  { id: 'lecture', label: 'Лекции' },
  { id: 'practice', label: 'ПР' },
  { id: 'lab', label: 'ЛР' },
  { id: 'priority', label: 'Приоритет' },
  { id: 'notes', label: 'Шпаргалки' },
];

function handleSpotlightMove(event: React.MouseEvent<HTMLElement>): void {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--mouse-x', `${event.clientX - rect.left}px`);
  event.currentTarget.style.setProperty('--mouse-y', `${event.clientY - rect.top}px`);
}

export const TopicsView: React.FC<TopicsViewProps> = ({
  data,
  disciplineCode,
  selectedTopicId,
  onGoHome,
  onSelectTopic,
  onOpenQuestion,
  fontSize,
  onDecreaseFont,
  onIncreaseFont,
  highlightQuery,
  onClearHighlight,
}) => {
  const [category, setCategory] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<TopicTypeFilter>('all');
  const [localQuery, setLocalQuery] = useState<string>('');
  const [mobileTocOpen, setMobileTocOpen] = useState<boolean>(false);
  const [readProgress, setReadProgress] = useState<number>(0);
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});

  const backlinksMap = useMemo(
    () => buildTopicToQuestionsMap(data.questions),
    [data.questions],
  );

  const filteredTopics = useMemo(() => {
    const base = filterTopics(data.topics, { category, typeFilter });
    const q = localQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.subtitle.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q)),
    );
  }, [data.topics, category, typeFilter, localQuery]);

  const groupedTopics = useMemo(
    () => groupTopicsByCategory(filteredTopics, data.categories),
    [filteredTopics, data.categories],
  );

  const allGroupedTopics = useMemo(
    () => groupTopicsByCategory(data.topics, data.categories),
    [data.topics, data.categories],
  );

  const activeTopic = useMemo(
    () => (selectedTopicId ? data.topics.find((t) => t.id === selectedTopicId) ?? null : null),
    [data.topics, selectedTopicId],
  );

  const tocItems = useMemo(
    () => (activeTopic ? extractTopicToc(activeTopic.blocks, `topic-${activeTopic.id}`) : []),
    [activeTopic],
  );

  useEffect(() => {
    if (!activeTopic) {
      setReadProgress(0);
      return;
    }
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setReadProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [activeTopic]);

  const scrollToHeading = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setMobileTocOpen(false);
    }
  };

  const toggleCategoryCollapse = (cat: string) => {
    setCollapsedCats((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  // Knowledge Base reading workspace (3 columns on 2K >= 1800px)
  if (activeTopic) {
    const backlinks = backlinksMap.get(activeTopic.id) ?? [];

    return (
      <section
        aria-label={`Тема: ${activeTopic.title}`}
        className="animate-page-in mx-auto flex w-full max-w-[2000px] flex-1 flex-col lg:flex-row"
      >
        {/* Reading progress hairline below header */}
        <div
          aria-hidden="true"
          className="fixed top-[52px] right-0 left-0 z-30 h-[2px] bg-white/[0.04] lg:top-14"
        >
          <div
            className="h-full bg-[#FAFAFA] transition-[width] duration-100"
            style={{ width: `${(readProgress * 100).toFixed(1)}%` }}
          />
        </div>

        {/* Left collapsible category tree (2K >= 1800px) */}
        <aside
          aria-label="Навигация по темам"
          className="space-scroll hidden w-[320px] shrink-0 overflow-y-auto border-r border-white/[0.08] bg-[#0C0C0F]/55 px-3 py-5 backdrop-blur-md min-[1800px]:sticky min-[1800px]:top-14 min-[1800px]:block min-[1800px]:h-[calc(100vh-56px)]"
        >
          <button
            type="button"
            onClick={() => {
              onSelectTopic(null);
              if (highlightQuery) onClearHighlight();
            }}
            className="mb-4 inline-flex min-h-[34px] w-full items-center gap-1.5 rounded-md border border-white/[0.11] bg-white/[0.03] px-3 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-white/[0.20] hover:bg-white/[0.06] hover:text-[#FAFAFA]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Все темы ({data.topics.length})</span>
          </button>

          <div className="space-y-3">
            {allGroupedTopics.map((group) => {
              const isCollapsed = Boolean(collapsedCats[group.category]);
              return (
                <div key={group.category}>
                  <button
                    type="button"
                    onClick={() => toggleCategoryCollapse(group.category)}
                    className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[11px] font-medium text-[#A1A1AA] transition-colors hover:bg-white/[0.04] hover:text-[#FAFAFA]"
                  >
                    <span className="truncate">{group.category}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-[#71717A]">
                      <span>{group.topics.length}</span>
                      {isCollapsed ? (
                        <ChevronRight className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3 w-3" aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <ul className="mt-1 space-y-0.5 pl-1">
                      {group.topics.map((topic) => {
                        const isActive = topic.id === activeTopic.id;
                        return (
                          <li key={topic.id}>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectTopic(topic.id);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className={`relative flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-xs leading-snug transition-colors ${
                                isActive
                                  ? 'bg-white/[0.08] font-medium text-[#FAFAFA]'
                                  : 'text-[#A1A1AA] hover:bg-white/[0.04] hover:text-[#FAFAFA]'
                              }`}
                            >
                              {isActive && (
                                <span
                                  aria-hidden="true"
                                  className="absolute top-1 bottom-1 left-0 w-[2px] rounded-full bg-[#FAFAFA]"
                                />
                              )}
                              <span className="mt-[1px] shrink-0 font-mono text-[10px] text-[#71717A] tabular-nums">
                                {String(topic.order).padStart(2, '0')}
                              </span>
                              <span className="line-clamp-2">{topic.title}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* Center document reader */}
        <article className="min-w-0 flex-1 px-4 pt-5 pb-28 sm:px-7 lg:px-10 lg:pt-7 lg:pb-16">
          <div className="mx-auto max-w-4xl">
            {/* Breadcrumbs + Back */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#A1A1AA]">
                <button
                  type="button"
                  onClick={() => {
                    onSelectTopic(null);
                    if (highlightQuery) onClearHighlight();
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-white/[0.11] bg-white/[0.04] px-3 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-white/[0.20] hover:bg-white/[0.08] hover:text-[#FAFAFA] min-[1800px]:hidden"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Все темы</span>
                </button>
                <span className="hidden items-center gap-1.5 sm:inline-flex">
                  <button type="button" onClick={onGoHome} className="hover:text-[#FAFAFA]">
                    Главная
                  </button>
                  <span className="text-white/20">/</span>
                  <span>{disciplineCode}</span>
                  <span className="text-white/20">/</span>
                  <span className="font-mono text-[#FAFAFA]">
                    Тема {String(activeTopic.order).padStart(2, '0')}
                  </span>
                </span>
              </div>

              <div className="flex items-center gap-1 sm:hidden">
                <button
                  type="button"
                  onClick={onDecreaseFont}
                  disabled={fontSize === 'sm'}
                  aria-label="Уменьшить шрифт"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/[0.11] text-xs text-[#D4D4D8] disabled:opacity-35"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={onIncreaseFont}
                  disabled={fontSize === 'lg'}
                  aria-label="Увеличить шрифт"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/[0.11] text-xs font-semibold text-[#D4D4D8] disabled:opacity-35"
                >
                  A+
                </button>
              </div>
            </div>

            {highlightQuery && (
              <div className="mb-4 flex items-center justify-between gap-2 rounded-md border border-white/[0.14] bg-white/[0.05] px-3.5 py-2 text-xs text-[#D4D4D8]">
                <span className="truncate">
                  Поиск: <strong className="font-semibold text-[#FAFAFA]">«{highlightQuery}»</strong>
                </span>
                <button
                  type="button"
                  onClick={onClearHighlight}
                  aria-label="Убрать подсветку поиска"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <header className="border-b border-white/[0.08] pb-5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono font-medium text-[#FAFAFA] tabular-nums">
                  ТЕМА {String(activeTopic.order).padStart(2, '0')}
                </span>
                <span aria-hidden="true" className="text-white/20">/</span>
                <span className="text-[#A1A1AA]">{activeTopic.category}</span>
                {activeTopic.isPriority && (
                  <Star
                    className="h-3.5 w-3.5 fill-[#EAB308] text-[#EAB308]"
                    aria-label="Приоритетная тема"
                  />
                )}
              </div>

              <h1 className="font-display mt-3 text-xl leading-snug font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-3xl text-balance">
                <HighlightedText text={activeTopic.title} query={highlightQuery} />
              </h1>
              <p className="mt-2 text-sm text-[#A1A1AA]">{activeTopic.subtitle}</p>

              <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                {activeTopic.tags.map((tag) => (
                  <span
                    key={tag}
                    className={`rounded-md px-2 py-0.5 text-xs font-medium ${getTagBadgeClass(
                      classifyTopicTag(tag),
                    )}`}
                  >
                    {tag}
                  </span>
                ))}
              </div>

              {backlinks.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-4 xl:hidden">
                  <span className="text-xs text-[#A1A1AA]">Встречается в билетах:</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {backlinks.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => onOpenQuestion(q.id, highlightQuery)}
                        title={q.title}
                        className="inline-flex min-h-[32px] items-center rounded-md border border-white/[0.12] bg-white/[0.04] px-2 font-mono text-xs font-medium text-[#FAFAFA] tabular-nums transition-colors hover:border-white/[0.22] hover:bg-white/[0.08]"
                      >
                        #{formatQuestionNumber(q.number)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </header>

            {tocItems.length > 1 && (
              <div className="mt-5 rounded-lg border border-white/[0.08] bg-white/[0.03] xl:hidden">
                <button
                  type="button"
                  onClick={() => setMobileTocOpen((prev) => !prev)}
                  aria-expanded={mobileTocOpen}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm font-medium text-[#FAFAFA]"
                >
                  <span className="inline-flex items-center gap-2">
                    <List className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />
                    <span>Содержание ({tocItems.length})</span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-[#71717A] transition-transform duration-200 ${
                      mobileTocOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {mobileTocOpen && (
                  <nav aria-label="Оглавление темы" className="border-t border-white/[0.07] px-3 py-2.5">
                    <ul className="space-y-1">
                      {tocItems.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => scrollToHeading(item.id)}
                            className={`w-full rounded-md px-2.5 py-2 text-left text-xs leading-snug transition-colors hover:bg-white/[0.05] hover:text-[#FAFAFA] ${
                              item.level === 2 ? 'pl-5 text-[#A1A1AA]' : 'font-medium text-[#D4D4D8]'
                            }`}
                          >
                            {item.text}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </nav>
                )}
              </div>
            )}

            <div className="mt-7">
              <ContentRenderer
                blocks={activeTopic.blocks}
                idPrefix={`topic-${activeTopic.id}`}
                fontSize={fontSize}
                highlightQuery={highlightQuery}
              />
            </div>
          </div>
        </article>

        {/* Right Context Rail: TOC + related tickets */}
        <aside
          aria-label="Содержание и связанные билеты"
          className="space-scroll hidden w-[296px] shrink-0 overflow-y-auto border-l border-white/[0.08] bg-[#0C0C0F]/45 px-5 py-6 backdrop-blur-md xl:sticky xl:top-14 xl:block xl:h-[calc(100vh-56px)]"
        >
          {tocItems.length > 1 && (
            <div>
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
                  <List className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Содержание</span>
                </span>
                <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
                  {Math.round(readProgress * 100)}%
                </span>
              </div>
              <nav>
                <ul className="space-y-0.5 border-l border-white/[0.08]">
                  {tocItems.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => scrollToHeading(item.id)}
                        className={`w-full py-1.5 text-left text-xs leading-snug transition-colors hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
                          item.level === 2
                            ? 'pl-5 text-[#71717A]'
                            : 'pl-3 font-medium text-[#D4D4D8]'
                        }`}
                      >
                        {item.text}
                      </button>
                    </li>
                  ))}
                </ul>
              </nav>
            </div>
          )}

          {backlinks.length > 0 && (
            <div className={tocItems.length > 1 ? 'mt-6 border-t border-white/[0.08] pt-5' : ''}>
              <p className="font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
                Связанные билеты ({backlinks.length})
              </p>
              <ul className="mt-2.5 space-y-1">
                {backlinks.map((q) => (
                  <li key={q.id}>
                    <button
                      type="button"
                      onClick={() => onOpenQuestion(q.id, highlightQuery)}
                      className="flex w-full items-start justify-between gap-2 rounded-md px-2 py-2 text-left text-xs leading-snug text-[#D4D4D8] transition-colors hover:bg-white/[0.05] hover:text-[#FAFAFA]"
                    >
                      <span className="line-clamp-2">
                        <span className="mr-1.5 font-mono text-[#A1A1AA] tabular-nums">
                          #{formatQuestionNumber(q.number)}
                        </span>
                        {q.title}
                      </span>
                      <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-[#71717A]" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </section>
    );
  }

  return (
    <section
      aria-label="Теория: темы, лекции, практики и лабораторные работы"
      className="animate-page-in mx-auto w-full max-w-[2000px] px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:pb-16"
    >
      {/* Breadcrumb + Heading */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-xs text-[#A1A1AA]">
            <button type="button" onClick={onGoHome} className="hover:text-[#FAFAFA]">
              Главная
            </button>
            <span className="text-white/20">/</span>
            <span>{disciplineCode}</span>
            <span className="text-white/20">/</span>
            <span className="text-[#D4D4D8]">Теория</span>
          </div>
          <h1 className="font-display text-xl font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-2xl">
            Темы, лекции, практики и лабораторные
          </h1>
        </div>
        <span className="font-mono text-xs tabular-nums text-[#71717A]">
          Показано: {filteredTopics.length} из {data.topics.length}
        </span>
      </div>

      {/* Compact single-row filter bar with local search */}
      <div className="mb-8 flex flex-col gap-3 border-b border-white/[0.08] pb-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative sm:w-56">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
              placeholder="Фильтр по названию…"
              aria-label="Поиск темы по названию"
              className="h-10 w-full rounded-md border border-white/[0.11] bg-[#0C0C0F]/80 pr-3 pl-9 text-xs text-[#FAFAFA] placeholder:text-[#71717A] focus:border-white/30 focus:outline-none"
            />
          </div>

          <select
            aria-label="Фильтр тем по категориям"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="obs-select h-10 rounded-md px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 sm:min-w-[230px]"
          >
            <option value="all">Все категории ({data.topics.length})</option>
            {data.categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div
            className="no-scrollbar flex items-center overflow-x-auto rounded-md border border-white/[0.08] bg-white/[0.025] p-0.5"
            role="group"
            aria-label="Фильтр по типу материала"
          >
            {TYPE_FILTERS.map((tf) => {
              const active = typeFilter === tf.id;
              return (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setTypeFilter(tf.id)}
                  aria-pressed={active}
                  className={`min-h-[34px] shrink-0 rounded px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
                    active
                      ? tf.id === 'priority'
                        ? 'bg-[#EAB308]/18 text-[#FDE047]'
                        : 'bg-white/[0.11] text-[#FAFAFA]'
                      : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                  }`}
                >
                  {tf.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Category-grouped sections (1 -> 2 -> 3 -> 4 columns on 2K) */}
      {groupedTopics.length === 0 ? (
        <div className="obs-surface rounded-lg p-12 text-center">
          <p className="text-sm font-medium text-[#FAFAFA]">Подходящих тем не найдено</p>
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setTypeFilter('all');
              setLocalQuery('');
            }}
            className="mt-4 inline-flex min-h-[40px] items-center rounded-md border border-white/[0.12] bg-white/[0.06] px-4 text-xs font-medium text-[#FAFAFA] hover:bg-white/[0.11]"
          >
            Сбросить фильтры
          </button>
        </div>
      ) : (
        <div className="space-y-10">
          {groupedTopics.map((group) => (
            <div key={group.category}>
              <div className="mb-4 flex items-baseline justify-between gap-2 border-b border-white/[0.08] pb-2">
                <h2 className="font-display text-lg font-semibold tracking-[-0.015em] text-[#FAFAFA]">
                  {group.category}
                </h2>
                <span className="font-mono text-xs tabular-nums text-[#71717A]">
                  {group.topics.length}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 2xl:gap-5">
                {group.topics.map((topic) => {
                  const linked = backlinksMap.get(topic.id) ?? [];
                  return (
                    <div
                      key={topic.id}
                      onMouseMove={handleSpotlightMove}
                      className="obs-surface obs-surface-interactive spotlight-card flex h-full flex-col rounded-lg p-4 sm:p-5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTopic(topic.id);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="flex flex-1 flex-col rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                      >
                        <div className="flex w-full items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-medium text-[#A1A1AA] tabular-nums">
                            {String(topic.order).padStart(2, '0')}
                          </span>
                          {topic.isPriority && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#EAB308]">
                              <Star className="h-3 w-3 fill-[#EAB308]" aria-hidden="true" />
                              <span>Приоритет</span>
                            </span>
                          )}
                        </div>

                        <h3 className="font-display mt-2 text-[15px] leading-snug font-semibold text-[#FAFAFA]">
                          {topic.title}
                        </h3>
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#A1A1AA]">
                          {topic.subtitle}
                        </p>
                      </button>

                      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
                        <div className="flex flex-wrap items-center gap-1">
                          {topic.tags.slice(0, 2).map((tag) => (
                            <span
                              key={tag}
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${getTagBadgeClass(
                                classifyTopicTag(tag),
                              )}`}
                            >
                              {tag}
                            </span>
                          ))}
                        </div>

                        {linked.length > 0 && (
                          <button
                            type="button"
                            onClick={() => onOpenQuestion(linked[0].id)}
                            title={`Открыть билет #${formatQuestionNumber(linked[0].number)}`}
                            className="font-mono text-[11px] font-medium text-[#A1A1AA] tabular-nums transition-colors hover:text-[#FAFAFA]"
                          >
                            Билетов: {linked.length}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
