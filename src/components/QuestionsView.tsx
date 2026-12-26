import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Dices,
  ExternalLink,
  Headphones,
  List,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Shield,
  Star,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import { APP_NAME } from '../config/brand';
import type {
  ExamData,
  ExamQuestion,
  ExamTopic,
  Flashcard,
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
  getCheatSheetTopic,
  getQuestionStatus,
  getTagBadgeClass,
} from '../utils/examHelpers';
import { ContentRenderer, HighlightedText } from './ContentRenderer';
import { FlashcardsTrainer } from './FlashcardsTrainer';
import { FontSizeControl } from './FontSizeControl';
import { StatusToggle } from './StatusToggle';
import { TicketAudioBar } from './TicketAudioBar';
import { useInteractiveSwipeBack } from '../hooks/useInteractiveSwipeBack';
import { useTicketAudioPlayer } from '../hooks/useTicketAudioPlayer';
import { getListScroll, saveListScroll } from '../utils/scrollMemory';

export type TicketsSubTab = 'all' | 'priority' | 'cards';

interface QuestionsViewProps {
  data: ExamData;
  disciplineId: string;
  disciplineCode: string;
  selectedQuestionId: string | null;
  flashcards: Flashcard[];
  masteredSet: Set<string>;
  onSetFlashcardMastered: (id: string, mastered: boolean) => void;
  initialSubTab?: TicketsSubTab | null;
  onInitialSubTabConsumed?: () => void;
  onGoHome: () => void;
  onOpenCatalog: () => void;
  onGoDisciplineRoot: () => void;
  onSelectQuestion: (
    id: string | null,
    options?: {
      replace?: boolean;
      fromList?: boolean;
      preserveFromList?: boolean;
      skipTransition?: boolean;
    },
  ) => void;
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
  bgAnimationEnabled?: boolean;
  onBeforeSwipeBack?: () => void;
  onReturnToList?: (section: 'topics' | 'tickets', options?: { fromSwipe?: boolean }) => void;
  needsQuestionsSync?: boolean;
  needsFlashcardsSync?: boolean;
  syncSource?: 'poll' | 'conflict' | null;
  onSyncDiscipline?: () => void;
}

interface OverviewBlockConfig {
  id: string;
  title: string;
  thesis: string;
  topicIds: string[];
  icon: React.FC<{ className?: string; 'aria-hidden'?: boolean }>;
}

const OVERVIEW_BLOCKS: OverviewBlockConfig[] = [
  {
    id: 'transformers',
    title: 'Трансформаторы (ТТ, ТН, силовые + ЛР №2)',
    thesis:
      'ТТ - режим КЗ, нельзя размыкать; ТН - режим ХХ, нельзя замыкать. Проверка коэффициента трансформации - строго одновременно двумя вольтметрами >=0,5.',
    topicIds: ['t10a', 't10b', 't12', 't18', 'lr02'],
    icon: Zap,
  },
  {
    id: 'ppe',
    title: 'СИЗ до 1000 В и свыше 1000 В',
    thesis:
      'Ловушка: перчатки до 1 кВ - основное СИЗ, выше 1 кВ - дополнительное; сроки испытаний: 6 / 12 / 24 / 36 мес.',
    topicIds: ['t30b', 't30'],
    icon: Shield,
  },
  {
    id: 'rigging',
    title: 'Практическая работа №11 (Такелаж и стропы)',
    thesis:
      'Грузы >60 кг, промышленный такелаж 50-1100 т, оптимальные углы 60-90° / α <= 45°, запасы прочности K = 5 / 6 / 7.',
    topicIds: ['t31'],
    icon: Truck,
  },
];

const TOPIC_SHORT_LABELS: Record<string, string> = {
  t10a: 'ТТ (Лк 12)',
  t10b: 'ТН (Лк 13)',
  t12: 'Изоляция',
  t18: 'ТО трансформаторов',
  lr02: 'ЛР №2',
  t30b: 'СИЗ',
  t30: 'ОТМ и ПР №10',
  t31: 'ПР №11 (Такелаж)',
};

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

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(min-width: 1024px)');
    const update = (e: MediaQueryListEvent | MediaQueryList) => setIsDesktop(e.matches);
    update(mql);
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, []);
  return isDesktop;
}

