import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_DISCIPLINE_ID,
  DISCIPLINES,
  LIBRARY_FOLDERS,
  getDisciplineById,
  getDisciplineDefaultSection,
} from './data/disciplines';
import { FLASHCARDS } from './data/flashcards';
import type { ActiveTab, AppRoute, DisciplineSection, ExamData } from './types/exam';
import { countQuestionStatuses, getCheatSheetTopic } from './utils/examHelpers';
import { getFolderPath } from './utils/libraryTree';
import { buildRoutePath, parseRoute } from './utils/router';
import {
  applyAppUpdate,
  consumeJustUpdatedFlag,
  dismissAppUpdate,
  subscribeAppUpdate,
} from './utils/swUpdater';
import {
  pushRecentItem,
  pushRecentSearch,
  readRecentItems,
  readRecentSearches,
  type RecentStudyItem,
} from './utils/recentHistory';
import type { SearchableDisciplineEntry } from './utils/search';
import { useExamProgress } from './hooks/useExamProgress';
import { useTheme } from './hooks/useTheme';
import { useSeasonalMode } from './hooks/useSeasonalMode';
import { consumeActiveModalHistoryEntry } from './hooks/useModalHistoryBack';
import { SpaceBackground } from './components/SpaceBackground';
import { SeasonalOverlay } from './components/SeasonalOverlay';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { HomeView } from './components/HomeView';
import { DisciplinesView } from './components/DisciplinesView';
import { QuestionsView, type TicketsSubTab } from './components/QuestionsView';
import { TopicsView } from './components/TopicsView';
import { SearchOverlay } from './components/SearchOverlay';
import { InstallGuideModal } from './components/InstallPwaButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { UpdateToast } from './components/UpdateToast';
import { BackToTop } from './components/BackToTop';

const LazyWelcomeModal = React.lazy(() =>
  import('./components/WelcomeModal').then((m) => ({ default: m.WelcomeModal })),
);
const LazyAboutModal = React.lazy(() =>
  import('./components/AboutModal').then((m) => ({ default: m.AboutModal })),
);
const LazyRandomQuizModal = React.lazy(() =>
  import('./components/RandomQuizModal').then((m) => ({ default: m.RandomQuizModal })),
);
const LazySyncModal = React.lazy(() =>
  import('./components/SyncModal').then((m) => ({ default: m.SyncModal })),
);

interface NavigationApiEvent extends Event {
  hasUAVisualTransition?: boolean;
}

interface NavigationApiLike {
  addEventListener: (type: 'navigate', listener: (event: NavigationApiEvent) => void) => void;
  removeEventListener: (type: 'navigate', listener: (event: NavigationApiEvent) => void) => void;
}

type TransitionType = 'tab' | 'push' | 'pop' | 'none';
type RoutePhase = 'idle' | 'out' | 'in';

interface NavigateOptions {
  replace?: boolean;
  skipTransition?: boolean;
  fromList?: boolean;
  preserveFromList?: boolean;
  transitionType?: TransitionType;
}

function getRouteDepth(r: AppRoute): number {
  if (r.page === 'home') return 0;
  if (r.page === 'disciplines') {
    return 1 + (r.folderId ? getFolderPath(LIBRARY_FOLDERS, r.folderId).length : 0);
  }
  if (r.page === 'discipline') return r.itemId ? 3 : 2;
  return 0;
}

if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
  window.history.scrollRestoration = 'manual';
}

const StudioApp = import.meta.env.DEV
  ? React.lazy(() => import('virtual:studio-app') as Promise<{ default: React.ComponentType }>)
  : null;

