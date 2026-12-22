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
  { id: 'practice', label: 'Практики (ПР)' },
  { id: 'lab', label: 'Лабораторные (ЛР)' },
  { id: 'priority', label: 'Приоритет' },
  { id: 'notes', label: 'Шпаргалки и доп.' },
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
        className="mx-auto w-full max-w-[1440px] px-3 pt-4 pb-24 sm:px-5 lg:px-6 lg:pb-12"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onSelectTopic(null);
              if (highlightQuery) {
                onClearHighlight();
              }
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2 text-sm font-medium text-[#CBD5E1] transition-colors hover:border-sky-400/35 hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97]"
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
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-white/[0.09] text-xs text-[#CBD5E1] disabled:opacity-35"
            >
              A−
            </button>
            <button
              type="button"
              onClick={onIncreaseFont}
              disabled={fontSize === 'lg'}
              aria-label="Увеличить шрифт"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-white/[0.09] text-xs font-semibold text-[#CBD5E1] disabled:opacity-35"
            >
              A+
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_290px] xl:items-start">
          {/* Main article */}
          <article className="space-card animate-surface-in min-w-0 rounded-2xl p-4 sm:p-6 lg:p-8">
            {highlightQuery && (
              <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-sky-400/10 px-3.5 py-2 text-xs text-sky-200">
                <span className="truncate">
                  Подсветка поиска: <strong className="font-semibold text-[#F1F5F9]">«{highlightQuery}»</strong>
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
                <span className="font-mono font-semibold text-sky-400 tabular-nums">
                  Тема {activeTopic.order}
                </span>
                <span aria-hidden="true" className="text-white/20">·</span>
                <span className="text-[#7C8BA1]">{activeTopic.category}</span>
                {activeTopic.isPriority && (
                  <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" aria-label="Приоритетная тема" />
                )}
              </div>

              <h1 className="mt-2.5 text-2xl leading-snug font-semibold text-[#F1F5F9] sm:text-3xl text-balance">
                <HighlightedText text={activeTopic.title} query={highlightQuery} />
              </h1>
              <p className="mt-2 text-sm text-[#7C8BA1]">{activeTopic.subtitle}</p>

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
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-4">
                  <span className="text-xs text-[#7C8BA1]">Встречается в билетах:</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {backlinks.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => onOpenQuestion(q.id, highlightQuery)}
                        title={q.title}
                        className="inline-flex min-h-[34px] items-center rounded-md border border-sky-400/25 bg-sky-400/10 px-2.5 py-1 font-mono text-xs font-medium text-sky-300 tabular-nums transition-colors hover:border-sky-400/45 hover:bg-sky-400/18 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
                      >
                        {formatQuestionNumber(q.number)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </header>

            {/* Collapsible TOC on < xl */}
            {tocItems.length > 1 && (
              <div className="mt-5 rounded-xl border border-white/[0.08] bg-white/[0.025] xl:hidden">
                <button
                  type="button"
                  onClick={() => setMobileTocOpen((prev) => !prev)}
                  aria-expanded={mobileTocOpen}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm font-medium text-[#F1F5F9]"
                >
                  <span className="inline-flex items-center gap-2">
                    <List className="h-4 w-4 text-sky-400" aria-hidden="true" />
                    <span>Содержание темы ({tocItems.length})</span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-[#7C8BA1] transition-transform duration-200 ${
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
                              item.level === 2 ? 'pl-5 text-[#7C8BA1]' : 'font-medium text-[#CBD5E1]'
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

            <div className="mt-6">
              <ContentRenderer
                blocks={activeTopic.blocks}
                idPrefix={`topic-${activeTopic.id}`}
                fontSize={fontSize}
                highlightQuery={highlightQuery}
              />
            </div>
          </article>

          {/* Sticky desktop TOC */}
          {tocItems.length > 1 && (
            <aside
              aria-label="Содержание темы"
              className="space-card space-scroll hidden xl:sticky xl:top-[124px] xl:block xl:max-h-[calc(100vh-146px)] xl:overflow-y-auto xl:rounded-2xl xl:p-5"
            >
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-[#7C8BA1] uppercase">
                <List className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                <span>Содержание</span>
              </div>
              <nav>
                <ul className="space-y-1">
                  {tocItems.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => scrollToHeading(item.id)}
                        className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs leading-snug transition-colors hover:bg-white/[0.05] hover:text-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
                          item.level === 2 ? 'pl-5 text-[#7C8BA1]' : 'font-medium text-[#CBD5E1]'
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
      className="mx-auto w-full max-w-[1440px] px-3 pt-4 pb-24 sm:px-5 lg:px-6 lg:pb-12"
    >
      {/* Filters */}
      <div className="mb-5 space-y-3">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-x-visible" role="group" aria-label="Фильтр тем по категориям">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`min-h-[38px] shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
              category === 'all'
                ? 'border-sky-400/35 bg-sky-400/12 text-sky-200'
                : 'border-white/[0.08] bg-white/[0.02] text-[#7C8BA1] hover:border-white/20 hover:text-[#CBD5E1]'
            }`}
          >
            Все ({data.topics.length})
          </button>
          {data.categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`min-h-[38px] shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
                category === cat
                  ? 'border-sky-400/35 bg-sky-400/12 text-sky-200'
                  : 'border-white/[0.08] bg-white/[0.02] text-[#7C8BA1] hover:border-white/20 hover:text-[#CBD5E1]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Фильтр по типу материала">
            {TYPE_FILTERS.map((tf) => {
              const active = typeFilter === tf.id;
              return (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setTypeFilter(tf.id)}
                  aria-pressed={active}
                  className={`min-h-[36px] shrink-0 rounded-lg border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
                    active
                      ? tf.id === 'priority'
                        ? 'border-amber-400/35 bg-amber-400/12 text-amber-200'
                        : 'border-sky-400/35 bg-sky-400/12 text-sky-200'
                      : 'border-white/[0.08] bg-white/[0.02] text-[#7C8BA1] hover:text-[#CBD5E1]'
                  }`}
                >
                  {tf.label}
                </button>
              );
            })}
          </div>
          <span className="font-mono text-xs tabular-nums text-[#7C8BA1]">
            Тем: {filteredTopics.length}
          </span>
        </div>
      </div>

      {/* Topic grid */}
      {filteredTopics.length === 0 ? (
        <div className="space-card rounded-2xl p-10 text-center">
          <p className="text-sm font-medium text-[#F1F5F9]">Подходящих тем не найдено</p>
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setTypeFilter('all');
            }}
            className="mt-4 inline-flex min-h-[40px] items-center rounded-lg border border-sky-400/30 bg-sky-400/10 px-4 py-2 text-xs font-medium text-sky-200 hover:bg-sky-400/15"
          >
            Сбросить фильтры
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {filteredTopics.map((topic) => {
            const linkedCount = backlinksMap.get(topic.id)?.length ?? 0;
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => {
                  onSelectTopic(topic.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="space-card space-card-interactive flex h-full flex-col rounded-2xl p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.99]"
              >
                <div className="flex w-full items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-sky-400 tabular-nums">
                    Тема {String(topic.order).padStart(2, '0')}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[#7C8BA1]">
                    Билетов: {linkedCount}
                  </span>
                </div>

                <h2 className="mt-2 text-base leading-snug font-semibold text-[#F1F5F9]">
                  {topic.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#7C8BA1] line-clamp-2">
                  {topic.subtitle}
                </p>

                <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-4">
                  {topic.tags.map((tag) => (
                    <span
                      key={tag}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium ${getTagBadgeClass(
                        classifyTopicTag(tag),
                      )}`}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
