import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Dices,
  ExternalLink,
  List,
  Maximize2,
  Minimize2,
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
  QuestionStatus,
} from '../types/exam';
import {
  classifyTopicTag,
  extractTopicToc,
  filterQuestions,
  formatQuestionNumber,
  getQuestionStatus,
  getTagBadgeClass,
} from '../utils/examHelpers';
import { ContentRenderer, HighlightedText } from './ContentRenderer';
import { StatusToggle } from './StatusToggle';

interface QuestionsViewProps {
  data: ExamData;
  disciplineCode: string;
  selectedQuestionId: string | null;
  onGoHome: () => void;
  onSelectQuestion: (id: string | null) => void;
  questionStatuses: Record<string, QuestionStatus>;
  onSetStatus: (id: string, status: QuestionStatus) => void;
  onCycleStatus: (id: string) => void;
  onOpenTopic: (topicId: string, highlightQuery?: string) => void;
  onOpenRandomQuiz: () => void;
  fontSize: FontSizeOption;
  onDecreaseFont: () => void;
  onIncreaseFont: () => void;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  highlightQuery?: string;
  onClearHighlight: () => void;
  isModalOpen: boolean;
  onRegisterScrollRef?: (ref: React.RefObject<HTMLElement | null>) => void;
}

const STATUS_FILTER_OPTIONS: Array<{ id: LearnStatusFilter; label: string }> = [
  { id: 'all', label: 'Все' },
  { id: 'none', label: 'Новые' },
  { id: 'learning', label: 'Повторить' },
  { id: 'mastered', label: 'Знаю' },
];

const THREE_STATE_OPTIONS: Array<{ id: QuestionStatus; label: string; short: string }> = [
  { id: 'none', label: 'Не учил', short: 'Не учил' },
  { id: 'learning', label: 'Повторить', short: 'Повт.' },
  { id: 'mastered', label: 'Знаю отлично', short: 'Знаю' },
];

