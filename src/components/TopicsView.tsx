import React, { useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, List, Star, X } from 'lucide-react';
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
  selectedTopicId: string | null;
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

export const TopicsView: React.FC<TopicsViewProps> = ({
  data,
  selectedTopicId,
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
  const [mobileTocOpen, setMobileTocOpen] = useState<boolean>(false);

  const backlinksMap = useMemo(
    () => buildTopicToQuestionsMap(data.questions),
    [data.questions],
  );

  const filteredTopics = useMemo(
    () => filterTopics(data.topics, { category, typeFilter }),
    [data.topics, category, typeFilter],
  );

  const groupedTopics = useMemo(
    () => groupTopicsByCategory(filteredTopics, data.categories),
    [filteredTopics, data.categories],
  );

  const activeTopic = useMemo(
    () => (selectedTopicId ? data.topics.find((t) => t.id === selectedTopicId) ?? null : null),
    [data.topics, selectedTopicId],
  );

  const tocItems = useMemo(
    () => (activeTopic ? extractTopicToc(activeTopic.blocks, `topic-${activeTopic.id}`) : []),
    [activeTopic],
  );

  const scrollToHeading = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setMobileTocOpen(false);
    }
  };

  if (activeTopic) {
    const backlinks = backlinksMap.get(activeTopic.id) ?? [];

    return (
      <section
        aria-label={`Тема: ${activeTopic.title}`}
        className="mx-auto w-full max-w-[1440px] px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:pb-14"
      >
        <div className="mb-5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onSelectTopic(null);
              if (highlightQuery) onClearHighlight();
            }}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-sm font-medium text-[#E6ECF5] transition-colors hover:border-white/25 hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Все темы</span>
          </button>

          <div className="flex items-center gap-1 sm:hidden">
            <button
              type="button"
              onClick={onDecreaseFont}
              disabled={fontSize === 'sm'}
              aria-label="Уменьшить шрифт"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/[0.09] text-xs text-[#E6ECF5] disabled:opacity-35"
            >
              A−
            </button>
            <button
              type="button"
              onClick={onIncreaseFont}
              disabled={fontSize === 'lg'}
              aria-label="Увеличить шрифт"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/[0.09] text-xs font-semibold text-[#E6ECF5] disabled:opacity-35"
            >
              A+
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 xl:grid-cols-[1fr_272px] xl:items-start">
          <article className="animate-surface-in min-w-0">
            {highlightQuery && (
              <div className="mb-4 flex items-center justify-between gap-2 rounded-lg border border-sky-400/25 bg-sky-400/[0.08] px-3.5 py-2 text-xs text-sky-200">
                <span className="truncate">
                  Поиск: <strong className="font-semibold text-[#F8FAFC]">«{highlightQuery}»</strong>
                </span>
                <button
                  type="button"
                  onClick={onClearHighlight}
                  aria-label="Убрать подсветку поиска"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <header className="border-b border-white/[0.08] pb-5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono font-semibold text-sky-300 tabular-nums">
                  ТЕМА {String(activeTopic.order).padStart(2, '0')}
                </span>
                <span aria-hidden="true" className="text-white/20">/</span>
                <span className="text-[#94A3B8]">{activeTopic.category}</span>
                {activeTopic.isPriority && (
                  <Star
                    className="h-3.5 w-3.5 fill-amber-300 text-amber-300"
                    aria-label="Приоритетная тема"
                  />
                )}
              </div>

              <h1 className="font-display mt-3 text-2xl leading-snug font-semibold text-[#F8FAFC] sm:text-3xl text-balance">
                <HighlightedText text={activeTopic.title} query={highlightQuery} />
              </h1>
              <p className="mt-2 text-sm text-[#94A3B8]">{activeTopic.subtitle}</p>

              <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                {activeTopic.tags.map((tag) => (
                  <span
                    key={tag}
                    className={`rounded px-2 py-0.5 text-xs font-medium ${getTagBadgeClass(
                      classifyTopicTag(tag),
                    )}`}
                  >
                    {tag}
                  </span>
                ))}
              </div>

              {backlinks.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-4">
                  <span className="text-xs text-[#94A3B8]">Встречается в билетах:</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {backlinks.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => onOpenQuestion(q.id, highlightQuery)}
                        title={q.title}
                        className="inline-flex min-h-[32px] items-center rounded-md border border-sky-400/25 bg-sky-400/[0.08] px-2 font-mono text-xs font-medium text-sky-300 tabular-nums transition-colors hover:border-sky-400/45 hover:bg-sky-400/16 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
                      >
                        #{formatQuestionNumber(q.number)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </header>

            {tocItems.length > 1 && (
              <div className="mt-5 rounded-xl border border-white/[0.08] bg-white/[0.025] xl:hidden">
                <button
                  type="button"
                  onClick={() => setMobileTocOpen((prev) => !prev)}
                  aria-expanded={mobileTocOpen}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm font-medium text-[#F8FAFC]"
                >
                  <span className="inline-flex items-center gap-2">
                    <List className="h-4 w-4 text-sky-300" aria-hidden="true" />
                    <span>Содержание ({tocItems.length})</span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-[#94A3B8] transition-transform duration-200 ${
                      mobileTocOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {mobileTocOpen && (
                  <nav aria-label="Оглавление темы" className="border-t border-white/[0.06] px-3 py-2.5">
                    <ul className="space-y-1">
                      {tocItems.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => scrollToHeading(item.id)}
                            className={`w-full rounded-lg px-2.5 py-2 text-left text-xs leading-snug transition-colors hover:bg-white/[0.05] hover:text-sky-200 ${
                              item.level === 2 ? 'pl-5 text-[#94A3B8]' : 'font-medium text-[#E6ECF5]'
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
          </article>

          {tocItems.length > 1 && (
            <aside
              aria-label="Содержание темы"
              className="obs-surface space-scroll hidden rounded-2xl xl:sticky xl:top-[76px] xl:block xl:max-h-[calc(100vh-100px)] xl:overflow-y-auto xl:p-4"
            >
              <div className="mb-3 flex items-center gap-2 font-mono text-[11px] font-medium tracking-wider text-[#94A3B8] uppercase">
                <List className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                <span>Содержание</span>
              </div>
              <nav>
                <ul className="space-y-0.5 border-l border-white/[0.07]">
                  {tocItems.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => scrollToHeading(item.id)}
                        className={`w-full py-1.5 text-left text-xs leading-snug transition-colors hover:text-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
                          item.level === 2
                            ? 'pl-5 text-[#94A3B8]'
                            : 'pl-3 font-medium text-[#E6ECF5]'
                        }`}
                      >
                        {item.text}
                      </button>
                    </li>
                  ))}
                </ul>
              </nav>
            </aside>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Темы, лекции, практики и лабораторные работы"
      className="mx-auto w-full max-w-[1440px] px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:pb-14"
    >
      {/* Single-row compact filter bar */}
      <div className="mb-8 flex flex-col gap-3 border-b border-white/[0.07] pb-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <select
            aria-label="Фильтр тем по категориям"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="obs-select h-10 rounded-lg px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 sm:min-w-[240px]"
          >
            <option value="all">Все категории ({data.topics.length})</option>
            {data.categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div
            className="no-scrollbar flex items-center overflow-x-auto rounded-lg border border-white/[0.08] bg-white/[0.025] p-0.5"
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
                  className={`min-h-[34px] shrink-0 rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
                    active
                      ? tf.id === 'priority'
                        ? 'bg-amber-500/18 text-amber-300'
                        : 'bg-white/[0.11] text-[#F8FAFC]'
                      : 'text-[#94A3B8] hover:text-[#E6ECF5]'
                  }`}
                >
                  {tf.label}
                </button>
              );
            })}
          </div>
        </div>

        <span className="font-mono text-xs tabular-nums text-[#94A3B8]">
          Найдено: {filteredTopics.length}
        </span>
      </div>

      {/* Category-grouped sections */}
      {groupedTopics.length === 0 ? (
        <div className="obs-surface rounded-2xl p-12 text-center">
          <p className="text-sm font-medium text-[#F8FAFC]">Подходящих тем не найдено</p>
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setTypeFilter('all');
            }}
            className="mt-4 inline-flex min-h-[40px] items-center rounded-lg border border-white/[0.12] bg-white/[0.05] px-4 text-xs font-medium text-[#F8FAFC] hover:bg-white/[0.1]"
          >
            Сбросить фильтры
          </button>
        </div>
      ) : (
        <div className="space-y-10">
          {groupedTopics.map((group) => (
            <div key={group.category}>
              <div className="mb-4 flex items-baseline justify-between gap-2 border-b border-white/[0.07] pb-2">
                <h2 className="font-display text-lg font-semibold tracking-tight text-[#F8FAFC]">
                  {group.category}
                </h2>
                <span className="font-mono text-xs tabular-nums text-[#94A3B8]">
                  {group.topics.length}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                {group.topics.map((topic) => {
                  const linked = backlinksMap.get(topic.id) ?? [];
                  return (
                    <div
                      key={topic.id}
                      className="obs-surface obs-surface-interactive flex h-full flex-col rounded-2xl p-5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTopic(topic.id);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 rounded-lg"
                      >
                        <div className="flex w-full items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-medium text-sky-300 tabular-nums">
                            {String(topic.order).padStart(2, '0')}
                          </span>
                          {topic.isPriority && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300">
                              <Star className="h-3 w-3 fill-amber-300" aria-hidden="true" />
                              <span>Приоритет</span>
                            </span>
                          )}
                        </div>

                        <h3 className="font-display mt-2.5 text-[15px] leading-snug font-semibold text-[#F8FAFC]">
                          {topic.title}
                        </h3>
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#94A3B8]">
                          {topic.subtitle}
                        </p>
                      </button>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                        <div className="flex flex-wrap items-center gap-1">
                          {topic.tags.slice(0, 2).map((tag) => (
                            <span
                              key={tag}
                              className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${getTagBadgeClass(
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
                            className="font-mono text-[11px] font-medium text-sky-300 tabular-nums transition-colors hover:text-sky-200"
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
