import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowDownToLine,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  CopyPlus,
  Eye,
  EyeOff,
  FolderTree,
  GitBranch,
  Headphones,
  KeyRound,
  Loader2,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Redo2,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
} from 'lucide-react';
import type {
  ContentBlock,
  ExamQuestion,
  ExamTopic,
  FontSizeOption,
  LibraryConfig,
  TopicKind,
} from '../types/exam';
import { getFlattenedFolderOptions } from '../utils/libraryTree';
import { useTheme } from '../hooks/useTheme';
import { ContentRenderer } from '../components/ContentRenderer';
import { ArchiveModal } from './ArchiveModal';
import { AudioGenModal } from './AudioGenModal';
import { BlockEditor } from './BlockEditor';
import { analyzeDisciplineHealth, type ContentHealthIssue } from './contentHealth';
import { ContentHealthModal } from './ContentHealthModal';
import { GitSyncModal } from './GitSyncModal';
import { LibraryTreePanel } from './LibraryTreePanel';
import { PhoneConnectModal } from './PhoneConnectModal';
import { QuickImportModal } from './QuickImportModal';
import { StudioQuickJump } from './StudioQuickJump';
import { StudioSelect } from './StudioSelect';
import { StudioSidebar, type StudioSectionTab } from './StudioSidebar';
import { StudioTourModal } from './StudioTourModal';
import type { ImportResult } from './contentImporter';
import {
  studioApi,
  type StudioArchivedItem,
  type StudioDisciplineFull,
  type StudioDisciplineSummary,
  type StudioGitStatus,
  type StudioSession,
} from './studioApi';

const MAX_UNDO_STEPS = 30;
const NAV_STORAGE_KEY = 'studium_studio_nav_v1';
const PREVIEW_WIDTH_KEY = 'studium_studio_preview_width_v1';
const TOUR_SEEN_KEY = 'studium_studio_tour_seen_v1';
const DEFAULT_PREVIEW_WIDTH = 44;

const TOPIC_KIND_LABELS: Record<TopicKind, string> = {
  theme: 'Тема',
  lecture: 'Лекция',
  practice: 'Практическая',
  lab: 'Лабораторная',
  cheatsheet: 'Шпаргалка',
};

const TOPIC_KIND_OPTIONS = [
  { value: 'theme', label: 'Тема', hint: 'theme' },
  { value: 'lecture', label: 'Лекция', hint: 'lecture' },
  { value: 'practice', label: 'Практическая', hint: 'practice' },
  { value: 'lab', label: 'Лабораторная', hint: 'lab' },
  { value: 'cheatsheet', label: 'Шпаргалка', hint: 'cheatsheet' },
];

const DEFAULT_TAB_OPTIONS = [
  { value: 'topics', label: 'Теория', hint: 'topics' },
  { value: 'questions', label: 'Билеты', hint: 'questions' },
];

function dispatchSpaceImpulse(): void {
  try {
    window.dispatchEvent(new Event('studium:space-impulse'));
  } catch {
    // ignore in non-browser contexts
  }
}

function readPreviewWidth(): number {
  try {
    const raw = Number.parseFloat(window.localStorage.getItem(PREVIEW_WIDTH_KEY) ?? '');
    if (Number.isFinite(raw)) return Math.max(28, Math.min(58, raw));
  } catch {
    // ignore storage errors
  }
  return DEFAULT_PREVIEW_WIDTH;
}

function countWordsInBlocks(blocks: ContentBlock[]): number {
  let words = 0;
  const count = (s?: string) => {
    if (!s) return;
    const trimmed = s.trim();
    if (!trimmed) return;
    words += trimmed.split(/\s+/).length;
  };
  for (const b of blocks) {
    if (b.type === 'h1' || b.type === 'h2' || b.type === 'p') count(b.text);
    else if (b.type === 'ul') b.items.forEach(count);
    else if (b.type === 'table') {
      b.headers.forEach(count);
      b.rows.forEach((r) => r.forEach(count));
    } else if (b.type === 'formula' || b.type === 'image') {
      count(b.caption);
    }
  }
  return words;
}

interface SavedStudioNav {
  activeDisciplineId: string | null;
  activeTab: StudioSectionTab;
  selectedTopicId: string | null;
  selectedQuestionId: string | null;
}

