import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActiveTab,
  ConsentState,
  FontSizeOption,
  QuestionStatus,
  SyncState,
  SyncedProgressPayload,
} from '../types/exam';
import {
  decodeProgressCode,
  generateSyncId,
  isValidSyncId,
  mergeProgress,
  migrateLegacyLearnedIds,
  nextQuestionStatus,
  normalizeSyncId,
  sanitizeQuestionStatuses,
} from '../utils/progressCodec';

const KEYS = {
  questionStatuses: 'mdk0101_question_statuses',
  legacyLearnedQuestions: 'mdk0101_learned_questions',
  masteredFlashcards: 'mdk0101_mastered_flashcards',
  fontSize: 'mdk0101_font_size',
  activeTab: 'mdk0101_active_tab',
  consent: 'mdk0101_consent',
  syncId: 'mdk0101_sync_id',
  lastSyncedAt: 'mdk0101_last_synced_at',
} as const;

const CONSENT_COOKIE = 'mdk0101_consent';
const VALID_FONT_SIZES: FontSizeOption[] = ['sm', 'md', 'lg'];
const VALID_TABS: ActiveTab[] = ['questions', 'topics', 'priority'];

function hasConsentCookie(): boolean {
  if (typeof document === 'undefined') return false;
  return document.cookie.split(';').some((part) => part.trim() === `${CONSENT_COOKIE}=1`);
}

