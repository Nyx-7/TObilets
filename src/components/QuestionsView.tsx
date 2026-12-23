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
import { APP_NAME } from '../config/brand';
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
  cleanTopicSubtitle,
  countQuestionStatuses,
  extractTopicToc,
  filterQuestions,
  formatQuestionNumber,
  getQuestionStatus,
  getTagBadgeClass,
} from '../utils/examHelpers';
import { ContentRenderer, HighlightedText } from './ContentRenderer';
import { FontSizeControl } from './FontSizeControl';
import { StatusToggle } from './StatusToggle';

interface QuestionsViewProps {
  data: ExamData;
  disciplineCode: string;
  selectedQuestionId: string | null;
  onGoHome: () => void;
  onGoDisciplineRoot: () => void;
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
  onReadProgressChange?: (progress: number | null) => void;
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
  onGoDisciplineRoot,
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
  onReadProgressChange,
}) => {
  const [category, setCategory] = useState<string>('all');
  const [priorityOnly, setPriorityOnly] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<LearnStatusFilter>('all');
  const [mobileDetailOpen, setMobileDetailOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? Boolean(selectedQuestionId && window.location.pathname.includes('/tickets/')) : false,
  );
  const [activeTopicFilter, setActiveTopicFilter] = useState<string>('all');
  const [readProgress, setReadProgress] = useState<number>(0);
  const readerPaneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onRegisterScrollRef?.(readerPaneRef);
  }, [onRegisterScrollRef]);

  const progressCounts = useMemo(
    () => countQuestionStatuses(data.questions, questionStatuses),
    [data.questions, questionStatuses],
  );
  const masteredRatio =
    progressCounts.total > 0 ? Math.min(1, progressCounts.mastered / progressCounts.total) : 0;
  const learningRatio =
    progressCounts.total > 0
      ? Math.min(1 - masteredRatio, progressCounts.learning / progressCounts.total)
      : 0;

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

  const lastProgressRef = useRef<number | null>(null);

  useEffect(() => {
    setActiveTopicFilter('all');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [selectedQuestionId]);

  useEffect(() => {
    const updateProgress = () => {
      const isMobileList = window.innerWidth < 1024 && !mobileDetailOpen;
      if (isMobileList || !selectedQuestionId) {
        if (lastProgressRef.current !== null) {
          lastProgressRef.current = null;
          setReadProgress(0);
          onReadProgressChange?.(null);
        }
        return;
      }
      const paneEl = readerPaneRef.current;
      const paneTop = paneEl ? paneEl.scrollTop : 0;
      const paneMax = paneEl ? paneEl.scrollHeight - paneEl.clientHeight : 0;
      const docMax = document.documentElement.scrollHeight - window.innerHeight;
      const value =
        paneMax > 20 && paneTop > 0
          ? Math.min(1, Math.max(0, paneTop / paneMax))
          : docMax > 0
            ? Math.min(1, Math.max(0, window.scrollY / docMax))
            : 0;

      const prev = lastProgressRef.current;
      if (prev === null || Math.abs(value - prev) > 0.002 || (value === 0 && prev !== 0) || (value === 1 && prev !== 1)) {
        lastProgressRef.current = value;
        setReadProgress(value);
        onReadProgressChange?.(value);
      }
    };
    updateProgress();
    const paneEl = readerPaneRef.current;
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress, { passive: true });
    paneEl?.addEventListener('scroll', updateProgress, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateProgress);
      window.removeEventListener('resize', updateProgress);
      paneEl?.removeEventListener('scroll', updateProgress);
    };
  }, [selectedQuestionId, activeTopicFilter, mobileDetailOpen, onReadProgressChange]);

  useEffect(() => {
    return () => {
      onReadProgressChange?.(null);
    };
  }, [onReadProgressChange]);

  const lastSelectedRef = useRef<string | null>(selectedQuestionId);
  useEffect(() => {
    if (selectedQuestionId && selectedQuestionId !== lastSelectedRef.current) {
      if (window.innerWidth < 1024) {
        setMobileDetailOpen(true);
      }
      lastSelectedRef.current = selectedQuestionId;
    } else if (!selectedQuestionId) {
      setMobileDetailOpen(false);
      lastSelectedRef.current = null;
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

  const directBlocks = useMemo(
    () => (selectedQuestion?.blocks && selectedQuestion.blocks.length > 0 ? selectedQuestion.blocks : []),
    [selectedQuestion],
  );
  const hasDirectBlocks = directBlocks.length > 0;

  const directHeadingCount = useMemo(
    () => directBlocks.filter((b) => b.type === 'h1').length,
    [directBlocks],
  );

  const answerTocItems = useMemo(() => {
    if (!selectedQuestion) return [];
    const all: Array<{ id: string; text: string; level: 1 | 2 }> = [];
    if (hasDirectBlocks) {
      all.push(...extractTopicToc(directBlocks, `q-${selectedQuestion.id}-direct`));
    }
    for (const topic of visibleTopics) {
      const items = extractTopicToc(topic.blocks, `q-${selectedQuestion.id}-${topic.id}`);
      all.push(...items);
    }
    return all;
  }, [selectedQuestion, hasDirectBlocks, directBlocks, visibleTopics]);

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
      className="animate-page-in mx-auto flex w-full max-w-[1920px] flex-1 flex-col lg:flex-row"
    >
      {/* Left Column: sticky ticket list + 0/48 progress gauge + filters */}
      <aside
        aria-label="Список билетов и фильтры"
        className={`${mobileDetailOpen ? 'hidden lg:flex' : 'flex'} ${
          focusMode ? 'lg:hidden' : 'lg:w-[300px] xl:w-[336px] 2xl:w-[380px]'
        } shrink-0 flex-col border-white/[0.08] bg-[#0C0C0F]/60 backdrop-blur-md lg:sticky lg:top-14 lg:h-[calc(100vh-56px)] lg:border-r`}
      >
        <div className="space-y-2.5 border-b border-white/[0.08] px-3 py-3">
          {/* Moved progress gauge from Navbar into Tickets tab */}
          <div
            className="rounded-lg border border-white/[0.08] bg-white/[0.025] px-2.5 py-2"
            title={`Знаю отлично: ${progressCounts.mastered} · Повторить: ${progressCounts.learning} · Всего: ${progressCounts.total}`}
            aria-label={`Выучено ${progressCounts.mastered}, повторить ${progressCounts.learning} из ${progressCounts.total}`}
          >
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#D4D4D8]">Прогресс по билетам</span>
              <span className="font-mono font-medium tabular-nums">
                <span className="text-[#34D399]">{progressCounts.mastered}</span>
                <span className="text-[#71717A]">/{progressCounts.total}</span>
                {progressCounts.learning > 0 && (
                  <span className="ml-1.5 text-[10px] text-[#EAB308]">
                    +{progressCounts.learning}
                  </span>
                )}
              </span>
            </div>
            <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.09]">
              <div
                className="h-full bg-[#34D399] transition-[width] duration-300"
                style={{ width: `${masteredRatio * 100}%` }}
              />
              <div
                className="h-full bg-[#EAB308] transition-[width] duration-300"
                style={{ width: `${learningRatio * 100}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <select
              aria-label="Фильтр по категории"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="obs-select h-9 min-w-0 flex-1 rounded-md px-2.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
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
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.96] ${
                priorityOnly
                  ? 'border-[#EAB308]/45 bg-[#EAB308]/15 text-[#EAB308]'
                  : 'border-white/[0.11] bg-white/[0.03] text-[#A1A1AA] hover:border-[#EAB308]/35 hover:text-[#EAB308]'
              }`}
            >
              <Star
                className={`h-4 w-4 ${priorityOnly ? 'fill-[#EAB308]' : ''}`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={onOpenRandomQuiz}
              aria-label="Случайный билет"
              title="Запустить тренажёр: случайный билет"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/[0.12] bg-white/[0.05] text-[#D4D4D8] transition-colors hover:border-white/[0.22] hover:bg-white/[0.10] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.96]"
            >
              <Dices className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Фильтр по статусу"
              className="grid flex-1 grid-cols-4 rounded-md border border-white/[0.08] bg-white/[0.025] p-0.5"
            >
              {STATUS_FILTER_OPTIONS.map((opt) => {
                const active = statusFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusFilter(opt.id)}
                    aria-pressed={active}
                    className={`min-h-[30px] rounded px-1.5 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
                      active
                        ? opt.id === 'mastered'
                          ? 'bg-[#34D399]/18 text-[#34D399]'
                          : opt.id === 'learning'
                            ? 'bg-[#EAB308]/18 text-[#EAB308]'
                            : 'bg-white/[0.11] text-[#FAFAFA]'
                        : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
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
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#A1A1AA] hover:bg-white/[0.06] hover:text-[#FAFAFA]"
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
              <p className="text-sm font-medium text-[#FAFAFA]">Билеты не найдены</p>
              <p className="mt-1 text-xs text-[#A1A1AA]">
                Измените категорию или статус фильтра.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-white/[0.12] bg-white/[0.06] px-4 text-xs font-medium text-[#FAFAFA] hover:bg-white/[0.11]"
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
                        isSelected ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="absolute top-0 bottom-0 left-0 w-[2px] bg-[#FAFAFA]"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => handleRowClick(question)}
                        className="flex min-h-[44px] min-w-0 flex-1 items-start gap-2.5 rounded-md px-2 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                      >
                        <span
                          className={`mt-0.5 shrink-0 font-mono text-xs font-medium tabular-nums ${
                            qStatus === 'mastered'
                              ? 'text-[#34D399]'
                              : qStatus === 'learning'
                                ? 'text-[#EAB308]'
                                : isSelected
                                  ? 'text-[#FAFAFA]'
                                  : 'text-[#71717A]'
                          }`}
                        >
                          {formatQuestionNumber(question.number)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={`line-clamp-2 text-[13px] leading-[1.35] ${
                              isSelected
                                ? 'font-medium text-[#FAFAFA]'
                                : 'text-[#D4D4D8] group-hover:text-[#FAFAFA]'
                            }`}
                          >
                            {question.title}
                          </span>
                          {question.isPriority && (
                            <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-[#EAB308]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#EAB308]" aria-hidden="true" />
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

      {/* Center Column: calm monochrome document reading space (natural window scroll) */}
      <article
        ref={readerPaneRef}
        aria-label={
          selectedQuestion
            ? `Ответ на билет ${formatQuestionNumber(selectedQuestion.number)}`
            : 'Просмотр билета'
        }
        className={`${
          mobileDetailOpen ? 'block' : 'hidden lg:block'
        } min-w-0 flex-1 pb-24 lg:pb-16`}
      >
        {/* Mobile sticky reader bar (flush directly under 52px/56px header) */}
        <div className="obs-header-glass sticky top-[52px] z-20 flex items-center justify-between gap-2 border-b border-white/[0.08] px-3 py-1.5 md:top-[56px] lg:hidden">
          <button
            type="button"
            onClick={() => {
              setMobileDetailOpen(false);
              onSelectQuestion(null);
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-2 text-sm font-medium text-[#FAFAFA] active:scale-[0.97]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Билеты</span>
          </button>

          <div className="flex items-center gap-1">
            {selectedQuestion && (
              <div
                role="group"
                aria-label="Статус знания билета"
                className="flex items-center rounded-md border border-white/[0.08] bg-white/[0.03] p-0.5"
              >
                {THREE_STATE_OPTIONS.map((opt) => {
                  const active = currentStatus === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetStatus(selectedQuestion.id, opt.id)}
                      aria-pressed={active}
                      className={`min-h-[34px] rounded px-2 text-[11px] font-medium transition-colors ${
                        active
                          ? opt.id === 'mastered'
                            ? 'bg-[#34D399]/20 text-[#34D399]'
                            : opt.id === 'learning'
                              ? 'bg-[#EAB308]/20 text-[#EAB308]'
                              : 'bg-white/[0.12] text-[#FAFAFA]'
                          : 'text-[#A1A1AA]'
                      }`}
                    >
                      {opt.short}
                    </button>
                  );
                })}
              </div>
            )}
            <FontSizeControl
              fontSize={fontSize}
              onDecrease={onDecreaseFont}
              onIncrease={onIncreaseFont}
              compact
            />
          </div>
        </div>

        <div className="mx-auto w-full max-w-[920px] px-4 pt-5 sm:px-7 lg:px-10 lg:pt-7 2xl:max-w-[1040px]">
          {!selectedQuestion ? (
            <div className="py-20 text-center">
              <p className="text-sm text-[#A1A1AA]">
                Выберите билет из списка, чтобы открыть конспект.
              </p>
            </div>
          ) : (
            <>
              {/* Clickable Breadcrumbs */}
              <nav
                aria-label="Хлебные крошки"
                className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-[#A1A1AA]"
              >
                <button
                  type="button"
                  onClick={onGoHome}
                  className="cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
                >
                  {APP_NAME}
                </button>
                <span className="text-white/20">/</span>
                <button
                  type="button"
                  onClick={onGoDisciplineRoot}
                  className="cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
                >
                  {disciplineCode}
                </button>
                <span className="text-white/20">/</span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileDetailOpen(false);
                    onSelectQuestion(null);
                  }}
                  className="cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4 lg:hidden"
                >
                  Билеты
                </button>
                <span className="hidden lg:inline">Билеты</span>
                <span className="text-white/20">/</span>
                <span className="font-mono text-[#E4E4E7] tabular-nums">
                  Билет #{formatQuestionNumber(selectedQuestion.number)}
                </span>
              </nav>

              {highlightQuery && (
                <div className="mb-5 flex items-center justify-between gap-2 rounded-md border border-white/[0.14] bg-white/[0.05] px-3 py-2 text-xs text-[#D4D4D8]">
                  <span className="truncate">
                    Поиск: <strong className="font-semibold text-[#FAFAFA]">«{highlightQuery}»</strong>
                  </span>
                  <button
                    type="button"
                    onClick={onClearHighlight}
                    aria-label="Снять подсветку поиска"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded hover:bg-white/10"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* Calm document header */}
              <header className="border-b border-white/[0.08] pb-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <span className="font-mono text-sm font-semibold text-[#FAFAFA] tabular-nums">
                      БИЛЕТ {formatQuestionNumber(selectedQuestion.number)}
                    </span>
                    <span aria-hidden="true" className="text-white/20">
                      /
                    </span>
                    <span className="text-[#A1A1AA]">{selectedQuestion.category}</span>
                    {selectedQuestion.isPriority && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#EAB308]/30 bg-[#EAB308]/10 px-1.5 py-0.5 text-[11px] font-medium text-[#EAB308]">
                        <Star className="h-2.5 w-2.5 fill-[#EAB308]" aria-hidden="true" />
                        <span>{selectedQuestion.priorityTag ?? 'Приоритет'}</span>
                      </span>
                    )}
                  </div>

                  {/* Desktop reading controls: FontSize + Focus Mode */}
                  <div className="hidden items-center gap-2 lg:flex">
                    <FontSizeControl
                      fontSize={fontSize}
                      onDecrease={onDecreaseFont}
                      onIncrease={onIncreaseFont}
                    />
                    <button
                      type="button"
                      onClick={onToggleFocusMode}
                      aria-pressed={focusMode}
                      aria-label={focusMode ? 'Выйти из режима фокуса' : 'Включить режим фокуса'}
                      title="Режим фокуса (клавиша F)"
                      className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
                        focusMode
                          ? 'border-white/[0.20] bg-white/[0.10] text-[#FAFAFA]'
                          : 'border-white/[0.11] bg-white/[0.03] text-[#A1A1AA] hover:border-white/[0.20] hover:text-[#FAFAFA]'
                      }`}
                    >
                      {focusMode ? (
                        <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{focusMode ? 'Показать панели' : 'Фокус'}</span>
                      <kbd className="rounded bg-white/[0.06] px-1 font-mono text-[10px] text-[#71717A]">
                        F
                      </kbd>
                    </button>
                  </div>
                </div>

                <h1 className="font-display mt-3.5 text-xl leading-[1.25] font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-[28px] text-balance">
                  <HighlightedText text={selectedQuestion.title} query={highlightQuery} />
                </h1>

                {/* Desktop sliding 3-position status control (mobile uses sticky bar) */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 lg:mt-5">
                  <div
                    role="group"
                    aria-label="Оценка знания билета"
                    className="relative hidden rounded-lg border border-white/[0.09] bg-white/[0.025] p-0.5 lg:inline-grid lg:grid-cols-3"
                  >
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-md transition-all duration-200 ${
                        currentStatus === 'mastered'
                          ? 'bg-[#34D399]/20'
                          : currentStatus === 'learning'
                            ? 'bg-[#EAB308]/20'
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
                          className={`relative z-10 min-h-[34px] rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.97] ${
                            active
                              ? opt.id === 'mastered'
                                ? 'text-[#34D399]'
                                : opt.id === 'learning'
                                  ? 'text-[#EAB308]'
                                  : 'text-[#FAFAFA]'
                              : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {relatedTopics.length > 0 ? (
                    <span className="font-mono text-xs tabular-nums text-[#71717A]">
                      Тем в ответе: {relatedTopics.length}
                    </span>
                  ) : hasDirectBlocks && directHeadingCount > 1 ? (
                    <span className="font-mono text-xs tabular-nums text-[#71717A]">
                      Вопросов в билете: {directHeadingCount}
                    </span>
                  ) : null}
                </div>
              </header>

              {/* Minimal underline sub-tabs for multi-topic questions */}
              {relatedTopics.length > 1 && (
                <div
                  role="group"
                  aria-label="Темы ответа"
                  className="no-scrollbar mt-4 flex items-center gap-4 overflow-x-auto border-b border-white/[0.08]"
                >
                  <button
                    type="button"
                    onClick={() => setActiveTopicFilter('all')}
                    className={`relative shrink-0 pb-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      activeTopicFilter === 'all'
                        ? 'text-[#FAFAFA]'
                        : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                    }`}
                  >
                    Все темы ({relatedTopics.length})
                    {activeTopicFilter === 'all' && (
                      <span
                        aria-hidden="true"
                        className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-[#FAFAFA]"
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
                          active ? 'text-[#FAFAFA]' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                        }`}
                      >
                        {topic.tags[0] ? `${topic.tags[0]} · ` : ''}
                        {topic.title}
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-[#FAFAFA]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Answer prose flow (direct question.blocks and/or linked topics) */}
              <div className="mt-6 space-y-12">
                {!hasDirectBlocks && visibleTopics.length === 0 ? (
                  <p className="text-sm text-[#A1A1AA]">
                    К этому билету пока не добавлен текст ответа.
                  </p>
                ) : (
                  <>
                    {hasDirectBlocks && (
                      <section aria-label="Текст ответа на билет">
                        <ContentRenderer
                          key={selectedQuestion.id}
                          blocks={directBlocks}
                          idPrefix={`q-${selectedQuestion.id}-direct`}
                          fontSize={fontSize}
                          highlightQuery={highlightQuery}
                        />
                      </section>
                    )}

                    {visibleTopics.map((topic, idx) => (
                      <section
                        key={topic.id}
                        className={hasDirectBlocks || idx > 0 ? 'border-t border-white/[0.08] pt-8' : ''}
                      >
                        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono font-medium text-[#D4D4D8] tabular-nums">
                                ТЕМА {String(topic.order).padStart(2, '0')}
                              </span>
                              {topic.tags.map((tag) => (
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
                            <p className="mt-1 text-xs text-[#A1A1AA]">
                              {cleanTopicSubtitle(topic.subtitle)}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => onOpenTopic(topic.id, highlightQuery)}
                            className="inline-flex min-h-[34px] shrink-0 items-center gap-1 self-start text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#FAFAFA]"
                          >
                            <span>Открыть тему</span>
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <ContentRenderer
                          key={`${selectedQuestion.id}-${topic.id}`}
                          blocks={topic.blocks}
                          idPrefix={`q-${selectedQuestion.id}-${topic.id}`}
                          fontSize={fontSize}
                          highlightQuery={highlightQuery}
                        />
                      </section>
                    ))}
                  </>
                )}
              </div>

              {/* Clean Prev / Next pagination */}
              <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-6">
                <button
                  type="button"
                  disabled={!prevQuestion}
                  onClick={() => prevQuestion && onSelectQuestion(prevQuestion.id)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-white/[0.11] bg-white/[0.04] px-4 py-2 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-white/[0.20] hover:bg-white/[0.08] hover:text-[#FAFAFA] disabled:cursor-not-allowed disabled:opacity-35 sm:text-sm"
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
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-md bg-[#FAFAFA] px-4 py-2 text-xs font-medium text-[#09090B] transition-colors hover:bg-[#E4E4E7] disabled:cursor-not-allowed disabled:opacity-35 sm:text-sm"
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

      {/* Right Context Rail: sticky below navbar matching TopicsView (hidden in Focus Mode) */}
      {selectedQuestion && !focusMode && (
        <aside
          aria-label="Контекстная панель билета"
          className="space-scroll hidden w-[276px] shrink-0 flex-col overflow-y-auto border-l border-white/[0.08] bg-[#0C0C0F]/45 px-5 py-6 backdrop-blur-md xl:sticky xl:top-14 xl:flex xl:h-[calc(100vh-56px)] 2xl:w-[310px]"
        >
          <div>
            <p className="font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
              Навигация · Билет #{formatQuestionNumber(selectedQuestion.number)}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!prevQuestion}
                onClick={() => prevQuestion && onSelectQuestion(prevQuestion.id)}
                className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-md border border-white/[0.11] bg-white/[0.03] px-2 text-xs font-medium text-[#D4D4D8] hover:bg-white/[0.07] hover:text-[#FAFAFA] disabled:opacity-35"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Пред.</span>
              </button>
              <button
                type="button"
                disabled={!nextQuestion}
                onClick={() => nextQuestion && onSelectQuestion(nextQuestion.id)}
                className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-md bg-[#FAFAFA] px-2 text-xs font-medium text-[#09090B] hover:bg-[#E4E4E7] disabled:opacity-35"
              >
                <span>След.</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenRandomQuiz}
              className="mt-2.5 inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-md border border-white/[0.12] bg-white/[0.05] px-3 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-white/[0.20] hover:bg-white/[0.10] hover:text-[#FAFAFA]"
            >
              <Dices className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Случайный билет</span>
            </button>
          </div>

          {relatedTopics.length > 0 && (
            <div className="mt-6 border-t border-white/[0.08] pt-5">
              <p className="font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
                Связанные темы ({relatedTopics.length})
              </p>
              <ul className="mt-2.5 space-y-1">
                {relatedTopics.map((topic) => (
                  <li key={topic.id}>
                    <button
                      type="button"
                      onClick={() => onOpenTopic(topic.id)}
                      className="flex w-full items-start justify-between gap-2 rounded-md px-2 py-2 text-left text-xs leading-snug text-[#D4D4D8] transition-colors hover:bg-white/[0.05] hover:text-[#FAFAFA]"
                    >
                      <span className="line-clamp-2">
                        <span className="mr-1.5 font-mono text-[#A1A1AA]">
                          {String(topic.order).padStart(2, '0')}
                        </span>
                        {topic.title}
                      </span>
                      <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-[#71717A]" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {answerTocItems.length > 0 && (
            <div className="mt-6 border-t border-white/[0.08] pt-5">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
                  <List className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Содержание</span>
                </span>
                <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
                  {Math.round(readProgress * 100)}%
                </span>
              </div>
              <ul className="space-y-0.5 border-l border-white/[0.08]">
                {answerTocItems.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => scrollToHeading(item.id)}
                      className={`w-full py-1.5 text-left text-xs leading-snug transition-colors hover:text-[#FAFAFA] ${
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
            </div>
          )}
        </aside>
      )}
    </section>
  );
};