export const QuestionsView: React.FC<QuestionsViewProps> = ({
  data,
  disciplineCode,
  selectedQuestionId,
  onGoHome,
  onSelectQuestion,
  questionStatuses,
  onSetStatus,
  onCycleStatus,
  onOpenTopic,
  onOpenRandomQuiz,
  fontSize,
  onDecreaseFont,
  onIncreaseFont,
  focusMode,
  onToggleFocusMode,
  highlightQuery,
  onClearHighlight,
  isModalOpen,
  onRegisterScrollRef,
}) => {
  const [category, setCategory] = useState<string>('all');
  const [priorityOnly, setPriorityOnly] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<LearnStatusFilter>('all');
  const [mobileDetailOpen, setMobileDetailOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? Boolean(selectedQuestionId && window.location.pathname.includes('/tickets/')) : false,
  );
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
        status: statusFilter,
        questionStatuses,
      }),
    [data.questions, category, priorityOnly, statusFilter, questionStatuses],
  );

  useEffect(() => {
    setActiveTopicFilter('all');
    readerPaneRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [selectedQuestionId]);

  const lastSelectedRef = useRef<string | null>(selectedQuestionId);
  useEffect(() => {
    if (selectedQuestionId && selectedQuestionId !== lastSelectedRef.current) {
      if (window.innerWidth < 1024) {
        setMobileDetailOpen(true);
      }
      lastSelectedRef.current = selectedQuestionId;
    }
  }, [selectedQuestionId]);

  useEffect(() => {
    if (filteredQuestions.length === 0) return;
    const stillVisible = filteredQuestions.some((q) => q.id === selectedQuestionId);
    if ((!stillVisible || !selectedQuestionId) && window.innerWidth >= 1024) {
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
    if (!selectedQuestion) return -1;
    return filteredQuestions.findIndex((q) => q.id === selectedQuestion.id);
  }, [filteredQuestions, selectedQuestion]);

  const prevQuestion = selectedIndex > 0 ? filteredQuestions[selectedIndex - 1] : null;
  const nextQuestion =
    selectedIndex >= 0 && selectedIndex < filteredQuestions.length - 1
      ? filteredQuestions[selectedIndex + 1]
      : null;

  const relatedTopics = useMemo(() => {
    if (!selectedQuestion) return [];
    return selectedQuestion.relatedTopicIds
      .map((id) => topicMap.get(id))
      .filter((t): t is ExamTopic => Boolean(t));
  }, [selectedQuestion, topicMap]);

  const visibleTopics = useMemo(() => {
    if (activeTopicFilter === 'all') return relatedTopics;
    return relatedTopics.filter((t) => t.id === activeTopicFilter);
  }, [relatedTopics, activeTopicFilter]);

  // Combined TOC for the right context rail on 2K (≥1800px)
  const answerTocItems = useMemo(() => {
    if (!selectedQuestion) return [];
    const all: Array<{ id: string; text: string; level: 1 | 2 }> = [];
    for (const topic of visibleTopics) {
      const items = extractTopicToc(topic.blocks, `q-${selectedQuestion.id}-${topic.id}`);
      all.push(...items);
    }
    return all;
  }, [selectedQuestion, visibleTopics]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isModalOpen) return;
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

  const handleRowClick = (question: ExamQuestion) => {
    onSelectQuestion(question.id);
    if (highlightQuery) onClearHighlight();
    if (window.innerWidth < 1024) {
      setMobileDetailOpen(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const scrollToHeading = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const resetFilters = () => {
    setCategory('all');
    setPriorityOnly(false);
    setStatusFilter('all');
  };

  const hasActiveFilters = category !== 'all' || priorityOnly || statusFilter !== 'all';
  const currentStatus: QuestionStatus = selectedQuestion
    ? getQuestionStatus(questionStatuses, selectedQuestion.id)
    : 'none';
  const currentStatusIdx = THREE_STATE_OPTIONS.findIndex((o) => o.id === currentStatus);

  return (
    <section
      aria-label="Экзаменационные билеты"
      className="animate-page-in mx-auto flex w-full max-w-[2000px] flex-1 flex-col lg:h-[calc(100vh-56px)] lg:flex-row lg:overflow-hidden"
    >
      {/* Left Column: compact 2-row filters + dense hairline-divided feed */}
      <aside
        aria-label="Список билетов и фильтры"
        className={`${mobileDetailOpen ? 'hidden lg:flex' : 'flex'} ${
          focusMode ? 'lg:hidden' : 'lg:w-[360px] xl:w-[388px] 2xl:w-[420px]'
        } shrink-0 flex-col border-white/[0.08] bg-[#040814]/60 backdrop-blur-md lg:h-full lg:border-r`}
      >
        <div className="space-y-2 border-b border-white/[0.08] px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Фильтр по категории"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="obs-select h-9 min-w-0 flex-1 rounded-lg px-2.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
            >
              <option value="all">Все категории ({data.questions.length})</option>
              {data.categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setPriorityOnly((prev) => !prev)}
              aria-pressed={priorityOnly}
              aria-label="Только приоритетные билеты"
              title="Показать только приоритетные билеты"
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 active:scale-[0.96] ${
                priorityOnly
                  ? 'border-amber-400/45 bg-amber-400/15 text-amber-300'
                  : 'border-white/[0.1] bg-white/[0.03] text-[#94A3B8] hover:border-amber-400/35 hover:text-amber-300'
              }`}
            >
              <Star
                className={`h-4 w-4 ${priorityOnly ? 'fill-amber-300' : ''}`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={onOpenRandomQuiz}
              aria-label="Случайный билет"
              title="Запустить тренажёр: случайный билет"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-400/25 bg-sky-400/[0.08] text-sky-300 transition-colors hover:border-sky-400/45 hover:bg-sky-400/16 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.96]"
            >
              <Dices className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Фильтр по статусу"
              className="grid flex-1 grid-cols-4 rounded-lg border border-white/[0.08] bg-white/[0.025] p-0.5"
            >
              {STATUS_FILTER_OPTIONS.map((opt) => {
                const active = statusFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusFilter(opt.id)}
                    aria-pressed={active}
                    className={`min-h-[30px] rounded-md px-1.5 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
                      active
                        ? opt.id === 'mastered'
                          ? 'bg-emerald-500/18 text-emerald-300'
                          : opt.id === 'learning'
                            ? 'bg-amber-500/18 text-amber-300'
                            : 'bg-white/[0.12] text-[#F8FAFC]'
                        : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                aria-label="Сбросить фильтры"
                title="Сбросить фильтры"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#94A3B8] hover:bg-white/[0.06] hover:text-sky-300"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Dense hairline-divided ticket feed */}
        <div className="space-scroll flex-1 overflow-y-auto pb-24 lg:pb-6">
          {filteredQuestions.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="text-sm font-medium text-[#F8FAFC]">Билеты не найдены</p>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Измените категорию или статус фильтра.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.05] px-4 text-xs font-medium text-[#F8FAFC] hover:bg-white/[0.09]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Сбросить</span>
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.06]" aria-label="Список билетов">
              {filteredQuestions.map((question) => {
                const isSelected = selectedQuestion?.id === question.id;
                const qStatus = getQuestionStatus(questionStatuses, question.id);
                return (
                  <li key={question.id}>
                    <div
                      className={`group relative flex items-center gap-1 px-2 py-0.5 transition-colors ${
                        isSelected ? 'bg-sky-400/[0.09]' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="absolute top-0 bottom-0 left-0 w-[2px] bg-sky-400"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => handleRowClick(question)}
                        className="flex min-h-[44px] min-w-0 flex-1 items-start gap-2.5 rounded-lg px-2 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
                      >
                        <span
                          className={`mt-0.5 shrink-0 font-mono text-xs font-semibold tabular-nums ${
                            qStatus === 'mastered'
                              ? 'text-emerald-400'
                              : qStatus === 'learning'
                                ? 'text-amber-400'
                                : isSelected
                                  ? 'text-sky-300'
                                  : 'text-[#94A3B8]'
                          }`}
                        >
                          {formatQuestionNumber(question.number)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={`line-clamp-2 text-[13px] leading-[1.35] ${
                              isSelected
                                ? 'font-medium text-[#F8FAFC]'
                                : 'text-[#E2E8F0]/90 group-hover:text-[#F8FAFC]'
                            }`}
                          >
                            {question.title}
                          </span>
                          {question.isPriority && (
                            <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-amber-300">
                              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                              <span>{question.priorityTag ?? 'Приоритет'}</span>
                            </span>
                          )}
                        </span>
                      </button>

                      <StatusToggle
                        status={qStatus}
                        onCycle={() => onCycleStatus(question.id)}
                        ariaLabel={`Статус билета ${formatQuestionNumber(question.number)}`}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* Center Column: calm glass document reading space */}
      <article
        ref={readerPaneRef}
        aria-label={
          selectedQuestion
            ? `Ответ на билет ${formatQuestionNumber(selectedQuestion.number)}`
            : 'Просмотр билета'
        }
        className={`${
          mobileDetailOpen ? 'block' : 'hidden lg:block'
        } space-scroll min-w-0 flex-1 pb-28 lg:h-full lg:overflow-y-auto lg:pb-16`}
      >
        {/* Mobile sticky reader bar (flush directly under 52px mobile header) */}
        <div className="obs-glass-strong sticky top-[52px] z-20 flex items-center justify-between gap-2 border-b border-white/[0.08] px-3 py-1.5 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileDetailOpen(false)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-sky-300 active:scale-[0.97]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Билеты</span>
          </button>

          <div className="flex items-center gap-1">
            {selectedQuestion && (
              <div
                role="group"
                aria-label="Статус знания билета"
                className="flex items-center rounded-lg border border-white/[0.08] bg-white/[0.03] p-0.5"
              >
                {THREE_STATE_OPTIONS.map((opt) => {
                  const active = currentStatus === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetStatus(selectedQuestion.id, opt.id)}
                      aria-pressed={active}
                      className={`min-h-[34px] rounded-md px-2 text-[11px] font-medium transition-colors ${
                        active
                          ? opt.id === 'mastered'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : opt.id === 'learning'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-white/[0.12] text-[#F8FAFC]'
                          : 'text-[#94A3B8]'
                      }`}
                    >
                      {opt.short}
                    </button>
                  );
                })}
              </div>
            )}
            <button
              type="button"
              onClick={onDecreaseFont}
              disabled={fontSize === 'sm'}
              aria-label="Уменьшить шрифт"
              className="hidden h-9 w-9 items-center justify-center rounded-lg text-xs text-[#E2E8F0] disabled:opacity-35 sm:inline-flex"
            >
              A−
            </button>
            <button
              type="button"
              onClick={onIncreaseFont}
              disabled={fontSize === 'lg'}
              aria-label="Увеличить шрифт"
              className="hidden h-9 w-9 items-center justify-center rounded-lg text-xs font-semibold text-[#E2E8F0] disabled:opacity-35 sm:inline-flex"
            >
              A+
            </button>
          </div>
        </div>

        <div
          className={`mx-auto w-full px-4 pt-5 sm:px-7 lg:px-10 lg:pt-8 ${
            focusMode ? 'max-w-4xl' : 'max-w-4xl'
          }`}
        >
          {!selectedQuestion ? (
            <div className="py-20 text-center">
              <p className="text-sm text-[#94A3B8]">
                Выберите билет из списка, чтобы открыть конспект.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop Breadcrumbs */}
              <div className="mb-4 hidden items-center gap-1.5 text-xs text-[#94A3B8] lg:flex">
                <button type="button" onClick={onGoHome} className="hover:text-sky-300">
                  Главная
                </button>
                <span className="text-white/20">/</span>
                <span>{disciplineCode}</span>
                <span className="text-white/20">/</span>
                <span className="font-mono text-sky-300">
                  Билет #{formatQuestionNumber(selectedQuestion.number)}
                </span>
              </div>

              {highlightQuery && (
                <div className="mb-5 flex items-center justify-between gap-2 rounded-lg border border-sky-400/25 bg-sky-400/[0.08] px-3 py-2 text-xs text-sky-200">
                  <span className="truncate">
                    Поиск: <strong className="font-semibold text-[#F8FAFC]">«{highlightQuery}»</strong>
                  </span>
                  <button
                    type="button"
                    onClick={onClearHighlight}
                    aria-label="Снять подсветку поиска"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-white/10"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* Calm document header */}
              <header className="border-b border-white/[0.08] pb-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <span className="font-mono text-sm font-semibold text-sky-300 tabular-nums">
                      БИЛЕТ {formatQuestionNumber(selectedQuestion.number)}
                    </span>
                    <span aria-hidden="true" className="text-white/20">
                      /
                    </span>
                    <span className="text-[#94A3B8]">{selectedQuestion.category}</span>
                    {selectedQuestion.isPriority && (
                      <span className="inline-flex items-center gap-1 rounded border border-amber-400/25 bg-amber-400/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-300">
                        <Star className="h-2.5 w-2.5 fill-amber-300" aria-hidden="true" />
                        <span>{selectedQuestion.priorityTag ?? 'Приоритет'}</span>
                      </span>
                    )}
                  </div>

                  {/* Desktop Focus Mode button */}
                  <button
                    type="button"
                    onClick={onToggleFocusMode}
                    aria-pressed={focusMode}
                    aria-label={focusMode ? 'Выйти из режима фокуса' : 'Включить режим фокуса'}
                    title="Режим фокуса (клавиша F)"
                    className={`hidden h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 lg:inline-flex ${
                      focusMode
                        ? 'border-sky-400/35 bg-sky-400/12 text-sky-200'
                        : 'border-white/[0.09] bg-white/[0.03] text-[#94A3B8] hover:border-white/20 hover:text-[#F8FAFC]'
                    }`}
                  >
                    {focusMode ? (
                      <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{focusMode ? 'Показать панели' : 'Фокус'}</span>
                    <kbd className="rounded bg-white/[0.06] px-1 font-mono text-[10px] text-[#94A3B8]">
                      F
                    </kbd>
                  </button>
                </div>

                <h1 className="font-display mt-3.5 text-xl leading-[1.25] font-semibold tracking-tight text-[#F8FAFC] sm:text-[28px] text-balance">
                  <HighlightedText text={selectedQuestion.title} query={highlightQuery} />
                </h1>

                {/* Desktop sliding 3-position status control (mobile uses sticky bar) */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 lg:mt-5">
                  <div
                    role="group"
                    aria-label="Оценка знания билета"
                    className="relative hidden rounded-xl border border-white/[0.09] bg-white/[0.025] p-0.5 lg:inline-grid lg:grid-cols-3"
                  >
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-[9px] transition-all duration-200 ${
                        currentStatus === 'mastered'
                          ? 'bg-emerald-500/20'
                          : currentStatus === 'learning'
                            ? 'bg-amber-500/20'
                            : 'bg-white/[0.11]'
                      }`}
                      style={{
                        width: 'calc((100% - 4px) / 3)',
                        transform: `translateX(${Math.max(0, currentStatusIdx) * 100}%)`,
                        transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    />
                    {THREE_STATE_OPTIONS.map((opt) => {
                      const active = currentStatus === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSetStatus(selectedQuestion.id, opt.id)}
                          aria-pressed={active}
                          className={`relative z-10 min-h-[36px] rounded-[9px] px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97] ${
                            active
                              ? opt.id === 'mastered'
                                ? 'text-emerald-300'
                                : opt.id === 'learning'
                                  ? 'text-amber-300'
                                  : 'text-[#F8FAFC]'
                              : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <span className="font-mono text-xs tabular-nums text-[#94A3B8]">
                    Тем в ответе: {relatedTopics.length}
                  </span>
                </div>
              </header>

              {/* Minimal underline sub-tabs for multi-topic questions */}
              {relatedTopics.length > 1 && (
                <div
                  role="group"
                  aria-label="Темы ответа"
                  className="no-scrollbar mt-4 flex items-center gap-4 overflow-x-auto border-b border-white/[0.07]"
                >
                  <button
                    type="button"
                    onClick={() => setActiveTopicFilter('all')}
                    className={`relative shrink-0 pb-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      activeTopicFilter === 'all'
                        ? 'text-sky-300'
                        : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                    }`}
                  >
                    Все темы ({relatedTopics.length})
                    {activeTopicFilter === 'all' && (
                      <span
                        aria-hidden="true"
                        className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-sky-400"
                      />
                    )}
                  </button>
                  {relatedTopics.map((topic) => {
                    const active = activeTopicFilter === topic.id;
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => setActiveTopicFilter(topic.id)}
                        className={`relative max-w-[260px] shrink-0 truncate pb-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                          active ? 'text-sky-300' : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                        }`}
                      >
                        {topic.tags[0] ? `${topic.tags[0]} · ` : ''}
                        {topic.title}
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-sky-400"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Topic prose flow */}
              <div className="mt-6 space-y-12">
                {visibleTopics.length === 0 ? (
                  <p className="text-sm text-[#94A3B8]">
                    К этому билету пока не привязаны темы конспекта.
                  </p>
                ) : (
                  visibleTopics.map((topic, idx) => (
                    <section
                      key={topic.id}
                      className={idx > 0 ? 'border-t border-white/[0.08] pt-8' : ''}
                    >
                      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-medium text-sky-300 tabular-nums">
                              ТЕМА {String(topic.order).padStart(2, '0')}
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
                          <p className="mt-1 text-xs text-[#94A3B8]">{topic.subtitle}</p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenTopic(topic.id, highlightQuery)}
                          className="inline-flex min-h-[34px] shrink-0 items-center gap-1 self-start text-xs font-medium text-[#94A3B8] transition-colors hover:text-sky-300"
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
                    </section>
                  ))
                )}
              </div>

              {/* Clean Prev / Next pagination */}
              <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-6">
                <button
                  type="button"
                  disabled={!prevQuestion}
                  onClick={() => prevQuestion && onSelectQuestion(prevQuestion.id)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.09] bg-white/[0.03] px-4 py-2 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-white/25 hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-35 sm:text-sm"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {prevQuestion
                      ? `Билет №${formatQuestionNumber(prevQuestion.number)}`
                      : 'Предыдущий'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!nextQuestion}
                  onClick={() => nextQuestion && onSelectQuestion(nextQuestion.id)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-sky-400/30 bg-sky-400/12 px-4 py-2 text-xs font-medium text-sky-200 transition-colors hover:border-sky-400/45 hover:bg-sky-400/18 disabled:cursor-not-allowed disabled:opacity-35 sm:text-sm"
                >
                  <span>
                    {nextQuestion
                      ? `Билет №${formatQuestionNumber(nextQuestion.number)}`
                      : 'Следующий'}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              </footer>
            </>
          )}
        </div>
      </article>

      {/* Right Context Rail (3-column 2K workstation >= 1800px; hidden in Focus Mode) */}
      {selectedQuestion && !focusMode && (
        <aside
          aria-label="Контекстная панель билета"
          className="space-scroll hidden h-full w-[300px] shrink-0 flex-col overflow-y-auto border-l border-white/[0.08] bg-[#040814]/45 px-5 py-6 backdrop-blur-md min-[1800px]:flex"
        >
          <div>
            <p className="font-mono text-[11px] font-medium tracking-wider text-[#94A3B8] uppercase">
              Навигация · Билет #{formatQuestionNumber(selectedQuestion.number)}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!prevQuestion}
                onClick={() => prevQuestion && onSelectQuestion(prevQuestion.id)}
                className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-white/[0.09] bg-white/[0.03] px-2 text-xs font-medium text-[#E2E8F0] hover:bg-white/[0.07] disabled:opacity-35"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Пред.</span>
              </button>
              <button
                type="button"
                disabled={!nextQuestion}
                onClick={() => nextQuestion && onSelectQuestion(nextQuestion.id)}
                className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-sky-400/25 bg-sky-400/10 px-2 text-xs font-medium text-sky-200 hover:bg-sky-400/18 disabled:opacity-35"
              >
                <span>След.</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenRandomQuiz}
              className="mt-2.5 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-sky-400/25 bg-sky-400/[0.08] px-3 text-xs font-medium text-sky-200 transition-colors hover:bg-sky-400/16"
            >
              <Dices className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Случайный билет</span>
            </button>
          </div>

          <div className="mt-6 border-t border-white/[0.08] pt-5">
            <p className="font-mono text-[11px] font-medium tracking-wider text-[#94A3B8] uppercase">
              Связанные темы ({relatedTopics.length})
            </p>
            <ul className="mt-2.5 space-y-1">
              {relatedTopics.map((topic) => (
                <li key={topic.id}>
                  <button
                    type="button"
                    onClick={() => onOpenTopic(topic.id)}
                    className="flex w-full items-start justify-between gap-2 rounded-lg px-2 py-2 text-left text-xs leading-snug text-[#E2E8F0] transition-colors hover:bg-white/[0.05] hover:text-sky-200"
                  >
                    <span className="line-clamp-2">
                      <span className="mr-1.5 font-mono text-sky-300">
                        {String(topic.order).padStart(2, '0')}
                      </span>
                      {topic.title}
                    </span>
                    <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-[#94A3B8]" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {answerTocItems.length > 0 && (
            <div className="mt-6 border-t border-white/[0.08] pt-5">
              <div className="mb-2.5 flex items-center gap-1.5 font-mono text-[11px] font-medium tracking-wider text-[#94A3B8] uppercase">
                <List className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                <span>Содержание</span>
              </div>
              <ul className="space-y-0.5 border-l border-white/[0.08]">
                {answerTocItems.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => scrollToHeading(item.id)}
                      className={`w-full py-1.5 text-left text-xs leading-snug transition-colors hover:text-sky-200 ${
                        item.level === 2
                          ? 'pl-5 text-[#94A3B8]'
                          : 'pl-3 font-medium text-[#E2E8F0]'
                      }`}
                    >
                      {item.text}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      )}
    </section>
  );
};