function setConsentCookie(): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${CONSENT_COOKIE}=1; max-age=31536000; path=/; SameSite=Lax`;
}

function readConsentState(): ConsentState {
  if (typeof window === 'undefined') return 'unknown';
  try {
    const ls = window.localStorage.getItem(KEYS.consent);
    if (ls === 'accepted' || hasConsentCookie()) {
      return 'accepted';
    }
    if (ls === 'session') {
      return 'session';
    }
    // Existing returning users who already have saved data before the banner existed
    // should not lose access or get silently reset — treat them as needing confirmation
    // while hydrating their old data in memory.
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

function readStringArray(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function readInitialQuestionStatuses(): Record<string, QuestionStatus> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(KEYS.questionStatuses);
    if (raw) {
      return sanitizeQuestionStatuses(JSON.parse(raw));
    }
    const legacy = readStringArray(KEYS.legacyLearnedQuestions);
    if (legacy.length > 0) {
      return migrateLegacyLearnedIds(legacy);
    }
    return {};
  } catch {
    return {};
  }
}

function readEnum<T extends string>(key: string, validValues: readonly T[], fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw && (validValues as readonly string[]).includes(raw)) {
      return raw as T;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function readString(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function writeString(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function removeKey(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

export interface UseExamProgressOptions {
  questionIds: string[];
  flashcardIds: string[];
}

export function useExamProgress({ questionIds, flashcardIds }: UseExamProgressOptions) {
  const [consent, setConsent] = useState<ConsentState>(() => readConsentState());
  const [questionStatuses, setQuestionStatuses] = useState<Record<string, QuestionStatus>>(() =>
    readInitialQuestionStatuses(),
  );
  const [masteredFlashcardIds, setMasteredFlashcardIds] = useState<string[]>(() =>
    typeof window !== 'undefined' ? readStringArray(KEYS.masteredFlashcards) : [],
  );
  const [fontSize, setFontSize] = useState<FontSizeOption>(() =>
    typeof window !== 'undefined' ? readEnum(KEYS.fontSize, VALID_FONT_SIZES, 'md') : 'md',
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    typeof window !== 'undefined' ? readEnum(KEYS.activeTab, VALID_TABS, 'questions') : 'questions',
  );
  const [syncId, setSyncId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const saved = readString(KEYS.syncId);
    return saved && isValidSyncId(saved) ? normalizeSyncId(saved) : null;
  });
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() =>
    typeof window !== 'undefined' ? readString(KEYS.lastSyncedAt) : null,
  );
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [importedNotice, setImportedNotice] = useState<string | null>(null);
  const [focusMode, setFocusMode] = useState<boolean>(false);

  const canPersist = consent === 'accepted';
  const pushTimerRef = useRef<number | null>(null);
  const skipNextPushRef = useRef<boolean>(false);

  const statusesRef = useRef(questionStatuses);
  const flashcardsRef = useRef(masteredFlashcardIds);
  const syncIdRef = useRef(syncId);
  statusesRef.current = questionStatuses;
  flashcardsRef.current = masteredFlashcardIds;
  syncIdRef.current = syncId;

  // Persist to localStorage only after explicit consent
  useEffect(() => {
    if (!canPersist) return;
    writeJson(KEYS.questionStatuses, questionStatuses);
  }, [canPersist, questionStatuses]);

  useEffect(() => {
    if (!canPersist) return;
    writeJson(KEYS.masteredFlashcards, masteredFlashcardIds);
  }, [canPersist, masteredFlashcardIds]);

  useEffect(() => {
    if (!canPersist) return;
    writeString(KEYS.fontSize, fontSize);
  }, [canPersist, fontSize]);

  useEffect(() => {
    if (!canPersist) return;
    writeString(KEYS.activeTab, activeTab);
  }, [canPersist, activeTab]);

  useEffect(() => {
    if (!canPersist) return;
    if (syncId) {
      writeString(KEYS.syncId, syncId);
    } else {
      removeKey(KEYS.syncId);
    }
  }, [canPersist, syncId]);

  useEffect(() => {
    if (!canPersist) return;
    if (lastSyncedAt) {
      writeString(KEYS.lastSyncedAt, lastSyncedAt);
    }
  }, [canPersist, lastSyncedAt]);

  const acceptConsent = useCallback(() => {
    setConsentCookie();
    writeString(KEYS.consent, 'accepted');
    writeJson(KEYS.questionStatuses, statusesRef.current);
    writeJson(KEYS.masteredFlashcards, flashcardsRef.current);
    writeString(KEYS.fontSize, fontSize);
    writeString(KEYS.activeTab, activeTab);
    if (syncIdRef.current) {
      writeString(KEYS.syncId, syncIdRef.current);
    }
    setConsent('accepted');
    setImportedNotice(null);
  }, [fontSize, activeTab]);

  const declineToSession = useCallback(() => {
    writeString(KEYS.consent, 'session');
    setConsent('session');
  }, []);

  const pushToCloud = useCallback(
    async (
      targetId: string,
      payloadStatuses: Record<string, QuestionStatus>,
      payloadFlashcards: string[],
    ): Promise<boolean> => {
      const normalized = normalizeSyncId(targetId);
      if (!isValidSyncId(normalized)) return false;

      setSyncState('saving');
      setSyncError(null);
      const updatedAt = new Date().toISOString();
      const body: { id: string; data: SyncedProgressPayload } = {
        id: normalized,
        data: {
          questionStatuses: sanitizeQuestionStatuses(payloadStatuses),
          masteredFlashcardIds: payloadFlashcards,
          updatedAt,
        },
      };

      try {
        const res = await fetch('/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

        if (res.status === 503) {
          setSyncState('unconfigured');
          setSyncError('Облачный сервер синхронизации пока не настроен. Используйте офлайн-код или QR.');
          return false;
        }

        if (!res.ok) {
          const text = await res.json().catch(() => ({}));
          setSyncState('error');
          setSyncError(
            typeof text?.error === 'string'
              ? text.error
              : `Ошибка сохранения (${res.status}). Проверьте соединение.`,
          );
          return false;
        }

        setLastSyncedAt(updatedAt);
        setSyncState('saved');
        return true;
      } catch {
        setSyncState('error');
        setSyncError('Нет соединения с сервером синхронизации. Проверьте интернет и повторите.');
        return false;
      }
    },
    [],
  );

  // Debounced auto-sync whenever progress changes while a cloud ID is connected
  useEffect(() => {
    if (!syncId || !canPersist || syncState === 'unconfigured') return;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }

    if (pushTimerRef.current) {
      window.clearTimeout(pushTimerRef.current);
    }

    pushTimerRef.current = window.setTimeout(() => {
      void pushToCloud(syncId, questionStatuses, masteredFlashcardIds);
    }, 1500);

    return () => {
      if (pushTimerRef.current) {
        window.clearTimeout(pushTimerRef.current);
      }
    };
  }, [questionStatuses, masteredFlashcardIds, syncId, canPersist, syncState, pushToCloud]);

  const fetchFromCloud = useCallback(
    async (
      rawId: string,
      mode: 'merge' | 'replace' = 'merge',
    ): Promise<{ ok: boolean; found: boolean; unconfigured?: boolean; error?: string; updatedAt?: string }> => {
      const normalized = normalizeSyncId(rawId);
      if (!isValidSyncId(normalized)) {
        return { ok: false, found: false, error: 'Неверный формат ID. Пример: TO-7K4M' };
      }

      setSyncState('loading');
      setSyncError(null);
      try {
        const res = await fetch(`/api/sync?id=${encodeURIComponent(normalized)}`);
        if (res.status === 503) {
          setSyncState('unconfigured');
          const msg = 'Облачный Redis ещё не подключён в Vercel. Используйте вкладку «Офлайн-код / QR».';
          setSyncError(msg);
          return { ok: false, found: false, unconfigured: true, error: msg };
        }
        if (res.status === 404) {
          setSyncState('idle');
          return { ok: false, found: false, error: `ID ${normalized} не найден в облаке.` };
        }
        if (!res.ok) {
          const msg = `Не удалось загрузить прогресс (${res.status}).`;
          setSyncState('error');
          setSyncError(msg);
          return { ok: false, found: false, error: msg };
        }

        const json = (await res.json()) as { data?: SyncedProgressPayload | null };
        if (!json?.data) {
          setSyncState('idle');
          return { ok: false, found: false, error: `По ID ${normalized} пока нет сохранённых данных.` };
        }

        const remoteStatuses = sanitizeQuestionStatuses(json.data.questionStatuses);
        const remoteFlashcards = Array.isArray(json.data.masteredFlashcardIds)
          ? json.data.masteredFlashcardIds.filter((x): x is string => typeof x === 'string')
          : [];

        const nextData =
          mode === 'merge'
            ? mergeProgress(
                { questionStatuses: statusesRef.current, masteredFlashcardIds: flashcardsRef.current },
                { questionStatuses: remoteStatuses, masteredFlashcardIds: remoteFlashcards },
              )
            : { questionStatuses: remoteStatuses, masteredFlashcardIds: remoteFlashcards };

        skipNextPushRef.current = true;
        setQuestionStatuses(nextData.questionStatuses);
        setMasteredFlashcardIds(nextData.masteredFlashcardIds);
        setSyncId(normalized);
        setLastSyncedAt(json.data.updatedAt ?? new Date().toISOString());
        setSyncState('saved');
        return { ok: true, found: true, updatedAt: json.data.updatedAt };
      } catch {
        const msg = 'Ошибка сети при обращении к серверу синхронизации.';
        setSyncState('error');
        setSyncError(msg);
        return { ok: false, found: false, error: msg };
      }
    },
    [],
  );

  const createCloudSync = useCallback(async () => {
    const newId = generateSyncId('TO', 4);
    const ok = await pushToCloud(newId, statusesRef.current, flashcardsRef.current);
    if (ok) {
      skipNextPushRef.current = true;
      setSyncId(newId);
    }
    return { ok, id: ok ? newId : null };
  }, [pushToCloud]);

  const retrySync = useCallback(async () => {
    if (!syncIdRef.current) return false;
    return pushToCloud(syncIdRef.current, statusesRef.current, flashcardsRef.current);
  }, [pushToCloud]);

  const disconnectCloudSync = useCallback(() => {
    if (pushTimerRef.current) {
      window.clearTimeout(pushTimerRef.current);
    }
    setSyncId(null);
    setSyncState('idle');
    setSyncError(null);
    removeKey(KEYS.syncId);
  }, []);

  const applyOfflineCode = useCallback(
    (code: string, mode: 'merge' | 'replace' = 'merge') => {
      const decoded = decodeProgressCode(code, questionIds, flashcardIds);
      if (!decoded) {
        return { ok: false, error: 'Код повреждён или имеет неверный формат.' };
      }
      const nextData =
        mode === 'merge'
          ? mergeProgress(
              { questionStatuses: statusesRef.current, masteredFlashcardIds: flashcardsRef.current },
              decoded,
            )
          : decoded;

      setQuestionStatuses(nextData.questionStatuses);
      setMasteredFlashcardIds(nextData.masteredFlashcardIds);
      return { ok: true };
    },
    [questionIds, flashcardIds],
  );

  // Hydrate ?sync=TO-XXXX or ?code=... from URL once on mount (even if consent === 'unknown')
  const urlHandledRef = useRef(false);
  useEffect(() => {
    if (urlHandledRef.current || typeof window === 'undefined') return;
    urlHandledRef.current = true;

    const url = new URL(window.location.href);
    const syncParam = url.searchParams.get('sync');
    const codeParam = url.searchParams.get('code');

    if (syncParam && isValidSyncId(syncParam)) {
      const cleanedId = normalizeSyncId(syncParam);
      url.searchParams.delete('sync');
      window.history.replaceState({}, '', url.pathname + (url.search || '') + url.hash);

      void fetchFromCloud(cleanedId, 'merge').then((res) => {
        if (res.ok) {
          setImportedNotice(
            `Прогресс загружен из облачного ID ${cleanedId}. Сохранить его в этом браузере?`,
          );
        }
      });
    } else if (codeParam) {
      url.searchParams.delete('code');
      window.history.replaceState({}, '', url.pathname + (url.search || '') + url.hash);

      const res = applyOfflineCode(codeParam, 'merge');
      if (res.ok) {
        setImportedNotice(
          'Прогресс восстановлен по QR/офлайн-коду. Сохранить его в этом браузере?',
        );
      }
    }
  }, [fetchFromCloud, applyOfflineCode]);

  const setQuestionStatus = useCallback((id: string, status: QuestionStatus) => {
    setQuestionStatuses((prev) => {
      if (status === 'none') {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      }
      if (prev[id] === status) return prev;
      return { ...prev, [id]: status };
    });
  }, []);

  const cycleQuestionStatus = useCallback((id: string) => {
    setQuestionStatuses((prev) => {
      const current = prev[id] ?? 'none';
      const nextStatus = nextQuestionStatus(current);
      if (nextStatus === 'none') {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: nextStatus };
    });
  }, []);

  const setFlashcardMastered = useCallback((id: string, mastered: boolean) => {
    setMasteredFlashcardIds((prev) => {
      const exists = prev.includes(id);
      if (mastered && !exists) return [...prev, id];
      if (!mastered && exists) return prev.filter((item) => item !== id);
      return prev;
    });
  }, []);

  const decreaseFontSize = useCallback(() => {
    setFontSize((current) => {
      const idx = VALID_FONT_SIZES.indexOf(current);
      return VALID_FONT_SIZES[Math.max(0, idx - 1)];
    });
  }, []);

  const increaseFontSize = useCallback(() => {
    setFontSize((current) => {
      const idx = VALID_FONT_SIZES.indexOf(current);
      return VALID_FONT_SIZES[Math.min(VALID_FONT_SIZES.length - 1, idx + 1)];
    });
  }, []);

  const toggleFocusMode = useCallback(() => {
    setFocusMode((prev) => !prev);
  }, []);

  const masteredFlashcardSet = useMemo(() => new Set(masteredFlashcardIds), [masteredFlashcardIds]);

  const masteredQuestionSet = useMemo(() => {
    const s = new Set<string>();
    for (const [id, status] of Object.entries(questionStatuses)) {
      if (status === 'mastered') s.add(id);
    }
    return s;
  }, [questionStatuses]);

  return {
    questionStatuses,
    masteredQuestionSet,
    masteredFlashcardIds,
    masteredFlashcardSet,
    fontSize,
    activeTab,
    consent,
    syncId,
    syncState,
    syncError,
    lastSyncedAt,
    importedNotice,
    focusMode,
    setActiveTab,
    setQuestionStatus,
    cycleQuestionStatus,
    setFlashcardMastered,
    decreaseFontSize,
    increaseFontSize,
    acceptConsent,
    declineToSession,
    dismissImportedNotice: () => setImportedNotice(null),
    createCloudSync,
    connectCloudSync: fetchFromCloud,
    retrySync,
    disconnectCloudSync,
    applyOfflineCode,
    toggleFocusMode,
    setFocusMode,
  };
}