function StudioHost() {
  const [studioImpulse, setStudioImpulse] = useState(0);
  const { theme } = useTheme();
  const { enabled: winterEnabled } = useSeasonalMode();

  useEffect(() => {
    const onImpulse = () => setStudioImpulse((n) => n + 1);
    window.addEventListener('studium:space-impulse', onImpulse);
    return () => window.removeEventListener('studium:space-impulse', onImpulse);
  }, []);

  if (!StudioApp) return null;

  return (
    <>
      <SpaceBackground
        animationEnabled={true}
        impulseKey={studioImpulse > 0 ? `studio:${studioImpulse}` : 'studio'}
        opacityMode="studio"
        theme={theme}
      />
      <SeasonalOverlay
        enabled={winterEnabled}
        theme={theme}
        animationEnabled={true}
        showGarland={false}
      />
      <div className="relative z-10 min-h-dvh bg-transparent">
        <React.Suspense
          fallback={
            <div className="flex min-h-dvh items-center justify-center p-6">
              <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-[#FAFAFA]" />
            </div>
          }
        >
          <StudioApp />
        </React.Suspense>
      </div>
    </>
  );
}

export default function App() {
  const isStudioRoute =
    import.meta.env.DEV &&
    StudioApp !== null &&
    typeof window !== 'undefined' &&
    window.location.pathname.startsWith('/studio');

  if (isStudioRoute) {
    return <StudioHost />;
  }

  return <MainApp />;
}

function MainApp() {
  const { theme, themePreference, setThemePreference } = useTheme();
  const {
    available: winterAvailable,
    enabled: winterEnabled,
    setEnabled: setWinterEnabled,
  } = useSeasonalMode();
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined'
      ? parseRoute(window.location.pathname)
      : { page: 'home', disciplineId: null, section: null, itemId: null },
  );

  const activeDisciplineId = route.disciplineId ?? DEFAULT_DISCIPLINE_ID;
  const activeDiscipline = getDisciplineById(activeDisciplineId) ?? DISCIPLINES[0];

  // Dynamic lazy-loaded discipline datasets cache
  const [datasets, setDatasets] = useState<Record<string, ExamData>>({});
  const [loadingDiscipline, setLoadingDiscipline] = useState<boolean>(false);
  const [loadingAllDatasets, setLoadingAllDatasets] = useState<boolean>(false);
  const [disciplineLoadError, setDisciplineLoadError] = useState<Record<string, string>>({});
  const datasetsRef = useRef<Record<string, ExamData>>({});
  datasetsRef.current = datasets;
  const failedDisciplinesRef = useRef<Set<string>>(new Set());
  const inFlightDisciplinesRef = useRef<Set<string>>(new Set());
  const activeData = datasets[activeDisciplineId] ?? null;
  const activeLoadError = disciplineLoadError[activeDisciplineId] ?? null;

  const loadDisciplineData = useCallback(
    async (
      disciplineId: string,
      options: { force?: boolean; clearCache?: boolean } = {},
    ): Promise<ExamData | null> => {
      const meta = getDisciplineById(disciplineId);
      if (!meta || meta.status !== 'active' || !meta.loader) {
        setDisciplineLoadError((prev) => ({
          ...prev,
          [disciplineId]: 'Материалы этой дисциплины недоступны.',
        }));
        return null;
      }

      if (!options.force && datasetsRef.current[disciplineId]) {
        return datasetsRef.current[disciplineId];
      }

      if (!options.force && failedDisciplinesRef.current.has(disciplineId)) {
        return null;
      }

      if (inFlightDisciplinesRef.current.has(disciplineId)) {
        return null;
      }

      inFlightDisciplinesRef.current.add(disciplineId);
      setLoadingDiscipline(true);
      setDisciplineLoadError((prev) => {
        if (!(disciplineId in prev)) return prev;
        const next = { ...prev };
        delete next[disciplineId];
        return next;
      });

      try {
        if (options.clearCache && typeof window !== 'undefined' && 'caches' in window) {
          try {
            const keys = await window.caches.keys();
            await Promise.all(
              keys
                .filter((key) => key.startsWith('baza-cache-'))
                .map((key) => window.caches.delete(key)),
            );
          } catch {
            // Ignore cache storage restrictions
          }
        }

        const mod = await meta.loader();
        const candidate = (mod?.default ?? mod) as ExamData | undefined;
        if (
          !candidate ||
          !Array.isArray(candidate.questions) ||
          !Array.isArray(candidate.topics)
        ) {
          throw new Error('Некорректный формат данных дисциплины');
        }

        failedDisciplinesRef.current.delete(disciplineId);
        datasetsRef.current = { ...datasetsRef.current, [disciplineId]: candidate };
        setDatasets((prev) => ({ ...prev, [disciplineId]: candidate }));
        return candidate;
      } catch {
        failedDisciplinesRef.current.add(disciplineId);
        setDisciplineLoadError((prev) => ({
          ...prev,
          [disciplineId]:
            'Не удалось загрузить базу материалов. Возможно, обновилась версия сайта или пропала связь.',
        }));
        return null;
      } finally {
        inFlightDisciplinesRef.current.delete(disciplineId);
        setLoadingDiscipline(inFlightDisciplinesRef.current.size > 0);
      }
    },
    [],
  );

  const loadAllActiveDisciplines = useCallback(async () => {
    const activeList = DISCIPLINES.filter(
      (d) =>
        d.status === 'active' &&
        d.loader &&
        !datasetsRef.current[d.id] &&
        !inFlightDisciplinesRef.current.has(d.id),
    );
    if (activeList.length === 0) return;
    setLoadingAllDatasets(true);
    try {
      const loadedPairs = await Promise.all(
        activeList.map(async (disc) => {
          try {
            const mod = await disc.loader!();
            const candidate = (mod?.default ?? mod) as ExamData | undefined;
            if (
              !candidate ||
              !Array.isArray(candidate.questions) ||
              !Array.isArray(candidate.topics)
            ) {
              return null;
            }
            return [disc.id, candidate] as const;
          } catch {
            return null;
          }
        }),
      );
      setDatasets((prev) => {
        const next = { ...prev };
        for (const pair of loadedPairs) {
          if (pair) {
            failedDisciplinesRef.current.delete(pair[0]);
            next[pair[0]] = pair[1];
          }
        }
        return next;
      });
    } finally {
      setLoadingAllDatasets(false);
    }
  }, []);

  // Load active discipline dataset immediately (and warm default dataset on Home)
  useEffect(() => {
    if (!datasets[activeDisciplineId] && !failedDisciplinesRef.current.has(activeDisciplineId)) {
      void loadDisciplineData(activeDisciplineId);
    }
  }, [activeDisciplineId, datasets, loadDisciplineData]);

  // Soft-reload public Studium tabs when local /studio saves content (never reload /studio itself)
  useEffect(() => {
    if (!import.meta.env.DEV || !import.meta.hot) {
      return;
    }
    const onContentUpdated = () => {
      if (typeof window !== 'undefined' && window.location.pathname.startsWith('/studio')) {
        return;
      }
      window.location.reload();
    };
    import.meta.hot.on('studium:content-updated', onContentUpdated);
    return () => {
      import.meta.hot?.off('studium:content-updated', onContentUpdated);
    };
  }, []);

  const questionIds = useMemo(
    () => (activeData ? activeData.questions.map((q) => q.id) : []),
    [activeData],
  );

  const activeFlashcards = useMemo(() => {
    if (activeData?.flashcards && activeData.flashcards.length > 0) {
      return activeData.flashcards;
    }
    return activeDisciplineId === 'mdk-01-01' ? FLASHCARDS : [];
  }, [activeData, activeDisciplineId]);

  const activeFlashcardIds = useMemo(
    () => activeFlashcards.map((f) => f.id),
    [activeFlashcards],
  );

  const availableTabs = useMemo(() => {
    const topics = activeData
      ? activeData.topics.some((t) => t.kind !== 'cheatsheet')
      : (activeDiscipline.stats.topics ?? 0) > 0;
    const questions = activeData
      ? activeData.questions.length > 0 ||
        activeFlashcards.length > 0 ||
        Boolean(getCheatSheetTopic(activeData.topics))
      : (activeDiscipline.stats.questions ?? 0) > 0;
    return { topics, questions, priority: false };
  }, [activeData, activeDiscipline, activeFlashcards.length]);

  const headerTopicCount = useMemo(() => {
    if (!activeData) return activeDiscipline.stats.topics ?? 0;
    const themeCount = activeData.topics.filter((t) => t.kind === 'theme').length;
    if (themeCount > 0) return themeCount;
    return activeData.topics.filter((t) => t.kind !== 'cheatsheet').length;
  }, [activeData, activeDiscipline.stats.topics]);

  const {
    questionStatuses,
    masteredFlashcardIds,
    masteredFlashcardSet,
    fontSize,
    syncId,
    syncState,
    syncError,
    lastSyncedAt,
    autoApplyRemote,
    lastStudyRoute,
    toastMessage,
    pendingRemoteUpdate,
    pendingDisciplineIds,
    getPendingAreasForDiscipline,
    focusMode,
    setAutoApplyRemote,
    setLastStudyRoute,
    setQuestionStatus,
    cycleQuestionStatus,
    setFlashcardMastered,
    decreaseFontSize,
    increaseFontSize,
    setFontSizeOption,
    acceptConsent,
    dismissToast,
    applyPendingRemoteUpdate,
    dismissPendingRemoteUpdate,
    createCloudSync,
    connectCloudSync,
    retrySync,
    disconnectCloudSync,
    applyOfflineCode,
    toggleFocusMode,
  } = useExamProgress({
    activeDisciplineId,
    questionIds,
    flashcardIds: activeFlashcardIds,
  });

  const activeDisciplinePending = pendingDisciplineIds.includes(activeDisciplineId);
  const activePendingAreas = useMemo(
    () => getPendingAreasForDiscipline(activeDisciplineId),
    [getPendingAreasForDiscipline, activeDisciplineId],
  );
  const headerNeedsSync =
    route.page === 'discipline' ? activeDisciplinePending : pendingDisciplineIds.length > 0;
  const pendingDisciplineLabels = useMemo(
    () =>
      pendingDisciplineIds.map(
        (id) => DISCIPLINES.find((d) => d.id === id)?.code ?? id,
      ),
    [pendingDisciplineIds],
  );

  const [highlightQuery, setHighlightQuery] = useState<string>('');
  const [ticketsInitialSubTab, setTicketsInitialSubTab] = useState<TicketsSubTab | null>(null);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [quizOpen, setQuizOpen] = useState<boolean>(false);
  const [syncOpen, setSyncOpen] = useState<boolean>(false);
  const [aboutOpen, setAboutOpen] = useState<boolean>(false);
  const [disciplinesMenuOpen, setDisciplinesMenuOpen] = useState<boolean>(false);
  const [recentItems, setRecentItems] = useState<RecentStudyItem[]>(() => readRecentItems());
  const [recentSearches, setRecentSearches] = useState<string[]>(() => readRecentSearches());
  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.has('sync') || params.has('code')) {
        return false;
      }
      return (
        window.localStorage.getItem('studium_welcome_seen') !== '1' &&
        window.localStorage.getItem('folio_welcome_seen') !== '1'
      );
    } catch {
      return false;
    }
  });
  const [appUpdatedToast, setAppUpdatedToast] = useState<string | null>(() =>
    consumeJustUpdatedFlag() ? 'Приложение обновлено' : null,
  );
  const [appUpdateAvailable, setAppUpdateAvailable] = useState<boolean>(false);
  const [readingProgress, setReadingProgress] = useState<number | null>(null);
  const [bgAnimationEnabled, setBgAnimationEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('app_bg_animation');
      return saved === 'false' || saved === '0' ? false : true;
    } catch {
      return true;
    }
  });

  const handleWelcomeStart = useCallback(() => {
    setWelcomeOpen(false);
    try {
      window.localStorage.setItem('studium_welcome_seen', '1');
    } catch {
      // ignore storage errors in private mode
    }
    acceptConsent();
  }, [acceptConsent]);

  const handleToggleBgAnimation = useCallback((enabled: boolean) => {
    setBgAnimationEnabled(enabled);
    try {
      window.localStorage.setItem('app_bg_animation', enabled ? 'true' : 'false');
    } catch {
      // ignore storage errors in private mode
    }
  }, []);

  useEffect(() => {
    if (!appUpdatedToast) return;
    const timer = window.setTimeout(() => setAppUpdatedToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [appUpdatedToast]);

  useEffect(() => {
    return subscribeAppUpdate((state) => {
      setAppUpdateAvailable(state.available);
    });
  }, []);

  const searchTriggerRef = useRef<HTMLElement | null>(null);
  const quizTriggerRef = useRef<HTMLElement | null>(null);
  const syncTriggerRef = useRef<HTMLElement | null>(null);
  const readerScrollRef = useRef<HTMLElement | null>(null);
  const [scrollVersion, setScrollVersion] = useState(0);
  const routeItemIdRef = useRef<string | null>(route.itemId);
  routeItemIdRef.current = route.itemId;
  const currentRouteRef = useRef<AppRoute>(route);
  currentRouteRef.current = route;
  const currentPathRef = useRef<string>(
    typeof window !== 'undefined' ? window.location.pathname : buildRoutePath(route),
  );
  const bgAnimationEnabledRef = useRef<boolean>(bgAnimationEnabled);
  bgAnimationEnabledRef.current = bgAnimationEnabled;
  const hasUAVisualTransitionRef = useRef<boolean>(false);
  const skipNextTransitionRef = useRef<boolean>(false);

  const markSkipNextViewTransition = useCallback(() => {
    skipNextTransitionRef.current = true;
  }, []);

  // Listen to Navigation API (Android Chrome 102+) so OS Predictive Back avoids double animation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nav = (window as unknown as { navigation?: NavigationApiLike }).navigation;
    if (!nav || typeof nav.addEventListener !== 'function') return;
    const onNavigate = (event: NavigationApiEvent) => {
      if (event.hasUAVisualTransition) {
        hasUAVisualTransitionRef.current = true;
      }
    };
    nav.addEventListener('navigate', onNavigate);
    return () => nav.removeEventListener('navigate', onNavigate);
  }, []);

  const [routePhase, setRoutePhase] = useState<RoutePhase>('idle');
  const fadeOutTimerRef = useRef<number | null>(null);
  const fadeInTimerRef = useRef<number | null>(null);
  const fadeRafRef = useRef<number | null>(null);

  const cancelPendingTransition = useCallback(() => {
    if (fadeOutTimerRef.current !== null) {
      window.clearTimeout(fadeOutTimerRef.current);
      fadeOutTimerRef.current = null;
    }
    if (fadeInTimerRef.current !== null) {
      window.clearTimeout(fadeInTimerRef.current);
      fadeInTimerRef.current = null;
    }
    if (fadeRafRef.current !== null) {
      window.cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => cancelPendingTransition();
  }, [cancelPendingTransition]);

  const applyRouteNow = useCallback((nextRoute: AppRoute, prevRoute: AppRoute) => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024;
    const isMobileListReturn =
      isMobile &&
      prevRoute.page === 'discipline' &&
      nextRoute.page === 'discipline' &&
      prevRoute.disciplineId === nextRoute.disciplineId &&
      prevRoute.section === nextRoute.section &&
      Boolean(prevRoute.itemId) &&
      !nextRoute.itemId;

    currentRouteRef.current = nextRoute;
    currentPathRef.current = buildRoutePath(nextRoute);

    if (typeof window !== 'undefined' && !isMobileListReturn) {
      window.scrollTo({ top: 0, behavior: 'auto' });
      if (!isMobile && readerScrollRef.current) {
        readerScrollRef.current.scrollTop = 0;
      }
    }

    setRoute(nextRoute);
  }, []);

  const commitRouteTransition = useCallback(
    (
      nextRoute: AppRoute,
      options: { skipTransition?: boolean; transitionType?: TransitionType } = {},
    ) => {
      cancelPendingTransition();

      const prevRoute = currentRouteRef.current;
      const nextPath = buildRoutePath(nextRoute);
      currentPathRef.current = nextPath;

      const skipFromSwipe = skipNextTransitionRef.current;
      const skipFromUA = hasUAVisualTransitionRef.current;
      skipNextTransitionRef.current = false;
      hasUAVisualTransitionRef.current = false;

      const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
      const sameDisciplineSection =
        prevRoute.page === 'discipline' &&
        nextRoute.page === 'discipline' &&
        prevRoute.disciplineId === nextRoute.disciplineId &&
        prevRoute.section === nextRoute.section;
      const prevDepth = getRouteDepth(prevRoute);
      const nextDepth = getRouteDepth(nextRoute);
      const isItemToItemSameSection =
        sameDisciplineSection && prevDepth === 3 && nextDepth === 3;

      const shouldSkip =
        !bgAnimationEnabledRef.current ||
        options.skipTransition === true ||
        options.transitionType === 'none' ||
        skipFromSwipe ||
        skipFromUA ||
        buildRoutePath(prevRoute) === nextPath ||
        (isDesktop && sameDisciplineSection) ||
        isItemToItemSameSection;

      if (shouldSkip || typeof window === 'undefined') {
        setRoutePhase('idle');
        applyRouteNow(nextRoute, prevRoute);
        return;
      }

      // Phase 1: fade old screen completely out (75ms) so transparent screens never overlap
      setRoutePhase('out');

      fadeOutTimerRef.current = window.setTimeout(() => {
        fadeOutTimerRef.current = null;
        // Phase 2: swap route + instant scroll reset (or useLayoutEffect restore for mobile list return)
        applyRouteNow(nextRoute, prevRoute);

        // Phase 3: fade new screen cleanly in (140ms), then clear transform via idle
        fadeRafRef.current = window.requestAnimationFrame(() => {
          fadeRafRef.current = null;
          setRoutePhase('in');
          fadeInTimerRef.current = window.setTimeout(() => {
            fadeInTimerRef.current = null;
            setRoutePhase('idle');
          }, 150);
        });
      }, 75);
    },
    [applyRouteNow, cancelPendingTransition],
  );

  const navigate = useCallback(
    (nextRoute: AppRoute, options: NavigateOptions = {}) => {
      const nextPath = buildRoutePath(nextRoute);
      const prevPath = currentPathRef.current;
      const pathChanged = typeof window !== 'undefined' && window.location.pathname !== nextPath;

      const consumedModal = typeof window !== 'undefined' ? consumeActiveModalHistoryEntry() : false;
      const useReplace = Boolean(options.replace || consumedModal);

      if (typeof window !== 'undefined') {
        const prevState =
          window.history.state && typeof window.history.state === 'object'
            ? (window.history.state as { __fromList?: unknown })
            : null;
        const historyState = options.fromList
          ? { __fromList: true }
          : options.preserveFromList && prevState?.__fromList === true
            ? { __fromList: true }
            : {};

        if (pathChanged) {
          if (useReplace) {
            window.history.replaceState(historyState, '', nextPath);
          } else {
            window.history.pushState(historyState, '', nextPath);
          }
        } else if (consumedModal) {
          window.history.replaceState(historyState, '', nextPath);
        }
      }

      commitRouteTransition(nextRoute, {
        skipTransition: options.skipTransition || prevPath === nextPath,
        transitionType: options.transitionType,
      });

      if (nextRoute.page === 'discipline' && nextRoute.disciplineId) {
        setLastStudyRoute(nextPath);
      }
    },
    [commitRouteTransition, setLastStudyRoute],
  );

  const navigateByPath = useCallback(
    (path: string) => {
      const parsed = parseRoute(path);
      navigate(parsed);
      setHighlightQuery('');
    },
    [navigate],
  );

  // Sync URL back/forward navigation (popstate), ignoring modal-only history marker pops
  useEffect(() => {
    const onPopState = () => {
      const nextPath = window.location.pathname;
      if (nextPath === currentPathRef.current) {
        hasUAVisualTransitionRef.current = false;
        return;
      }
      const nextRoute = parseRoute(nextPath);
      commitRouteTransition(nextRoute);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [commitRouteTransition]);

  // Redirect legacy /d/:id/priority to Tickets -> Extra Questions sub-tab
  useEffect(() => {
    if (route.page !== 'discipline' || route.section !== 'priority') {
      return;
    }
    setTicketsInitialSubTab('priority');
    navigate(
      {
        page: 'discipline',
        disciplineId: route.disciplineId ?? activeDisciplineId,
        section: 'tickets',
        itemId: null,
      },
      { replace: true },
    );
  }, [route, activeDisciplineId, navigate]);

  // Redirect away from empty sections once active discipline data is loaded
  useEffect(() => {
    if (route.page !== 'discipline' || !activeData || route.disciplineId !== activeDisciplineId) {
      return;
    }
    if (route.section === 'priority') return;
    const sectionUnavailable =
      (route.section === 'topics' && !availableTabs.topics) ||
      (route.section === 'tickets' && !availableTabs.questions);
    if (!sectionUnavailable) return;

    const preferred = getDisciplineDefaultSection(activeDiscipline);
    const fallbackSection: DisciplineSection =
      (preferred === 'topics' && availableTabs.topics) ||
      (preferred === 'tickets' && availableTabs.questions)
        ? preferred
        : availableTabs.questions
          ? 'tickets'
          : availableTabs.topics
            ? 'topics'
            : 'tickets';

    if (fallbackSection !== route.section) {
      navigate(
        {
          page: 'discipline',
          disciplineId: activeDisciplineId,
          section: fallbackSection,
          itemId: null,
        },
        { replace: true },
      );
    }
  }, [route, activeData, activeDisciplineId, activeDiscipline, availableTabs, navigate]);

  // Remember current study route across reloads
  useEffect(() => {
    if (route.page === 'discipline' && route.disciplineId) {
      setLastStudyRoute(buildRoutePath(route));
    }
  }, [route, setLastStudyRoute]);

  // Track last 2-3 viewed topics/tickets for quiet "Недавнее" line on Home
  useEffect(() => {
    if (
      route.page !== 'discipline' ||
      !route.disciplineId ||
      !route.itemId ||
      (route.section !== 'topics' && route.section !== 'tickets') ||
      !activeData
    ) {
      return;
    }

    let title = '';
    if (route.section === 'topics') {
      const topic = activeData.topics.find((t) => t.id === route.itemId);
      if (topic) title = topic.title;
    } else {
      const q = activeData.questions.find((item) => item.id === route.itemId);
      if (q) title = `Билет #${String(q.number).padStart(2, '0')} ${q.title}`;
    }

    if (!title) return;
    const path = buildRoutePath(route);
    setRecentItems((prev) =>
      pushRecentItem(
        prev,
        {
          path,
          disciplineCode: activeDiscipline.code,
          section: route.section as 'topics' | 'tickets',
          title,
        },
        true,
      ),
    );
  }, [route, activeData, activeDiscipline.code]);

  const activeTab: ActiveTab =
    route.page === 'home'
      ? 'home'
      : route.page === 'disciplines'
        ? 'disciplines'
        : route.section === 'topics'
          ? 'topics'
          : 'questions';

  const counts = useMemo(() => {
    if (activeData) {
      return countQuestionStatuses(activeData.questions, questionStatuses);
    }
    let mastered = 0;
    let learning = 0;
    for (const s of Object.values(questionStatuses)) {
      if (s === 'mastered') mastered += 1;
      else if (s === 'learning') learning += 1;
    }
    return {
      mastered,
      learning,
      total: activeDiscipline.stats.questions ?? 0,
    };
  }, [activeData, questionStatuses, activeDiscipline]);

  const searchEntries = useMemo<SearchableDisciplineEntry[]>(() => {
    const out: SearchableDisciplineEntry[] = [];
    for (const disc of DISCIPLINES) {
      if (disc.status !== 'active') continue;
      const data = datasets[disc.id];
      if (!data) continue;
      out.push({
        disciplineId: disc.id,
        disciplineCode: disc.code,
        disciplineTitle: disc.title,
        data,
      });
    }
    return out;
  }, [datasets]);

  const anyModalOpen =
    searchOpen || quizOpen || syncOpen || welcomeOpen || aboutOpen || disciplinesMenuOpen;

  const openGlobalSearch = useCallback(
    (el: HTMLElement | null) => {
      searchTriggerRef.current = el;
      setQuizOpen(false);
      setSyncOpen(false);
      setDisciplinesMenuOpen(false);
      if (!activeData) {
        void loadDisciplineData(activeDisciplineId);
      }
      void loadAllActiveDisciplines();
      setSearchOpen(true);
    },
    [activeData, activeDisciplineId, loadDisciplineData, loadAllActiveDisciplines],
  );

  // Global keyboard shortcuts: Ctrl/Cmd+K (layout-independent), '/', Ctrl+'/', and 'F' (Focus Mode)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditable = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable),
      );

      const lowerKey = event.key.toLowerCase();
      const isKKey = event.code === 'KeyK' || lowerKey === 'k' || lowerKey === 'л';
      const isSlashKey = event.code === 'Slash' || event.key === '/' || event.key === '.';

      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && isKKey) {
        event.preventDefault();
        event.stopPropagation();
        if (searchOpen) {
          setSearchOpen(false);
        } else {
          setAboutOpen(false);
          openGlobalSearch(searchTriggerRef.current);
        }
        return;
      }

      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.code === 'Slash') {
        event.preventDefault();
        event.stopPropagation();
        setAboutOpen(false);
        openGlobalSearch(searchTriggerRef.current);
        return;
      }

      if (
        (event.key === '/' || (isSlashKey && !event.shiftKey && event.key === '/')) &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !isEditable &&
        !anyModalOpen
      ) {
        event.preventDefault();
        openGlobalSearch(searchTriggerRef.current);
        return;
      }

      const isFKey = event.code === 'KeyF' || lowerKey === 'f' || lowerKey === 'а';
      if (
        isFKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !event.shiftKey &&
        !isEditable &&
        !anyModalOpen &&
        (activeTab === 'questions' || activeTab === 'topics')
      ) {
        event.preventDefault();
        toggleFocusMode();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [anyModalOpen, activeTab, searchOpen, toggleFocusMode, openGlobalSearch]);

  const handleReturnToList = useCallback(
    (section: 'topics' | 'tickets', options?: { fromSwipe?: boolean }) => {
      if (options?.fromSwipe) {
        markSkipNextViewTransition();
      }
      const state =
        typeof window !== 'undefined' && window.history.state && typeof window.history.state === 'object'
          ? (window.history.state as { __fromList?: unknown })
          : null;
      if (state?.__fromList === true) {
        window.history.back();
        return;
      }
      navigate(
        {
          page: 'discipline',
          disciplineId: activeDisciplineId,
          section,
          itemId: null,
        },
        {
          replace: true,
          transitionType: options?.fromSwipe ? 'none' : 'pop',
          skipTransition: options?.fromSwipe,
        },
      );
    },
    [activeDisciplineId, markSkipNextViewTransition, navigate],
  );

  const handleTabChange = useCallback(
    (tab: ActiveTab) => {
      setHighlightQuery('');
      const curr = currentRouteRef.current;

      if (tab === 'home') {
        navigate(
          { page: 'home', disciplineId: null, section: null, itemId: null },
          { transitionType: 'pop' },
        );
        return;
      }

      if (tab === 'disciplines') {
        navigate(
          { page: 'disciplines', disciplineId: null, section: null, itemId: null },
          { transitionType: curr.page === 'home' ? 'push' : 'pop' },
        );
        return;
      }

      if (tab === 'priority') {
        setTicketsInitialSubTab('priority');
        const onList = curr.page === 'discipline' && !curr.itemId;
        navigate(
          {
            page: 'discipline',
            disciplineId: activeDisciplineId,
            section: 'tickets',
            itemId: null,
          },
          { replace: onList, transitionType: 'tab' },
        );
        return;
      }

      const section: 'topics' | 'tickets' = tab === 'topics' ? 'topics' : 'tickets';
      const sameDiscipline = curr.page === 'discipline' && curr.disciplineId === activeDisciplineId;

      if (sameDiscipline && curr.section === section) {
        if (curr.itemId !== null) {
          handleReturnToList(section);
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }

      if (sameDiscipline) {
        navigate(
          {
            page: 'discipline',
            disciplineId: activeDisciplineId,
            section,
            itemId: null,
          },
          { replace: curr.itemId === null, transitionType: 'tab' },
        );
      } else {
        navigate(
          {
            page: 'discipline',
            disciplineId: activeDisciplineId,
            section,
            itemId: null,
          },
          { transitionType: 'push' },
        );
      }
    },
    [navigate, activeDisciplineId, handleReturnToList],
  );

  const handleOpenCatalog = useCallback(() => {
    setHighlightQuery('');
    setDisciplinesMenuOpen(false);
    navigate({ page: 'disciplines', disciplineId: null, section: null, itemId: null, folderId: null });
  }, [navigate]);

  const handleOpenLibraryFolder = useCallback(
    (folderId: string | null) => {
      setHighlightQuery('');
      setDisciplinesMenuOpen(false);
      navigate({ page: 'disciplines', disciplineId: null, section: null, itemId: null, folderId });
    },
    [navigate],
  );

  const handleOpenDiscipline = useCallback(
    (disciplineId: string, section: DisciplineSection) => {
      setHighlightQuery('');
      navigate({ page: 'discipline', disciplineId, section, itemId: null });
    },
    [navigate],
  );

  const handleRecordSearch = useCallback((q: string) => {
    setRecentSearches((prev) => pushRecentSearch(prev, q, true));
  }, []);

  const handleSelectSearchResult = useCallback(
    (
      disciplineId: string,
      kind: 'topic' | 'question',
      itemId: string,
      query: string,
    ) => {
      setHighlightQuery(query);
      const targetDataset = datasetsRef.current[disciplineId];
      const matchedTopic =
        kind === 'topic' && targetDataset
          ? targetDataset.topics.find((t) => t.id === itemId)
          : undefined;
      if (matchedTopic && (matchedTopic.kind === 'cheatsheet' || matchedTopic.id === 't33')) {
        setTicketsInitialSubTab('priority');
        navigate({
          page: 'discipline',
          disciplineId,
          section: 'tickets',
          itemId: null,
        });
      } else {
        navigate({
          page: 'discipline',
          disciplineId,
          section: kind === 'question' ? 'tickets' : 'topics',
          itemId,
        });
      }
    },
    [navigate],
  );

  const handleSelectQuestion = useCallback(
    (questionId: string | null, options?: NavigateOptions) => {
      navigate(
        {
          page: 'discipline',
          disciplineId: activeDisciplineId,
          section: 'tickets',
          itemId: questionId,
        },
        options ?? { replace: !routeItemIdRef.current && Boolean(questionId) },
      );
    },
    [navigate, activeDisciplineId],
  );

  const handleSelectTopic = useCallback(
    (topicId: string | null, options?: NavigateOptions) => {
      navigate(
        {
          page: 'discipline',
          disciplineId: activeDisciplineId,
          section: 'topics',
          itemId: topicId,
        },
        options ?? { replace: !routeItemIdRef.current && Boolean(topicId) },
      );
    },
    [navigate, activeDisciplineId],
  );

  const handleGoDisciplineRoot = useCallback(() => {
    setHighlightQuery('');
    const preferred = getDisciplineDefaultSection(activeDiscipline);
    const section: DisciplineSection =
      (preferred === 'topics' && availableTabs.topics) ||
      (preferred === 'tickets' && availableTabs.questions) ||
      (preferred === 'priority' && availableTabs.priority)
        ? preferred
        : availableTabs.questions
          ? 'tickets'
          : availableTabs.topics
            ? 'topics'
            : 'tickets';
    navigate({
      page: 'discipline',
      disciplineId: activeDisciplineId,
      section,
      itemId: null,
    });
  }, [navigate, activeDisciplineId, activeDiscipline, availableTabs]);

  const handleOpenQuestion = useCallback(
    (questionId: string, query?: string) => {
      setHighlightQuery(query ?? '');
      navigate({
        page: 'discipline',
        disciplineId: activeDisciplineId,
        section: 'tickets',
        itemId: questionId,
      });
    },
    [navigate, activeDisciplineId],
  );

  const handleOpenTopic = useCallback(
    (topicId: string, query?: string) => {
      setHighlightQuery(query ?? '');
      navigate({
        page: 'discipline',
        disciplineId: activeDisciplineId,
        section: 'topics',
        itemId: topicId,
      });
    },
    [navigate, activeDisciplineId],
  );

  const handleRegisterScrollRef = useCallback((ref: React.RefObject<HTMLElement | null>) => {
    if (readerScrollRef.current !== ref.current) {
      readerScrollRef.current = ref.current;
      setScrollVersion((prev) => prev + 1);
    }
  }, []);

  const clearHighlight = useCallback(() => {
    setHighlightQuery('');
  }, []);

  const toggleDisciplinesMenu = useCallback(() => {
    setDisciplinesMenuOpen((prev) => !prev);
  }, []);

  const closeDisciplinesMenu = useCallback(() => {
    setDisciplinesMenuOpen(false);
  }, []);

  const openAbout = useCallback(() => {
    setSearchOpen(false);
    setQuizOpen(false);
    setSyncOpen(false);
    setDisciplinesMenuOpen(false);
    setAboutOpen(true);
  }, []);

  const closeAbout = useCallback(() => {
    setAboutOpen(false);
  }, []);

  const openWelcome = useCallback(() => {
    setSearchOpen(false);
    setQuizOpen(false);
    setSyncOpen(false);
    setAboutOpen(false);
    setDisciplinesMenuOpen(false);
    setWelcomeOpen(true);
  }, []);

  const openSyncFromHeader = useCallback((el: HTMLElement | null) => {
    syncTriggerRef.current = el;
    setSearchOpen(false);
    setQuizOpen(false);
    setDisciplinesMenuOpen(false);
    setSyncOpen(true);
  }, []);

  const openSync = useCallback(() => {
    setSearchOpen(false);
    setQuizOpen(false);
    setDisciplinesMenuOpen(false);
    setSyncOpen(true);
  }, []);

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
  }, []);

  const closeQuiz = useCallback(() => {
    setQuizOpen(false);
  }, []);

  const closeSync = useCallback(() => {
    setSyncOpen(false);
  }, []);

  const handleGoHome = useCallback(() => {
    handleTabChange('home');
  }, [handleTabChange]);

  const handleOpenQuestionFull = useCallback(
    (qId: string) => handleOpenQuestion(qId),
    [handleOpenQuestion],
  );

  const consumeTicketsInitialSubTab = useCallback(() => {
    setTicketsInitialSubTab(null);
  }, []);

  const handleDismissAppToast = useCallback(() => {
    if (appUpdatedToast) {
      setAppUpdatedToast(null);
    } else {
      dismissToast();
    }
  }, [appUpdatedToast, dismissToast]);

  const openRandomQuiz = useCallback(() => {
    setSearchOpen(false);
    setSyncOpen(false);
    if (!activeData) {
      void loadDisciplineData(activeDisciplineId).then((loaded) => {
        if (loaded) setQuizOpen(true);
      });
      return;
    }
    setQuizOpen(true);
  }, [activeData, activeDisciplineId, loadDisciplineData]);

  const handleRetryLoadDiscipline = useCallback(() => {
    void loadDisciplineData(activeDisciplineId, { force: true, clearCache: true });
  }, [activeDisciplineId, loadDisciplineData]);

  const loadingFallback = activeLoadError ? (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-4 py-20 text-center">
      <div className="w-full rounded-2xl border border-white/[0.12] bg-[#0B0B0F]/82 p-6 shadow-[0_24px_64px_rgba(0,0,0,0.65)] backdrop-blur-xl">
        <p className="font-mono text-[10px] font-medium tracking-[0.2em] text-[#71717A] uppercase">
          {activeDiscipline.code}
        </p>
        <h2 className="font-display mt-2 text-lg font-semibold text-[#FAFAFA]">
          Не удалось загрузить материалы
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">{activeLoadError}</p>
        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={handleRetryLoadDiscipline}
            className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#E4E4E7]"
          >
            Повторить загрузку
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-medium text-[#FAFAFA] transition-colors hover:border-white/[0.22] hover:bg-white/[0.09]"
          >
            Обновить страницу
          </button>
        </div>
      </div>
    </div>
  ) : (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center gap-3 px-6 py-24 text-center">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-[#FAFAFA]" />
      <p className="text-sm text-[#A1A1AA]">
        {loadingDiscipline ? 'Загрузка материалов дисциплины...' : 'Загрузка базы...'}
      </p>
    </div>
  );

  const impulseKey = `${route.page}:${route.disciplineId ?? ''}:${route.section ?? ''}:${route.itemId ?? ''}`;

  const backToTopBottomClass =
    activeTab === 'home'
      ? 'right-4 bottom-4 lg:right-5 lg:bottom-5'
      : 'right-4 bottom-20 lg:right-5 lg:bottom-5';

  const bottomStackClass =
    activeTab === 'home' ? 'bottom-4 lg:bottom-5' : 'bottom-[72px] lg:bottom-5';

  return (
    <>
      <SpaceBackground
        animationEnabled={bgAnimationEnabled}
        impulseKey={impulseKey}
        isHome={activeTab === 'home'}
        theme={theme}
      />
      <SeasonalOverlay
        enabled={winterEnabled}
        theme={theme}
        animationEnabled={bgAnimationEnabled}
        showGarland={true}
      />
      <div className="relative z-10 flex min-h-dvh flex-col bg-transparent">
      <Header
        activeTab={activeTab}
        disciplines={DISCIPLINES}
        activeDisciplineId={activeDisciplineId}
        activeDisciplineCode={activeDiscipline.code}
        disciplinesMenuOpen={disciplinesMenuOpen}
        onToggleDisciplinesMenu={toggleDisciplinesMenu}
        onCloseDisciplinesMenu={closeDisciplinesMenu}
        onSelectDiscipline={handleOpenDiscipline}
        onOpenCatalog={handleOpenCatalog}
        onSelectTab={handleTabChange}
        totalQuestions={counts.total}
        totalTopics={headerTopicCount}
        availableTabs={availableTabs}
        syncId={syncId}
        syncState={
          syncState === 'conflict' && !headerNeedsSync ? 'saved' : syncState
        }
        hasPendingUpdate={headerNeedsSync}
        bgAnimationEnabled={bgAnimationEnabled}
        onToggleBgAnimation={handleToggleBgAnimation}
        theme={theme}
        themePreference={themePreference}
        onChangeThemePreference={setThemePreference}
        winterAvailable={winterAvailable}
        winterEnabled={winterEnabled}
        onToggleWinter={setWinterEnabled}
        focusMode={focusMode}
        onToggleFocusMode={toggleFocusMode}
        onOpenAbout={openAbout}
        readingProgress={activeTab === 'topics' || activeTab === 'questions' ? readingProgress : null}
        onOpenSearch={openGlobalSearch}
        onOpenSync={openSyncFromHeader}
      />

      <main
        className={`flex flex-1 flex-col ${
          routePhase === 'out'
            ? 'route-fade-out'
            : routePhase === 'in'
              ? 'route-fade-in'
              : ''
        }`}
      >
        {activeTab === 'home' && (
          <HomeView
            defaultDiscipline={activeDiscipline}
            lastStudyRoute={lastStudyRoute}
            recentItems={recentItems}
            syncId={syncId}
            syncState={syncState}
            bgAnimationEnabled={bgAnimationEnabled}
            winterEnabled={winterEnabled}
            welcomeOpen={welcomeOpen}
            onNavigatePath={navigateByPath}
            onOpenDiscipline={handleOpenDiscipline}
            onOpenCatalog={handleOpenCatalog}
            onOpenSearch={openGlobalSearch}
            onOpenSync={openSync}
            onOpenAbout={openAbout}
          />
        )}

        {activeTab === 'disciplines' && (
          <DisciplinesView
            disciplines={DISCIPLINES}
            folders={LIBRARY_FOLDERS}
            activeFolderId={route.folderId ?? null}
            syncId={syncId}
            syncState={syncState}
            bgAnimationEnabled={bgAnimationEnabled}
            onGoHome={handleGoHome}
            onOpenFolder={handleOpenLibraryFolder}
            onOpenDiscipline={handleOpenDiscipline}
            onOpenSync={openSync}
            onOpenAbout={openAbout}
          />
        )}

        {activeTab === 'questions' &&
          (activeData ? (
            <QuestionsView
              data={activeData}
              disciplineId={activeDisciplineId}
              disciplineCode={activeDiscipline.code}
              selectedQuestionId={route.itemId}
              flashcards={activeFlashcards}
              masteredSet={masteredFlashcardSet}
              onSetFlashcardMastered={setFlashcardMastered}
              initialSubTab={ticketsInitialSubTab}
              onInitialSubTabConsumed={consumeTicketsInitialSubTab}
              onGoHome={handleGoHome}
              onOpenCatalog={handleOpenCatalog}
              onGoDisciplineRoot={handleGoDisciplineRoot}
              onSelectQuestion={handleSelectQuestion}
              questionStatuses={questionStatuses}
              onSetStatus={setQuestionStatus}
              onCycleStatus={cycleQuestionStatus}
              onOpenTopic={handleOpenTopic}
              onOpenRandomQuiz={openRandomQuiz}
              fontSize={fontSize}
              onDecreaseFont={decreaseFontSize}
              onIncreaseFont={increaseFontSize}
              focusMode={focusMode}
              onToggleFocusMode={toggleFocusMode}
              highlightQuery={highlightQuery}
              onClearHighlight={clearHighlight}
              isModalOpen={anyModalOpen}
              onRegisterScrollRef={handleRegisterScrollRef}
              onReadProgressChange={setReadingProgress}
              bgAnimationEnabled={bgAnimationEnabled}
              onBeforeSwipeBack={markSkipNextViewTransition}
              onReturnToList={handleReturnToList}
              needsQuestionsSync={activePendingAreas.questions}
              needsFlashcardsSync={activePendingAreas.flashcards}
              syncSource={pendingRemoteUpdate?.source ?? null}
              onSyncDiscipline={() => applyPendingRemoteUpdate(activeDisciplineId)}
            />
          ) : (
            loadingFallback
          ))}

        {activeTab === 'topics' &&
          (activeData ? (
            <TopicsView
              data={activeData}
              disciplineId={activeDisciplineId}
              disciplineCode={activeDiscipline.code}
              selectedTopicId={route.itemId}
              questionStatuses={questionStatuses}
              onGoHome={handleGoHome}
              onOpenCatalog={handleOpenCatalog}
              onGoDisciplineRoot={handleGoDisciplineRoot}
              onSelectTopic={handleSelectTopic}
              onOpenQuestion={handleOpenQuestion}
              fontSize={fontSize}
              onDecreaseFont={decreaseFontSize}
              onIncreaseFont={increaseFontSize}
              focusMode={focusMode}
              onToggleFocusMode={toggleFocusMode}
              highlightQuery={highlightQuery}
              onClearHighlight={clearHighlight}
              onRegisterScrollRef={handleRegisterScrollRef}
              onReadProgressChange={setReadingProgress}
              bgAnimationEnabled={bgAnimationEnabled}
              onBeforeSwipeBack={markSkipNextViewTransition}
              onReturnToList={handleReturnToList}
            />
          ) : (
            loadingFallback
          ))}
      </main>

      <Navigation
        activeTab={activeTab}
        isInDiscipline={route.page === 'discipline'}
        availableTabs={availableTabs}
        onSelectTab={handleTabChange}
      />

      <BackToTop
        scrollContainerRef={
          activeTab === 'topics' || activeTab === 'questions' ? readerScrollRef : undefined
        }
        scrollResetKey={`${activeTab}:${scrollVersion}`}
        bottomClassName={backToTopBottomClass}
      />

      <div
        className={`pointer-events-none fixed inset-x-3 ${bottomStackClass} z-40 mx-auto flex max-w-2xl flex-col items-center gap-2 lg:inset-x-5`}
      >
        <OfflineIndicator />

        <UpdateToast
          appUpdateAvailable={appUpdateAvailable}
          onConfirmAppUpdate={applyAppUpdate}
          onDismissAppUpdate={dismissAppUpdate}
          pendingUpdate={null}
          toastMessage={appUpdatedToast ?? toastMessage}
          onApplyUpdate={applyPendingRemoteUpdate}
          onDismissUpdate={dismissPendingRemoteUpdate}
          onDismissToast={handleDismissAppToast}
        />
      </div>

      {welcomeOpen && (
        <React.Suspense fallback={null}>
          <LazyWelcomeModal
            isOpen={welcomeOpen}
            bgAnimationEnabled={bgAnimationEnabled}
            onStartWorking={handleWelcomeStart}
          />
        </React.Suspense>
      )}

      {aboutOpen && (
        <React.Suspense fallback={null}>
          <LazyAboutModal
            isOpen={aboutOpen}
            onClose={closeAbout}
            onReplayWelcome={openWelcome}
          />
        </React.Suspense>
      )}

      <InstallGuideModal />

      <SearchOverlay
        isOpen={searchOpen}
        entries={searchEntries}
        disciplines={DISCIPLINES}
        loadingEntries={loadingAllDatasets || loadingDiscipline}
        defaultDisciplineScope={route.page === 'discipline' ? activeDisciplineId : null}
        recentSearches={recentSearches}
        recentItems={recentItems}
        onRecordSearch={handleRecordSearch}
        onClose={closeSearch}
        onSelectResult={handleSelectSearchResult}
        onOpenDiscipline={handleOpenDiscipline}
        onNavigatePath={navigateByPath}
        triggerRef={searchTriggerRef}
      />

      {quizOpen && (
        <React.Suspense fallback={null}>
          <LazyRandomQuizModal
            isOpen={quizOpen}
            data={activeData}
            questionStatuses={questionStatuses}
            fontSize={fontSize}
            onClose={closeQuiz}
            onSetStatus={setQuestionStatus}
            onOpenQuestionFull={handleOpenQuestionFull}
            triggerRef={quizTriggerRef}
          />
        </React.Suspense>
      )}

      {syncOpen && (
        <React.Suspense fallback={null}>
          <LazySyncModal
            isOpen={syncOpen}
            onClose={closeSync}
            triggerRef={syncTriggerRef}
            syncId={syncId}
            syncState={
              syncState === 'conflict' && !headerNeedsSync ? 'saved' : syncState
            }
            syncError={syncError}
            lastSyncedAt={lastSyncedAt}
            hasPendingUpdate={headerNeedsSync}
            pendingDisciplineLabels={pendingDisciplineLabels}
            onApplyPendingUpdate={() =>
              applyPendingRemoteUpdate(
                route.page === 'discipline' && activeDisciplinePending ? activeDisciplineId : undefined,
              )
            }
            autoApplyRemote={autoApplyRemote}
            onToggleAutoApplyRemote={setAutoApplyRemote}
            onCreateCloudSync={createCloudSync}
            onConnectCloudSync={connectCloudSync}
            onRetrySync={retrySync}
            onDisconnectCloudSync={disconnectCloudSync}
            questionIds={questionIds}
            questionStatuses={questionStatuses}
            flashcardIds={activeFlashcardIds}
            masteredFlashcardIds={masteredFlashcardIds}
            onApplyOfflineCode={applyOfflineCode}
          />
        </React.Suspense>
      )}
      </div>
    </>
  );
}