export const QuestionsView: React.FC<QuestionsViewProps> = ({
  data,
  disciplineId,
  disciplineCode,
  selectedQuestionId,
  flashcards,
  masteredSet,
  onSetFlashcardMastered,
  initialSubTab = null,
  onInitialSubTabConsumed,
  onGoHome,
  onOpenCatalog,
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
  bgAnimationEnabled = true,
  onBeforeSwipeBack,
  onReturnToList,
  needsQuestionsSync = false,
  needsFlashcardsSync = false,
  syncSource = null,
  onSyncDiscipline,
}) => {
  const isDesktop = useIsDesktop();
  const [subTab, setSubTab] = useState<TicketsSubTab>(() => initialSubTab ?? 'all');
  const [category, setCategory] = useState<string>('all');
  const [priorityOnly, setPriorityOnly] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<LearnStatusFilter>('all');
  const mobileDetailOpen = !isDesktop && Boolean(selectedQuestionId);
  const [activeTopicFilter, setActiveTopicFilter] = useState<string>('all');
  const [readProgress, setReadProgress] = useState<number>(0);

  const readerPaneRef = useRef<HTMLDivElement>(null);
  const lastProgressRef = useRef<number | null>(null);
  const prevMobileDetailRef = useRef<boolean>(mobileDetailOpen);
  const returnSubTabRef = useRef<TicketsSubTab | null>(null);
  const scrollKey = `${disciplineId}:tickets:${subTab}`;

  const isMdk = disciplineId === 'mdk-01-01';
  const cheatSheetTopic = useMemo(() => getCheatSheetTopic(data.topics), [data.topics]);
  const priorityQuestions = useMemo(
    () => data.questions.filter((q) => q.isPriority),
    [data.questions],
  );
  const hasPrioritySubTab = isMdk || priorityQuestions.length > 0 || Boolean(cheatSheetTopic);
  const hasCardsSubTab = flashcards.length > 0;
  const showSubTabs = hasPrioritySubTab || hasCardsSubTab;

  const availableSubTabs = useMemo(() => {
    const list: Array<{ id: TicketsSubTab; label: string }> = [
      { id: 'all', label: 'Все' },
    ];
    if (hasPrioritySubTab) {
      list.push({ id: 'priority', label: 'Доп. вопросы' });
    }
    if (hasCardsSubTab) {
      list.push({ id: 'cards', label: 'Карточки' });
    }
    return list;
  }, [hasPrioritySubTab, hasCardsSubTab]);

  // Reset sub-tab & filters when discipline changes
  useEffect(() => {
    setCategory('all');
    setPriorityOnly(false);
    setStatusFilter('all');
    returnSubTabRef.current = null;
    if (initialSubTab) {
      setSubTab(initialSubTab);
      onInitialSubTabConsumed?.();
    } else {
      setSubTab('all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disciplineId]);

  // Handle explicit external sub-tab request (e.g. redirect from /d/:id/priority or cheatsheet search)
  useEffect(() => {
    if (!initialSubTab) return;
    if (initialSubTab === 'cards' && !hasCardsSubTab) {
      setSubTab('all');
    } else if (initialSubTab === 'priority' && !hasPrioritySubTab) {
      setSubTab('all');
    } else {
      setSubTab(initialSubTab);
    }
    onInitialSubTabConsumed?.();
  }, [initialSubTab, hasCardsSubTab, hasPrioritySubTab, onInitialSubTabConsumed]);

  // Ensure sub-tab stays valid if discipline lacks cards or priority
  useEffect(() => {
    if (subTab === 'cards' && !hasCardsSubTab) setSubTab('all');
    if (subTab === 'priority' && !hasPrioritySubTab) setSubTab('all');
  }, [subTab, hasCardsSubTab, hasPrioritySubTab]);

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

  // Reset active topic filter on question change (scroll reset handled centrally in App.tsx applyRouteNow)
  useEffect(() => {
    setActiveTopicFilter('all');
  }, [selectedQuestionId]);

  useEffect(() => {
    const updateProgress = () => {
      const isMobileList = window.innerWidth < 1024 && !mobileDetailOpen;
      if (subTab !== 'all' || isMobileList || !selectedQuestionId) {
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
      if (
        prev === null ||
        Math.abs(value - prev) > 0.002 ||
        (value === 0 && prev !== 0) ||
        (value === 1 && prev !== 1)
      ) {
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
  }, [subTab, selectedQuestionId, activeTopicFilter, mobileDetailOpen, onReadProgressChange]);

  useEffect(() => {
    return () => {
      onReadProgressChange?.(null);
    };
  }, [onReadProgressChange]);

  // Synchronously restore saved mobile list scroll position before paint (button, swipe, or popstate)
  useLayoutEffect(() => {
    const wasDetail = prevMobileDetailRef.current;
    prevMobileDetailRef.current = mobileDetailOpen;
    if (typeof window === 'undefined' || window.innerWidth >= 1024) return;
    if (wasDetail && !mobileDetailOpen) {
      const targetTab = returnSubTabRef.current ?? subTab;
      returnSubTabRef.current = null;
      const restoreKey = `${disciplineId}:tickets:${targetTab}`;
      const savedY = getListScroll(restoreKey);
      window.scrollTo({ top: savedY, behavior: 'auto' });
      const rafId = window.requestAnimationFrame(() => {
        if (Math.abs(window.scrollY - savedY) > 2) {
          window.scrollTo({ top: savedY, behavior: 'auto' });
        }
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [mobileDetailOpen, subTab, disciplineId]);

  useEffect(() => {
    if (subTab !== 'all' || filteredQuestions.length === 0) return;
    const stillVisible = filteredQuestions.some((q) => q.id === selectedQuestionId);
    if ((!stillVisible || !selectedQuestionId) && typeof window !== 'undefined' && window.innerWidth >= 1024) {
      onSelectQuestion(filteredQuestions[0].id, { replace: true, skipTransition: true });
    }
  }, [subTab, filteredQuestions, selectedQuestionId, onSelectQuestion]);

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

  const isAudioDiscipline = disciplineId === 'op-09-ohrana-truda';
  const audioPlayer = useTicketAudioPlayer({
    disciplineId,
    disciplineLabel: `${disciplineCode} ${data.discipline?.shortTitle ?? data.meta.title}`,
    questions: data.questions,
    activeQuestion: selectedQuestion,
    questionStatuses,
    onSelectQuestion: (qId) => onSelectQuestion(qId),
    enabled: isAudioDiscipline,
  });
  const showAudioButton = isAudioDiscipline || audioPlayer.hasAnyNeuralAudio;

  const [autoScrollPaused, setAutoScrollPaused] = useState(false);
  const autoScrollPausedRef = useRef(false);
  autoScrollPausedRef.current = autoScrollPaused;
  const lastScrolledCueKeyRef = useRef<string>('');

  // Pause smart auto-scroll when the user manually scrolls or drags
  useEffect(() => {
    if (!audioPlayer.isPlaying) {
      setAutoScrollPaused(false);
      return;
    }
    const pauseAutoScroll = () => {
      setAutoScrollPaused(true);
    };
    window.addEventListener('wheel', pauseAutoScroll, { passive: true });
    window.addEventListener('touchmove', pauseAutoScroll, { passive: true });
    return () => {
      window.removeEventListener('wheel', pauseAutoScroll);
      window.removeEventListener('touchmove', pauseAutoScroll);
    };
  }, [audioPlayer.isPlaying]);

  // Smart auto-scroll keeping the active spoken block centered
  useEffect(() => {
    if (!audioPlayer.isPlaying || autoScrollPausedRef.current || !audioPlayer.activeCue) {
      return;
    }
    const cue = audioPlayer.activeCue;
    if (cue.blockIndex < 0) return;
    const key = `${selectedQuestion?.id ?? ''}:${cue.blockIndex}:${cue.itemIndex ?? ''}`;
    if (key === lastScrolledCueKeyRef.current) return;
    lastScrolledCueKeyRef.current = key;

    const selector =
      cue.itemIndex !== undefined
        ? `[data-audio-block="${cue.blockIndex}-${cue.itemIndex}"]`
        : `[data-audio-block="${cue.blockIndex}"]`;
    const targetEl = readerPaneRef.current?.querySelector(selector);
    if (targetEl instanceof HTMLElement) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [audioPlayer.isPlaying, audioPlayer.activeCue, selectedQuestion?.id]);

  const handleResumeAutoScroll = () => {
    setAutoScrollPaused(false);
    const cue = audioPlayer.activeCue;
    if (!cue || cue.blockIndex < 0) return;
    const selector =
      cue.itemIndex !== undefined
        ? `[data-audio-block="${cue.blockIndex}-${cue.itemIndex}"]`
        : `[data-audio-block="${cue.blockIndex}"]`;
    const targetEl = readerPaneRef.current?.querySelector(selector);
    if (targetEl instanceof HTMLElement) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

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

  // When question has its own direct blocks, TOC comes strictly from those blocks
  const answerTocItems = useMemo(() => {
    if (!selectedQuestion) return [];
    if (hasDirectBlocks) {
      return extractTopicToc(directBlocks, `q-${selectedQuestion.id}-direct`);
    }
    const all: Array<{ id: string; text: string; level: 1 | 2 }> = [];
    for (const topic of visibleTopics) {
      const items = extractTopicToc(topic.blocks, `q-${selectedQuestion.id}-${topic.id}`);
      all.push(...items);
    }
    return all;
  }, [selectedQuestion, hasDirectBlocks, directBlocks, visibleTopics]);

  useEffect(() => {
    if (subTab !== 'all') return;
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
        onSelectQuestion(prevQuestion.id, {
          replace: true,
          preserveFromList: true,
          skipTransition: true,
        });
      } else if (event.key === 'ArrowRight' && nextQuestion) {
        event.preventDefault();
        onSelectQuestion(nextQuestion.id, {
          replace: true,
          preserveFromList: true,
          skipTransition: true,
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [subTab, isModalOpen, prevQuestion, nextQuestion, onSelectQuestion]);

  const handleRowClick = (question: ExamQuestion) => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024;
    if (isMobile) {
      if (!mobileDetailOpen && subTab === 'all') {
        saveListScroll(scrollKey, window.scrollY);
      }
      returnSubTabRef.current = 'all';
      onSelectQuestion(question.id, { fromList: true, replace: false });
    } else {
      onSelectQuestion(question.id, { replace: true, skipTransition: true });
    }
    if (highlightQuery) onClearHighlight();
  };

  const handleStepQuestion = (questionId: string) => {
    onSelectQuestion(questionId, {
      replace: true,
      preserveFromList: true,
      skipTransition: true,
    });
    if (highlightQuery) onClearHighlight();
  };

  const handleOpenPriorityTicket = (questionId: string) => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024;
    if (isMobile) {
      saveListScroll(`${disciplineId}:tickets:priority`, window.scrollY);
      returnSubTabRef.current = 'priority';
      onSelectQuestion(questionId, { fromList: true, replace: false });
    } else {
      returnSubTabRef.current = null;
      setSubTab('all');
      setPriorityOnly(false);
      setCategory('all');
      setStatusFilter('all');
      onSelectQuestion(questionId, { replace: true, skipTransition: true });
    }
  };

  const handleBackToList = () => {
    if (onReturnToList) {
      onReturnToList('tickets');
    } else {
      onSelectQuestion(null);
    }
  };

  const handleSwipeBack = () => {
    if (onReturnToList) {
      onReturnToList('tickets', { fromSwipe: true });
    } else {
      onBeforeSwipeBack?.();
      onSelectQuestion(null);
    }
  };

  const swipeBack = useInteractiveSwipeBack({
    enabled: subTab === 'all' && mobileDetailOpen,
    onBack: handleSwipeBack,
    animEnabled: bgAnimationEnabled,
    savedListScrollY:
      returnSubTabRef.current === 'priority'
        ? getListScroll(`${disciplineId}:tickets:priority`)
        : getListScroll(scrollKey),
  });

  const handleSwitchSubTab = (nextTab: TicketsSubTab) => {
    if (nextTab === subTab) return;
    returnSubTabRef.current = null;
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && !mobileDetailOpen) {
      saveListScroll(scrollKey, window.scrollY);
    }
    setSubTab(nextTab);
    if (nextTab !== 'all') {
      if (typeof window !== 'undefined' && window.innerWidth < 1024 && selectedQuestionId) {
        onSelectQuestion(null, { replace: true, skipTransition: true });
      }
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    } else if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      const savedY = getListScroll(`${disciplineId}:tickets:all`);
      window.scrollTo({ top: savedY, behavior: 'auto' });
      window.requestAnimationFrame(() => {
        if (Math.abs(window.scrollY - savedY) > 2) {
          window.scrollTo({ top: savedY, behavior: 'auto' });
        }
      });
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

  const subTabBar = showSubTabs ? (
    <div
      role="tablist"
      aria-label="Подразделы билетов"
      className="grid gap-1 rounded-lg border border-white/[0.09] bg-white/[0.03] p-0.5"
      style={{ gridTemplateColumns: `repeat(${availableSubTabs.length}, minmax(0, 1fr))` }}
    >
      {availableSubTabs.map((tab) => {
        const active = subTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => handleSwitchSubTab(tab.id)}
            className={`inline-flex min-h-[34px] items-center justify-center rounded-md px-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
              active
                ? 'bg-white/[0.12] text-[#FAFAFA] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                : 'text-[#A1A1AA] hover:bg-white/[0.04] hover:text-[#FAFAFA]'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  ) : null;

  // Sub-tab: Доп. вопросы (Priority questions + Overview blocks + Cheatsheet t33)
  if (subTab === 'priority' && !mobileDetailOpen) {
    return (
      <section
        aria-label="Дополнительные вопросы и шпаргалка"
        className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:pb-16 xl:px-10"
      >
        <header className="mb-7">
          <div className="mb-4 max-w-md">{subTabBar}</div>

          <nav
            aria-label="Хлебные крошки"
            className="no-scrollbar mb-3 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs text-[#A1A1AA]"
          >
            <button
              type="button"
              onClick={onGoHome}
              className="shrink-0 cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
            >
              {APP_NAME}
            </button>
            <span className="shrink-0 text-white/20">/</span>
            <button
              type="button"
              onClick={onOpenCatalog}
              className="shrink-0 cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
            >
              Библиотека
            </button>
            <span className="shrink-0 text-white/20">/</span>
            <button
              type="button"
              onClick={onGoDisciplineRoot}
              className="shrink-0 cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
            >
              {disciplineCode}
            </button>
            <span className="shrink-0 text-white/20">/</span>
            <button
              type="button"
              onClick={() => handleSwitchSubTab('all')}
              className="shrink-0 cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
            >
              Билеты
            </button>
            <span className="shrink-0 text-white/20">/</span>
            <span className="shrink-0 text-[#E4E4E7]">Доп. вопросы</span>
          </nav>

          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#EAB308]">
            <Star className="h-3.5 w-3.5 fill-[#EAB308]" aria-hidden="true" />
            <span>Приоритет экзамена</span>
          </div>
          <h1 className="font-display mt-2 text-2xl font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-3xl text-balance">
            Дополнительные вопросы преподавателя
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#A1A1AA]">
            {isMdk
              ? 'Ключевые темы и приоритетные билеты, по которым чаще всего задают уточняющие вопросы: трансформаторы, СИЗ до и выше 1000 В и такелажные работы.'
              : 'Приоритетные билеты и сводная шпаргалка по выбранной дисциплине.'}
          </p>
        </header>

        {/* 3 overview cards for mdk-01-01 */}
        {isMdk && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {OVERVIEW_BLOCKS.map((block) => {
              const Icon = block.icon;
              const existingTopics = block.topicIds
                .map((id) => topicMap.get(id))
                .filter((t): t is NonNullable<typeof t> => Boolean(t));

              return (
                <div key={block.id} className="obs-surface flex h-full flex-col rounded-lg p-5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[#EAB308]/25 bg-[#EAB308]/10 text-[#EAB308]">
                    <Icon className="h-4 w-4" aria-hidden={true} />
                  </div>

                  <h2 className="font-display mt-4 text-base leading-snug font-semibold text-[#FAFAFA]">
                    {block.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#D4D4D8]">{block.thesis}</p>

                  {existingTopics.length > 0 && (
                    <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
                      {existingTopics.map((topic) => (
                        <button
                          key={topic.id}
                          type="button"
                          onClick={() => onOpenTopic(topic.id)}
                          title={topic.title}
                          className="inline-flex min-h-[34px] items-center rounded-md border border-white/[0.11] bg-white/[0.04] px-2.5 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-white/[0.20] hover:bg-white/[0.08] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                        >
                          {TOPIC_SHORT_LABELS[topic.id] ?? topic.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Priority exam tickets */}
        {priorityQuestions.length > 0 && (
          <div className={`${isMdk ? 'mt-8' : 'mt-2'} obs-surface rounded-lg p-5 sm:p-6`}>
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold tracking-[-0.015em] text-[#FAFAFA]">
                Приоритетные билеты ({priorityQuestions.length})
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
              {priorityQuestions.map((q) => {
                const st = getQuestionStatus(questionStatuses, q.id);
                const dotColor =
                  st === 'mastered'
                    ? 'bg-[#34D399]'
                    : st === 'learning'
                      ? 'bg-[#EAB308]'
                      : 'bg-[#71717A]';
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => handleOpenPriorityTicket(q.id)}
                    className="group flex min-h-[68px] flex-col justify-between gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.025] p-3.5 text-left transition-colors hover:border-white/[0.22] hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.99]"
                  >
                    <div className="flex w-full items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#FAFAFA] tabular-nums">
                        <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} aria-hidden="true" />
                        <span>Билет №{formatQuestionNumber(q.number)}</span>
                      </span>
                      <span className="truncate text-[10px] font-medium text-[#EAB308]">
                        {q.priorityTag ?? 'Приоритет'}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-xs leading-snug text-[#D4D4D8] group-hover:text-[#FAFAFA]">
                      {q.title}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Integrated cheat sheet (t33) */}
        {cheatSheetTopic && (
          <article className="mt-10 border-t border-white/[0.08] pt-8">
            <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <span className="font-mono text-xs font-medium text-[#EAB308] uppercase">
                  Сводная шпаргалка
                </span>
                <h2 className="font-display mt-1.5 text-xl font-semibold tracking-[-0.015em] text-[#FAFAFA] sm:text-2xl text-balance">
                  {cheatSheetTopic.title}
                </h2>
                <p className="mt-1.5 text-sm text-[#A1A1AA]">
                  {cleanTopicSubtitle(cheatSheetTopic.subtitle)}
                </p>
              </div>
              <FontSizeControl
                fontSize={fontSize}
                onDecrease={onDecreaseFont}
                onIncrease={onIncreaseFont}
              />
            </header>

            <ContentRenderer
              key={cheatSheetTopic.id}
              blocks={cheatSheetTopic.blocks}
              idPrefix={`priority-${cheatSheetTopic.id}`}
              fontSize={fontSize}
            />
          </article>
        )}
      </section>
    );
  }

  // Sub-tab: Карточки (Flashcards trainer)
  if (subTab === 'cards' && !mobileDetailOpen) {
    return (
      <section
        aria-label="Карточки для самопроверки"
        className="mx-auto w-full max-w-[960px] flex-1 px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:pb-16"
      >
        <header className="mb-6">
          <div className="mb-4 max-w-md">{subTabBar}</div>

          <nav
            aria-label="Хлебные крошки"
            className="no-scrollbar mb-3 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs text-[#A1A1AA]"
          >
            <button
              type="button"
              onClick={onGoHome}
              className="shrink-0 cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
            >
              {APP_NAME}
            </button>
            <span className="shrink-0 text-white/20">/</span>
            <button
              type="button"
              onClick={onOpenCatalog}
              className="shrink-0 cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
            >
              Библиотека
            </button>
            <span className="shrink-0 text-white/20">/</span>
            <button
              type="button"
              onClick={onGoDisciplineRoot}
              className="shrink-0 cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
            >
              {disciplineCode}
            </button>
            <span className="shrink-0 text-white/20">/</span>
            <button
              type="button"
              onClick={() => handleSwitchSubTab('all')}
              className="shrink-0 cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
            >
              Билеты
            </button>
            <span className="shrink-0 text-white/20">/</span>
            <span className="shrink-0 text-[#E4E4E7]">Карточки</span>
          </nav>

          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-3xl text-balance">
            Карточки для повторения
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
            Быстрая самопроверка по ключевым формулам, срокам испытаний и определениям.
          </p>
        </header>

        <div className="relative">
          <div className={needsFlashcardsSync ? 'pointer-events-none select-none opacity-35 grayscale-[0.5] blur-[2px]' : ''}>
            <FlashcardsTrainer
              disciplineId={disciplineId}
              flashcards={flashcards}
              masteredSet={masteredSet}
              onSetFlashcardMastered={onSetFlashcardMastered}
            />
          </div>
          {needsFlashcardsSync && onSyncDiscipline && (
            <div className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-[#09090D]/55 p-4 backdrop-blur-[4px]">
              <div className="w-full max-w-sm rounded-2xl border border-white/[0.14] bg-[#111116]/95 p-5 text-center shadow-2xl">
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[#EAB308]/30 bg-[#EAB308]/12 text-[#FACC15]">
                  <RefreshCw className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="font-display mt-3 text-base font-semibold text-[#FAFAFA]">
                  Нужно синхронизировать
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                  {syncSource === 'conflict'
                    ? 'Есть изменения по карточкам и здесь, и на другом устройстве. Мы безопасно объединим их.'
                    : 'На другом устройстве обновился прогресс по карточкам этой дисциплины.'}
                </p>
                <button
                  type="button"
                  onClick={onSyncDiscipline}
                  className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#E4E4E7] active:scale-[0.98]"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>Синхронизировать</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    );
  }

  // Sub-tab: Все (Main tickets list + clean single-answer reader)
  return (
    <section
      aria-label="Экзаменационные билеты"
      className="relative mx-auto flex w-full max-w-[1920px] flex-1 flex-col lg:flex-row"
    >
      {/* Mobile-adapted sync banner when viewing the tickets list */}
      {needsQuestionsSync && onSyncDiscipline && !mobileDetailOpen && (
        <div className="sticky top-[52px] z-30 border-b border-white/[0.1] bg-[#0F0F14]/95 px-3 py-3 backdrop-blur-xl md:top-[56px] lg:hidden">
          <div className="flex flex-col gap-2.5 rounded-xl border border-white/[0.12] bg-white/[0.04] p-3.5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#EAB308]/30 bg-[#EAB308]/14 text-[#FACC15]">
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#FAFAFA]">
                  Нужно синхронизировать
                </p>
                <p className="mt-0.5 text-xs leading-snug text-[#A1A1AA]">
                  {syncSource === 'conflict'
                    ? 'Есть изменения и здесь, и на другом устройстве. Объединим без потерь.'
                    : 'Прогресс по билетам изменился на другом устройстве.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onSyncDiscipline}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B] transition-colors active:scale-[0.98]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Синхронизировать</span>
            </button>
          </div>
        </div>
      )}

      {/* Left Column: sticky ticket list + sub-tabs + progress gauge + filters */}
      <aside
        ref={swipeBack.underlayRef}
        aria-label="Список билетов и фильтры"
        className={`${
          mobileDetailOpen
            ? swipeBack.isSwiping
              ? 'fixed inset-x-0 top-[52px] bottom-0 z-20 block overflow-y-auto bg-transparent pb-24 md:top-[56px] lg:static lg:inset-auto lg:z-auto lg:flex lg:overflow-visible lg:bg-transparent lg:pb-0'
              : 'hidden lg:flex'
            : 'flex'
        } ${
          focusMode ? 'lg:hidden' : 'lg:w-[300px] xl:w-[336px] 2xl:w-[380px]'
        } shrink-0 flex-col border-white/[0.08] bg-transparent lg:sticky lg:top-14 lg:h-[calc(100vh-56px)] lg:border-r lg:bg-[#09090D]/44 lg:backdrop-blur-[6px]`}
      >
        <div className="space-y-2.5 border-b border-white/[0.08] bg-[#09090D]/55 px-3 py-3 backdrop-blur-md lg:bg-transparent lg:backdrop-blur-none">
          {/* Mobile breadcrumbs on tickets list */}
          <nav
            aria-label="Хлебные крошки"
            className="no-scrollbar flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs text-[#A1A1AA] lg:hidden"
          >
            <button
              type="button"
              onClick={onGoHome}
              className="shrink-0 cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
            >
              {APP_NAME}
            </button>
            <span className="shrink-0 text-white/20">/</span>
            <button
              type="button"
              onClick={onOpenCatalog}
              className="shrink-0 cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
            >
              Библиотека
            </button>
            <span className="shrink-0 text-white/20">/</span>
            <button
              type="button"
              onClick={onGoDisciplineRoot}
              className="shrink-0 cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
            >
              {disciplineCode}
            </button>
            <span className="shrink-0 text-white/20">/</span>
            <span className="shrink-0 text-[#E4E4E7]">Билеты</span>
          </nav>

          {subTabBar}

          {/* Progress gauge inside Tickets tab */}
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
        <div
          className={`space-scroll flex-1 overflow-visible pb-24 lg:overflow-y-auto lg:pb-6 ${
            needsQuestionsSync
              ? 'pointer-events-none select-none opacity-40 grayscale-[0.5] lg:opacity-100 lg:grayscale-0'
              : ''
          }`}
        >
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
                const isSelected = isDesktop && selectedQuestion?.id === question.id;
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
                        className="flex min-h-[44px] min-w-0 flex-1 items-start gap-2.5 rounded-md px-2 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.99] active:bg-white/[0.08]"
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

      {/* Subtle left-edge glass back arrow hint during swipe-back */}
      {mobileDetailOpen && swipeBack.isSwiping && (
        <div
          ref={swipeBack.edgeHintRef}
          aria-hidden="true"
          className="pointer-events-none fixed top-1/2 left-0 z-40 flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.16] bg-[#0B0B10]/82 text-[#FAFAFA] opacity-0 shadow-[0_8px_24px_rgba(0,0,0,0.5)] backdrop-blur-xl lg:hidden"
        >
          <ArrowLeft className="h-4 w-4" />
        </div>
      )}

      {/* Center Column: calm monochrome document reading space */}
      <article
        ref={(el) => {
          readerPaneRef.current = el as HTMLDivElement | null;
          swipeBack.readerRef.current = el;
        }}
        aria-label={
          selectedQuestion
            ? `Ответ на билет ${formatQuestionNumber(selectedQuestion.number)}`
            : 'Просмотр билета'
        }
        className={`${
          mobileDetailOpen
            ? swipeBack.isSwiping
              ? 'flex flex-col border-l border-white/[0.12] bg-transparent lg:border-l-0'
              : 'flex flex-col'
            : 'hidden lg:block'
        } relative min-w-0 flex-1 pb-4 lg:pb-16`}
      >
        {/* Mobile sticky reader top bar (flush directly under 52px/56px header) */}
        <div className="obs-header-glass sticky top-[52px] z-20 flex items-center justify-between gap-1.5 border-b border-white/[0.08] px-2.5 py-1.5 sm:gap-2 sm:px-3 md:top-[56px] lg:hidden">
          <button
            type="button"
            onClick={handleBackToList}
            aria-label="Вернуться к списку билетов"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-md px-1.5 text-sm font-medium text-[#FAFAFA] whitespace-nowrap active:scale-[0.97] sm:min-h-[44px] sm:gap-1.5 sm:px-2"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden min-[420px]:inline">Билеты</span>
          </button>

          <div className="flex min-w-0 items-center gap-1">
            {selectedQuestion && (
              <div
                role="group"
                aria-label="Статус знания билета"
                className="flex shrink-0 items-center rounded-md border border-white/[0.08] bg-white/[0.03] p-0.5"
              >
                {THREE_STATE_OPTIONS.map((opt) => {
                  const active = currentStatus === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetStatus(selectedQuestion.id, opt.id)}
                      aria-pressed={active}
                      className={`min-h-[32px] rounded px-1.5 text-[11px] font-medium whitespace-nowrap transition-colors sm:min-h-[34px] sm:px-2 ${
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
            {showAudioButton && selectedQuestion && (
              <button
                type="button"
                onClick={audioPlayer.togglePanel}
                aria-pressed={audioPlayer.isPanelOpen}
                aria-label="Открыть панель аудиоплеера"
                className={`inline-flex h-[34px] shrink-0 items-center justify-center gap-1 rounded-md border px-2 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  audioPlayer.isPanelOpen || audioPlayer.isPlaying
                    ? 'border-white/[0.24] bg-white/[0.12] text-[#FAFAFA]'
                    : 'border-white/[0.10] bg-white/[0.03] text-[#A1A1AA]'
                }`}
              >
                <Headphones className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Аудио</span>
              </button>
            )}
            <FontSizeControl
              fontSize={fontSize}
              onDecrease={onDecreaseFont}
              onIncrease={onIncreaseFont}
              compact
            />
          </div>
        </div>

        <div
          className={`mx-auto w-full max-w-[920px] flex-1 px-4 pt-5 sm:px-7 lg:px-10 lg:pt-7 lg:pb-0 2xl:max-w-[1040px] ${
            audioPlayer.isPanelOpen && !audioPlayer.isMinimized ? 'pb-64' : 'pb-28'
          }`}
        >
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
                className="no-scrollbar mb-4 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs text-[#A1A1AA]"
              >
                <button
                  type="button"
                  onClick={onGoHome}
                  className="shrink-0 cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
                >
                  {APP_NAME}
                </button>
                <span className="shrink-0 text-white/20">/</span>
                <button
                  type="button"
                  onClick={onOpenCatalog}
                  className="shrink-0 cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
                >
                  Библиотека
                </button>
                <span className="shrink-0 text-white/20">/</span>
                <button
                  type="button"
                  onClick={onGoDisciplineRoot}
                  className="shrink-0 cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
                >
                  {disciplineCode}
                </button>
                <span className="shrink-0 text-white/20">/</span>
                <button
                  type="button"
                  onClick={handleBackToList}
                  className="shrink-0 cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4 lg:hidden"
                >
                  Билеты
                </button>
                <span className="hidden shrink-0 lg:inline">Билеты</span>
                <span className="shrink-0 text-white/20">/</span>
                <span className="shrink-0 font-mono text-[#E4E4E7] tabular-nums">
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

                  {/* Desktop reading controls: Audio + FontSize + Focus Mode */}
                  <div className="hidden items-center gap-2 lg:flex">
                    {showAudioButton && (
                      <button
                        type="button"
                        onClick={audioPlayer.togglePanel}
                        aria-pressed={audioPlayer.isPanelOpen}
                        aria-label="Открыть панель аудиоплеера"
                        title="Открыть аудиоплеер (звук не запускается сразу)"
                        className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
                          audioPlayer.isPanelOpen || audioPlayer.isPlaying
                            ? 'border-white/[0.22] bg-white/[0.12] text-[#FAFAFA]'
                            : 'border-white/[0.11] bg-white/[0.03] text-[#A1A1AA] hover:border-white/[0.20] hover:text-[#FAFAFA]'
                        }`}
                      >
                        <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Аудио</span>
                      </button>
                    )}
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

                  {!hasDirectBlocks && relatedTopics.length > 0 ? (
                    <span className="font-mono text-xs text-[#71717A] tabular-nums">
                      Тем в ответе: {relatedTopics.length}
                    </span>
                  ) : hasDirectBlocks && directHeadingCount > 1 ? (
                    <span className="font-mono text-xs text-[#71717A] tabular-nums">
                      Вопросов в билете: {directHeadingCount}
                    </span>
                  ) : null}
                </div>
              </header>

              {/* Multi-topic underline sub-tabs only when question has NO direct answer blocks */}
              {!hasDirectBlocks && relatedTopics.length > 1 && (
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

              {/* Answer prose flow: strictly direct blocks when present, never merged with relatedTopics */}
              <div className="mt-6 space-y-12">
                {hasDirectBlocks ? (
                  <section aria-label="Текст ответа на билет">
                    <ContentRenderer
                      key={selectedQuestion.id}
                      blocks={directBlocks}
                      idPrefix={`q-${selectedQuestion.id}-direct`}
                      fontSize={fontSize}
                      highlightQuery={highlightQuery}
                      activeAudioCue={showAudioButton ? audioPlayer.activeCue : null}
                      audioInteractive={showAudioButton && audioPlayer.audioInteractive}
                      onSeekToAudioTarget={audioPlayer.seekToTarget}
                    />
                  </section>
                ) : visibleTopics.length === 0 ? (
                  <p className="text-sm text-[#A1A1AA]">
                    К этому билету пока не добавлен текст ответа.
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
                  ))
                )}
              </div>

              {/* Quiet linked topics chips on mobile/tablet below direct answer (xl+ uses right rail) */}
              {hasDirectBlocks && relatedTopics.length > 0 && (
                <div className="mt-8 border-t border-white/[0.08] pt-5 xl:hidden">
                  <p className="mb-2.5 font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
                    Связанные темы
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {relatedTopics.map((topic) => (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => onOpenTopic(topic.id)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-white/[0.11] bg-white/[0.03] px-2.5 text-xs text-[#D4D4D8] transition-colors hover:border-white/[0.22] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                      >
                        <span className="truncate max-w-[260px]">{topic.title}</span>
                        <ExternalLink className="h-3 w-3 shrink-0 text-[#71717A]" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Desktop Prev / Next pagination */}
              <footer className="mt-12 hidden flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-6 lg:flex">
                <button
                  type="button"
                  disabled={!prevQuestion}
                  onClick={() => prevQuestion && handleStepQuestion(prevQuestion.id)}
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
                  onClick={() => nextQuestion && handleStepQuestion(nextQuestion.id)}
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

        {/* Mobile sticky Prev / Next bar perched cleanly above bottom dock (hidden while expanded audio player provides skip controls) */}
        {selectedQuestion &&
          (prevQuestion || nextQuestion) &&
          !(audioPlayer.isPanelOpen && !audioPlayer.isMinimized) && (
          <div className="obs-header-glass sticky bottom-[58px] z-20 flex items-center justify-between gap-2 border-t border-white/[0.08] px-3 py-2 lg:hidden">
            <button
              type="button"
              disabled={!prevQuestion}
              onClick={() => prevQuestion && handleStepQuestion(prevQuestion.id)}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/[0.11] bg-white/[0.04] px-3 text-xs font-medium text-[#D4D4D8] transition-colors hover:bg-white/[0.09] hover:text-[#FAFAFA] disabled:opacity-35 active:scale-[0.98]"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Пред.</span>
            </button>

            <span className="shrink-0 px-2 font-mono text-[11px] text-[#71717A] tabular-nums">
              #{formatQuestionNumber(selectedQuestion.number)} / {formatQuestionNumber(filteredQuestions.length)}
            </span>

            <button
              type="button"
              disabled={!nextQuestion}
              onClick={() => nextQuestion && handleStepQuestion(nextQuestion.id)}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#FAFAFA] px-3 text-xs font-medium text-[#09090B] transition-colors hover:bg-[#E4E4E7] disabled:opacity-35 active:scale-[0.98]"
            >
              <span>След.</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        )}
      </article>

      {/* Right Context Rail: sticky below navbar matching TopicsView (hidden in Focus Mode) */}
      {selectedQuestion && !focusMode && (
        <aside
          aria-label="Контекстная панель билета"
          className="space-scroll hidden w-[276px] shrink-0 flex-col overflow-y-auto border-l border-white/[0.08] px-5 py-6 lg:bg-[#09090D]/44 lg:backdrop-blur-[6px] xl:sticky xl:top-14 xl:flex xl:h-[calc(100vh-56px)] 2xl:w-[310px]"
        >
          <div>
            <p className="font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
              Навигация · Билет #{formatQuestionNumber(selectedQuestion.number)}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!prevQuestion}
                onClick={() => prevQuestion && handleStepQuestion(prevQuestion.id)}
                className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-md border border-white/[0.11] bg-white/[0.03] px-2 text-xs font-medium text-[#D4D4D8] hover:bg-white/[0.07] hover:text-[#FAFAFA] disabled:opacity-35"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Пред.</span>
              </button>
              <button
                type="button"
                disabled={!nextQuestion}
                onClick={() => nextQuestion && handleStepQuestion(nextQuestion.id)}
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
                      <span className="line-clamp-2">{topic.title}</span>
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

      {/* Mobile-adapted sync panel inside single ticket reader (keeps back bar clickable!) */}
      {needsQuestionsSync && onSyncDiscipline && mobileDetailOpen && (
        <div className="fixed inset-x-0 top-[108px] bottom-[68px] z-30 flex items-center justify-center bg-[#09090D]/82 p-4 backdrop-blur-md md:top-[112px] lg:hidden">
          <div className="w-full max-w-sm rounded-2xl border border-white/[0.14] bg-[#111116]/96 p-5 text-center shadow-2xl">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[#EAB308]/30 bg-[#EAB308]/14 text-[#FACC15]">
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="font-display mt-3 text-base font-semibold text-[#FAFAFA]">
              Нужно синхронизировать
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
              {syncSource === 'conflict'
                ? 'Есть изменения и здесь, и на другом устройстве. Мы безопасно объединим их.'
                : 'На другом устройстве обновился прогресс по билетам этой дисциплины.'}
            </p>
            <button
              type="button"
              onClick={onSyncDiscipline}
              className="mt-4 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#FAFAFA] px-4 text-sm font-semibold text-[#09090B] transition-colors active:scale-[0.98]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Синхронизировать</span>
            </button>
          </div>
        </div>
      )}

      {/* Desktop scoped gray frosted overlay over ticket numbers + ticket text */}
      {needsQuestionsSync && onSyncDiscipline && (
        <div
          role="region"
          aria-live="polite"
          aria-label="Требуется синхронизация билетов"
          className="pointer-events-auto absolute inset-0 z-30 hidden items-start justify-center bg-[#09090D]/72 pt-28 backdrop-blur-[5px] grayscale-[0.4] lg:flex"
        >
          <div className="sticky top-28 mx-4 w-full max-w-md rounded-2xl border border-white/[0.14] bg-[#121218]/94 p-6 text-center shadow-[0_24px_64px_rgba(0,0,0,0.72)]">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#EAB308]/30 bg-[#EAB308]/12 text-[#FACC15]">
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="font-display mt-3.5 text-lg font-semibold text-[#FAFAFA]">
              Нужно синхронизировать
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
              {syncSource === 'conflict'
                ? 'Есть изменения по билетам и на этом устройстве, и на другом. Нажмите, чтобы безопасно объединить прогресс.'
                : 'На другом устройстве изменился прогресс по билетам этой дисциплины. Синхронизируйте, чтобы увидеть актуальные отметки.'}
            </p>
            <button
              type="button"
              onClick={onSyncDiscipline}
              className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#FAFAFA] px-5 text-sm font-semibold text-[#09090B] transition-colors hover:bg-[#E4E4E7] active:scale-[0.98]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Синхронизировать</span>
            </button>
          </div>
        </div>
      )}
      {/* Return to narrator pill when user scrolled away during playback */}
      {showAudioButton && audioPlayer.isPlaying && autoScrollPaused && (
        <button
          type="button"
          onClick={handleResumeAutoScroll}
          className="fixed right-4 bottom-[calc(11.5rem+env(safe-area-inset-bottom))] z-40 inline-flex items-center gap-1.5 rounded-full border border-white/[0.18] bg-[#0B0B10]/94 px-3.5 py-2 text-xs font-medium text-[#FAFAFA] shadow-[0_10px_28px_rgba(0,0,0,0.55)] backdrop-blur-xl transition-transform hover:bg-[#14141B] active:scale-95 lg:bottom-[8.5rem]"
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Вернуться к диктору</span>
        </button>
      )}

      {showAudioButton && (
        <TicketAudioBar
          player={audioPlayer}
          questionNumber={selectedQuestion?.number ?? null}
          questionTitle={selectedQuestion?.title ?? ''}
        />
      )}
    </section>
  );
};
