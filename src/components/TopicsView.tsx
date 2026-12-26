import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Headphones,
  List,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  Star,
  X,
} from 'lucide-react';
import { APP_NAME } from '../config/brand';
import type {
  ExamData,
  ExamTopic,
  FontSizeOption,
  QuestionStatus,
  TopicKind,
  TopicTypeFilter,
} from '../types/exam';
import {
  buildSequentialTopicNumbers,
  buildTopicToQuestionsMap,
  classifyTopicTag,
  cleanTopicSubtitle,
  extractTopicSections,
  extractTopicToc,
  filterTopics,
  formatQuestionNumber,
  getQuestionStatus,
  getTagBadgeClass,
  groupTopicsByCategory,
  matchesTopicType,
} from '../utils/examHelpers';
import { ContentRenderer, HighlightedText } from './ContentRenderer';
import { FontSizeControl } from './FontSizeControl';
import { TicketAudioBar } from './TicketAudioBar';
import { useInteractiveSwipeBack } from '../hooks/useInteractiveSwipeBack';
import { useStudyAudioPlayer } from '../hooks/useStudyAudioPlayer';
import { getListScroll, saveListScroll } from '../utils/scrollMemory';

type TheoryMode = 'theme' | 'lecture' | 'practicum';

interface TopicsViewProps {
  data: ExamData;
  disciplineId: string;
  disciplineCode: string;
  selectedTopicId: string | null;
  questionStatuses: Record<string, QuestionStatus>;
  onGoHome: () => void;
  onOpenCatalog: () => void;
  onGoDisciplineRoot: () => void;
  onSelectTopic: (
    topicId: string | null,
    options?: {
      replace?: boolean;
      fromList?: boolean;
      preserveFromList?: boolean;
      skipTransition?: boolean;
    },
  ) => void;
  onOpenQuestion: (questionId: string, highlightQuery?: string) => void;
  fontSize: FontSizeOption;
  onDecreaseFont: () => void;
  onIncreaseFont: () => void;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  highlightQuery?: string;
  onClearHighlight: () => void;
  onRegisterScrollRef?: (ref: React.RefObject<HTMLElement | null>) => void;
  onReadProgressChange?: (progress: number | null) => void;
  bgAnimationEnabled?: boolean;
  onBeforeSwipeBack?: () => void;
  onReturnToList?: (section: 'topics' | 'tickets', options?: { fromSwipe?: boolean }) => void;
}

const PRACTICUM_PRACTICE_GROUP = 'Практические работы';
const PRACTICUM_LAB_GROUP = 'Лабораторные работы';

const MODE_META: Array<{ id: TheoryMode; label: string; itemLabel: string }> = [
  { id: 'theme', label: 'Темы', itemLabel: 'ТЕМА' },
  { id: 'lecture', label: 'Лекции', itemLabel: 'ЛЕКЦИЯ' },
  { id: 'practicum', label: 'Практикум', itemLabel: 'ПРАКТИКУМ' },
];

const LECTURE_DATE_RE = /(\d{2}\.\d{2}(?:\.\d{2})?(?:\s*-\s*\d{2}\.\d{2}(?:\.\d{2})?)?)/;

function extractLectureDateFromSubtitle(subtitle: string | undefined): string | null {
  if (!subtitle) return null;
  const m = subtitle.match(LECTURE_DATE_RE);
  return m ? m[1].replace(/\s*-\s*/g, '-') : null;
}

const BASE_TYPE_FILTERS: Array<{ id: TopicTypeFilter; label: string }> = [
  { id: 'all', label: 'Все' },
  { id: 'lecture', label: 'Лекции' },
  { id: 'practice', label: 'ПР' },
  { id: 'lab', label: 'ЛР' },
  { id: 'notes', label: 'Шпаргалки' },
];

function getTheoryModeForKind(kind: TopicKind | undefined): TheoryMode | null {
  if (kind === 'theme') return 'theme';
  if (kind === 'lecture') return 'lecture';
  if (kind === 'practice' || kind === 'lab') return 'practicum';
  return null;
}

function getTopicItemPrefix(
  topic: ExamTopic | null,
  hasKindModes: boolean,
  fallbackLabel: string,
): string {
  if (!hasKindModes) return 'ТЕМА';
  if (topic?.kind === 'lab') return 'ЛР';
  if (topic?.kind === 'practice') return 'ПР';
  if (topic?.kind === 'lecture') return 'ЛЕКЦИЯ';
  if (topic?.kind === 'theme') return 'ТЕМА';
  return fallbackLabel;
}

function groupPracticumTopics(
  topics: ExamTopic[],
): Array<{ category: string; topics: ExamTopic[] }> {
  const practices = topics
    .filter((t) => t.kind === 'practice')
    .sort((a, b) => a.order - b.order);
  const labs = topics
    .filter((t) => t.kind === 'lab')
    .sort((a, b) => a.order - b.order);
  const groups: Array<{ category: string; topics: ExamTopic[] }> = [];
  if (practices.length > 0) {
    groups.push({ category: PRACTICUM_PRACTICE_GROUP, topics: practices });
  }
  if (labs.length > 0) {
    groups.push({ category: PRACTICUM_LAB_GROUP, topics: labs });
  }
  return groups;
}

const expandedCatsCache = new Map<string, Record<string, boolean>>();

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

