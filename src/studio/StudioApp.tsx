import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDownToLine,
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  GitBranch,
  KeyRound,
  Loader2,
  Plus,
  Redo2,
  Save,
  Smartphone,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { ContentBlock, ExamQuestion, ExamTopic, TopicKind } from '../types/exam';
import { ContentRenderer } from '../components/ContentRenderer';
import { ArchiveModal } from './ArchiveModal';
import { BlockEditor } from './BlockEditor';
import { GitSyncModal } from './GitSyncModal';
import { PhoneConnectModal } from './PhoneConnectModal';
import { QuickImportModal } from './QuickImportModal';
import { StudioSidebar, type StudioSectionTab } from './StudioSidebar';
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
  categoriesText: string;
  sectionsText: string;
}

function buildMetaForm(disc: StudioDisciplineFull['data'], summary?: StudioDisciplineSummary): MetaFormState {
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
    categoriesText: (disc.categories ?? []).join('\n'),
    sectionsText: (disc.sections ?? []).join('\n'),
  };
}

export default function StudioApp() {
  const [session, setSession] = useState<StudioSession | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [tokenInput, setTokenInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authenticating, setAuthenticating] = useState(false);

  const initialNavRef = useRef<SavedStudioNav | null>(
    typeof window !== 'undefined' ? readSavedNav() : null,
  );
  const [disciplines, setDisciplines] = useState<StudioDisciplineSummary[]>([]);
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
  const [toast, setToast] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [gitOpen, setGitOpen] = useState(false);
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
    setToast({ type, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  const loadDisciplinesList = useCallback(async (keepId?: string | null) => {
    const list = await studioApi.listDisciplines();
    setDisciplines(list);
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
        setMetaForm(buildMetaForm(full.data, summary));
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

  // Global keyboard shortcuts: Ctrl+S, Ctrl+Z, Ctrl+Shift+Z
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

  const handleCreateDiscipline = async (payload: {
    id: string;
    code: string;
    title: string;
    direction: string;
    description: string;
  }) => {
    await studioApi.createDiscipline(payload);
    await loadDisciplinesList(payload.id);
    setActiveDisciplineId(payload.id);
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

  const archivedList: StudioArchivedItem[] = disciplineFull?.archived ?? [];

  if (loadingSession) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="flex items-center gap-3 rounded-2xl border border-white/[0.10] bg-[#0A0A0E]/82 px-5 py-4 text-sm text-[#D4D4D8] backdrop-blur-xl">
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
          className="w-full max-w-md space-y-4 rounded-2xl border border-white/[0.12] bg-[#0A0A0E]/88 p-6 shadow-2xl backdrop-blur-2xl"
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
            className="min-h-[42px] w-full rounded-xl border border-white/[0.14] bg-[#07070A] px-3.5 font-mono text-xs text-[#FAFAFA] outline-none focus:border-white/[0.32]"
          />
          {authError && <p className="text-xs text-[#F87171]">{authError}</p>}
          <div className="flex gap-2">
            <a
              href="/"
              className="inline-flex min-h-[42px] flex-1 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] text-xs font-medium text-[#E4E4E7] hover:bg-white/[0.09]"
            >
              ← На сайт
            </a>
            <button
              type="submit"
              disabled={authenticating || !tokenInput.trim()}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center rounded-xl bg-[#FAFAFA] text-xs font-semibold text-[#09090B] hover:bg-[#E4E4E7] disabled:opacity-40"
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
      <header className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.09] bg-[#0A0A0E]/86 px-3 py-2 backdrop-blur-xl">
        <div className="flex min-w-0 items-center gap-2">
          <a
            href={backToSiteHref}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-medium text-[#E4E4E7] transition-colors hover:bg-white/[0.09] hover:text-[#FAFAFA]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">На сайт</span>
          </a>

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
            disabled={topicUndo.length === 0 || activeTab === 'tickets' || activeTab === 'settings'}
            onClick={handleUndo}
            title="Отменить (Ctrl+Z)"
            aria-label="Отменить"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.10] bg-white/[0.03] text-[#D4D4D8] transition-colors hover:bg-white/[0.08] disabled:opacity-30"
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={topicRedo.length === 0 || activeTab === 'tickets' || activeTab === 'settings'}
            onClick={handleRedo}
            title="Повторить (Ctrl+Shift+Z)"
            aria-label="Повторить"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.10] bg-white/[0.03] text-[#D4D4D8] transition-colors hover:bg-white/[0.08] disabled:opacity-30"
          >
            <Redo2 className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setShowPreviewDesktop((v) => !v)}
            title={showPreviewDesktop ? 'Скрыть превью' : 'Показать превью'}
            className="hidden min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.10] bg-white/[0.03] px-3 text-xs font-medium text-[#D4D4D8] transition-colors hover:bg-white/[0.08] xl:inline-flex"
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
            onClick={() => setImportOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.10] bg-white/[0.03] px-3 text-xs font-medium text-[#E4E4E7] transition-colors hover:bg-white/[0.09]"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Импорт</span>
          </button>

          <button
            type="button"
            onClick={() => setQrOpen(true)}
            title="Подключить телефон по QR"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.10] bg-white/[0.03] px-3 text-xs font-medium text-[#E4E4E7] transition-colors hover:bg-white/[0.09]"
          >
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">QR</span>
          </button>

          <button
            type="button"
            onClick={() => setGitOpen(true)}
            title="Сверка с GitHub и публикация"
            className="relative inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.10] bg-white/[0.03] px-3 text-xs font-medium text-[#E4E4E7] transition-colors hover:bg-white/[0.09]"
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
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-all duration-200 disabled:opacity-70 ${
              saveFeedback === 'saved'
                ? 'scale-[1.03] bg-[#34D399] text-[#052E16]'
                : 'bg-[#FAFAFA] text-[#09090B] hover:bg-[#E4E4E7]'
            }`}
          >
            {saveFeedback === 'saving' || saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : saveFeedback === 'saved' ? (
              <Check className="h-4 w-4" aria-hidden="true" />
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
        <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EAB308]/30 bg-[#EAB308]/10 px-4 py-2 text-xs text-[#FEF08A]">
          <span>На GitHub есть новые обновления ({gitStatus.behind})</span>
          <button
            type="button"
            disabled={pullingBanner}
            onClick={handleBannerPull}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#FEF08A]/35 bg-[#FEF08A]/15 px-3 font-medium text-[#FEF08A] hover:bg-[#FEF08A]/25 disabled:opacity-50"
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
      <div className="mb-2 grid shrink-0 grid-cols-3 gap-1 rounded-xl border border-white/[0.09] bg-[#0A0A0E]/82 p-1 xl:hidden">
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
            className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors ${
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
      <div className="flex min-h-0 flex-1 gap-3">
        {/* Sidebar */}
        <div
          className={`${
            mobilePane === 'list' ? 'flex' : 'hidden'
          } min-h-0 w-full flex-col xl:flex xl:w-[290px] xl:shrink-0`}
        >
          <StudioSidebar
            disciplines={disciplines}
            activeDisciplineId={activeDisciplineId}
            onSelectDiscipline={(id) => {
              setActiveDisciplineId(id);
            }}
            onCreateDiscipline={handleCreateDiscipline}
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
          } min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0A0A0E]/82 backdrop-blur-xl xl:flex`}
        >
          <div className="space-scroll min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            {loadingDiscipline ? (
              <div className="flex h-full items-center justify-center py-16 text-xs text-[#A1A1AA]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                Загрузка материалов...
              </div>
            ) : activeTab === 'settings' && metaForm ? (
              <div className="mx-auto max-w-2xl space-y-4">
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
                      className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070A] px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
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
                      className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070A] px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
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
                      className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070A] px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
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
                      className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070A] px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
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
                      className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070A] px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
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
                      className="w-full rounded-xl border border-white/[0.12] bg-[#07070A] p-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                      Вкладка по умолчанию
                    </label>
                    <select
                      value={metaForm.defaultTab}
                      onChange={(e) => {
                        setMetaForm({
                          ...metaForm,
                          defaultTab: e.target.value === 'questions' ? 'questions' : 'topics',
                        });
                        setMetaDirty(true);
                      }}
                      className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070A] px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
                    >
                      <option value="topics">Теория (topics)</option>
                      <option value="questions">Билеты (questions)</option>
                    </select>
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
                      className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070A] px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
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
                      className="w-full rounded-xl border border-white/[0.12] bg-[#07070A] p-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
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
                      className="w-full rounded-xl border border-white/[0.12] bg-[#07070A] p-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
                    />
                  </div>
                </div>

                {activeDisciplineSummary && (
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F87171]/25 bg-[#F87171]/[0.04] p-4">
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
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-[#F87171]/40 bg-[#F87171]/12 px-3 text-xs font-medium text-[#FCA5A5] transition-colors hover:bg-[#F87171]/22"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Удалить дисциплину</span>
                    </button>
                  </div>
                )}
              </div>
            ) : activeTab === 'tickets' ? (
              selectedQuestion && activeDisciplineId ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-semibold text-[#FAFAFA]">
                      Билет #{String(selectedQuestion.number).padStart(2, '0')}
                    </h2>
                    <button
                      type="button"
                      onClick={deleteSelectedQuestion}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#F87171]/30 bg-[#F87171]/10 px-3 text-xs text-[#FCA5A5] hover:bg-[#F87171]/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Удалить</span>
                    </button>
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
                        className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070A] px-3 font-mono text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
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
                        className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070A] px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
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
                        className="w-full rounded-xl border border-white/[0.12] bg-[#07070A] p-3 text-sm text-[#FAFAFA] outline-none focus:border-white/[0.28]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3.5 py-2.5">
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
                        className="min-h-[34px] flex-1 rounded-lg border border-white/[0.10] bg-[#07070A] px-2.5 text-xs text-[#FAFAFA] outline-none"
                      />
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                      Связанные темы (relatedTopicIds)
                    </p>
                    <div className="space-scroll flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-white/[0.08] bg-[#07070A] p-2.5">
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
                            className={`rounded-md border px-2 py-1 text-[11px] transition-colors ${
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
              <div className="space-y-4">
                {restoredDraftBanner && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.14] bg-white/[0.05] px-3.5 py-2 text-xs text-[#D4D4D8]">
                    <span>Восстановлен локальный черновик из браузера.</span>
                    <button
                      type="button"
                      onClick={handleDiscardDraft}
                      className="rounded-md border border-white/[0.14] bg-white/[0.05] px-2.5 py-1 text-[11px] text-[#FAFAFA] hover:bg-white/[0.12]"
                    >
                      Сбросить к диску
                    </button>
                  </div>
                )}

                <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                      ID: {topicDraft.id}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!isNewUnsavedTopic && (
                        <button
                          type="button"
                          onClick={handleArchiveTopic}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/[0.10] bg-white/[0.03] px-2.5 text-[11px] text-[#A1A1AA] transition-colors hover:border-white/[0.25] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                        >
                          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>В архив</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteTopicModalOpen(true)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#F87171]/25 bg-[#F87171]/[0.05] px-2.5 text-[11px] text-[#FCA5A5] transition-colors hover:border-[#F87171]/45 hover:bg-[#F87171]/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isNewUnsavedTopic ? 'Удалить черновик' : 'Удалить'}</span>
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={topicDraft.title}
                    onChange={(e) =>
                      applyTopicChange((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="Заголовок материала"
                    className="font-display min-h-[44px] w-full rounded-xl border border-white/[0.12] bg-[#07070A] px-3.5 text-base font-semibold text-[#FAFAFA] outline-none focus:border-white/[0.30]"
                  />

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                    <input
                      type="text"
                      value={topicDraft.subtitle}
                      onChange={(e) =>
                        applyTopicChange((prev) => ({ ...prev, subtitle: e.target.value }))
                      }
                      placeholder="Подзаголовок"
                      className="min-h-[38px] rounded-lg border border-white/[0.10] bg-[#07070A] px-3 text-xs text-[#E4E4E7] outline-none focus:border-white/[0.28] sm:col-span-2"
                    />
                    <select
                      value={topicDraft.kind ?? 'theme'}
                      onChange={(e) =>
                        applyTopicChange((prev) => ({
                          ...prev,
                          kind: e.target.value as TopicKind,
                        }))
                      }
                      className="min-h-[38px] rounded-lg border border-white/[0.10] bg-[#07070A] px-2.5 text-xs text-[#FAFAFA] outline-none"
                    >
                      <option value="theme">Тема (theme)</option>
                      <option value="lecture">Лекция (lecture)</option>
                      <option value="practice">Практическая (practice)</option>
                      <option value="lab">Лабораторная (lab)</option>
                      <option value="cheatsheet">Шпаргалка (cheatsheet)</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={topicDraft.order}
                      onChange={(e) =>
                        applyTopicChange((prev) => ({
                          ...prev,
                          order: Number.parseInt(e.target.value, 10) || 1,
                        }))
                      }
                      placeholder="Порядок"
                      className="min-h-[38px] rounded-lg border border-white/[0.10] bg-[#07070A] px-3 font-mono text-xs text-[#FAFAFA] outline-none"
                    />
                    <input
                      type="text"
                      list="studio-categories-list"
                      value={topicDraft.category}
                      onChange={(e) =>
                        applyTopicChange((prev) => ({ ...prev, category: e.target.value }))
                      }
                      placeholder="Категория"
                      className="min-h-[38px] rounded-lg border border-white/[0.10] bg-[#07070A] px-3 text-xs text-[#E4E4E7] outline-none"
                    />
                    <input
                      type="text"
                      list="studio-sections-list"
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
                      className="min-h-[38px] rounded-lg border border-white/[0.10] bg-[#07070A] px-3 text-xs text-[#E4E4E7] outline-none"
                    />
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
                    <input
                      type="text"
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
                      placeholder="Теги через запятую"
                      className="min-h-[38px] rounded-lg border border-white/[0.10] bg-[#07070A] px-3 text-xs text-[#E4E4E7] outline-none sm:col-span-2"
                    />
                  </div>
                </div>

                <BlockEditor
                  disciplineId={activeDisciplineId}
                  blocks={topicDraft.blocks}
                  onChange={(nextBlocks) =>
                    applyTopicChange((prev) => ({ ...prev, blocks: nextBlocks }))
                  }
                />

                {/* Bottom compact save/add bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
                  <span className="text-xs text-[#A1A1AA]">
                    {isNewUnsavedTopic
                      ? 'Новый материал ещё не записан на диск.'
                      : topicDirty
                        ? 'Есть несохранённые изменения.'
                        : 'Все изменения сохранены на диске.'}
                  </span>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveCurrent}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition-all duration-200 disabled:opacity-70 ${
                      saveFeedback === 'saved'
                        ? 'scale-[1.03] bg-[#34D399] text-[#052E16]'
                        : 'bg-[#FAFAFA] text-[#09090B] hover:bg-[#E4E4E7]'
                    }`}
                  >
                    {saveFeedback === 'saving' || saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : saveFeedback === 'saved' ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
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
                  className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#FAFAFA] px-5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#E4E4E7]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Создать первый материал</span>
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Right live preview (real ContentRenderer) */}
        <aside
          className={`${
            mobilePane === 'preview'
              ? 'flex'
              : showPreviewDesktop
                ? 'hidden xl:flex'
                : 'hidden'
          } min-h-0 w-full flex-col overflow-hidden rounded-2xl border border-white/[0.09] bg-[#07070A]/86 backdrop-blur-xl xl:w-[44%] xl:max-w-[640px] xl:shrink-0`}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-4 py-2.5">
            <span className="font-mono text-[10px] font-medium tracking-wider text-[#A1A1AA] uppercase">
              Живое превью (1-в-1 Studium)
            </span>
            <span className="font-mono text-[10px] text-[#71717A]">
              блоков: {previewBlocks.length}
            </span>
          </div>
          <div className="space-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">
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
                  <ContentRenderer blocks={previewBlocks} idPrefix="studio-preview" fontSize="md" />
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
        </aside>
      </div>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed right-4 bottom-4 z-50 max-w-sm rounded-xl border px-4 py-2.5 text-xs shadow-2xl backdrop-blur-xl ${
            toast.type === 'ok'
              ? 'border-[#34D399]/35 bg-[#0A0A0E]/95 text-[#A7F3D0]'
              : 'border-[#F87171]/40 bg-[#0A0A0E]/95 text-[#FECACA]'
          }`}
        >
          {toast.text}
        </div>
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

      {deleteTopicModalOpen && topicDraft && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="studio-delete-topic-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingTopic) {
              setDeleteTopicModalOpen(false);
            }
          }}
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-white/[0.14] bg-[#0B0B10] p-5 shadow-2xl">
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
                className="min-h-[38px] rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-medium text-[#E4E4E7] transition-colors hover:bg-white/[0.09] disabled:opacity-45"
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
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.06] px-3.5 text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.12] disabled:opacity-45"
                >
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>В архив</span>
                </button>
              )}
              <button
                type="button"
                disabled={deletingTopic}
                onClick={() => void handleConfirmDeleteActiveTopic()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#F87171]/45 bg-[#EF4444]/85 px-4 text-xs font-semibold text-white transition-colors hover:bg-[#DC2626] disabled:cursor-not-allowed disabled:opacity-40"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingDiscipline) {
              setDeleteModalOpen(false);
            }
          }}
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-white/[0.14] bg-[#0B0B10] p-5 shadow-2xl">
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
                  className="min-h-[40px] w-full rounded-xl border border-white/[0.14] bg-[#07070A] px-3 font-mono text-xs text-[#FAFAFA] outline-none focus:border-[#F87171]/60"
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
                className="min-h-[38px] rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-medium text-[#E4E4E7] transition-colors hover:bg-white/[0.09] disabled:opacity-45"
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
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#F87171]/45 bg-[#EF4444]/85 px-4 text-xs font-semibold text-white transition-colors hover:bg-[#DC2626] disabled:cursor-not-allowed disabled:opacity-40"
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
    </div>
  );
}