function readSavedNav(): SavedStudioNav | null {
  try {
    const raw = window.sessionStorage.getItem(NAV_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedStudioNav>;
    const validTabs: StudioSectionTab[] = ['themes', 'lectures', 'practicum', 'tickets', 'settings'];
    return {
      activeDisciplineId: typeof parsed.activeDisciplineId === 'string' ? parsed.activeDisciplineId : null,
      activeTab: parsed.activeTab && validTabs.includes(parsed.activeTab) ? parsed.activeTab : 'themes',
      selectedTopicId: typeof parsed.selectedTopicId === 'string' ? parsed.selectedTopicId : null,
      selectedQuestionId: typeof parsed.selectedQuestionId === 'string' ? parsed.selectedQuestionId : null,
    };
  } catch {
    return null;
  }
}

function writeSavedNav(nav: SavedStudioNav): void {
  try {
    window.sessionStorage.setItem(NAV_STORAGE_KEY, JSON.stringify(nav));
  } catch {
    // ignore sessionStorage restrictions
  }
}

function draftKey(discId: string, itemId: string): string {
  return `studium_studio_draft_${discId}_${itemId}`;
}

function readDraft<T>(discId: string, itemId: string): T | null {
  try {
    const raw = window.localStorage.getItem(draftKey(discId, itemId));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeDraft(discId: string, itemId: string, value: unknown): void {
  try {
    window.localStorage.setItem(draftKey(discId, itemId), JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function clearDraft(discId: string, itemId: string): void {
  try {
    window.localStorage.removeItem(draftKey(discId, itemId));
  } catch {
    // ignore storage errors
  }
}

function clearDisciplineDrafts(discId: string): void {
  try {
    const prefix = `studium_studio_draft_${discId}_`;
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(prefix)) toRemove.push(key);
    }
    for (const key of toRemove) window.localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

type MobilePane = 'list' | 'editor' | 'preview';

interface MetaFormState {
  code: string;
  title: string;
  shortTitle: string;
  direction: string;
  description: string;
  teacher: string;
  semester: string;
  defaultTab: 'topics' | 'questions';
  folderId: string | null;
  categoriesText: string;
  sectionsText: string;
}

function buildMetaForm(
  disc: StudioDisciplineFull['data'],
  summary?: StudioDisciplineSummary,
  folderId: string | null = null,
): MetaFormState {
  const d = disc.discipline;
  return {
    code: d?.code ?? summary?.code ?? '',
    title: d?.title ?? summary?.title ?? '',
    shortTitle: d?.shortTitle ?? summary?.shortTitle ?? '',
    direction: d?.direction ?? summary?.direction ?? 'Общие',
    description: d?.description ?? disc.meta?.subtitle ?? summary?.description ?? '',
    teacher: d?.teacher ?? disc.meta?.teacher ?? summary?.teacher ?? '',
    semester: d?.semester ?? summary?.semester ?? '',
    defaultTab: d?.defaultTab ?? summary?.defaultTab ?? 'topics',
    folderId,
    categoriesText: (disc.categories ?? []).join('\n'),
    sectionsText: (disc.sections ?? []).join('\n'),
  };
}

export default function StudioApp() {
  const { theme, toggleTheme } = useTheme();
  const [session, setSession] = useState<StudioSession | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [tokenInput, setTokenInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authenticating, setAuthenticating] = useState(false);

  const initialNavRef = useRef<SavedStudioNav | null>(
    typeof window !== 'undefined' ? readSavedNav() : null,
  );
  const [disciplines, setDisciplines] = useState<StudioDisciplineSummary[]>([]);
  const [libraryConfig, setLibraryConfig] = useState<LibraryConfig>({
    schemaVersion: 1,
    folders: [],
    itemFolders: {},
  });
  const libraryConfigRef = useRef<LibraryConfig>(libraryConfig);
  libraryConfigRef.current = libraryConfig;
  const [savingLibrary, setSavingLibrary] = useState(false);
  const [libraryModalOpen, setLibraryModalOpen] = useState(false);
  const [healthModalOpen, setHealthModalOpen] = useState(false);
  const [audioModalOpen, setAudioModalOpen] = useState(false);
  const [audioScriptOpen, setAudioScriptOpen] = useState(false);
  const [pendingCreateFolderId, setPendingCreateFolderId] = useState<string | null>(null);
  const [createFormOpenSignal, setCreateFormOpenSignal] = useState(0);
  const [activeDisciplineId, setActiveDisciplineId] = useState<string | null>(
    () => initialNavRef.current?.activeDisciplineId ?? null,
  );
  const [disciplineFull, setDisciplineFull] = useState<StudioDisciplineFull | null>(null);
  const [loadingDiscipline, setLoadingDiscipline] = useState(false);

  const [activeTab, setActiveTab] = useState<StudioSectionTab>(
    () => initialNavRef.current?.activeTab ?? 'themes',
  );
  const [mobilePane, setMobilePane] = useState<MobilePane>('list');
  const [showPreviewDesktop, setShowPreviewDesktop] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [previewWidthPct, setPreviewWidthPct] = useState<number>(() =>
    typeof window !== 'undefined' ? readPreviewWidth() : DEFAULT_PREVIEW_WIDTH,
  );
  const [draggingSplit, setDraggingSplit] = useState(false);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const [previewFontSize, setPreviewFontSize] = useState<FontSizeOption>('md');
  const [metaPanelOpen, setMetaPanelOpen] = useState(false);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);

  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(
    () => initialNavRef.current?.selectedTopicId ?? null,
  );
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(
    () => initialNavRef.current?.selectedQuestionId ?? null,
  );

  const [topicDraft, setTopicDraft] = useState<ExamTopic | null>(null);
  const [topicUndo, setTopicUndo] = useState<ExamTopic[]>([]);
  const [topicRedo, setTopicRedo] = useState<ExamTopic[]>([]);
  const [topicDirty, setTopicDirty] = useState(false);
  const [restoredDraftBanner, setRestoredDraftBanner] = useState(false);

  const [questionsDraft, setQuestionsDraft] = useState<ExamQuestion[]>([]);
  const [questionsDirty, setQuestionsDirty] = useState(false);

  const [metaForm, setMetaForm] = useState<MetaFormState | null>(null);
  const [metaDirty, setMetaDirty] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [lastSaveKind, setLastSaveKind] = useState<'added' | 'saved'>('saved');
  const saveFeedbackTimerRef = useRef<number | null>(null);
  const [toast, setToast] = useState<{ id: number; type: 'ok' | 'error'; text: string } | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [gitOpen, setGitOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [gitStatus, setGitStatus] = useState<StudioGitStatus | null>(null);
  const [pullingBanner, setPullingBanner] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteRemoveImages, setDeleteRemoveImages] = useState(true);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingDiscipline, setDeletingDiscipline] = useState(false);

  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [deleteTopicModalOpen, setDeleteTopicModalOpen] = useState(false);
  const [deletingTopic, setDeletingTopic] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((type: 'ok' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3400);
  }, []);

  const loadDisciplinesList = useCallback(async (keepId?: string | null) => {
    const [list, lib] = await Promise.all([
      studioApi.listDisciplines(),
      studioApi.getLibrary().catch(() => libraryConfigRef.current),
    ]);
    setDisciplines(list);
    setLibraryConfig(lib);
    libraryConfigRef.current = lib;
    setActiveDisciplineId((prev) => {
      const target = keepId ?? prev;
      if (target && list.some((d) => d.id === target)) return target;
      return list[0]?.id ?? null;
    });
    return list;
  }, []);

  const openDiscipline = useCallback(
    async (id: string, preserveSelection?: { topicId?: string | null; questionId?: string | null }) => {
      setLoadingDiscipline(true);
      try {
        const full = await studioApi.getDiscipline(id);
        setDisciplineFull(full);
        setQuestionsDraft(deepClone(full.data.questions ?? []));
        setQuestionsDirty(false);
        const summary = disciplines.find((d) => d.id === id);
        const assignedFolder = libraryConfigRef.current.itemFolders[id] ?? null;
        setMetaForm(buildMetaForm(full.data, summary, assignedFolder));
        setMetaDirty(false);

        const wantedTopic = preserveSelection?.topicId;
        const foundTopic = wantedTopic
          ? full.data.topics.find((t) => t.id === wantedTopic)
          : full.data.topics.find((t) => (t.kind ?? 'theme') === 'theme') ?? full.data.topics[0];

        if (foundTopic) {
          const savedDraft = readDraft<ExamTopic>(id, foundTopic.id);
          setSelectedTopicId(foundTopic.id);
          setTopicDraft(savedDraft ? savedDraft : deepClone(foundTopic));
          setTopicDirty(Boolean(savedDraft));
          setRestoredDraftBanner(Boolean(savedDraft));
          setTopicUndo([]);
          setTopicRedo([]);
        } else {
          setSelectedTopicId(null);
          setTopicDraft(null);
          setTopicDirty(false);
          setRestoredDraftBanner(false);
        }

        const wantedQ = preserveSelection?.questionId;
        const foundQ = wantedQ
          ? full.data.questions.find((q) => q.id === wantedQ)
          : full.data.questions[0];
        setSelectedQuestionId(foundQ?.id ?? null);
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'Не удалось загрузить дисциплину.');
      } finally {
        setLoadingDiscipline(false);
      }
    },
    [disciplines, showToast],
  );

  // Initial session + optional ?token= exchange
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const params = new URLSearchParams(window.location.search);
        const urlToken = params.get('token');
        if (urlToken) {
          try {
            await studioApi.authenticate(urlToken);
          } catch (err) {
            if (!cancelled) {
              setAuthError(err instanceof Error ? err.message : 'Неверный токен из QR-кода.');
            }
          } finally {
            window.history.replaceState({}, '', window.location.pathname);
          }
        }
        const sess = await studioApi.getSession();
        if (cancelled) return;
        setSession(sess);
        if (sess.authorized) {
          await loadDisciplinesList();
          if (sess.gitAvailable) {
            // Silent background fetch to check for GitHub updates
            studioApi
              .gitFetch()
              .then((res) => {
                if (!cancelled && res.status) setGitStatus(res.status);
              })
              .catch(() => {
                // ignore offline fetch failures
              });
          }
        }
      } catch (err) {
        if (!cancelled) {
          setAuthError(err instanceof Error ? err.message : 'Studio API недоступно.');
        }
      } finally {
        if (!cancelled) setLoadingSession(false);
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [loadDisciplinesList]);

  // Auto-open interactive Studio guide once on the very first authorized entry
  useEffect(() => {
    if (!session?.authorized) return;
    try {
      if (window.localStorage.getItem(TOUR_SEEN_KEY) !== '1') {
        setTourOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [session?.authorized]);

  useEffect(() => {
    if (!session?.authorized || !activeDisciplineId) return;
    const saved = initialNavRef.current;
    const preserve =
      saved && saved.activeDisciplineId === activeDisciplineId
        ? { topicId: saved.selectedTopicId, questionId: saved.selectedQuestionId }
        : undefined;
    initialNavRef.current = null;
    void openDiscipline(activeDisciplineId, preserve);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.authorized, activeDisciplineId]);

  useEffect(() => {
    if (!session?.authorized) return;
    writeSavedNav({
      activeDisciplineId,
      activeTab,
      selectedTopicId,
      selectedQuestionId,
    });
  }, [session?.authorized, activeDisciplineId, activeTab, selectedTopicId, selectedQuestionId]);

  useEffect(() => {
    return () => {
      if (saveFeedbackTimerRef.current) window.clearTimeout(saveFeedbackTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleManualAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthenticating(true);
    try {
      await studioApi.authenticate(tokenInput.trim());
      const sess = await studioApi.getSession();
      setSession(sess);
      setTokenInput('');
      if (sess.authorized) {
        await loadDisciplinesList();
        if (sess.gitAvailable) {
          void studioApi.gitFetch().then((res) => setGitStatus(res.status)).catch(() => {});
        }
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Неверный токен.');
    } finally {
      setAuthenticating(false);
    }
  };

  const applyTopicChange = useCallback(
    (updater: (prev: ExamTopic) => ExamTopic) => {
      setTopicDraft((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        setTopicUndo((stack) => [...stack.slice(-(MAX_UNDO_STEPS - 1)), deepClone(prev)]);
        setTopicRedo([]);
        setTopicDirty(true);
        if (activeDisciplineId) {
          writeDraft(activeDisciplineId, next.id, next);
        }
        return next;
      });
    },
    [activeDisciplineId],
  );

  const handleUndo = useCallback(() => {
    if (activeTab === 'tickets' || activeTab === 'settings') return;
    setTopicUndo((stack) => {
      if (stack.length === 0 || !topicDraft) return stack;
      const previous = stack[stack.length - 1];
      setTopicRedo((r) => [...r.slice(-(MAX_UNDO_STEPS - 1)), deepClone(topicDraft)]);
      setTopicDraft(previous);
      setTopicDirty(true);
      if (activeDisciplineId) writeDraft(activeDisciplineId, previous.id, previous);
      return stack.slice(0, -1);
    });
  }, [activeTab, topicDraft, activeDisciplineId]);

  const handleRedo = useCallback(() => {
    if (activeTab === 'tickets' || activeTab === 'settings') return;
    setTopicRedo((stack) => {
      if (stack.length === 0 || !topicDraft) return stack;
      const next = stack[stack.length - 1];
      setTopicUndo((u) => [...u.slice(-(MAX_UNDO_STEPS - 1)), deepClone(topicDraft)]);
      setTopicDraft(next);
      setTopicDirty(true);
      if (activeDisciplineId) writeDraft(activeDisciplineId, next.id, next);
      return stack.slice(0, -1);
    });
  }, [activeTab, topicDraft, activeDisciplineId]);

  const handleSelectTopic = useCallback(
    (topicId: string) => {
      if (!disciplineFull || !activeDisciplineId) return;
      const found = disciplineFull.data.topics.find((t) => t.id === topicId);
      if (!found) return;
      const savedDraft = readDraft<ExamTopic>(activeDisciplineId, found.id);
      setSelectedTopicId(found.id);
      setTopicDraft(savedDraft ? savedDraft : deepClone(found));
      setTopicDirty(Boolean(savedDraft));
      setRestoredDraftBanner(Boolean(savedDraft));
      setTopicUndo([]);
      setTopicRedo([]);
      setMobilePane('editor');
    },
    [disciplineFull, activeDisciplineId],
  );

  const handleDiscardDraft = () => {
    if (!activeDisciplineId || !selectedTopicId || !disciplineFull) return;
    clearDraft(activeDisciplineId, selectedTopicId);
    const original = disciplineFull.data.topics.find((t) => t.id === selectedTopicId);
    if (original) {
      setTopicDraft(deepClone(original));
    }
    setTopicDirty(false);
    setRestoredDraftBanner(false);
    setTopicUndo([]);
    setTopicRedo([]);
    showToast('ok', 'Черновик сброшен к версии на диске.');
  };

  const handleAddTopic = () => {
    if (!disciplineFull || !activeDisciplineId) return;
    const defaultKind: TopicKind =
      activeTab === 'lectures' ? 'lecture' : activeTab === 'practicum' ? 'practice' : 'theme';
    const prefix =
      defaultKind === 'lecture' ? 'l' : defaultKind === 'practice' ? 'pr' : 't';
    const newId = `${prefix}-${Date.now().toString(36).slice(-5)}`;
    const nextOrder = disciplineFull.data.topics.length + 1;
    const created: ExamTopic = {
      id: newId,
      order: nextOrder,
      title: 'Новый материал',
      subtitle: '',
      category: disciplineFull.data.categories?.[0] ?? 'Общее',
      tags: [],
      isPriority: false,
      kind: defaultKind,
      ...(disciplineFull.data.sections?.[0] ? { section: disciplineFull.data.sections[0] } : {}),
      blocks: [{ type: 'p', text: '' }],
    };
    setSelectedTopicId(newId);
    setTopicDraft(created);
    setTopicUndo([]);
    setTopicRedo([]);
    setTopicDirty(true);
    setRestoredDraftBanner(false);
    writeDraft(activeDisciplineId, newId, created);
    setMobilePane('editor');
  };

  const handleAddQuestion = () => {
    const nextNum =
      questionsDraft.reduce((max, q) => Math.max(max, q.number || 0), 0) + 1;
    const newId = `q-${nextNum}-${Date.now().toString(36).slice(-3)}`;
    const created: ExamQuestion = {
      id: newId,
      number: nextNum,
      title: 'Новый билет',
      category: disciplineFull?.data.categories?.[0] ?? 'Общее',
      isPriority: false,
      priorityTag: null,
      relatedTopicIds: [],
    };
    setQuestionsDraft((prev) => [...prev, created]);
    setSelectedQuestionId(newId);
    setQuestionsDirty(true);
    setMobilePane('editor');
  };

  const isNewUnsavedTopic = Boolean(
    activeTab !== 'tickets' &&
      activeTab !== 'settings' &&
      topicDraft &&
      !(disciplineFull?.data.topics ?? []).some((t) => t.id === topicDraft.id),
  );

  const triggerSavedFeedback = useCallback((kind: 'added' | 'saved') => {
    setLastSaveKind(kind);
    setSaveFeedback('saved');
    dispatchSpaceImpulse();
    if (saveFeedbackTimerRef.current) window.clearTimeout(saveFeedbackTimerRef.current);
    saveFeedbackTimerRef.current = window.setTimeout(() => {
      setSaveFeedback('idle');
    }, 1800);
  }, []);

  const handleSaveCurrent = useCallback(async () => {
    if (!activeDisciplineId || saving) return;
    setSaving(true);
    setSaveFeedback('saving');
    try {
      if (activeTab === 'settings') {
        if (!metaForm) return;
        await studioApi.updateMeta(activeDisciplineId, {
          code: metaForm.code.trim(),
          title: metaForm.title.trim(),
          shortTitle: metaForm.shortTitle.trim(),
          direction: metaForm.direction.trim() || 'Общие',
          description: metaForm.description.trim(),
          teacher: metaForm.teacher.trim(),
          semester: metaForm.semester.trim(),
          defaultTab: metaForm.defaultTab,
          categories: metaForm.categoriesText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          sections: metaForm.sectionsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        });
        const prevFolderId = libraryConfigRef.current.itemFolders[activeDisciplineId] ?? null;
        const nextFolderId = metaForm.folderId ?? null;
        if (prevFolderId !== nextFolderId) {
          const nextLib: LibraryConfig = {
            schemaVersion: 1,
            folders: libraryConfigRef.current.folders,
            itemFolders: {
              ...libraryConfigRef.current.itemFolders,
              [activeDisciplineId]: nextFolderId,
            },
          };
          const saved = await studioApi.saveLibrary(nextLib);
          setLibraryConfig(saved.library);
          libraryConfigRef.current = saved.library;
        }
        setMetaDirty(false);
        await loadDisciplinesList(activeDisciplineId);
        await openDiscipline(activeDisciplineId, {
          topicId: selectedTopicId,
          questionId: selectedQuestionId,
        });
        triggerSavedFeedback('saved');
        showToast('ok', 'Настройки дисциплины сохранены.');
      } else if (activeTab === 'tickets') {
        await studioApi.saveTickets(
          activeDisciplineId,
          questionsDraft,
          disciplineFull?.data.flashcards,
        );
        setQuestionsDirty(false);
        await loadDisciplinesList(activeDisciplineId);
        triggerSavedFeedback('saved');
        showToast('ok', 'Билеты сохранены на диск.');
      } else if (topicDraft) {
        const wasNew = !(disciplineFull?.data.topics ?? []).some((t) => t.id === topicDraft.id);
        const res = await studioApi.saveTopic(activeDisciplineId, topicDraft);
        clearDraft(activeDisciplineId, topicDraft.id);
        setRestoredDraftBanner(false);
        setTopicDirty(false);
        setDisciplineFull((prev) => {
          if (!prev) return prev;
          const idx = prev.data.topics.findIndex((t) => t.id === res.topic.id);
          const nextTopics = [...prev.data.topics];
          if (idx >= 0) nextTopics[idx] = res.topic;
          else nextTopics.push(res.topic);
          return { ...prev, data: { ...prev.data, topics: nextTopics } };
        });
        await loadDisciplinesList(activeDisciplineId);
        triggerSavedFeedback(wasNew ? 'added' : 'saved');
        showToast(
          'ok',
          wasNew
            ? 'Материал добавлен на диск (бэкап создан).'
            : 'Материал сохранён на диск (бэкап создан).',
        );
      }
      if (session?.gitAvailable) {
        void studioApi.getGitStatus().then(setGitStatus).catch(() => {});
      }
    } catch (err) {
      setSaveFeedback('idle');
      showToast('error', err instanceof Error ? err.message : 'Ошибка сохранения.');
    } finally {
      setSaving(false);
    }
  }, [
    activeDisciplineId,
    activeTab,
    disciplineFull?.data.flashcards,
    disciplineFull?.data.topics,
    loadDisciplinesList,
    metaForm,
    openDiscipline,
    questionsDraft,
    saving,
    selectedQuestionId,
    selectedTopicId,
    session?.gitAvailable,
    showToast,
    topicDraft,
    triggerSavedFeedback,
  ]);

  // Global keyboard shortcuts: Ctrl+S, Ctrl+K, Ctrl+Z, Ctrl+Shift+Z
  useEffect(() => {
    if (!session?.authorized) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 's' || key === 'ы') {
        e.preventDefault();
        void handleSaveCurrent();
        return;
      }
      if (key === 'k' || key === 'л') {
        e.preventDefault();
        setQuickJumpOpen((v) => !v);
        return;
      }
      const target = e.target as HTMLElement | null;
      const isTextField =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (isTextField) return;
      if ((key === 'z' || key === 'я') && e.shiftKey) {
        e.preventDefault();
        handleRedo();
      } else if (key === 'z' || key === 'я') {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session?.authorized, handleSaveCurrent, handleUndo, handleRedo]);

  const startSplitResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const container = workspaceRef.current;
    if (!container) return;
    setDraggingSplit(true);

    const onMove = (ev: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPct = ((rect.right - ev.clientX) / rect.width) * 100;
      const clamped = Math.max(28, Math.min(58, Math.round(rawPct * 10) / 10));
      setPreviewWidthPct(clamped);
      try {
        window.localStorage.setItem(PREVIEW_WIDTH_KEY, String(clamped));
      } catch {
        // ignore storage errors
      }
    };

    const onUp = () => {
      setDraggingSplit(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const resetSplitWidth = () => {
    setPreviewWidthPct(DEFAULT_PREVIEW_WIDTH);
    try {
      window.localStorage.setItem(PREVIEW_WIDTH_KEY, String(DEFAULT_PREVIEW_WIDTH));
    } catch {
      // ignore storage errors
    }
  };

  const handleArchiveTopic = async () => {
    if (!activeDisciplineId || !topicDraft) return;
    const confirmed = window.confirm(
      `Переместить "${topicDraft.title}" в архив? Файл можно восстановить позже.`,
    );
    if (!confirmed) return;
    try {
      await studioApi.archiveTopic(activeDisciplineId, topicDraft.id);
      clearDraft(activeDisciplineId, topicDraft.id);
      await loadDisciplinesList(activeDisciplineId);
      await openDiscipline(activeDisciplineId);
      showToast('ok', 'Материал перемещён в архив.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Не удалось архивировать.');
    }
  };

  const handleRestoreArchived = async (topicId: string) => {
    if (!activeDisciplineId) return;
    try {
      await studioApi.restoreTopic(activeDisciplineId, topicId);
      await loadDisciplinesList(activeDisciplineId);
      await openDiscipline(activeDisciplineId, { topicId });
      showToast('ok', 'Материал восстановлен из архива.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Не удалось восстановить.');
      throw err;
    }
  };

  const handleDeleteArchivedTopic = async (topicId: string) => {
    if (!activeDisciplineId) return;
    try {
      await studioApi.deleteTopic(activeDisciplineId, topicId, 'archived');
      clearDraft(activeDisciplineId, topicId);
      await loadDisciplinesList(activeDisciplineId);
      await openDiscipline(activeDisciplineId, {
        topicId: selectedTopicId,
        questionId: selectedQuestionId,
      });
      showToast('ok', 'Материал удалён из архива навсегда.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Не удалось удалить материал.');
      throw err;
    }
  };

  const handleClearArchive = async () => {
    if (!activeDisciplineId) return;
    try {
      const res = await studioApi.clearArchive(activeDisciplineId);
      await loadDisciplinesList(activeDisciplineId);
      await openDiscipline(activeDisciplineId, {
        topicId: selectedTopicId,
        questionId: selectedQuestionId,
      });
      showToast('ok', `Архив очищен (удалено: ${res.deletedCount}).`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Не удалось очистить архив.');
      throw err;
    }
  };

  const handleConfirmDeleteActiveTopic = async () => {
    if (!activeDisciplineId || !topicDraft) return;
    const targetId = topicDraft.id;
    const targetTitle = topicDraft.title || targetId;
    setDeletingTopic(true);
    try {
      if (isNewUnsavedTopic) {
        clearDraft(activeDisciplineId, targetId);
        setDeleteTopicModalOpen(false);
        const fallback =
          disciplineFull?.data.topics.find((t) => (t.kind ?? 'theme') === 'theme') ??
          disciplineFull?.data.topics[0] ??
          null;
        if (fallback) {
          setSelectedTopicId(fallback.id);
          setTopicDraft(deepClone(fallback));
        } else {
          setSelectedTopicId(null);
          setTopicDraft(null);
        }
        setTopicDirty(false);
        setRestoredDraftBanner(false);
        setTopicUndo([]);
        setTopicRedo([]);
        showToast('ok', 'Черновик материала удалён.');
        return;
      }

      await studioApi.deleteTopic(activeDisciplineId, targetId, 'active');
      clearDraft(activeDisciplineId, targetId);
      setDeleteTopicModalOpen(false);
      await loadDisciplinesList(activeDisciplineId);
      await openDiscipline(activeDisciplineId);
      showToast('ok', `Материал «${targetTitle}» удалён навсегда.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Не удалось удалить материал.');
    } finally {
      setDeletingTopic(false);
    }
  };

  const handleSaveLibrary = useCallback(
    async (next: LibraryConfig, successMessage?: string) => {
      setSavingLibrary(true);
      try {
        const res = await studioApi.saveLibrary(next);
        setLibraryConfig(res.library);
        libraryConfigRef.current = res.library;
        if (activeDisciplineId) {
          setMetaForm((prev) =>
            prev ? { ...prev, folderId: res.library.itemFolders[activeDisciplineId] ?? null } : prev,
          );
        }
        dispatchSpaceImpulse();
        if (successMessage) showToast('ok', successMessage);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Не удалось сохранить дерево Библиотеки.';
        showToast('error', message);
        throw err;
      } finally {
        setSavingLibrary(false);
      }
    },
    [activeDisciplineId, showToast],
  );

  const handleDuplicateTopic = useCallback(
    (source?: ExamTopic | null) => {
      if (!disciplineFull || !activeDisciplineId) return;
      const baseTopic = source ?? topicDraft;
      if (!baseTopic) return;
      const existingIds = new Set(disciplineFull.data.topics.map((t) => t.id));
      let candidateId = `${baseTopic.id}-copy`;
      let suffix = 2;
      while (existingIds.has(candidateId)) {
        candidateId = `${baseTopic.id}-copy-${suffix}`;
        suffix += 1;
      }
      const cloned: ExamTopic = {
        ...deepClone(baseTopic),
        id: candidateId,
        order: disciplineFull.data.topics.length + 1,
        title: `${baseTopic.title} (копия)`,
      };
      setSelectedTopicId(candidateId);
      setTopicDraft(cloned);
      setTopicUndo([]);
      setTopicRedo([]);
      setTopicDirty(true);
      setRestoredDraftBanner(false);
      writeDraft(activeDisciplineId, candidateId, cloned);
      setMobilePane('editor');
      showToast('ok', 'Создана копия материала. Нажмите «Добавить материал», чтобы сохранить.');
    },
    [disciplineFull, activeDisciplineId, topicDraft, showToast],
  );

  const liveHealthData = useMemo(() => {
    if (!disciplineFull?.data) return null;
    const mergedTopics = topicDraft
      ? disciplineFull.data.topics.some((t) => t.id === topicDraft.id)
        ? disciplineFull.data.topics.map((t) => (t.id === topicDraft.id ? topicDraft : t))
        : [...disciplineFull.data.topics, topicDraft]
      : disciplineFull.data.topics;
    return {
      ...disciplineFull.data,
      topics: mergedTopics,
      questions: questionsDraft,
    };
  }, [disciplineFull, topicDraft, questionsDraft]);

  const healthReport = useMemo(() => analyzeDisciplineHealth(liveHealthData), [liveHealthData]);

  const handleJumpToHealthIssue = useCallback(
    (issue: ContentHealthIssue) => {
      if (issue.targetType === 'ticket') {
        setActiveTab('tickets');
        setSelectedQuestionId(issue.targetId);
        setMobilePane('editor');
        return;
      }
      const found = disciplineFull?.data.topics.find((t) => t.id === issue.targetId);
      if (found) {
        const k = found.kind ?? 'theme';
        if (k === 'lecture') setActiveTab('lectures');
        else if (k === 'practice' || k === 'lab') setActiveTab('practicum');
        else setActiveTab('themes');
      }
      handleSelectTopic(issue.targetId);
    },
    [disciplineFull, handleSelectTopic],
  );

  const metaFolderOptions = useMemo(() => {
    const flattened = getFlattenedFolderOptions(libraryConfig.folders);
    return [
      { value: '__root__', label: 'Корень Библиотеки', hint: 'без папки' },
      ...flattened.map((opt) => ({
        value: opt.folder.id,
        label: `${'\u00A0'.repeat(opt.depth * 2)}${opt.depth > 0 ? '└ ' : ''}${opt.folder.title}`,
        badge: opt.folder.badge,
      })),
    ];
  }, [libraryConfig.folders]);

  const handleCreateDiscipline = async (payload: {
    id: string;
    code: string;
    title: string;
    direction: string;
    description: string;
    folderId?: string | null;
  }) => {
    await studioApi.createDiscipline(payload);
    await loadDisciplinesList(payload.id);
    setActiveDisciplineId(payload.id);
    setPendingCreateFolderId(null);
    showToast('ok', `Дисциплина ${payload.code} создана.`);
  };

  const openDeleteDisciplineModal = () => {
    if (!activeDisciplineId) return;
    setDeleteRemoveImages(true);
    setDeleteConfirmText('');
    setDeleteModalOpen(true);
  };

  const activeDisciplineSummary = useMemo(
    () => disciplines.find((d) => d.id === activeDisciplineId) ?? null,
    [disciplines, activeDisciplineId],
  );

  const activeDisciplineTotalItems = useMemo(() => {
    if (!activeDisciplineSummary) return 0;
    const s = activeDisciplineSummary.stats;
    return s.topics + s.lectures + s.practices + s.labs + s.questions;
  }, [activeDisciplineSummary]);

  const handleConfirmDeleteDiscipline = async () => {
    if (!activeDisciplineId) return;
    const targetId = activeDisciplineId;
    const targetLabel = activeDisciplineSummary?.shortTitle ?? targetId;
    setDeletingDiscipline(true);
    try {
      await studioApi.deleteDiscipline(targetId, deleteRemoveImages);
      clearDisciplineDrafts(targetId);
      setDeleteModalOpen(false);
      setDeleteConfirmText('');

      const remaining = await studioApi.listDisciplines();
      setDisciplines(remaining);
      const nextId = remaining[0]?.id ?? null;
      setActiveDisciplineId(nextId);
      setActiveTab('themes');
      if (!nextId) {
        setDisciplineFull(null);
        setSelectedTopicId(null);
        setTopicDraft(null);
        setSelectedQuestionId(null);
        setQuestionsDraft([]);
        setMetaForm(null);
        setTopicDirty(false);
        setQuestionsDirty(false);
        setMetaDirty(false);
      }
      showToast('ok', `Дисциплина «${targetLabel}» удалена (копия в .studio-backups).`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Не удалось удалить дисциплину.');
    } finally {
      setDeletingDiscipline(false);
    }
  };

  const handleImportApply = (result: ImportResult, mode: 'replace' | 'append') => {
    if (activeTab === 'tickets' && selectedQuestion) {
      updateSelectedQuestion((q) => ({
        ...q,
        blocks:
          mode === 'replace'
            ? result.blocks
            : [...(q.blocks ?? []), ...result.blocks],
      }));
      showToast('ok', `Импортировано блоков в билет: ${result.blocks.length}`);
      return;
    }

    if (!topicDraft) return;
    applyTopicChange((prev) => ({
      ...prev,
      ...(mode === 'replace' && result.topicMeta
        ? {
            ...(result.topicMeta.title ? { title: result.topicMeta.title } : {}),
            ...(result.topicMeta.subtitle !== undefined
              ? { subtitle: result.topicMeta.subtitle }
              : {}),
            ...(result.topicMeta.category ? { category: result.topicMeta.category } : {}),
            ...(result.topicMeta.section ? { section: result.topicMeta.section } : {}),
            ...(result.topicMeta.kind ? { kind: result.topicMeta.kind } : {}),
            ...(result.topicMeta.tags ? { tags: result.topicMeta.tags } : {}),
          }
        : {}),
      blocks:
        mode === 'replace'
          ? result.blocks
          : [...prev.blocks, ...result.blocks],
    }));
    showToast('ok', `Импортировано блоков: ${result.blocks.length}`);
  };

  const handleBannerPull = async () => {
    setPullingBanner(true);
    try {
      const res = await studioApi.gitPull();
      setGitStatus(res.status);
      if (res.ok) {
        await loadDisciplinesList(activeDisciplineId);
        if (activeDisciplineId) {
          await openDiscipline(activeDisciplineId, {
            topicId: selectedTopicId,
            questionId: selectedQuestionId,
          });
        }
        showToast('ok', 'Обновления с GitHub успешно подтянуты.');
      } else {
        showToast('error', res.error ?? 'Конфликт при подтягивании обновлений.');
        setGitOpen(true);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Ошибка Git pull.');
    } finally {
      setPullingBanner(false);
    }
  };

  const selectedQuestion = useMemo(
    () => questionsDraft.find((q) => q.id === selectedQuestionId) ?? null,
    [questionsDraft, selectedQuestionId],
  );

  const updateSelectedQuestion = (updater: (q: ExamQuestion) => ExamQuestion) => {
    if (!selectedQuestionId) return;
    setQuestionsDraft((prev) =>
      prev.map((q) => (q.id === selectedQuestionId ? updater(q) : q)),
    );
    setQuestionsDirty(true);
  };

  const deleteSelectedQuestion = () => {
    if (!selectedQuestionId) return;
    const next = questionsDraft.filter((q) => q.id !== selectedQuestionId);
    setQuestionsDraft(next);
    setSelectedQuestionId(next[0]?.id ?? null);
    setQuestionsDirty(true);
  };

  const isDirty =
    activeTab === 'settings'
      ? metaDirty
      : activeTab === 'tickets'
        ? questionsDirty
        : topicDirty;

  const backToSiteHref = useMemo(() => {
    if (!activeDisciplineId) return '/';
    if (activeTab === 'tickets' && selectedQuestionId) {
      return `/d/${activeDisciplineId}/tickets/${selectedQuestionId}`;
    }
    if (selectedTopicId && activeTab !== 'settings') {
      return `/d/${activeDisciplineId}/topics/${selectedTopicId}`;
    }
    return `/d/${activeDisciplineId}/topics`;
  }, [activeDisciplineId, activeTab, selectedQuestionId, selectedTopicId]);

  const previewBlocks: ContentBlock[] = useMemo(() => {
    if (activeTab === 'tickets') return selectedQuestion?.blocks ?? [];
    return topicDraft?.blocks ?? [];
  }, [activeTab, selectedQuestion, topicDraft]);

  const editorMetrics = useMemo(() => {
    const words = countWordsInBlocks(previewBlocks);
    const readMinutes = Math.max(1, Math.ceil(words / 180));
    return { blocks: previewBlocks.length, words, readMinutes };
  }, [previewBlocks]);

  const contentAnimKey = `${activeTab}:${activeTab === 'tickets' ? selectedQuestionId ?? '' : selectedTopicId ?? ''}`;

  const archivedList: StudioArchivedItem[] = disciplineFull?.archived ?? [];

  if (loadingSession) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="animate-surface-in flex items-center gap-3 rounded-2xl border border-white/[0.11] bg-[#09090D]/60 px-5 py-4 text-sm text-[#D4D4D8] shadow-[0_8px_32px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>Загрузка Студии...</span>
        </div>
      </div>
    );
  }

  if (!session?.authorized) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-4">
        <form
          onSubmit={handleManualAuth}
          className="animate-surface-in w-full max-w-md space-y-4 rounded-2xl border border-white/[0.14] bg-[#0B0B11]/85 p-6 shadow-[0_24px_80px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-2xl"
        >
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-[#FAFAFA]" aria-hidden="true" />
            <h1 className="font-display text-base font-semibold text-[#FAFAFA]">
              Studium Studio - вход по токену
            </h1>
          </div>
          <p className="text-xs leading-relaxed text-[#A1A1AA]">
            Вы открыли Студию не с localhost. Отсканируйте QR-код на ПК или введите
            одноразовый токен из консоли dev-сервера.
          </p>
          <input
            type="password"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="Вставьте токен доступа"
            autoFocus
            className="min-h-[42px] w-full rounded-xl border border-white/[0.14] bg-[#07070B]/55 px-3.5 font-mono text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
          />
          {authError && <p className="text-xs text-[#F87171]">{authError}</p>}
          <div className="flex gap-2">
            <a
              href="/"
              className="inline-flex min-h-[42px] flex-1 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] text-xs font-medium text-[#E4E4E7] transition-all duration-150 hover:bg-white/[0.09] active:scale-[0.97]"
            >
              ← На сайт
            </a>
            <button
              type="submit"
              disabled={authenticating || !tokenInput.trim()}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center rounded-xl bg-[#FAFAFA] text-xs font-semibold text-[#09090B] transition-all duration-150 hover:bg-[#E4E4E7] active:scale-[0.97] disabled:opacity-40"
            >
              {authenticating ? 'Проверка...' : 'Войти'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden p-2 sm:p-3">
      {/* Top toolbar */}
      <header className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.11] bg-[#09090D]/52 px-3 py-2 shadow-[0_8px_32px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-xl">
        <div className="flex min-w-0 items-center gap-2">
          <a
            href={backToSiteHref}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-medium text-[#E4E4E7] transition-all duration-150 hover:bg-white/[0.09] hover:text-[#FAFAFA] active:scale-[0.97]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">На сайт</span>
          </a>

          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            title={sidebarCollapsed ? 'Показать список' : 'Скрыть список (Focus Mode)'}
            aria-label={sidebarCollapsed ? 'Показать список' : 'Скрыть список'}
            className="hidden h-10 w-10 items-center justify-center rounded-xl border border-white/[0.10] bg-white/[0.03] text-[#D4D4D8] transition-all duration-150 hover:bg-white/[0.09] hover:text-[#FAFAFA] active:scale-[0.95] xl:inline-flex"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <div className="min-w-0 pl-1">
            <p className="font-display truncate text-sm font-semibold text-[#FAFAFA]">
              STUDIUM Studio
            </p>
            <p className="truncate text-[10px] text-[#A1A1AA]">
              {isDirty ? (
                <span className="text-[#EAB308]">Есть несохранённые правки</span>
              ) : (
                'Все правки сохранены'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setQuickJumpOpen(true)}
            title="Быстрый переход (Ctrl+K)"
            aria-label="Быстрый переход"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.10] bg-white/[0.03] px-2.5 text-xs font-medium text-[#D4D4D8] transition-all duration-150 hover:bg-white/[0.09] hover:text-[#FAFAFA] active:scale-[0.96]"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden rounded border border-white/[0.10] bg-white/[0.04] px-1 py-0.5 font-mono text-[9px] text-[#A1A1AA] lg:inline">
              Ctrl+K
            </span>
          </button>

          <button
            type="button"
            disabled={topicUndo.length === 0 || activeTab === 'tickets' || activeTab === 'settings'}
            onClick={handleUndo}
            title="Отменить (Ctrl+Z)"
            aria-label="Отменить"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.10] bg-white/[0.03] text-[#D4D4D8] transition-all duration-150 hover:bg-white/[0.08] active:scale-[0.95] disabled:opacity-30"
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={topicRedo.length === 0 || activeTab === 'tickets' || activeTab === 'settings'}
            onClick={handleRedo}
            title="Повторить (Ctrl+Shift+Z)"
            aria-label="Повторить"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.10] bg-white/[0.03] text-[#D4D4D8] transition-all duration-150 hover:bg-white/[0.08] active:scale-[0.95] disabled:opacity-30"
          >
            <Redo2 className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setShowPreviewDesktop((v) => !v)}
            title={showPreviewDesktop ? 'Скрыть превью' : 'Показать превью'}
            className="hidden min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.10] bg-white/[0.03] px-3 text-xs font-medium text-[#D4D4D8] transition-all duration-150 hover:bg-white/[0.08] active:scale-[0.97] xl:inline-flex"
          >
            {showPreviewDesktop ? (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Превью</span>
          </button>

          <button
            type="button"
            onClick={() => setLibraryModalOpen(true)}
            title="Управление деревом Библиотеки"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.10] bg-white/[0.03] px-3 text-xs font-medium text-[#E4E4E7] transition-all duration-150 hover:bg-white/[0.09] active:scale-[0.97]"
          >
            <FolderTree className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">Библиотека</span>
          </button>

          <button
            type="button"
            onClick={() => setHealthModalOpen(true)}
            title="Проверка здоровья базы"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.10] bg-white/[0.03] px-3 text-xs font-medium text-[#E4E4E7] transition-all duration-150 hover:bg-white/[0.09] active:scale-[0.97]"
          >
            <ShieldCheck
              className={`h-3.5 w-3.5 ${
                healthReport.errorCount > 0
                  ? 'text-[#F87171]'
                  : healthReport.warnCount > 0
                    ? 'text-[#EAB308]'
                    : 'text-[#34D399]'
              }`}
              aria-hidden="true"
            />
            <span className="hidden xl:inline">Проверка</span>
            {healthReport.issues.length > 0 && (
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums ${
                  healthReport.errorCount > 0
                    ? 'bg-[#F87171]/20 text-[#FCA5A5]'
                    : 'bg-[#EAB308]/20 text-[#FEF08A]'
                }`}
              >
                {healthReport.issues.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.10] bg-white/[0.03] px-3 text-xs font-medium text-[#E4E4E7] transition-all duration-150 hover:bg-white/[0.09] active:scale-[0.97]"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Импорт</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'light' ? 'Переключить на тёмную тему' : 'Переключить на светлую тему'}
            aria-label={theme === 'light' ? 'Переключить на тёмную тему' : 'Переключить на светлую тему'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.10] bg-white/[0.03] text-[#E4E4E7] transition-all duration-150 hover:bg-white/[0.09] active:scale-[0.95]"
          >
            {theme === 'light' ? (
              <Moon className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Sun className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setTourOpen(true)}
            title="Интерактивный гайд по Студии"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.10] bg-white/[0.03] px-3 text-xs font-medium text-[#E4E4E7] transition-all duration-150 hover:bg-white/[0.09] active:scale-[0.97]"
          >
            <CircleHelp className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Гайд</span>
          </button>

          <button
            type="button"
            onClick={() => setQrOpen(true)}
            title="Подключить телефон по QR"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.10] bg-white/[0.03] px-3 text-xs font-medium text-[#E4E4E7] transition-all duration-150 hover:bg-white/[0.09] active:scale-[0.97]"
          >
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">QR</span>
          </button>

          <button
            type="button"
            onClick={() => setGitOpen(true)}
            title="Сверка с GitHub и публикация"
            className="relative inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.10] bg-white/[0.03] px-3 text-xs font-medium text-[#E4E4E7] transition-all duration-150 hover:bg-white/[0.09] active:scale-[0.97]"
          >
            <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Git</span>
            {gitStatus && (gitStatus.behind > 0 || gitStatus.changedFiles.length > 0) && (
              <span className="font-mono text-[10px] text-[#EAB308]">
                {gitStatus.behind > 0 ? `↓${gitStatus.behind}` : gitStatus.changedFiles.length}
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveCurrent}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-all duration-150 active:scale-[0.97] disabled:opacity-70 ${
              saveFeedback === 'saved'
                ? 'scale-[1.03] bg-[#34D399] text-[#052E16]'
                : 'bg-[#FAFAFA] text-[#09090B] hover:bg-[#E4E4E7]'
            }`}
          >
            {saveFeedback === 'saving' || saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : saveFeedback === 'saved' ? (
              <Check className="animate-studio-check-pop h-4 w-4" aria-hidden="true" />
            ) : isNewUnsavedTopic ? (
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {saveFeedback === 'saved'
                ? lastSaveKind === 'added'
                  ? 'Добавлено!'
                  : 'Сохранено!'
                : isNewUnsavedTopic
                  ? 'Добавить материал'
                  : 'Сохранить'}
            </span>
          </button>
        </div>
      </header>

      {/* Background GitHub update banner */}
      {gitStatus && gitStatus.behind > 0 && (
        <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EAB308]/30 bg-[#EAB308]/10 px-4 py-2 text-xs text-[#FEF08A] backdrop-blur-md">
          <span>На GitHub есть новые обновления ({gitStatus.behind})</span>
          <button
            type="button"
            disabled={pullingBanner}
            onClick={handleBannerPull}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#FEF08A]/35 bg-[#FEF08A]/15 px-3 font-medium text-[#FEF08A] transition-all hover:bg-[#FEF08A]/25 active:scale-[0.97] disabled:opacity-50"
          >
            {pullingBanner ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Подтянуть</span>
          </button>
        </div>
      )}

      {/* Mobile / tablet tab switcher (< 1280px) */}
      <div className="mb-2 grid shrink-0 grid-cols-3 gap-1 rounded-xl border border-white/[0.09] bg-[#09090D]/55 p-1 backdrop-blur-md xl:hidden">
        {(
          [
            ['list', 'Список'],
            ['editor', 'Редактор'],
            ['preview', 'Превью'],
          ] as Array<[MobilePane, string]>
        ).map(([pane, label]) => (
          <button
            key={pane}
            type="button"
            onClick={() => setMobilePane(pane)}
            className={`min-h-[40px] rounded-lg text-xs font-medium transition-all duration-150 active:scale-[0.97] ${
              mobilePane === pane
                ? 'bg-[#FAFAFA] text-[#09090B]'
                : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Main 3-column workspace */}
      <div ref={workspaceRef} className="flex min-h-0 flex-1 gap-3 xl:gap-1.5">
        {/* Sidebar */}
        <div
          className={`${
            mobilePane === 'list' ? 'flex' : 'hidden'
          } min-h-0 w-full flex-col transition-all duration-200 ${
            sidebarCollapsed ? 'xl:hidden' : 'xl:mr-1.5 xl:flex xl:w-[290px] xl:shrink-0'
          }`}
        >
          <StudioSidebar
            disciplines={disciplines}
            library={libraryConfig}
            savingLibrary={savingLibrary}
            onSaveLibrary={handleSaveLibrary}
            onOpenLibraryModal={() => setLibraryModalOpen(true)}
            activeDisciplineId={activeDisciplineId}
            onSelectDiscipline={(id) => {
              if (id !== activeDisciplineId) {
                dispatchSpaceImpulse();
              }
              setActiveDisciplineId(id);
            }}
            onCreateDiscipline={handleCreateDiscipline}
            pendingCreateFolderId={pendingCreateFolderId}
            createFormOpenSignal={createFormOpenSignal}
            onRequestDeleteDiscipline={openDeleteDisciplineModal}
            activeTab={activeTab}
            onTabChange={(tab) => {
              setActiveTab(tab);
              if (tab === 'settings') setMobilePane('editor');
            }}
            topics={disciplineFull?.data.topics ?? []}
            unsavedTopic={isNewUnsavedTopic ? topicDraft : null}
            questions={questionsDraft}
            archived={archivedList}
            selectedTopicId={selectedTopicId}
            selectedQuestionId={selectedQuestionId}
            onSelectTopic={handleSelectTopic}
            onDuplicateTopic={(t) => handleDuplicateTopic(t)}
            onSelectQuestion={(qId) => {
              setSelectedQuestionId(qId);
              setMobilePane('editor');
            }}
            onAddTopic={handleAddTopic}
            onAddQuestion={handleAddQuestion}
            onOpenArchive={() => setArchiveModalOpen(true)}
          />
        </div>

        {/* Center editor */}
        <section
          className={`${
            mobilePane === 'editor' ? 'flex' : 'hidden'
          } min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/[0.09] bg-[#09090D]/42 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-md xl:flex`}
        >
          <div className="space-scroll min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            {loadingDiscipline ? (
              <div className="flex h-full items-center justify-center py-16 text-xs text-[#A1A1AA]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                Загрузка материалов...
              </div>
            ) : activeTab === 'settings' && metaForm ? (
              <div key="settings-panel" className="animate-studio-fade-in mx-auto max-w-2xl space-y-4">
                <h2 className="font-display text-base font-semibold text-[#FAFAFA]">
                  Настройки дисциплины
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                      Шифр (code)
                    </label>
                    <input
                      type="text"
                      value={metaForm.code}
                      onChange={(e) => {
                        setMetaForm({ ...metaForm, code: e.target.value });
                        setMetaDirty(true);
                      }}
                      className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070B]/55 px-3 text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                      Направление
                    </label>
                    <input
                      type="text"
                      value={metaForm.direction}
                      onChange={(e) => {
                        setMetaForm({ ...metaForm, direction: e.target.value });
                        setMetaDirty(true);
                      }}
                      className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070B]/55 px-3 text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                      Полное название
                    </label>
                    <input
                      type="text"
                      value={metaForm.title}
                      onChange={(e) => {
                        setMetaForm({ ...metaForm, title: e.target.value });
                        setMetaDirty(true);
                      }}
                      className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070B]/55 px-3 text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                      Короткое название
                    </label>
                    <input
                      type="text"
                      value={metaForm.shortTitle}
                      onChange={(e) => {
                        setMetaForm({ ...metaForm, shortTitle: e.target.value });
                        setMetaDirty(true);
                      }}
                      className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070B]/55 px-3 text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                      Преподаватель
                    </label>
                    <input
                      type="text"
                      value={metaForm.teacher}
                      onChange={(e) => {
                        setMetaForm({ ...metaForm, teacher: e.target.value });
                        setMetaDirty(true);
                      }}
                      className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070B]/55 px-3 text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                      Описание
                    </label>
                    <textarea
                      rows={2}
                      value={metaForm.description}
                      onChange={(e) => {
                        setMetaForm({ ...metaForm, description: e.target.value });
                        setMetaDirty(true);
                      }}
                      className="w-full rounded-xl border border-white/[0.12] bg-[#07070B]/55 p-3 text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                      Вкладка по умолчанию
                    </label>
                    <StudioSelect
                      ariaLabel="Вкладка по умолчанию"
                      value={metaForm.defaultTab}
                      onChange={(val) => {
                        setMetaForm({
                          ...metaForm,
                          defaultTab: val === 'questions' ? 'questions' : 'topics',
                        });
                        setMetaDirty(true);
                      }}
                      options={DEFAULT_TAB_OPTIONS}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                      Семестр
                    </label>
                    <input
                      type="text"
                      value={metaForm.semester}
                      onChange={(e) => {
                        setMetaForm({ ...metaForm, semester: e.target.value });
                        setMetaDirty(true);
                      }}
                      className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070B]/55 px-3 text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                      Папка в Библиотеке
                    </label>
                    <StudioSelect
                      ariaLabel="Папка в Библиотеке"
                      value={metaForm.folderId ?? '__root__'}
                      onChange={(val) => {
                        setMetaForm({ ...metaForm, folderId: val === '__root__' ? null : val });
                        setMetaDirty(true);
                      }}
                      options={metaFolderOptions}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                      Категории (по строке)
                    </label>
                    <textarea
                      rows={5}
                      value={metaForm.categoriesText}
                      onChange={(e) => {
                        setMetaForm({ ...metaForm, categoriesText: e.target.value });
                        setMetaDirty(true);
                      }}
                      className="w-full rounded-xl border border-white/[0.12] bg-[#07070B]/55 p-3 text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                      Разделы / sections (по строке)
                    </label>
                    <textarea
                      rows={5}
                      value={metaForm.sectionsText}
                      onChange={(e) => {
                        setMetaForm({ ...metaForm, sectionsText: e.target.value });
                        setMetaDirty(true);
                      }}
                      className="w-full rounded-xl border border-white/[0.12] bg-[#07070B]/55 p-3 text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
                    />
                  </div>
                </div>

                {activeDisciplineSummary && (
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F87171]/25 bg-[#F87171]/[0.05] p-4 backdrop-blur-sm">
                    <div className="min-w-0 space-y-0.5">
                      <h3 className="text-xs font-semibold text-[#FECACA]">
                        Удаление дисциплины
                      </h3>
                      <p className="text-[11px] leading-relaxed text-[#A1A1AA]">
                        Переместит {activeDisciplineSummary.format === 'folder' ? 'папку' : 'файл'}{' '}
                        <code className="rounded bg-white/[0.06] px-1 font-mono text-[#E4E4E7]">
                          {activeDisciplineSummary.id}
                        </code>{' '}
                        в резервную копию{' '}
                        <code className="rounded bg-white/[0.06] px-1 font-mono text-[#E4E4E7]">
                          .studio-backups/deleted-disciplines/
                        </code>
                        .
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openDeleteDisciplineModal}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-[#F87171]/40 bg-[#F87171]/12 px-3 text-xs font-medium text-[#FCA5A5] transition-all duration-150 hover:bg-[#F87171]/22 active:scale-[0.97]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Удалить дисциплину</span>
                    </button>
                  </div>
                )}
              </div>
            ) : activeTab === 'tickets' ? (
              selectedQuestion && activeDisciplineId ? (
                <div key={contentAnimKey} className="animate-studio-fade-in space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-semibold text-[#FAFAFA]">
                      Билет #{String(selectedQuestion.number).padStart(2, '0')}
                    </h2>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setAudioModalOpen(true)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.05] px-3 text-xs font-medium text-[#FAFAFA] transition-all hover:bg-white/[0.12] active:scale-[0.97]"
                      >
                        <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Озвучка ИИ</span>
                      </button>
                      <button
                        type="button"
                        onClick={deleteSelectedQuestion}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#F87171]/30 bg-[#F87171]/10 px-3 text-xs text-[#FCA5A5] transition-all hover:bg-[#F87171]/20 active:scale-[0.97]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Удалить</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <div className="space-y-1">
                      <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                        Номер
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={selectedQuestion.number}
                        onChange={(e) =>
                          updateSelectedQuestion((q) => ({
                            ...q,
                            number: Number.parseInt(e.target.value, 10) || 1,
                          }))
                        }
                        className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070B]/55 px-3 font-mono text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-3">
                      <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                        Категория
                      </label>
                      <input
                        type="text"
                        value={selectedQuestion.category}
                        onChange={(e) =>
                          updateSelectedQuestion((q) => ({ ...q, category: e.target.value }))
                        }
                        className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070B]/55 px-3 text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-4">
                      <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                        Формулировка вопроса
                      </label>
                      <textarea
                        rows={2}
                        value={selectedQuestion.title}
                        onChange={(e) =>
                          updateSelectedQuestion((q) => ({ ...q, title: e.target.value }))
                        }
                        className="w-full rounded-xl border border-white/[0.12] bg-[#07070B]/55 p-3 text-sm text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 rounded-xl border border-white/[0.08] bg-white/[0.025] px-3.5 py-2.5">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-[#E4E4E7]">
                      <input
                        type="checkbox"
                        checked={selectedQuestion.isPriority}
                        onChange={(e) =>
                          updateSelectedQuestion((q) => ({ ...q, isPriority: e.target.checked }))
                        }
                        className="h-4 w-4 accent-[#FAFAFA]"
                      />
                      <span>Доп. вопрос / Приоритет</span>
                    </label>
                    {selectedQuestion.isPriority && (
                      <input
                        type="text"
                        value={selectedQuestion.priorityTag ?? ''}
                        onChange={(e) =>
                          updateSelectedQuestion((q) => ({
                            ...q,
                            priorityTag: e.target.value || null,
                          }))
                        }
                        placeholder="Метка приоритета"
                        className="min-h-[34px] flex-1 rounded-lg border border-white/[0.10] bg-[#07070B]/55 px-2.5 text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28]"
                      />
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                      Связанные темы (relatedTopicIds)
                    </p>
                    <div className="space-scroll flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-white/[0.08] bg-[#07070B]/50 p-2.5">
                      {(disciplineFull?.data.topics ?? []).map((t) => {
                        const checked = selectedQuestion.relatedTopicIds.includes(t.id);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() =>
                              updateSelectedQuestion((q) => ({
                                ...q,
                                relatedTopicIds: checked
                                  ? q.relatedTopicIds.filter((id) => id !== t.id)
                                  : [...q.relatedTopicIds, t.id],
                              }))
                            }
                            className={`rounded-md border px-2 py-1 text-[11px] transition-all active:scale-95 ${
                              checked
                                ? 'border-[#FAFAFA] bg-[#FAFAFA] text-[#09090B]'
                                : 'border-white/[0.10] bg-white/[0.03] text-[#A1A1AA] hover:text-[#FAFAFA]'
                            }`}
                          >
                            {t.id}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.02]">
                    <button
                      type="button"
                      onClick={() => setAudioScriptOpen((prev) => !prev)}
                      className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-[#D4D4D8] transition-colors hover:text-[#FAFAFA]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Headphones className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
                        <span>Сценарий озвучки (необязательно)</span>
                        {selectedQuestion.audioScript?.trim() && (
                          <span className="rounded bg-white/[0.10] px-1.5 py-0.5 font-mono text-[10px] text-[#FAFAFA]">
                            Задан
                          </span>
                        )}
                      </span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 text-[#71717A] transition-transform ${
                          audioScriptOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {audioScriptOpen && (
                      <div className="space-y-1.5 border-t border-white/[0.06] px-3.5 pt-2.5 pb-3">
                        <textarea
                          rows={4}
                          value={selectedQuestion.audioScript ?? ''}
                          onChange={(e) =>
                            updateSelectedQuestion((q) => ({
                              ...q,
                              audioScript: e.target.value || undefined,
                            }))
                          }
                          placeholder="Оставьте пустым, чтобы озвучивался текст билета. Или напишите свободный пересказ с примерами для диктора."
                          className="w-full rounded-xl border border-white/[0.12] bg-[#07070B]/55 p-3 text-xs leading-relaxed text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75"
                        />
                        <p className="text-[11px] text-[#71717A]">
                          После сохранения запустите «Озвучка ИИ», чтобы пересобрать аудиофайл.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 border-t border-white/[0.08] pt-4">
                    <p className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                      Блоки ответа (необязательно)
                    </p>
                    <BlockEditor
                      disciplineId={activeDisciplineId}
                      blocks={selectedQuestion.blocks ?? []}
                      onChange={(nextBlocks) =>
                        updateSelectedQuestion((q) => ({
                          ...q,
                          blocks: nextBlocks.length > 0 ? nextBlocks : undefined,
                        }))
                      }
                    />
                  </div>
                </div>
              ) : (
                <p className="py-16 text-center text-xs text-[#71717A]">
                  Выберите билет слева или нажмите «Добавить билет».
                </p>
              )
            ) : topicDraft && activeDisciplineId ? (
              <div key={contentAnimKey} className="animate-studio-fade-in space-y-4">
                {restoredDraftBanner && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.14] bg-white/[0.05] px-3.5 py-2 text-xs text-[#D4D4D8]">
                    <span>Восстановлен локальный черновик из браузера.</span>
                    <button
                      type="button"
                      onClick={handleDiscardDraft}
                      className="rounded-md border border-white/[0.14] bg-white/[0.05] px-2.5 py-1 text-[11px] text-[#FAFAFA] transition-all hover:bg-white/[0.12] active:scale-95"
                    >
                      Сбросить к диску
                    </button>
                  </div>
                )}

                {/* Notion / Craft clean editorial header */}
                <div className="space-y-2 pb-1">
                  <div className="space-y-0.5">
                    <input
                      type="text"
                      value={topicDraft.title}
                      onChange={(e) =>
                        applyTopicChange((prev) => ({ ...prev, title: e.target.value }))
                      }
                      placeholder="Без названия"
                      className="font-display w-full border-0 border-b border-transparent bg-transparent px-1 py-1 text-2xl leading-tight font-semibold tracking-[-0.02em] text-[#FAFAFA] outline-none transition-colors placeholder:text-[#52525B] focus:border-white/[0.18] sm:text-[28px]"
                    />
                    <input
                      type="text"
                      value={topicDraft.subtitle}
                      onChange={(e) =>
                        applyTopicChange((prev) => ({ ...prev, subtitle: e.target.value }))
                      }
                      placeholder="Добавьте подзаголовок или краткое пояснение..."
                      className="w-full border-0 bg-transparent px-1 py-0.5 text-sm text-[#A1A1AA] outline-none transition-colors placeholder:text-[#52525B] focus:text-[#E4E4E7]"
                    />
                  </div>

                  {/* Compact interactive metadata pills */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setMetaPanelOpen((v) => !v)}
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-white/[0.10] bg-white/[0.035] px-2.5 text-[11px] text-[#D4D4D8] transition-all hover:border-white/[0.22] hover:bg-white/[0.08] active:scale-[0.97]"
                      >
                        <span className="text-[#71717A]">Тип:</span>
                        <span className="font-medium text-[#FAFAFA]">
                          {TOPIC_KIND_LABELS[topicDraft.kind ?? 'theme']}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setMetaPanelOpen((v) => !v)}
                        className="inline-flex min-h-[28px] max-w-[180px] items-center gap-1 rounded-lg border border-white/[0.10] bg-white/[0.035] px-2.5 text-[11px] text-[#D4D4D8] transition-all hover:border-white/[0.22] hover:bg-white/[0.08] active:scale-[0.97]"
                      >
                        <span className="shrink-0 text-[#71717A]">Категория:</span>
                        <span className="truncate font-medium text-[#FAFAFA]">
                          {topicDraft.category || 'Общее'}
                        </span>
                      </button>

                      {topicDraft.section && (
                        <button
                          type="button"
                          onClick={() => setMetaPanelOpen((v) => !v)}
                          className="inline-flex min-h-[28px] max-w-[180px] items-center gap-1 rounded-lg border border-white/[0.10] bg-white/[0.035] px-2.5 text-[11px] text-[#D4D4D8] transition-all hover:border-white/[0.22] hover:bg-white/[0.08] active:scale-[0.97]"
                        >
                          <span className="truncate">{topicDraft.section}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setMetaPanelOpen((v) => !v)}
                        className="inline-flex min-h-[28px] items-center rounded-lg border border-white/[0.10] bg-white/[0.035] px-2 font-mono text-[10px] text-[#A1A1AA] transition-all hover:border-white/[0.22] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                      >
                        #{topicDraft.order}
                      </button>

                      {topicDraft.tags.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setMetaPanelOpen((v) => !v)}
                          className="inline-flex min-h-[28px] items-center rounded-lg border border-white/[0.10] bg-white/[0.035] px-2 text-[11px] text-[#A1A1AA] transition-all hover:border-white/[0.22] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                        >
                          Теги: {topicDraft.tags.length}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setMetaPanelOpen((v) => !v)}
                        aria-expanded={metaPanelOpen}
                        className={`inline-flex min-h-[28px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-all active:scale-[0.97] ${
                          metaPanelOpen
                            ? 'border-white/[0.24] bg-white/[0.10] text-[#FAFAFA]'
                            : 'border-white/[0.10] bg-white/[0.03] text-[#A1A1AA] hover:border-white/[0.22] hover:text-[#FAFAFA]'
                        }`}
                      >
                        <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                        <span>Параметры</span>
                        <ChevronDown
                          className={`h-3 w-3 transition-transform duration-200 ${
                            metaPanelOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDuplicateTopic(topicDraft)}
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-white/[0.10] bg-white/[0.03] px-2.5 text-[11px] font-medium text-[#A1A1AA] transition-all hover:border-white/[0.22] hover:bg-white/[0.08] hover:text-[#FAFAFA] active:scale-[0.97]"
                      >
                        <CopyPlus className="h-3 w-3" aria-hidden="true" />
                        <span>Дублировать</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!isNewUnsavedTopic && (
                        <button
                          type="button"
                          onClick={handleArchiveTopic}
                          className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-white/[0.10] bg-white/[0.03] px-2 text-[11px] text-[#A1A1AA] transition-all hover:border-white/[0.24] hover:bg-white/[0.08] hover:text-[#FAFAFA] active:scale-[0.96]"
                        >
                          <Archive className="h-3 w-3" aria-hidden="true" />
                          <span>В архив</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteTopicModalOpen(true)}
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-[#F87171]/25 bg-[#F87171]/[0.05] px-2 text-[11px] text-[#FCA5A5] transition-all hover:border-[#F87171]/45 hover:bg-[#F87171]/15 active:scale-[0.96]"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        <span>{isNewUnsavedTopic ? 'Удалить черновик' : 'Удалить'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Smooth collapsible full metadata grid */}
                  <div className="accordion-panel" data-open={metaPanelOpen ? 'true' : 'false'}>
                    <div className="accordion-panel-inner">
                      <div className="accordion-panel-list mt-1 grid grid-cols-1 gap-2.5 rounded-xl border border-white/[0.09] bg-[#07070B]/48 p-3 sm:grid-cols-4">
                        <div className="space-y-1">
                          <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                            Тип материала
                          </label>
                          <StudioSelect
                            size="sm"
                            ariaLabel="Тип материала"
                            value={topicDraft.kind ?? 'theme'}
                            onChange={(val) =>
                              applyTopicChange((prev) => ({
                                ...prev,
                                kind: val as TopicKind,
                              }))
                            }
                            options={TOPIC_KIND_OPTIONS}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                            Порядок
                          </label>
                          <input
                            type="number"
                            min={0}
                            tabIndex={metaPanelOpen ? 0 : -1}
                            value={topicDraft.order}
                            onChange={(e) =>
                              applyTopicChange((prev) => ({
                                ...prev,
                                order: Number.parseInt(e.target.value, 10) || 1,
                              }))
                            }
                            className="min-h-[34px] w-full rounded-lg border border-white/[0.10] bg-white/[0.03] px-2.5 font-mono text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                            Категория
                          </label>
                          <input
                            type="text"
                            list="studio-categories-list"
                            tabIndex={metaPanelOpen ? 0 : -1}
                            value={topicDraft.category}
                            onChange={(e) =>
                              applyTopicChange((prev) => ({ ...prev, category: e.target.value }))
                            }
                            placeholder="Категория"
                            className="min-h-[34px] w-full rounded-lg border border-white/[0.10] bg-white/[0.03] px-2.5 text-xs text-[#E4E4E7] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                            Раздел
                          </label>
                          <input
                            type="text"
                            list="studio-sections-list"
                            tabIndex={metaPanelOpen ? 0 : -1}
                            value={topicDraft.section ?? ''}
                            onChange={(e) =>
                              applyTopicChange((prev) => ({
                                ...prev,
                                ...(e.target.value.trim()
                                  ? { section: e.target.value }
                                  : { section: undefined }),
                              }))
                            }
                            placeholder="Раздел (section)"
                            className="min-h-[34px] w-full rounded-lg border border-white/[0.10] bg-white/[0.03] px-2.5 text-xs text-[#E4E4E7] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
                          />
                        </div>
                        <div className="space-y-1 sm:col-span-3">
                          <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                            Теги через запятую
                          </label>
                          <input
                            type="text"
                            tabIndex={metaPanelOpen ? 0 : -1}
                            value={topicDraft.tags.join(', ')}
                            onChange={(e) =>
                              applyTopicChange((prev) => ({
                                ...prev,
                                tags: e.target.value
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              }))
                            }
                            placeholder="заземление, пээ, автоматы"
                            className="min-h-[34px] w-full rounded-lg border border-white/[0.10] bg-white/[0.03] px-2.5 text-xs text-[#E4E4E7] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                            ID файла
                          </label>
                          <div className="flex min-h-[34px] items-center rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 font-mono text-[11px] text-[#A1A1AA]">
                            <span className="truncate">{topicDraft.id}</span>
                          </div>
                        </div>
                        <datalist id="studio-categories-list">
                          {(disciplineFull?.data.categories ?? []).map((cat) => (
                            <option key={cat} value={cat} />
                          ))}
                        </datalist>
                        <datalist id="studio-sections-list">
                          {(disciplineFull?.data.sections ?? []).map((sec) => (
                            <option key={sec} value={sec} />
                          ))}
                        </datalist>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="border-t border-white/[0.07] pt-3">
                  <BlockEditor
                    disciplineId={activeDisciplineId}
                    blocks={topicDraft.blocks}
                    onChange={(nextBlocks) =>
                      applyTopicChange((prev) => ({ ...prev, blocks: nextBlocks }))
                    }
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
                <p className="text-sm font-medium text-[#D4D4D8]">
                  В этой папке пока нет выбранного материала
                </p>
                <p className="max-w-xs text-xs text-[#71717A]">
                  Выберите существующий материал слева или создайте новый.
                </p>
                <button
                  type="button"
                  onClick={handleAddTopic}
                  className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#FAFAFA] px-5 text-xs font-semibold text-[#09090B] transition-all duration-150 hover:bg-[#E4E4E7] active:scale-[0.97]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Создать первый материал</span>
                </button>
              </div>
            )}
          </div>

          {/* Calm bottom status bar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#07070B]/48 px-4 py-2 backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#A1A1AA]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${
                    isDirty ? 'animate-pulse bg-[#EAB308]' : 'bg-[#34D399]'
                  }`}
                />
                <span>
                  {isNewUnsavedTopic
                    ? 'Новый черновик'
                    : isDirty
                      ? 'Есть правки'
                      : 'Сохранено'}
                </span>
              </span>

              {activeTab !== 'settings' && (
                <span className="font-mono text-[10px] text-[#71717A] tabular-nums">
                  Блоков: {editorMetrics.blocks} · Слов: {editorMetrics.words} · ~{editorMetrics.readMinutes} мин
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <div className="hidden items-center gap-2 font-mono text-[10px] text-[#71717A] lg:flex">
                <span>
                  <kbd className="rounded border border-white/[0.12] bg-white/[0.04] px-1 py-0.5 text-[#D4D4D8]">
                    Ctrl+S
                  </kbd>{' '}
                  сохр.
                </span>
                <span>
                  <kbd className="rounded border border-white/[0.12] bg-white/[0.04] px-1 py-0.5 text-[#D4D4D8]">
                    Ctrl+K
                  </kbd>{' '}
                  переход
                </span>
                <span>
                  <kbd className="rounded border border-white/[0.12] bg-white/[0.04] px-1 py-0.5 text-[#D4D4D8]">
                    /
                  </kbd>{' '}
                  блоки
                </span>
              </div>

              {(isNewUnsavedTopic || isDirty) && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveCurrent}
                  className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-all duration-150 active:scale-[0.96] disabled:opacity-60 ${
                    saveFeedback === 'saved'
                      ? 'bg-[#34D399] text-[#052E16]'
                      : 'bg-[#FAFAFA] text-[#09090B] hover:bg-[#E4E4E7]'
                  }`}
                >
                  {saveFeedback === 'saving' || saving ? (
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  ) : saveFeedback === 'saved' ? (
                    <Check className="animate-studio-check-pop h-3.5 w-3.5" aria-hidden="true" />
                  ) : isNewUnsavedTopic ? (
                    <Plus className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Save className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>
                    {saveFeedback === 'saved'
                      ? lastSaveKind === 'added'
                        ? 'Добавлено!'
                        : 'Сохранено!'
                      : isNewUnsavedTopic
                        ? 'Добавить материал'
                        : 'Сохранить'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Draggable split-pane divider (xl+) */}
        {showPreviewDesktop && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Изменить ширину превью (двойной клик - сброс)"
            title="Потяните для изменения ширины превью (двойной клик - сброс на 44%)"
            onPointerDown={startSplitResize}
            onDoubleClick={resetSplitWidth}
            className="group hidden w-2 shrink-0 cursor-col-resize items-center justify-center xl:flex"
          >
            <div
              className={`h-16 w-[2px] rounded-full transition-all duration-150 ${
                draggingSplit
                  ? 'h-28 bg-white/50 shadow-[0_0_10px_rgba(255,255,255,0.4)]'
                  : 'bg-white/[0.06] group-hover:h-24 group-hover:bg-white/30'
              }`}
            />
          </div>
        )}

        {/* Right live preview (real ContentRenderer over airy cosmic glass) */}
        <aside
          style={{ ['--studio-preview-w' as string]: `${previewWidthPct}%` }}
          className={`${
            mobilePane === 'preview'
              ? 'flex'
              : showPreviewDesktop
                ? 'hidden xl:flex'
                : 'hidden'
          } min-h-0 w-full flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#06060A]/32 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-[6px] xl:w-[var(--studio-preview-w)] xl:shrink-0`}
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-2">
            <span className="font-mono text-[10px] font-medium tracking-wider text-[#A1A1AA] uppercase">
              Живое превью
            </span>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg border border-white/[0.09] bg-black/25 p-0.5">
                {(['sm', 'md', 'lg'] as FontSizeOption[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setPreviewFontSize(sz)}
                    title={`Размер шрифта: ${sz.toUpperCase()}`}
                    className={`min-h-[24px] min-w-[26px] rounded-md font-mono text-[10px] font-medium uppercase transition-all ${
                      previewFontSize === sz
                        ? 'bg-[#FAFAFA] text-[#09090B]'
                        : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
              <span className="hidden font-mono text-[10px] text-[#71717A] tabular-nums sm:inline">
                {previewBlocks.length} бл.
              </span>
            </div>
          </div>
          <div className="space-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <div key={contentAnimKey} className="animate-studio-fade-in">
              {activeTab !== 'settings' && (
                <>
                  {topicDraft && activeTab !== 'tickets' && (
                    <div className="mb-5 border-b border-white/[0.08] pb-3">
                      {topicDraft.section && (
                        <p className="font-mono text-[10px] tracking-wider text-[#A1A1AA] uppercase">
                          {topicDraft.section}
                        </p>
                      )}
                      <h1 className="font-display mt-1 text-xl font-semibold text-[#FAFAFA]">
                        {topicDraft.title}
                      </h1>
                      {topicDraft.subtitle && (
                        <p className="mt-1 text-xs text-[#A1A1AA]">{topicDraft.subtitle}</p>
                      )}
                    </div>
                  )}
                  {activeTab === 'tickets' && selectedQuestion && (
                    <div className="mb-5 border-b border-white/[0.08] pb-3">
                      <p className="font-mono text-[10px] tracking-wider text-[#A1A1AA] uppercase">
                        Билет #{String(selectedQuestion.number).padStart(2, '0')}
                      </p>
                      <h1 className="font-display mt-1 text-lg font-semibold text-[#FAFAFA]">
                        {selectedQuestion.title}
                      </h1>
                    </div>
                  )}
                  {previewBlocks.length > 0 ? (
                    <ContentRenderer
                      blocks={previewBlocks}
                      idPrefix="studio-preview"
                      fontSize={previewFontSize}
                    />
                  ) : (
                    <p className="py-12 text-center text-xs text-[#71717A]">
                      Добавьте блоки, чтобы увидеть живое превью.
                    </p>
                  )}
                </>
              )}
              {activeTab === 'settings' && metaForm && (
                <div className="space-y-2 py-4">
                  <p className="font-mono text-[11px] tracking-wider text-[#A1A1AA] uppercase">
                    {metaForm.code || 'КОД'} · {metaForm.direction}
                  </p>
                  <h2 className="font-display text-lg font-semibold text-[#FAFAFA]">
                    {metaForm.title || 'Название дисциплины'}
                  </h2>
                  <p className="text-xs leading-relaxed text-[#A1A1AA]">
                    {metaForm.description || 'Описание не указано.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Animated Toast with progress bar */}
      {toast && (
        <button
          key={toast.id}
          type="button"
          role="status"
          onClick={() => setToast(null)}
          className={`animate-studio-toast-in fixed right-4 bottom-4 z-50 max-w-sm overflow-hidden rounded-xl border text-left text-xs shadow-[0_18px_48px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-2xl ${
            toast.type === 'ok'
              ? 'border-[#34D399]/35 bg-[#0B0B11]/90 text-[#A7F3D0]'
              : 'border-[#F87171]/40 bg-[#0B0B11]/90 text-[#FECACA]'
          }`}
        >
          <div className="flex items-center gap-2.5 px-4 py-2.5">
            {toast.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-[#F87171]" aria-hidden="true" />
            )}
            <span>{toast.text}</span>
          </div>
          <div
            className={`animate-studio-toast-progress h-[2px] w-full ${
              toast.type === 'ok' ? 'bg-[#34D399]/70' : 'bg-[#F87171]/75'
            }`}
          />
        </button>
      )}

      {/* Modals */}
      <QuickImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        onApply={handleImportApply}
      />
      <PhoneConnectModal
        isOpen={qrOpen}
        onClose={() => setQrOpen(false)}
        qrUrl={session.qrUrl}
        lanUrls={session.lanUrls}
        lanInterfaces={session.lanInterfaces}
      />
      <GitSyncModal
        isOpen={gitOpen}
        onClose={() => setGitOpen(false)}
        status={gitStatus}
        onStatusChange={setGitStatus}
        onContentChanged={() => {
          void loadDisciplinesList(activeDisciplineId);
          if (activeDisciplineId) {
            void openDiscipline(activeDisciplineId, {
              topicId: selectedTopicId,
              questionId: selectedQuestionId,
            });
          }
        }}
      />

      <ArchiveModal
        isOpen={archiveModalOpen}
        onClose={() => setArchiveModalOpen(false)}
        disciplineLabel={
          activeDisciplineSummary
            ? `${activeDisciplineSummary.code} - ${activeDisciplineSummary.title}`
            : ''
        }
        items={archivedList}
        onRestore={handleRestoreArchived}
        onDeletePermanent={handleDeleteArchivedTopic}
        onClearAll={handleClearArchive}
      />

      <StudioQuickJump
        isOpen={quickJumpOpen}
        onClose={() => setQuickJumpOpen(false)}
        disciplines={disciplines}
        activeDisciplineId={activeDisciplineId}
        topics={disciplineFull?.data.topics ?? []}
        questions={questionsDraft}
        onSelectTopic={(topicId, tab) => {
          setActiveTab(tab);
          handleSelectTopic(topicId);
        }}
        onSelectQuestion={(qId) => {
          setActiveTab('tickets');
          setSelectedQuestionId(qId);
          setMobilePane('editor');
        }}
        onSelectDiscipline={(discId) => {
          if (discId !== activeDisciplineId) {
            dispatchSpaceImpulse();
          }
          setActiveDisciplineId(discId);
        }}
        onAddTopic={handleAddTopic}
      />

      <StudioTourModal
        isOpen={tourOpen}
        onClose={() => {
          setTourOpen(false);
          try {
            window.localStorage.setItem(TOUR_SEEN_KEY, '1');
          } catch {
            // ignore storage errors
          }
        }}
      />

      {deleteTopicModalOpen && topicDraft && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="studio-delete-topic-title"
          className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingTopic) {
              setDeleteTopicModalOpen(false);
            }
          }}
        >
          <div className="animate-surface-in w-full max-w-md space-y-4 rounded-2xl border border-white/[0.14] bg-[#0B0B11]/88 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-2xl">
            <div className="space-y-1">
              <h3
                id="studio-delete-topic-title"
                className="font-display text-base font-semibold text-[#FAFAFA]"
              >
                {isNewUnsavedTopic ? 'Удалить черновик материала?' : 'Удалить материал навсегда?'}
              </h3>
              <p className="text-xs leading-relaxed text-[#A1A1AA]">
                <span className="font-medium text-[#FAFAFA]">
                  {topicDraft.title || topicDraft.id}
                </span>{' '}
                (<span className="font-mono">{topicDraft.id}</span>).{' '}
                {isNewUnsavedTopic
                  ? 'Материал ещё не сохранён на диск - несохранённый черновик будет удалён.'
                  : 'Файл будет удалён окончательно минуя архив. Если хотите сохранить возможность восстановления, нажмите «В архив».'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingTopic}
                onClick={() => setDeleteTopicModalOpen(false)}
                className="min-h-[38px] rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-medium text-[#E4E4E7] transition-all duration-150 hover:bg-white/[0.09] active:scale-[0.97] disabled:opacity-45"
              >
                Отмена
              </button>
              {!isNewUnsavedTopic && (
                <button
                  type="button"
                  disabled={deletingTopic}
                  onClick={async () => {
                    setDeleteTopicModalOpen(false);
                    if (!activeDisciplineId) return;
                    try {
                      await studioApi.archiveTopic(activeDisciplineId, topicDraft.id);
                      clearDraft(activeDisciplineId, topicDraft.id);
                      await loadDisciplinesList(activeDisciplineId);
                      await openDiscipline(activeDisciplineId);
                      showToast('ok', 'Материал перемещён в архив.');
                    } catch (err) {
                      showToast(
                        'error',
                        err instanceof Error ? err.message : 'Не удалось архивировать.',
                      );
                    }
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.06] px-3.5 text-xs font-medium text-[#FAFAFA] transition-all duration-150 hover:bg-white/[0.12] active:scale-[0.97] disabled:opacity-45"
                >
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>В архив</span>
                </button>
              )}
              <button
                type="button"
                disabled={deletingTopic}
                onClick={() => void handleConfirmDeleteActiveTopic()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#F87171]/45 bg-[#EF4444]/85 px-4 text-xs font-semibold text-white transition-all duration-150 hover:bg-[#DC2626] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {deletingTopic ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {deletingTopic
                    ? 'Удаление...'
                    : isNewUnsavedTopic
                      ? 'Удалить черновик'
                      : 'Удалить навсегда'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteModalOpen && activeDisciplineSummary && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="studio-delete-disc-title"
          className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingDiscipline) {
              setDeleteModalOpen(false);
            }
          }}
        >
          <div className="animate-surface-in w-full max-w-md space-y-4 rounded-2xl border border-white/[0.14] bg-[#0B0B11]/88 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-2xl">
            <div className="space-y-1">
              <h3
                id="studio-delete-disc-title"
                className="font-display text-base font-semibold text-[#FAFAFA]"
              >
                Удалить дисциплину?
              </h3>
              <p className="text-xs leading-relaxed text-[#A1A1AA]">
                <span className="font-medium text-[#FAFAFA]">
                  {activeDisciplineSummary.code} - {activeDisciplineSummary.title}
                </span>{' '}
                (<span className="font-mono">{activeDisciplineSummary.id}</span>,{' '}
                {activeDisciplineSummary.format === 'folder' ? 'папка' : 'json'}).
                Перед удалением копия сохранится в{' '}
                <code className="font-mono text-[#D4D4D8]">.studio-backups/deleted-disciplines/</code>.
              </p>
            </div>

            {activeDisciplineTotalItems > 0 && (
              <div className="space-y-1.5">
                <label className="block text-[11px] text-[#A1A1AA]">
                  В дисциплине есть материалы ({activeDisciplineTotalItems}). Для подтверждения введите{' '}
                  <code className="rounded bg-white/[0.08] px-1 font-mono text-[#FAFAFA]">
                    {activeDisciplineSummary.id}
                  </code>
                  :
                </label>
                <input
                  type="text"
                  autoFocus
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder={activeDisciplineSummary.id}
                  className="min-h-[40px] w-full rounded-xl border border-white/[0.14] bg-[#07070B]/55 px-3 font-mono text-xs text-[#FAFAFA] outline-none transition-all focus:border-[#F87171]/60 focus:bg-[#09090F]/75"
                />
              </div>
            )}

            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-xs text-[#D4D4D8]">
              <input
                type="checkbox"
                checked={deleteRemoveImages}
                onChange={(e) => setDeleteRemoveImages(e.target.checked)}
                className="h-4 w-4 rounded accent-[#F87171]"
              />
              <span>
                Также удалить папку картинок{' '}
                <code className="font-mono text-[#FAFAFA]">/images/{activeDisciplineSummary.id}/</code>
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingDiscipline}
                onClick={() => setDeleteModalOpen(false)}
                className="min-h-[38px] rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-medium text-[#E4E4E7] transition-all duration-150 hover:bg-white/[0.09] active:scale-[0.97] disabled:opacity-45"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={
                  deletingDiscipline ||
                  (activeDisciplineTotalItems > 0 &&
                    deleteConfirmText.trim().toLowerCase() !== activeDisciplineSummary.id.toLowerCase())
                }
                onClick={() => void handleConfirmDeleteDiscipline()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#F87171]/45 bg-[#EF4444]/85 px-4 text-xs font-semibold text-white transition-all duration-150 hover:bg-[#DC2626] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {deletingDiscipline ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{deletingDiscipline ? 'Удаление...' : 'Удалить'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {libraryModalOpen && (
        <LibraryTreePanel
          mode="modal"
          library={libraryConfig}
          disciplines={disciplines}
          activeDisciplineId={activeDisciplineId}
          saving={savingLibrary}
          onSaveLibrary={handleSaveLibrary}
          onSelectDiscipline={(id) => {
            if (id !== activeDisciplineId) dispatchSpaceImpulse();
            setActiveDisciplineId(id);
          }}
          onCreateCourseInFolder={(folderId) => {
            setLibraryModalOpen(false);
            setPendingCreateFolderId(folderId);
            setCreateFormOpenSignal((n) => n + 1);
            setMobilePane('list');
          }}
          onCloseModal={() => setLibraryModalOpen(false)}
        />
      )}

      <ContentHealthModal
        isOpen={healthModalOpen}
        disciplineLabel={
          activeDisciplineSummary
            ? `${activeDisciplineSummary.code} · ${activeDisciplineSummary.title}`
            : 'Курс не выбран'
        }
        report={healthReport}
        onClose={() => setHealthModalOpen(false)}
        onJumpToIssue={handleJumpToHealthIssue}
      />

      <AudioGenModal
        isOpen={audioModalOpen}
        disciplineId={activeDisciplineId}
        disciplineLabel={
          activeDisciplineSummary
            ? `${activeDisciplineSummary.code} · ${activeDisciplineSummary.title}`
            : 'Курс не выбран'
        }
        selectedQuestionId={selectedQuestion?.id ?? null}
        selectedQuestionNumber={selectedQuestion?.number ?? null}
        onClose={() => setAudioModalOpen(false)}
      />
    </div>
  );
}