export const TopicsView: React.FC<TopicsViewProps> = ({
  data,
  disciplineId,
  disciplineCode,
  selectedTopicId,
  questionStatuses,
  onGoHome,
  onOpenCatalog,
  onGoDisciplineRoot,
  onSelectTopic,
  onOpenQuestion,
  fontSize,
  onDecreaseFont,
  onIncreaseFont,
  focusMode,
  onToggleFocusMode,
  highlightQuery,
  onClearHighlight,
  onRegisterScrollRef,
  onReadProgressChange,
  bgAnimationEnabled = true,
  onBeforeSwipeBack,
  onReturnToList,
}) => {
  // Determine available explicit kind modes (excluding cheatsheet t33)
  const modeBuckets = useMemo(() => {
    const counts: Record<TheoryMode, number> = {
      theme: 0,
      lecture: 0,
      practicum: 0,
    };
    for (const t of data.topics) {
      const mode = getTheoryModeForKind(t.kind);
      if (mode) {
        counts[mode] += 1;
      }
    }
    return counts;
  }, [data.topics]);

  const availableModes = useMemo(
    () => MODE_META.filter((m) => modeBuckets[m.id] > 0),
    [modeBuckets],
  );
  const hasKindModes = availableModes.length > 0;

  const defaultMode: TheoryMode = availableModes[0]?.id ?? 'theme';

  const [activeMode, setActiveMode] = useState<TheoryMode>(() => {
    if (selectedTopicId) {
      const matched = data.topics.find((t) => t.id === selectedTopicId);
      const matchedMode = matched ? getTheoryModeForKind(matched.kind) : null;
      if (matchedMode) {
        return matchedMode;
      }
    }
    return defaultMode;
  });

  const isDesktop = useIsDesktop();
  const [typeFilter, setTypeFilter] = useState<TopicTypeFilter>('all');
  const [selectedSection, setSelectedSection] = useState<string>('all');
  const [localQuery, setLocalQuery] = useState<string>('');
  const [mobileTocOpen, setMobileTocOpen] = useState<boolean>(false);
  const [readProgress, setReadProgress] = useState<number>(0);
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null);
  const mobileDetailOpen = !isDesktop && Boolean(selectedTopicId);

  const readerPaneRef = useRef<HTMLElement>(null);
  const lastProgressRef = useRef<number | null>(null);
  const prevMobileDetailRef = useRef<boolean>(mobileDetailOpen);
  const scrollKey = hasKindModes ? `${disciplineId}:topics:${activeMode}` : `${disciplineId}:topics:all`;
  const [, setExpandedVersion] = useState<number>(0);
  const expandedCats = expandedCatsCache.get(scrollKey) ?? {};

  // Reset mode and filters on discipline switch
  useEffect(() => {
    setLocalQuery('');
    setTypeFilter('all');
    setSelectedSection('all');
    const target = selectedTopicId ? data.topics.find((t) => t.id === selectedTopicId) : null;
    const targetMode = target ? getTheoryModeForKind(target.kind) : null;
    if (targetMode) {
      setActiveMode(targetMode);
    } else {
      setActiveMode(defaultMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disciplineId]);

  // If external navigation selects a topic of a different kind or hidden section, follow it
  useEffect(() => {
    if (!selectedTopicId) return;
    const matched = data.topics.find((t) => t.id === selectedTopicId);
    if (!matched) return;
    if (hasKindModes) {
      const matchedMode = getTheoryModeForKind(matched.kind);
      if (matchedMode && matchedMode !== activeMode) {
        setActiveMode(matchedMode);
        setSelectedSection('all');
      }
    }
    if (selectedSection !== 'all' && matched.section?.trim() !== selectedSection) {
      setSelectedSection('all');
    }
  }, [hasKindModes, selectedTopicId, data.topics, activeMode, selectedSection]);

  useEffect(() => {
    onRegisterScrollRef?.(readerPaneRef);
  }, [onRegisterScrollRef]);

  const backlinksMap = useMemo(
    () => buildTopicToQuestionsMap(data.questions),
    [data.questions],
  );

  // Topics visible in current mode (always hide cheatsheet t33 from Theory)
  const modeTopics = useMemo(() => {
    const visible = data.topics.filter((t) => t.kind !== 'cheatsheet');
    if (!hasKindModes) {
      return visible;
    }
    return visible.filter((t) => getTheoryModeForKind(t.kind) === activeMode);
  }, [data.topics, hasKindModes, activeMode]);

  // Gapless sequential numbering strictly following display order (independent 01..N / 01..M in practicum)
  const allGroupedTopics = useMemo(
    () =>
      hasKindModes && activeMode === 'practicum'
        ? groupPracticumTopics(modeTopics)
        : groupTopicsByCategory(modeTopics, data.categories),
    [hasKindModes, activeMode, modeTopics, data.categories],
  );

  const sequentialNumbers = useMemo(() => {
    if (hasKindModes && activeMode === 'practicum') {
      const map = new Map<string, number>();
      for (const group of allGroupedTopics) {
        group.topics.forEach((topic, idx) => {
          map.set(topic.id, idx + 1);
        });
      }
      return map;
    }
    return buildSequentialTopicNumbers(allGroupedTopics);
  }, [hasKindModes, activeMode, allGroupedTopics]);

  const hasIndependentTopics = useMemo(
    () => !hasKindModes && modeTopics.some((t) => matchesTopicType(t, 'independent')),
    [hasKindModes, modeTopics],
  );

  const typeFilters = useMemo(() => {
    if (!hasIndependentTopics) return BASE_TYPE_FILTERS;
    const out = [...BASE_TYPE_FILTERS];
    const notesIdx = out.findIndex((f) => f.id === 'notes');
    const srItem = { id: 'independent' as const, label: 'СР' };
    if (notesIdx >= 0) {
      out.splice(notesIdx, 0, srItem);
    } else {
      out.push(srItem);
    }
    return out;
  }, [hasIndependentTopics]);

  const availableSections = useMemo(
    () => (activeMode === 'practicum' ? [] : extractTopicSections(modeTopics, data.sections)),
    [activeMode, modeTopics, data.sections],
  );

  const filteredTopics = useMemo(() => {
    const base = hasKindModes
      ? modeTopics
      : filterTopics(modeTopics, { category: 'all', typeFilter });
    const bySection =
      selectedSection !== 'all' && availableSections.length > 1
        ? base.filter((t) => t.section?.trim() === selectedSection)
        : base;
    const q = localQuery.trim().toLowerCase();
    if (!q) return bySection;
    return bySection.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.subtitle.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q)),
    );
  }, [hasKindModes, modeTopics, typeFilter, selectedSection, availableSections.length, localQuery]);

  const groupedTopics = useMemo(
    () =>
      hasKindModes && activeMode === 'practicum'
        ? groupPracticumTopics(filteredTopics)
        : groupTopicsByCategory(filteredTopics, data.categories),
    [hasKindModes, activeMode, filteredTopics, data.categories],
  );

  // Ordered flat list matching visual category tree for Prev/Next pagination
  const orderedFilteredTopics: ExamTopic[] = useMemo(() => {
    const flat: ExamTopic[] = [];
    for (const group of groupedTopics) {
      for (const topic of group.topics) {
        flat.push(topic);
      }
    }
    return flat;
  }, [groupedTopics]);

  const orderedAllTopics: ExamTopic[] = useMemo(() => {
    const flat: ExamTopic[] = [];
    for (const group of allGroupedTopics) {
      for (const topic of group.topics) {
        flat.push(topic);
      }
    }
    return flat;
  }, [allGroupedTopics]);

  // Synchronously restore saved mobile list scroll position before paint (button, swipe, or popstate)
  useLayoutEffect(() => {
    const wasDetail = prevMobileDetailRef.current;
    prevMobileDetailRef.current = mobileDetailOpen;
    if (typeof window === 'undefined' || window.innerWidth >= 1024) return;
    if (wasDetail && !mobileDetailOpen) {
      const savedY = getListScroll(scrollKey);
      window.scrollTo({ top: savedY, behavior: 'auto' });
      const rafId = window.requestAnimationFrame(() => {
        if (Math.abs(window.scrollY - savedY) > 2) {
          window.scrollTo({ top: savedY, behavior: 'auto' });
        }
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [mobileDetailOpen, scrollKey]);

  // Synchronously know the category containing an explicitly selected topic (direct link / search / cross-link)
  const autoExpandedCategory = useMemo(() => {
    if (!selectedTopicId) return null;
    const ownerGroup = allGroupedTopics.find((g) => g.topics.some((t) => t.id === selectedTopicId));
    return ownerGroup ? ownerGroup.category : null;
  }, [selectedTopicId, allGroupedTopics]);

  // Persist auto-expanded category synchronously before paint so returning to the list keeps full height
  useLayoutEffect(() => {
    if (!autoExpandedCategory) return;
    const prev = expandedCatsCache.get(scrollKey) ?? {};
    if (prev[autoExpandedCategory]) return;
    expandedCatsCache.set(scrollKey, { ...prev, [autoExpandedCategory]: true });
    setExpandedVersion((v) => v + 1);
  }, [autoExpandedCategory, scrollKey]);

  // Always keep a topic open on desktop (lg+) matching Tickets workspace
  useEffect(() => {
    if (orderedAllTopics.length === 0) return;
    if (typeof window === 'undefined' || window.innerWidth < 1024) return;
    const isInMode = selectedTopicId && orderedAllTopics.some((t) => t.id === selectedTopicId);
    if (!selectedTopicId || !isInMode) {
      onSelectTopic(orderedAllTopics[0].id, { replace: true, skipTransition: true });
    }
  }, [orderedAllTopics, selectedTopicId, onSelectTopic]);

  const activeTopic: ExamTopic | null = useMemo(() => {
    if (selectedTopicId) {
      return (
        modeTopics.find((t) => t.id === selectedTopicId) ??
        data.topics.find((t) => t.id === selectedTopicId && t.kind !== 'cheatsheet') ??
        orderedAllTopics[0] ??
        null
      );
    }
    return orderedAllTopics[0] ?? null;
  }, [selectedTopicId, modeTopics, data.topics, orderedAllTopics]);

  const activeIndex = useMemo(() => {
    if (!activeTopic) return -1;
    const inFiltered = orderedFilteredTopics.findIndex((t) => t.id === activeTopic.id);
    if (inFiltered >= 0) return inFiltered;
    return orderedAllTopics.findIndex((t) => t.id === activeTopic.id);
  }, [activeTopic, orderedFilteredTopics, orderedAllTopics]);

  const navList = useMemo(() => {
    if (activeTopic && orderedFilteredTopics.some((t) => t.id === activeTopic.id)) {
      return orderedFilteredTopics;
    }
    return orderedAllTopics;
  }, [activeTopic, orderedFilteredTopics, orderedAllTopics]);

  const prevTopic = activeIndex > 0 ? navList[activeIndex - 1] : null;
  const nextTopic =
    activeIndex >= 0 && activeIndex < navList.length - 1 ? navList[activeIndex + 1] : null;

  const tocItems = useMemo(
    () => (activeTopic ? extractTopicToc(activeTopic.blocks, `topic-${activeTopic.id}`) : []),
    [activeTopic],
  );

  // Universal audio player for themes and lectures (manifest-driven or enabled for mdk-06-01)
  const audioPlayer = useStudyAudioPlayer({
    disciplineId,
    disciplineLabel: disciplineCode,
    items: navList,
    activeItem: activeTopic,
    getItemNumber: (item) => sequentialNumbers.get(item.id) ?? item.order,
    onSelectItem: (topicId) => {
      onSelectTopic(topicId, { replace: true, preserveFromList: true, skipTransition: true });
      if (highlightQuery) onClearHighlight();
    },
    enabled: true,
  });

  const showAudioButton = disciplineId === 'mdk-06-01' || audioPlayer.hasAnyNeuralAudio;

  const [autoScrollPaused, setAutoScrollPaused] = useState(false);
  const autoScrollPausedRef = useRef(false);
  const lastScrolledCueKeyRef = useRef<string>('');

  useEffect(() => {
    autoScrollPausedRef.current = autoScrollPaused;
  }, [autoScrollPaused]);

  useEffect(() => {
    setAutoScrollPaused(false);
    lastScrolledCueKeyRef.current = '';
  }, [activeTopic?.id]);

  // Pause auto-scroll when the user manually scrolls or swipes during playback
  useEffect(() => {
    if (!audioPlayer.isPlaying) {
      setAutoScrollPaused(false);
      return;
    }
    const onUserScrollIntent = () => {
      if (!autoScrollPausedRef.current) {
        setAutoScrollPaused(true);
      }
    };
    window.addEventListener('wheel', onUserScrollIntent, { passive: true });
    window.addEventListener('touchmove', onUserScrollIntent, { passive: true });
    return () => {
      window.removeEventListener('wheel', onUserScrollIntent);
      window.removeEventListener('touchmove', onUserScrollIntent);
    };
  }, [audioPlayer.isPlaying]);

  // Smooth auto-scroll to active spoken block while auto-follow is active
  useEffect(() => {
    if (!audioPlayer.isPlaying || autoScrollPausedRef.current || !audioPlayer.activeCue) {
      return;
    }
    const cue = audioPlayer.activeCue;
    if (cue.blockIndex < 0) return;
    const key = `${activeTopic?.id ?? ''}:${cue.blockIndex}:${cue.itemIndex ?? ''}`;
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
  }, [audioPlayer.isPlaying, audioPlayer.activeCue, activeTopic?.id]);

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

  // Reset TOC state on topic change (scroll reset handled centrally in App.tsx applyRouteNow)
  useEffect(() => {
    setMobileTocOpen(false);
    setActiveHeadingId(tocItems[0]?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTopic?.id]);

  // Track reading progress + active TOC heading on scroll
  useEffect(() => {
    if (!activeTopic) {
      if (lastProgressRef.current !== null) {
        lastProgressRef.current = null;
        setReadProgress(0);
        onReadProgressChange?.(null);
      }
      return;
    }
    const updateProgress = () => {
      const isMobileList = window.innerWidth < 1024 && !mobileDetailOpen;
      if (isMobileList) {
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

      if (tocItems.length > 0) {
        let current = tocItems[0].id;
        for (const item of tocItems) {
          const el = document.getElementById(item.id);
          if (el) {
            const rect = el.getBoundingClientRect();
            if (rect.top <= 128) {
              current = item.id;
            }
          }
        }
        setActiveHeadingId((prevHeading) => (prevHeading === current ? prevHeading : current));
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
  }, [activeTopic, tocItems, mobileDetailOpen, onReadProgressChange]);

  useEffect(() => {
    return () => {
      onReadProgressChange?.(null);
    };
  }, [onReadProgressChange]);

  const scrollToHeading = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveHeadingId(id);
      setMobileTocOpen(false);
    }
  };

  const toggleCategoryExpand = (cat: string) => {
    const prev = expandedCatsCache.get(scrollKey) ?? {};
    const next = { ...prev, [cat]: !prev[cat] };
    expandedCatsCache.set(scrollKey, next);
    setExpandedVersion((v) => v + 1);
  };

  const allGroupsExpanded =
    groupedTopics.length > 0 && groupedTopics.every((g) => Boolean(expandedCats[g.category]));

  const handleToggleAllCategories = () => {
    if (allGroupsExpanded) {
      expandedCatsCache.set(scrollKey, {});
    } else {
      const next: Record<string, boolean> = {};
      for (const g of groupedTopics) {
        next[g.category] = true;
      }
      expandedCatsCache.set(scrollKey, next);
    }
    setExpandedVersion((v) => v + 1);
  };

  const handleOpenTopic = (topicId: string) => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024;
    if (isMobile) {
      if (!mobileDetailOpen) {
        saveListScroll(scrollKey, window.scrollY);
      }
      onSelectTopic(topicId, { fromList: true, replace: false });
    } else {
      onSelectTopic(topicId, { replace: true, skipTransition: true });
    }
    if (highlightQuery) onClearHighlight();
  };

  const handleStepTopic = (topicId: string) => {
    onSelectTopic(topicId, { replace: true, preserveFromList: true, skipTransition: true });
    if (highlightQuery) onClearHighlight();
  };

  const handleBackToList = () => {
    if (onReturnToList) {
      onReturnToList('topics');
    } else {
      onSelectTopic(null);
    }
  };

  const handleSwipeBack = () => {
    if (onReturnToList) {
      onReturnToList('topics', { fromSwipe: true });
    } else {
      onBeforeSwipeBack?.();
      onSelectTopic(null);
    }
  };

  const swipeBack = useInteractiveSwipeBack({
    enabled: mobileDetailOpen,
    onBack: handleSwipeBack,
    animEnabled: bgAnimationEnabled,
    savedListScrollY: getListScroll(scrollKey),
  });

  const handleSwitchMode = (nextMode: TheoryMode) => {
    if (nextMode === activeMode) return;
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && !mobileDetailOpen) {
      saveListScroll(scrollKey, window.scrollY);
    }
    setActiveMode(nextMode);
    setSelectedSection('all');
    setLocalQuery('');
    const nextTopics = data.topics.filter((t) => getTheoryModeForKind(t.kind) === nextMode);
    const nextGrouped =
      nextMode === 'practicum'
        ? groupPracticumTopics(nextTopics)
        : groupTopicsByCategory(nextTopics, data.categories);
    const firstTopic = nextGrouped[0]?.topics[0] ?? nextTopics[0] ?? null;

    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      onSelectTopic(firstTopic ? firstTopic.id : null, { replace: true, skipTransition: true });
    } else {
      onSelectTopic(null, { replace: true, skipTransition: true });
      const nextKey = `${disciplineId}:topics:${nextMode}`;
      const savedY = getListScroll(nextKey);
      window.scrollTo({ top: savedY, behavior: 'auto' });
    }
  };

  const resetFilters = () => {
    setTypeFilter('all');
    setSelectedSection('all');
    setLocalQuery('');
  };

  const currentModeMeta =
    MODE_META.find((m) => m.id === activeMode) ?? MODE_META[0];
  const hasFilters =
    (!hasKindModes && typeFilter !== 'all') ||
    selectedSection !== 'all' ||
    localQuery.trim().length > 0;
  const backlinks = activeTopic ? backlinksMap.get(activeTopic.id) ?? [] : [];
  const activeSeqNum = activeTopic ? sequentialNumbers.get(activeTopic.id) ?? activeTopic.order : 1;
  const cleanedSubtitle = activeTopic ? cleanTopicSubtitle(activeTopic.subtitle) : '';
  const itemBadgePrefix = getTopicItemPrefix(activeTopic, hasKindModes, currentModeMeta.itemLabel);
  const breadcrumbNumPrefix =
    hasKindModes && (activeTopic?.kind === 'practice' || activeTopic?.kind === 'lab')
      ? `${itemBadgePrefix} `
      : '';
  const modeDisplayLabel = hasKindModes ? currentModeMeta.label : 'Темы';

  return (
    <section
      aria-label="Теория: темы, лекции, практики и лабораторные работы"
      className="mx-auto flex w-full max-w-[1920px] flex-1 flex-col lg:flex-row"
    >
      {/* Left Glass Navigation Panel (360px on lg/xl, 400px on 2K) */}
      <aside
        ref={swipeBack.underlayRef}
        aria-label="Навигация по темам"
        className={`${
          mobileDetailOpen
            ? swipeBack.isSwiping
              ? 'fixed inset-x-0 top-[52px] bottom-0 z-20 block overflow-y-auto bg-transparent pb-24 md:top-[56px] lg:static lg:inset-auto lg:z-auto lg:flex lg:overflow-visible lg:bg-transparent lg:pb-0'
              : 'hidden lg:flex'
            : 'flex'
        } ${
          focusMode ? 'lg:hidden' : 'lg:w-[360px] 2xl:w-[400px]'
        } shrink-0 flex-col border-white/[0.08] bg-transparent lg:sticky lg:top-14 lg:h-[calc(100vh-56px)] lg:border-r lg:bg-[#09090D]/44 lg:backdrop-blur-[6px]`}
      >
        <div className="space-y-2.5 border-b border-white/[0.08] bg-[#09090D]/55 px-3 py-3 backdrop-blur-md lg:bg-transparent lg:backdrop-blur-none">
          {/* Mobile breadcrumbs on list view */}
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
            <span className="shrink-0 text-[#E4E4E7]">Теория</span>
          </nav>

          {/* Mode switcher: Темы | Лекции | Практикум */}
          {hasKindModes && availableModes.length > 1 && (
            <div
              role="tablist"
              aria-label="Разделы теории"
              className="grid gap-1 rounded-lg border border-white/[0.09] bg-white/[0.03] p-0.5"
              style={{ gridTemplateColumns: `repeat(${availableModes.length}, minmax(0, 1fr))` }}
            >
              {availableModes.map((mode) => {
                const isActive = activeMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleSwitchMode(mode.id)}
                    className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-md px-1.5 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 sm:text-xs ${
                      isActive
                        ? 'bg-white/[0.12] text-[#FAFAFA] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                        : 'text-[#A1A1AA] hover:bg-white/[0.04] hover:text-[#FAFAFA]'
                    }`}
                  >
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Compact search input */}
          <div className="flex items-center gap-1.5">
            <div className="relative min-w-0 flex-1">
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
                className="h-9 w-full rounded-md border border-white/[0.11] bg-white/[0.035] pr-3 pl-9 text-xs text-[#FAFAFA] placeholder:text-[#71717A] focus:border-white/30 focus:outline-none"
              />
            </div>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                aria-label="Сбросить фильтры"
                title="Сбросить фильтры"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/[0.11] bg-white/[0.03] text-[#A1A1AA] hover:bg-white/[0.07] hover:text-[#FAFAFA]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Optional top-level sections strip (auto-hidden when discipline has <= 1 section) */}
          {availableSections.length > 1 && (
            <div
              role="group"
              aria-label="Разделы дисциплины"
              className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
            >
              <button
                type="button"
                onClick={() => setSelectedSection('all')}
                aria-pressed={selectedSection === 'all'}
                className={`h-7 shrink-0 rounded-md border px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  selectedSection === 'all'
                    ? 'border-white/[0.22] bg-white/[0.12] text-[#FAFAFA]'
                    : 'border-white/[0.08] bg-white/[0.025] text-[#A1A1AA] hover:border-white/[0.16] hover:text-[#FAFAFA]'
                }`}
              >
                Все
              </button>
              {availableSections.map((section) => {
                const isActive = selectedSection === section;
                return (
                  <button
                    key={section}
                    type="button"
                    onClick={() => setSelectedSection(section)}
                    aria-pressed={isActive}
                    className={`h-7 shrink-0 rounded-md border px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      isActive
                        ? 'border-white/[0.22] bg-white/[0.12] text-[#FAFAFA]'
                        : 'border-white/[0.08] bg-white/[0.025] text-[#A1A1AA] hover:border-white/[0.16] hover:text-[#FAFAFA]'
                    }`}
                  >
                    {section}
                  </button>
                );
              })}
            </div>
          )}

          {/* Fallback filter chips only when dataset has no explicit topic.kind */}
          {!hasKindModes && (
            <div className="relative">
              <div
                role="group"
                aria-label="Фильтр по типу материала"
                className="no-scrollbar flex items-center gap-1 overflow-x-auto pr-7"
              >
                {typeFilters.map((tf) => {
                  const active = typeFilter === tf.id;
                  return (
                    <button
                      key={tf.id}
                      type="button"
                      onClick={() => setTypeFilter(tf.id)}
                      aria-pressed={active}
                      className={`min-h-[32px] shrink-0 rounded-md border px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
                        active
                          ? 'border-white/[0.20] bg-white/[0.11] text-[#FAFAFA]'
                          : 'border-white/[0.07] bg-white/[0.02] text-[#A1A1AA] hover:border-white/[0.15] hover:text-[#FAFAFA]'
                      }`}
                    >
                      {tf.label}
                    </button>
                  );
                })}
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 bottom-0 w-7 bg-gradient-to-l from-[#0A0A0D] to-transparent"
              />
            </div>
          )}
          {groupedTopics.length > 0 && !localQuery.trim() && (
            <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-[#71717A]">
              <span className="font-mono tabular-nums">
                {modeDisplayLabel}: {filteredTopics.length}
              </span>
              <button
                type="button"
                onClick={handleToggleAllCategories}
                className="transition-colors hover:text-[#FAFAFA]"
              >
                {allGroupsExpanded ? 'Свернуть все' : 'Развернуть все'}
              </button>
            </div>
          )}
        </div>

        {/* Smooth CSS Grid accordion category tree (collapsed by default on both mobile & desktop) */}
        <div className="space-scroll flex-1 overflow-visible pb-24 lg:overflow-y-auto lg:pb-6">
          {groupedTopics.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="text-sm font-medium text-[#FAFAFA]">Подходящих материалов не найдено</p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-white/[0.12] bg-white/[0.06] px-4 text-xs font-medium text-[#FAFAFA] hover:bg-white/[0.11]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Сбросить фильтры</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {groupedTopics.map((group) => {
                const isExpanded =
                  Boolean(localQuery.trim()) ||
                  Boolean(expandedCats[group.category]) ||
                  group.category === autoExpandedCategory;
                return (
                  <div key={group.category}>
                    <button
                      type="button"
                      onClick={() => toggleCategoryExpand(group.category)}
                      aria-expanded={isExpanded}
                      className={`flex min-h-[42px] w-full items-center justify-between gap-2 bg-white/[0.025] px-3.5 py-2 text-left text-[11px] font-medium transition-colors hover:bg-white/[0.045] hover:text-[#FAFAFA] ${
                        isExpanded ? 'text-[#E4E4E7]' : 'text-[#A1A1AA]'
                      }`}
                    >
                      <span className="truncate font-semibold tracking-wide uppercase">
                        {group.category}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[10px] text-[#71717A] tabular-nums">
                        <span>{group.topics.length}</span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform duration-[250ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            isExpanded ? 'rotate-0 text-[#D4D4D8]' : '-rotate-90'
                          }`}
                          aria-hidden="true"
                        />
                      </span>
                    </button>

                    <div
                      className="accordion-panel"
                      data-open={isExpanded ? 'true' : 'false'}
                      aria-hidden={!isExpanded}
                    >
                      <div className="accordion-panel-inner">
                        <ul className="accordion-panel-list divide-y divide-white/[0.05]">
                          {group.topics.map((topic) => {
                            const isActive = isDesktop && activeTopic?.id === topic.id;
                            const seqNum = sequentialNumbers.get(topic.id) ?? topic.order;
                            return (
                              <li key={topic.id}>
                                <button
                                  type="button"
                                  tabIndex={isExpanded ? 0 : -1}
                                  onClick={() => handleOpenTopic(topic.id)}
                                  className={`relative flex min-h-[48px] w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/30 active:scale-[0.99] active:bg-white/[0.08] ${
                                    isActive
                                      ? 'bg-white/[0.08] text-[#FAFAFA]'
                                      : 'text-[#D4D4D8] hover:bg-white/[0.04] hover:text-[#FAFAFA]'
                                  }`}
                                >
                                  {isActive && (
                                    <span
                                      aria-hidden="true"
                                      className="absolute top-0 bottom-0 left-0 w-[2px] bg-[#FAFAFA]"
                                    />
                                  )}
                                  <span
                                    className={`mt-[1px] shrink-0 font-mono text-xs font-medium tabular-nums ${
                                      isActive ? 'text-[#FAFAFA]' : 'text-[#71717A]'
                                    }`}
                                  >
                                    {String(seqNum).padStart(2, '0')}
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span
                                      className={`line-clamp-2 text-[13px] leading-[1.35] ${
                                        isActive ? 'font-medium text-[#FAFAFA]' : 'text-[#D4D4D8]'
                                      }`}
                                    >
                                      {topic.title}
                                    </span>
                                    {(() => {
                                      const isLectureItem =
                                        topic.kind === 'lecture' || (hasKindModes && activeMode === 'lecture');
                                      const lectureDate = isLectureItem
                                        ? extractLectureDateFromSubtitle(topic.subtitle)
                                        : null;
                                      const dateAlreadyInTags =
                                        lectureDate &&
                                        topic.tags.some((tag) => tag.includes(lectureDate));
                                      const showDateBadge = Boolean(lectureDate && !dateAlreadyInTags);
                                      if (!showDateBadge && topic.tags.length === 0 && !topic.isPriority) {
                                        return null;
                                      }
                                      return (
                                        <span className="mt-1.5 flex flex-wrap items-center gap-1">
                                          {showDateBadge && (
                                            <span className="rounded border border-white/[0.12] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#A1A1AA] tabular-nums">
                                              {lectureDate}
                                            </span>
                                          )}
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
                                          {topic.isPriority && (
                                            <Star
                                              className="ml-0.5 h-3 w-3 fill-[#EAB308] text-[#EAB308]"
                                              aria-label="Приоритетная тема"
                                            />
                                          )}
                                        </span>
                                      );
                                    })()}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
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

      {/* Center Document Reader */}
      <article
        ref={(el) => {
          readerPaneRef.current = el;
          swipeBack.readerRef.current = el;
        }}
        aria-label={activeTopic ? `${modeDisplayLabel}: ${activeTopic.title}` : 'Чтение материала'}
        className={`${
          mobileDetailOpen
            ? swipeBack.isSwiping
              ? 'flex flex-col border-l border-white/[0.12] bg-transparent lg:border-l-0'
              : 'flex flex-col'
            : 'hidden lg:block'
        } min-w-0 flex-1 pb-4 lg:pb-16`}
      >
        {/* Mobile sticky reader top bar (flush directly under 52px/56px header) */}
        <div className="obs-header-glass sticky top-[52px] z-20 flex items-center justify-between gap-2 border-b border-white/[0.08] px-3 py-1.5 md:top-[56px] lg:hidden">
          <button
            type="button"
            onClick={handleBackToList}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-[#FAFAFA] whitespace-nowrap active:scale-[0.97]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{modeDisplayLabel}</span>
          </button>

          <div className="flex items-center gap-1.5">
            {showAudioButton && activeTopic && (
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
          className={`mx-auto w-full max-w-4xl flex-1 px-4 pt-5 sm:px-7 lg:px-10 lg:pt-7 lg:pb-0 ${
            audioPlayer.isPanelOpen && !audioPlayer.isMinimized ? 'pb-64' : 'pb-28'
          }`}
        >
          {!activeTopic ? (
            <div className="py-20 text-center">
              <p className="text-sm text-[#A1A1AA]">Выберите материал из списка слева.</p>
            </div>
          ) : (
            <>
              {/* Clickable Breadcrumbs + Reading Controls */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <nav
                  aria-label="Хлебные крошки"
                  className="no-scrollbar flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs text-[#A1A1AA]"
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
                    {modeDisplayLabel}
                  </button>
                  <span className="hidden shrink-0 lg:inline">{modeDisplayLabel}</span>
                  <span className="shrink-0 text-white/20">/</span>
                  <span className="shrink-0 font-mono text-[#E4E4E7] tabular-nums">
                    {breadcrumbNumPrefix}№{String(activeSeqNum).padStart(2, '0')}
                  </span>
                </nav>

                <div className="hidden items-center gap-2 lg:flex">
                  {showAudioButton && activeTopic && (
                    <button
                      type="button"
                      onClick={audioPlayer.togglePanel}
                      aria-pressed={audioPlayer.isPanelOpen}
                      aria-label="Открыть панель аудиоплеера"
                      className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
                        audioPlayer.isPanelOpen || audioPlayer.isPlaying
                          ? 'border-white/[0.24] bg-white/[0.12] text-[#FAFAFA]'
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
                        ? 'border-white/[0.22] bg-white/[0.11] text-[#FAFAFA]'
                        : 'border-white/[0.11] bg-white/[0.03] text-[#A1A1AA] hover:border-white/[0.20] hover:text-[#FAFAFA]'
                    }`}
                  >
                    {focusMode ? (
                      <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span className="hidden xl:inline">
                      {focusMode ? 'Показать панели' : 'Фокус'}
                    </span>
                    <kbd className="rounded bg-white/[0.06] px-1 font-mono text-[10px] text-[#71717A]">
                      F
                    </kbd>
                  </button>
                </div>
              </div>

              {highlightQuery && (
                <div className="mb-5 flex items-center justify-between gap-2 rounded-md border border-white/[0.14] bg-white/[0.05] px-3.5 py-2 text-xs text-[#D4D4D8]">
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
                  <span className="font-mono font-semibold text-[#FAFAFA] tabular-nums">
                    {itemBadgePrefix} {String(activeSeqNum).padStart(2, '0')}
                  </span>
                  <span aria-hidden="true" className="text-white/20">
                    /
                  </span>
                  <span className="text-[#A1A1AA]">
                    {activeTopic.section?.trim()
                      ? `${activeTopic.section.trim()} · ${activeTopic.category}`
                      : activeTopic.category}
                  </span>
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

                {cleanedSubtitle && (
                  <p className="mt-2 text-sm text-[#A1A1AA]">{cleanedSubtitle}</p>
                )}

                {activeTopic.tags.length > 0 && (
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
                )}

                {/* Inline related tickets below 2xl (2xl uses right rail) */}
                {backlinks.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-4 2xl:hidden">
                    <span className="text-xs text-[#A1A1AA]">Связанные билеты:</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {backlinks.map((q) => {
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
                            onClick={() => onOpenQuestion(q.id, highlightQuery)}
                            title={q.title}
                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-white/[0.12] bg-white/[0.04] px-2 font-mono text-xs font-medium text-[#FAFAFA] tabular-nums transition-colors hover:border-white/[0.22] hover:bg-white/[0.08]"
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} aria-hidden="true" />
                            <span>#{formatQuestionNumber(q.number)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </header>

              {/* Collapsible TOC below 2xl */}
              {tocItems.length > 1 && (
                <div className="mt-5 rounded-lg border border-white/[0.08] bg-white/[0.03] 2xl:hidden">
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
                    <nav
                      aria-label="Оглавление темы"
                      className="border-t border-white/[0.07] px-3 py-2.5"
                    >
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
                  key={activeTopic.id}
                  blocks={activeTopic.blocks}
                  idPrefix={`topic-${activeTopic.id}`}
                  fontSize={fontSize}
                  highlightQuery={highlightQuery}
                  activeAudioCue={audioPlayer.activeCue}
                  audioInteractive={showAudioButton && audioPlayer.audioInteractive}
                  onSeekToAudioTarget={audioPlayer.seekToTarget}
                />
              </div>

              {/* Desktop Prev / Next pagination */}
              <footer className="mt-12 hidden flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-6 lg:flex">
                <button
                  type="button"
                  disabled={!prevTopic}
                  onClick={() => prevTopic && handleStepTopic(prevTopic.id)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-white/[0.11] bg-white/[0.04] px-4 py-2 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-white/[0.20] hover:bg-white/[0.08] hover:text-[#FAFAFA] disabled:cursor-not-allowed disabled:opacity-35 sm:text-sm"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Предыдущий</span>
                </button>

                <button
                  type="button"
                  disabled={!nextTopic}
                  onClick={() => nextTopic && handleStepTopic(nextTopic.id)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-md bg-[#FAFAFA] px-4 py-2 text-xs font-medium text-[#09090B] transition-colors hover:bg-[#E4E4E7] disabled:cursor-not-allowed disabled:opacity-35 sm:text-sm"
                >
                  <span>Следующий</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              </footer>
            </>
          )}
        </div>

        {/* Mobile sticky Prev / Next bar perched cleanly above bottom dock (hidden while expanded audio player is open) */}
        {activeTopic &&
          (prevTopic || nextTopic) &&
          !(audioPlayer.isPanelOpen && !audioPlayer.isMinimized) && (
          <div className="obs-header-glass sticky bottom-[58px] z-20 flex items-center justify-between gap-2 border-t border-white/[0.08] px-3 py-2 lg:hidden">
            <button
              type="button"
              disabled={!prevTopic}
              onClick={() => prevTopic && handleStepTopic(prevTopic.id)}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/[0.11] bg-white/[0.04] px-3 text-xs font-medium text-[#D4D4D8] transition-colors hover:bg-white/[0.09] hover:text-[#FAFAFA] disabled:opacity-35 active:scale-[0.98]"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Пред.</span>
            </button>

            <span className="shrink-0 px-2 font-mono text-[11px] text-[#71717A] tabular-nums">
              {String(activeIndex + 1).padStart(2, '0')} / {String(navList.length).padStart(2, '0')}
            </span>

            <button
              type="button"
              disabled={!nextTopic}
              onClick={() => nextTopic && handleStepTopic(nextTopic.id)}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#FAFAFA] px-3 text-xs font-medium text-[#09090B] transition-colors hover:bg-[#E4E4E7] disabled:opacity-35 active:scale-[0.98]"
            >
              <span>След.</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        )}
      </article>

      {/* Right Context Rail on 2K (2xl:, 300px) - hidden in Focus Mode */}
      {activeTopic && !focusMode && (
        <aside
          aria-label="Содержание и связанные билеты"
          className="space-scroll hidden w-[300px] shrink-0 flex-col overflow-y-auto border-l border-white/[0.08] px-5 py-6 lg:bg-[#09090D]/44 lg:backdrop-blur-[6px] 2xl:sticky 2xl:top-14 2xl:flex 2xl:h-[calc(100vh-56px)]"
        >
          <button
            type="button"
            onClick={onToggleFocusMode}
            className="mb-5 inline-flex min-h-[36px] w-full items-center justify-between gap-2 rounded-md border border-white/[0.11] bg-white/[0.03] px-3 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-white/[0.20] hover:bg-white/[0.07] hover:text-[#FAFAFA]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Maximize2 className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
              <span>Режим фокуса</span>
            </span>
            <kbd className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-[#71717A]">
              F
            </kbd>
          </button>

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
              <nav aria-label="Содержание темы">
                <ul className="space-y-0.5 border-l border-white/[0.08]">
                  {tocItems.map((item) => {
                    const isActive = activeHeadingId === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => scrollToHeading(item.id)}
                          className={`-ml-px w-full border-l py-1.5 text-left text-xs leading-snug transition-colors hover:text-[#FAFAFA] ${
                            isActive
                              ? 'border-[#FAFAFA] font-medium text-[#FAFAFA]'
                              : 'border-transparent'
                          } ${
                            item.level === 2
                              ? `pl-5 ${isActive ? '' : 'text-[#71717A]'}`
                              : `pl-3 ${isActive ? '' : 'font-medium text-[#D4D4D8]'}`
                          }`}
                        >
                          {item.text}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            </div>
          )}

          {backlinks.length > 0 && (
            <div className={tocItems.length > 1 ? 'mt-6 border-t border-white/[0.08] pt-5' : ''}>
              <p className="font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
                Связанные билеты ({backlinks.length})
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {backlinks.map((q) => {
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
                      onClick={() => onOpenQuestion(q.id, highlightQuery)}
                      title={q.title}
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-white/[0.12] bg-white/[0.04] px-2.5 font-mono text-xs font-medium text-[#FAFAFA] tabular-nums transition-colors hover:border-white/[0.24] hover:bg-white/[0.09]"
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} aria-hidden="true" />
                      <span>#{formatQuestionNumber(q.number)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      )}

      {/* Return to narrator pill when user scrolled away during playback */}
      {showAudioButton && audioPlayer.isPlaying && autoScrollPaused && (
        <button
          type="button"
          onClick={handleResumeAutoScroll}
          className="fixed right-4 bottom-[calc(11.5rem+env(safe-area-inset-bottom))] z-40 inline-flex items-center gap-1.5 rounded-full border border-white/[0.18] bg-[#0B0B10]/[0.96] px-3.5 py-2 text-xs font-medium text-[#FAFAFA] shadow-[0_10px_28px_rgba(0,0,0,0.55)] backdrop-blur-xl transition-transform hover:bg-[#14141B] active:scale-95 lg:bottom-[8.5rem]"
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Вернуться к диктору</span>
        </button>
      )}

      {/* Universal Audio Player Bar for Themes & Lectures */}
      {showAudioButton && activeTopic && (
        <TicketAudioBar
          player={audioPlayer}
          questionNumber={activeSeqNum}
          questionTitle={activeTopic.title}
          itemLabel={itemBadgePrefix.toLowerCase()}
          badgePrefix={`${itemBadgePrefix} `}
          hideSkipMastered
        />
      )}
    </section>
  );
};
