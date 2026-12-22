import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ExternalLink,
  RotateCcw,
  Star,
  X,
} from 'lucide-react';
import type {
  ExamData,
  ExamQuestion,
  ExamTopic,
  FontSizeOption,
  LearnStatusFilter,
} from '../types/exam';
import {
  classifyTopicTag,
  filterQuestions,
  formatQuestionNumber,
  getTagBadgeClass,
} from '../utils/examHelpers';
import { ContentRenderer, HighlightedText } from './ContentRenderer';
import { LearnToggle } from './LearnToggle';

interface QuestionsViewProps {
  data: ExamData;
  selectedQuestionId: string | null;
  onSelectQuestion: (id: string | null) => void;
  learnedSet: Set<string>;
  onToggleLearned: (id: string) => void;
  onOpenTopic: (topicId: string, highlightQuery?: string) => void;
  fontSize: FontSizeOption;
  onDecreaseFont: () => void;
  onIncreaseFont: () => void;
  highlightQuery?: string;
  onClearHighlight: () => void;
  isModalOpen: boolean;
  onRegisterScrollRef?: (ref: React.RefObject<HTMLElement | null>) => void;
}

export const QuestionsView: React.FC<QuestionsViewProps> = ({
  data,
  selectedQuestionId,
  onSelectQuestion,
  learnedSet,
  onToggleLearned,
  onOpenTopic,
  fontSize,
  onDecreaseFont,
  onIncreaseFont,
  highlightQuery,
  onClearHighlight,
  isModalOpen,
  onRegisterScrollRef,
}) => {
  const [category, setCategory] = useState<string>('all');
  const [priorityOnly, setPriorityOnly] = useState<boolean>(false);
  const [status, setStatus] = useState<LearnStatusFilter>('all');
  const [mobileDetailOpen, setMobileDetailOpen] = useState<boolean>(false);
  const [activeTopicFilter, setActiveTopicFilter] = useState<string>('all');
  const readerPaneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onRegisterScrollRef?.(readerPaneRef);
  }, [onRegisterScrollRef]);

  const topicMap = useMemo(() => {
    const map = new Map<string, ExamTopic>();
    for (const topic of data.topics) {
      map.set(topic.id, topic);
    }
    return map;
  }, [data.topics]);

  const filteredQuestions = useMemo(
    () =>
      filterQuestions(data.questions, {
        category,
        priorityOnly,
        status,
        learnedSet,
      }),
    [data.questions, category, priorityOnly, status, learnedSet],
  );

  // Reset topic sub-filter when selected question changes
  useEffect(() => {
    setActiveTopicFilter('all');
    readerPaneRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [selectedQuestionId]);

  // If external jump selected a question, open mobile detail view
  const lastSelectedRef = useRef<string | null>(selectedQuestionId);
  useEffect(() => {
    if (selectedQuestionId && selectedQuestionId !== lastSelectedRef.current) {
      if (window.innerWidth < 1024) {
        setMobileDetailOpen(true);
      }
      lastSelectedRef.current = selectedQuestionId;
    }
  }, [selectedQuestionId]);

  // Ensure a valid selection on desktop when filters change
  useEffect(() => {
    if (filteredQuestions.length === 0) {
      return;
    }
    const stillVisible = filteredQuestions.some((q) => q.id === selectedQuestionId);
    if (!stillVisible && window.innerWidth >= 1024) {
      onSelectQuestion(filteredQuestions[0].id);
    } else if (!selectedQuestionId && window.innerWidth >= 1024) {
      onSelectQuestion(filteredQuestions[0].id);
    }
  }, [filteredQuestions, selectedQuestionId, onSelectQuestion]);

  const selectedQuestion: ExamQuestion | null = useMemo(() => {
    if (!selectedQuestionId) {
      return filteredQuestions[0] ?? null;
    }
    return (
      filteredQuestions.find((q) => q.id === selectedQuestionId) ??
      data.questions.find((q) => q.id === selectedQuestionId) ??
      null
    );
  }, [selectedQuestionId, filteredQuestions, data.questions]);

  const selectedIndex = useMemo(() => {
    if (!selectedQuestion) {
      return -1;
    }
    return filteredQuestions.findIndex((q) => q.id === selectedQuestion.id);
  }, [filteredQuestions, selectedQuestion]);

  const prevQuestion = selectedIndex > 0 ? filteredQuestions[selectedIndex - 1] : null;
  const nextQuestion =
    selectedIndex >= 0 && selectedIndex < filteredQuestions.length - 1
      ? filteredQuestions[selectedIndex + 1]
      : null;

  const relatedTopics = useMemo(() => {
    if (!selectedQuestion) {
      return [];
    }
    return selectedQuestion.relatedTopicIds
      .map((id) => topicMap.get(id))
      .filter((t): t is ExamTopic => Boolean(t));
  }, [selectedQuestion, topicMap]);

  const visibleTopics = useMemo(() => {
    if (activeTopicFilter === 'all') {
      return relatedTopics;
    }
    return relatedTopics.filter((t) => t.id === activeTopicFilter);
  }, [relatedTopics, activeTopicFilter]);

  // Keyboard ArrowLeft / ArrowRight navigation
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isModalOpen) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'ArrowLeft' && prevQuestion) {
        event.preventDefault();
        onSelectQuestion(prevQuestion.id);
      } else if (event.key === 'ArrowRight' && nextQuestion) {
        event.preventDefault();
        onSelectQuestion(nextQuestion.id);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen, prevQuestion, nextQuestion, onSelectQuestion]);

  const handleCardClick = (question: ExamQuestion) => {
    onSelectQuestion(question.id);
    if (highlightQuery) {
      onClearHighlight();
    }
    if (window.innerWidth < 1024) {
      setMobileDetailOpen(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const resetFilters = () => {
    setCategory('all');
    setPriorityOnly(false);
    setStatus('all');
  };

  const hasActiveFilters = category !== 'all' || priorityOnly || status !== 'all';

  return (
    <section
      aria-label="Экзаменационные билеты"
      className="mx-auto w-full max-w-[1440px] px-3 pt-4 pb-24 sm:px-5 lg:px-6 lg:pb-8"
    >
      {/* Filters bar (hidden on mobile while reading a ticket) */}
      <div className={`${mobileDetailOpen ? 'hidden lg:block' : 'block'} mb-4 space-y-3`}>
        {/* Category chips */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-x-visible" role="group" aria-label="Фильтр по категориям">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`min-h-[38px] shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97] ${
              category === 'all'
                ? 'border-sky-400/35 bg-sky-400/12 text-sky-200'
                : 'border-white/[0.08] bg-white/[0.02] text-[#7C8BA1] hover:border-white/20 hover:text-[#CBD5E1]'
            }`}
          >
            Все ({data.questions.length})
          </button>
          {data.categories.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-[38px] shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97] ${
                  active
                    ? 'border-sky-400/35 bg-sky-400/12 text-sky-200'
                    : 'border-white/[0.08] bg-white/[0.02] text-[#7C8BA1] hover:border-white/20 hover:text-[#CBD5E1]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Priority toggle + status segmented filter */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPriorityOnly((prev) => !prev)}
              aria-pressed={priorityOnly}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 active:scale-[0.97] ${
                priorityOnly
                  ? 'border-amber-400/40 bg-amber-400/15 text-amber-200'
                  : 'border-white/[0.08] bg-white/[0.02] text-[#CBD5E1] hover:border-amber-400/30 hover:text-amber-200'
              }`}
            >
              <Star
                className={`h-3.5 w-3.5 ${priorityOnly ? 'fill-amber-300 text-amber-300' : 'text-amber-400/80'}`}
                aria-hidden="true"
              />
              <span>Приоритетные</span>
            </button>

            <div
              className="inline-flex items-center rounded-lg border border-white/[0.08] bg-[#0B0F1A]/80 p-0.5"
              role="group"
              aria-label="Фильтр по статусу изучения"
            >
              {(
                [
                  { id: 'all', label: 'Все' },
                  { id: 'unlearned', label: 'Не выучены' },
                  { id: 'learned', label: 'Выучены' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatus(opt.id)}
                  aria-pressed={status === opt.id}
                  className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
                    status === opt.id
                      ? 'bg-white/[0.1] text-[#F1F5F9]'
                      : 'text-[#7C8BA1] hover:text-[#CBD5E1]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#7C8BA1]">
            <span className="font-mono tabular-nums">
              Показано: {filteredQuestions.length}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-sky-300 transition-colors hover:text-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Сбросить</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main split view */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(360px,400px)_1fr] lg:items-start">
        {/* Ticket list */}
        <div
          className={`${mobileDetailOpen ? 'hidden lg:block' : 'block'} space-scroll lg:sticky lg:top-[124px] lg:max-h-[calc(100vh-146px)] lg:overflow-y-auto lg:pr-1`}
        >
          {filteredQuestions.length === 0 ? (
            <div className="space-card rounded-2xl p-8 text-center">
              <p className="text-sm font-medium text-[#F1F5F9]">По выбранным фильтрам билетов не найдено</p>
              <p className="mt-1.5 text-xs text-[#7C8BA1]">
                Попробуйте изменить категорию или сбросить фильтр статуса.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-sky-400/30 bg-sky-400/10 px-4 py-2 text-xs font-medium text-sky-200 hover:bg-sky-400/15"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Сбросить фильтры</span>
              </button>
            </div>
          ) : (
            <ul className="space-y-2.5" aria-label="Список билетов">
              {filteredQuestions.map((question) => {
                const isSelected = selectedQuestion?.id === question.id;
                const isLearned = learnedSet.has(question.id);
                return (
                  <li key={question.id}>
                    <div
                      className={`group relative flex items-start gap-1 rounded-2xl p-3.5 pr-1.5 ${
                        isSelected
                          ? 'space-card-active'
                          : 'space-card space-card-interactive'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleCardClick(question)}
                        className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 rounded-lg"
                      >
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              isLearned ? 'text-emerald-300' : 'text-sky-400'
                            }`}
                          >
                            {formatQuestionNumber(question.number)}
                          </span>
                          <span className="text-[#7C8BA1] truncate max-w-[200px]">
                            {question.category}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm leading-snug font-medium text-[#F1F5F9]">
                          {question.title}
                        </p>
                        {question.priorityTag && (
                          <div className="mt-2 inline-flex items-center gap-1 rounded-md border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                            <Star className="h-2.5 w-2.5 fill-amber-300" aria-hidden="true" />
                            <span>{question.priorityTag}</span>
                          </div>
                        )}
                      </button>

                      <LearnToggle
                        learned={isLearned}
                        onToggle={() => onToggleLearned(question.id)}
                        size="compact"
                        ariaLabel={
                          isLearned
                            ? `Снять отметку выученного с билета ${formatQuestionNumber(question.number)}`
                            : `Отметить билет ${formatQuestionNumber(question.number)} выученным`
                        }
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Reading pane */}
        <article
          ref={readerPaneRef}
          aria-label={
            selectedQuestion
              ? `Ответ на билет ${formatQuestionNumber(selectedQuestion.number)}`
              : 'Просмотр билета'
          }
          className={`${mobileDetailOpen ? 'block' : 'hidden lg:block'} space-card space-scroll animate-surface-in min-w-0 rounded-2xl p-4 sm:p-6 lg:sticky lg:top-[124px] lg:max-h-[calc(100vh-146px)] lg:overflow-y-auto lg:p-8`}
        >
          {/* Mobile sticky back bar */}
          <div className="space-glass -mx-4 -mt-4 mb-4 flex items-center justify-between gap-2 border-b border-white/[0.08] px-3 py-2 sm:-mx-6 sm:-mt-6 sm:px-5 lg:hidden sticky top-14 z-20 rounded-t-2xl">
            <button
              type="button"
              onClick={() => setMobileDetailOpen(false)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-sky-300 hover:bg-white/[0.05] active:scale-[0.97]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>К списку билетов</span>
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

          {!selectedQuestion ? (
            <div className="py-16 text-center">
              <p className="text-sm text-[#7C8BA1]">Выберите билет из списка слева, чтобы открыть конспект.</p>
            </div>
          ) : (
            <>
              {/* Active highlight banner */}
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

              {/* Question header */}
              <header className="border-b border-white/[0.08] pb-5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
                  <span className="font-mono text-sm font-semibold text-sky-400 tabular-nums">
                    Билет {formatQuestionNumber(selectedQuestion.number)}
                  </span>
                  <span aria-hidden="true" className="text-white/20">·</span>
                  <span className="text-[#7C8BA1]">{selectedQuestion.category}</span>
                  {selectedQuestion.priorityTag && (
                    <>
                      <span aria-hidden="true" className="text-white/20">·</span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                        <Star className="h-3 w-3 fill-amber-300" aria-hidden="true" />
                        <span>{selectedQuestion.priorityTag}</span>
                      </span>
                    </>
                  )}
                </div>

                <h2 className="mt-3 text-xl leading-snug font-semibold text-[#F1F5F9] sm:text-2xl text-balance">
                  <HighlightedText text={selectedQuestion.title} query={highlightQuery} />
                </h2>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <LearnToggle
                    learned={learnedSet.has(selectedQuestion.id)}
                    onToggle={() => onToggleLearned(selectedQuestion.id)}
                    size="full"
                  />
                  <span className="text-xs text-[#7C8BA1]">
                    Связанных тем: <span className="font-mono tabular-nums text-[#CBD5E1]">{relatedTopics.length}</span>
                  </span>
                </div>
              </header>

              {/* Multi-topic selector */}
              {relatedTopics.length > 1 && (
                <div
                  className="no-scrollbar mt-5 flex items-center gap-1.5 overflow-x-auto pb-1"
                  role="group"
                  aria-label="Переключение тем ответа"
                >
                  <button
                    type="button"
                    onClick={() => setActiveTopicFilter('all')}
                    className={`min-h-[38px] shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
                      activeTopicFilter === 'all'
                        ? 'border-sky-400/35 bg-sky-400/12 text-sky-200'
                        : 'border-white/[0.08] bg-white/[0.02] text-[#7C8BA1] hover:text-[#CBD5E1]'
                    }`}
                  >
                    Все темы подряд ({relatedTopics.length})
                  </button>
                  {relatedTopics.map((topic) => (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => setActiveTopicFilter(topic.id)}
                      className={`min-h-[38px] max-w-[260px] shrink-0 truncate rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
                        activeTopicFilter === topic.id
                          ? 'border-sky-400/35 bg-sky-400/12 text-sky-200'
                          : 'border-white/[0.08] bg-white/[0.02] text-[#7C8BA1] hover:text-[#CBD5E1]'
                      }`}
                    >
                      {topic.tags[0] ? `${topic.tags[0]} · ` : ''}
                      {topic.title}
                    </button>
                  ))}
                </div>
              )}

              {/* Topic content blocks */}
              <div className="mt-6 space-y-10">
                {visibleTopics.length === 0 ? (
                  <p className="text-sm text-[#7C8BA1]">К этому билету пока не привязаны темы конспекта.</p>
                ) : (
                  visibleTopics.map((topic, idx) => (
                    <div
                      key={topic.id}
                      className={idx > 0 ? 'border-t border-white/10 pt-8' : ''}
                    >
                      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3.5 sm:flex-row sm:items-start sm:justify-between sm:p-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-300">
                              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                              <span className="font-mono tabular-nums">Тема {topic.order}</span>
                            </span>
                            {topic.tags.map((tag) => (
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
                          <h3 className="mt-1.5 text-sm font-semibold text-[#F1F5F9] sm:text-base">
                            {topic.title}
                          </h3>
                          <p className="mt-0.5 text-xs text-[#7C8BA1]">{topic.subtitle}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenTopic(topic.id, highlightQuery)}
                          className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] whitespace-nowrap transition-colors hover:border-sky-400/35 hover:text-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
                        >
                          <span>Открыть тему</span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <ContentRenderer
                        blocks={topic.blocks}
                        idPrefix={`q-${selectedQuestion.id}-${topic.id}`}
                        fontSize={fontSize}
                        highlightQuery={highlightQuery}
                      />
                    </div>
                  ))
                )}
              </div>

              {/* Prev / Next footer navigation */}
              <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-5">
                <button
                  type="button"
                  disabled={!prevQuestion}
                  onClick={() => prevQuestion && onSelectQuestion(prevQuestion.id)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.03] px-4 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-sky-400/30 hover:text-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97] sm:text-sm"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Предыдущий{prevQuestion ? ` ${formatQuestionNumber(prevQuestion.number)}` : ''}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!nextQuestion}
                  onClick={() => nextQuestion && onSelectQuestion(nextQuestion.id)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-sky-400/25 bg-sky-400/10 px-4 py-2 text-xs font-medium text-sky-200 transition-colors hover:border-sky-400/40 hover:bg-sky-400/15 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97] sm:text-sm"
                >
                  <span>
                    Следующий{nextQuestion ? ` ${formatQuestionNumber(nextQuestion.number)}` : ''}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              </footer>
            </>
          )}
        </article>
      </div>
    </section>
  );
};
