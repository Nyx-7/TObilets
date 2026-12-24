import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CloudProgressPayload,
  ConsentState,
  DisciplineProgress,
  FontSizeOption,
  PendingRemoteUpdate,
  QuestionStatus,
  SyncState,
} from '../types/exam';
import { DEFAULT_DISCIPLINE_ID } from '../data/disciplines';
import {
  decodeProgressCode,
  generateSyncId,
  getChangedDisciplineAreas,
  getChangedDisciplineIds,
  hashDisciplinesPayload,
  isValidSyncId,
  mergeAllDisciplines,
  mergeProgress,
  migrateLegacyLearnedIds,
  nextQuestionStatus,
  normalizeCloudPayload,
  normalizeSyncId,
  sanitizeDisciplinesMap,
  sanitizeFlashcardIds,
  sanitizeQuestionStatuses,
} from '../utils/progressCodec';
import { fetchPowChallenge, solvePowChallenge, type PowSolution } from '../utils/pow';

const KEYS = {
  // v2 minimal storage keys
  progressV2: 'baza_progress_v2',
  consent: 'mdk0101_consent',
  syncId: 'mdk0101_sync_id',
  syncRev: 'baza_sync_rev',
  syncUpdatedAt: 'baza_sync_updated_at',
  lastSyncedHash: 'baza_last_synced_hash',
  autoApplyRemote: 'baza_auto_apply_remote',
  fontSize: 'mdk0101_font_size',
  lastRoute: 'baza_last_study_route',
  // legacy v1 keys (read-only migration)
  legacyQuestionStatuses: 'mdk0101_question_statuses',
  legacyLearnedQuestions: 'mdk0101_learned_questions',
  legacyMasteredFlashcards: 'mdk0101_mastered_flashcards',
} as const;

const CONSENT_COOKIE = 'mdk0101_consent';
const VALID_FONT_SIZES: FontSizeOption[] = ['sm', 'md', 'lg'];
const EMPTY_DISCIPLINE: DisciplineProgress = { questionStatuses: {}, masteredFlashcardIds: [] };
const POLL_INTERVAL_MS = 4_000;
const VISIBILITY_THROTTLE_MS = 2_000;
const PUSH_DEBOUNCE_MS = 1_500;

function hasConsentCookie(): boolean {
  if (typeof document === 'undefined') return false;
  return document.cookie.split(';').some((part) => part.trim() === `${CONSENT_COOKIE}=1`);
}

function setConsentCookie(): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${CONSENT_COOKIE}=1; max-age=31536000; path=/; SameSite=Lax`;
}

function readString(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeString(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore quota or private-mode errors
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota or private-mode errors
  }
}

function removeKey(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

function readConsentState(): ConsentState {
  if (typeof window === 'undefined') return 'accepted';
  // Progress auto-saves on device without blocking consent banners
  return 'accepted';
}

function readStringArray(key: string): string[] {
  try {
    const raw = readString(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function readInitialDisciplines(): Record<string, DisciplineProgress> {
  if (typeof window === 'undefined') return {};
  try {
    const rawV2 = readString(KEYS.progressV2);
    if (rawV2) {
      const sanitized = sanitizeDisciplinesMap(JSON.parse(rawV2));
      if (Object.keys(sanitized).length > 0) {
        return sanitized;
      }
    }

    // Migrate legacy v1 keys into disciplines['mdk-01-01']
    let statuses: Record<string, QuestionStatus> = {};
    const rawStatuses = readString(KEYS.legacyQuestionStatuses);
    if (rawStatuses) {
      statuses = sanitizeQuestionStatuses(JSON.parse(rawStatuses));
    } else {
      const legacyLearned = readStringArray(KEYS.legacyLearnedQuestions);
      if (legacyLearned.length > 0) {
        statuses = migrateLegacyLearnedIds(legacyLearned);
      }
    }
    const flashcards = sanitizeFlashcardIds(readStringArray(KEYS.legacyMasteredFlashcards));
    if (Object.keys(statuses).length > 0 || flashcards.length > 0) {
      return {
        [DEFAULT_DISCIPLINE_ID]: {
          questionStatuses: statuses,
          masteredFlashcardIds: flashcards,
        },
      };
    }
    return {};
  } catch {
    return {};
  }
}

function readInitialRev(): number {
  if (typeof window === 'undefined') return 0;
  const raw = readString(KEYS.syncRev);
  if (!raw || !/^\d{1,7}$/.test(raw)) return 0;
  return Number.parseInt(raw, 10);
}

function readInitialFontSize(): FontSizeOption {
  if (typeof window === 'undefined') return 'md';
  const raw = readString(KEYS.fontSize);
  return raw && VALID_FONT_SIZES.includes(raw as FontSizeOption) ? (raw as FontSizeOption) : 'md';
}

export interface UseExamProgressOptions {
  activeDisciplineId: string;
  questionIds: string[];
  flashcardIds: string[];
}

export function useExamProgress({
  activeDisciplineId,
  questionIds,
  flashcardIds,
}: UseExamProgressOptions) {
  const [consent, setConsent] = useState<ConsentState>(() => readConsentState());
  const [disciplines, setDisciplines] = useState<Record<string, DisciplineProgress>>(() =>
    readInitialDisciplines(),
  );
  const [fontSize, setFontSize] = useState<FontSizeOption>(() => readInitialFontSize());
  const [syncId, setSyncId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const saved = readString(KEYS.syncId);
    return saved && isValidSyncId(saved) ? normalizeSyncId(saved) : null;
  });
  const [syncRev, setSyncRev] = useState<number>(() => readInitialRev());
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = readString(KEYS.syncUpdatedAt);
    if (!raw || !/^\d+$/.test(raw)) return null;
    return Number.parseInt(raw, 10);
  });
  const [autoApplyRemote, setAutoApplyRemoteState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return readString(KEYS.autoApplyRemote) === '1';
  });
  const [lastStudyRoute, setLastStudyRouteState] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const saved = readString(KEYS.lastRoute);
    return saved && saved.startsWith('/d/') ? saved : null;
  });

  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [importedNotice, setImportedNotice] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [pendingRemoteUpdate, setPendingRemoteUpdate] = useState<PendingRemoteUpdate | null>(null);
  const [pendingToastDismissed, setPendingToastDismissed] = useState<boolean>(false);
  const [focusMode, setFocusMode] = useState<boolean>(false);

  const canPersist = true;
  const pushTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastPollAtRef = useRef<number>(0);
  const isFetchingRef = useRef<boolean>(false);
  const initialHydratedRef = useRef<boolean>(false);

  // Refs for stable async callbacks & loop-free hash comparison
  const disciplinesRef = useRef(disciplines);
  const syncIdRef = useRef(syncId);
  const syncRevRef = useRef(syncRev);
  const autoApplyRef = useRef(autoApplyRemote);
  const pendingRemoteUpdateRef = useRef<PendingRemoteUpdate | null>(null);
  const lastSyncedPayloadHashRef = useRef<string>(
    (typeof window !== 'undefined' ? readString(KEYS.lastSyncedHash) : null) ||
      hashDisciplinesPayload(disciplines),
  );
  const userMutatedRef = useRef<boolean>(false);

  const persistLastSyncedHash = useCallback((hash: string) => {
    lastSyncedPayloadHashRef.current = hash;
    writeString(KEYS.lastSyncedHash, hash);
  }, []);

  disciplinesRef.current = disciplines;
  syncIdRef.current = syncId;
  syncRevRef.current = syncRev;
  autoApplyRef.current = autoApplyRemote;
  pendingRemoteUpdateRef.current = pendingRemoteUpdate;

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  }, []);

  // Persist minimal state to localStorage only after explicit consent
  useEffect(() => {
    if (!canPersist) return;
    writeJson(KEYS.progressV2, disciplines);
  }, [canPersist, disciplines]);

  useEffect(() => {
    if (!canPersist) return;
    writeString(KEYS.fontSize, fontSize);
  }, [canPersist, fontSize]);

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
    if (syncRev > 0) {
      writeString(KEYS.syncRev, String(syncRev));
    } else {
      removeKey(KEYS.syncRev);
    }
  }, [canPersist, syncRev]);

  useEffect(() => {
    if (!canPersist) return;
    if (lastSyncedAt) {
      writeString(KEYS.syncUpdatedAt, String(lastSyncedAt));
    } else {
      removeKey(KEYS.syncUpdatedAt);
    }
  }, [canPersist, lastSyncedAt]);

  useEffect(() => {
    if (!canPersist) return;
    writeString(KEYS.autoApplyRemote, autoApplyRemote ? '1' : '0');
  }, [canPersist, autoApplyRemote]);

  useEffect(() => {
    if (!canPersist || !lastStudyRoute) return;
    writeString(KEYS.lastRoute, lastStudyRoute);
  }, [canPersist, lastStudyRoute]);

  const setLastStudyRoute = useCallback((path: string) => {
    if (path.startsWith('/d/')) {
      setLastStudyRouteState((prev) => (prev === path ? prev : path));
    }
  }, []);

  const setAutoApplyRemote = useCallback((value: boolean) => {
    setAutoApplyRemoteState(value);
  }, []);

  const acceptConsent = useCallback(() => {
    setConsentCookie();
    writeString(KEYS.consent, 'accepted');
    writeJson(KEYS.progressV2, disciplinesRef.current);
    writeString(KEYS.fontSize, fontSize);
    writeString(KEYS.autoApplyRemote, autoApplyRef.current ? '1' : '0');
    if (syncIdRef.current) {
      writeString(KEYS.syncId, syncIdRef.current);
    }
    if (syncRevRef.current > 0) {
      writeString(KEYS.syncRev, String(syncRevRef.current));
    }
    if (lastStudyRoute) {
      writeString(KEYS.lastRoute, lastStudyRoute);
    }
    setConsent('accepted');
    setImportedNotice(null);
  }, [fontSize, lastStudyRoute]);

  const declineToSession = useCallback(() => {
    // Keep auto-save enabled on device so progress is not unexpectedly lost
    setConsent('accepted');
  }, []);

  const applyServerSnapshot = useCallback(
    (snapshot: CloudProgressPayload, mode: 'replace' | 'merge' = 'replace') => {
      const nextDisciplines =
        mode === 'merge'
          ? mergeAllDisciplines(disciplinesRef.current, snapshot.disciplines)
          : snapshot.disciplines;
      const hash = hashDisciplinesPayload(nextDisciplines);
      persistLastSyncedHash(hash);
      userMutatedRef.current = false;
      setDisciplines(nextDisciplines);
      disciplinesRef.current = nextDisciplines;
      setSyncRev(snapshot.rev);
      syncRevRef.current = snapshot.rev;
      setLastSyncedAt(snapshot.updatedAt);
      setPendingRemoteUpdate(null);
      pendingRemoteUpdateRef.current = null;
      setPendingToastDismissed(false);
      return nextDisciplines;
    },
    [persistLastSyncedHash],
  );

  const pushToCloud = useCallback(
    async (
      targetId: string,
      payloadDisciplines: Record<string, DisciplineProgress>,
      options: {
        action?: 'create' | 'update';
        baseRev?: number;
        pow?: PowSolution;
        turnstileToken?: string;
        website?: string;
        isConflictRetry?: boolean;
      } = {},
    ): Promise<{ ok: boolean; conflict?: boolean; error?: string }> => {
      const normalized = normalizeSyncId(targetId);
      if (!isValidSyncId(normalized)) {
        return { ok: false, error: 'Некорректный формат ID.' };
      }

      const outgoingHash = hashDisciplinesPayload(payloadDisciplines);
      setSyncState('saving');
      setSyncError(null);

      const body: Record<string, unknown> = {
        action: options.action ?? 'update',
        id: normalized,
        baseRev: options.baseRev ?? syncRevRef.current,
        data: {
          schemaVersion: 2 as const,
          rev: options.baseRev ?? syncRevRef.current,
          updatedAt: Date.now(),
          disciplines: sanitizeDisciplinesMap(payloadDisciplines),
        },
      };
      if (options.action === 'create') {
        if (options.pow) body.pow = options.pow;
        if (options.turnstileToken) body.turnstileToken = options.turnstileToken;
        body.website = options.website ?? '';
      }

      try {
        const res = await fetch('/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

        if (res.status === 503) {
          setSyncState('unconfigured');
          const msg = 'Облачный Redis пока не подключён в Vercel. Используйте вкладку «Офлайн-код / QR».';
          setSyncError(msg);
          return { ok: false, error: msg };
        }

        if (res.status === 429) {
          setSyncState('error');
          const msg = 'Слишком много запросов. Повторите через минуту.';
          setSyncError(msg);
          return { ok: false, error: msg };
        }

        if (res.status === 409) {
          const conflictJson = (await res.json().catch(() => null)) as {
            data?: unknown;
            rev?: number;
            error?: string;
          } | null;

          if (conflictJson?.data) {
            const remote = normalizeCloudPayload(conflictJson.data, DEFAULT_DISCIPLINE_ID);
            if (remote) {
              // Merge local + remote so neither device loses edits
              const merged = mergeAllDisciplines(disciplinesRef.current, remote.disciplines);
              const mergedHash = hashDisciplinesPayload(merged);
              const remoteHash = hashDisciplinesPayload(remote.disciplines);

              if (mergedHash === remoteHash) {
                persistLastSyncedHash(remoteHash);
                userMutatedRef.current = false;
                setDisciplines(remote.disciplines);
                disciplinesRef.current = remote.disciplines;
                setSyncRev(remote.rev);
                syncRevRef.current = remote.rev;
                setLastSyncedAt(remote.updatedAt);
                setSyncState('saved');
                setPendingRemoteUpdate(null);
                pendingRemoteUpdateRef.current = null;
                setPendingToastDismissed(false);
                showToast('Синхронизировано с другого устройства');
              } else if (autoApplyRef.current && !options.isConflictRetry) {
                setDisciplines(merged);
                disciplinesRef.current = merged;
                lastSyncedPayloadHashRef.current = remoteHash;
                setSyncRev(remote.rev);
                syncRevRef.current = remote.rev;
                setLastSyncedAt(remote.updatedAt);
                setPendingRemoteUpdate(null);
                pendingRemoteUpdateRef.current = null;
                setPendingToastDismissed(false);
                const retryRes = await pushToCloud(normalized, merged, {
                  action: 'update',
                  baseRev: remote.rev,
                  isConflictRetry: true,
                });
                if (retryRes.ok) {
                  showToast('Прогресс объединён и синхронизирован');
                }
                return retryRes;
              } else {
                // Keep syncRevRef.current at the OLD revision so subsequent local edits
                // never silently overwrite remote changes on the server!
                userMutatedRef.current = true;
                setSyncState('conflict');
                const nextPending: PendingRemoteUpdate = {
                  rev: remote.rev,
                  updatedAt: remote.updatedAt,
                  disciplines: remote.disciplines,
                  source: 'conflict',
                };
                pendingRemoteUpdateRef.current = nextPending;
                setPendingRemoteUpdate(nextPending);
                setPendingToastDismissed(false);
              }
              return { ok: false, conflict: true, error: 'Обнаружены изменения с другого устройства.' };
            }
          }
          setSyncState('error');
          const msg = conflictJson?.error ?? 'Конфликт версии прогресса.';
          setSyncError(msg);
          return { ok: false, conflict: true, error: msg };
        }

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          const msg =
            typeof errJson?.error === 'string'
              ? errJson.error
              : `Ошибка сохранения (${res.status}). Проверьте соединение.`;
          setSyncState('error');
          setSyncError(msg);
          return { ok: false, error: msg };
        }

        const okJson = (await res.json()) as { ok?: boolean; rev?: number; updatedAt?: number };
        const newRev = typeof okJson.rev === 'number' ? okJson.rev : syncRevRef.current + 1;
        const newTs = typeof okJson.updatedAt === 'number' ? okJson.updatedAt : Date.now();

        persistLastSyncedHash(outgoingHash);
        userMutatedRef.current = false;
        setSyncRev(newRev);
        syncRevRef.current = newRev;
        setLastSyncedAt(newTs);
        setPendingRemoteUpdate(null);
        pendingRemoteUpdateRef.current = null;
        setPendingToastDismissed(false);
        setSyncState('saved');
        return { ok: true };
      } catch {
        const msg = 'Нет соединения с сервером синхронизации. Изменения сохранены локально.';
        setSyncState('error');
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    },
    [persistLastSyncedHash, showToast],
  );

  const isUnconfigured = syncState === 'unconfigured';

  // Debounced auto-sync strictly when the user mutates progress AND payload hash actually changed.
  // While a remote update is awaiting sync, pause auto-push so local edits stay safe in localStorage
  // and get cleanly merged + pushed when the user taps "Синхронизировать".
  useEffect(() => {
    if (!syncId || !canPersist || isUnconfigured) return;
    if (pendingRemoteUpdate) return;
    if (!userMutatedRef.current) return;

    const currentHash = hashDisciplinesPayload(disciplines);
    if (currentHash === lastSyncedPayloadHashRef.current) {
      userMutatedRef.current = false;
      return;
    }

    if (pushTimerRef.current) {
      window.clearTimeout(pushTimerRef.current);
    }

    pushTimerRef.current = window.setTimeout(() => {
      pushTimerRef.current = null;
      if (pendingRemoteUpdateRef.current) return;
      const latestHash = hashDisciplinesPayload(disciplinesRef.current);
      if (latestHash === lastSyncedPayloadHashRef.current) {
        userMutatedRef.current = false;
        return;
      }
      void pushToCloud(syncId, disciplinesRef.current, {
        action: 'update',
        baseRev: syncRevRef.current,
      });
    }, PUSH_DEBOUNCE_MS);

    return () => {
      if (pushTimerRef.current) {
        window.clearTimeout(pushTimerRef.current);
      }
    };
  }, [disciplines, syncId, canPersist, isUnconfigured, pendingRemoteUpdate, pushToCloud]);

  const fetchFromCloud = useCallback(
    async (
      rawId: string,
      options: {
        mode?: 'merge' | 'replace' | 'auto-sync';
        sinceRev?: number;
        silent?: boolean;
      } = {},
    ): Promise<{
      ok: boolean;
      found: boolean;
      changed?: boolean;
      unconfigured?: boolean;
      error?: string;
    }> => {
      const normalized = normalizeSyncId(rawId);
      if (!isValidSyncId(normalized)) {
        return {
          ok: false,
          found: false,
          error: 'Неверный формат ID. Пример: TO-7K4M-9P2X',
        };
      }

      if (isFetchingRef.current) {
        return { ok: true, found: true, changed: false };
      }
      isFetchingRef.current = true;
      lastPollAtRef.current = Date.now();

      if (!options.silent) {
        setSyncState('loading');
        setSyncError(null);
      }

      try {
        const qs = new URLSearchParams({ id: normalized });
        if (typeof options.sinceRev === 'number' && options.sinceRev > 0) {
          qs.set('sinceRev', String(options.sinceRev));
        }

        const res = await fetch(`/api/sync?${qs.toString()}`);

        if (res.status === 503) {
          setSyncState('unconfigured');
          const msg = 'Облачный Redis ещё не подключён в Vercel. Используйте вкладку «Офлайн-код / QR».';
          setSyncError(msg);
          return { ok: false, found: false, unconfigured: true, error: msg };
        }
        if (res.status === 429) {
          if (!options.silent) {
            setSyncState('error');
            setSyncError('Слишком много запросов. Повторите через минуту.');
          }
          return { ok: false, found: false, error: 'Слишком много запросов. Повторите через минуту.' };
        }
        if (res.status === 404) {
          if (!options.silent) {
            setSyncState('idle');
          }
          return { ok: false, found: false, error: `ID ${normalized} не найден в облаке.` };
        }
        if (!res.ok) {
          const msg = `Не удалось загрузить прогресс (${res.status}).`;
          if (!options.silent) {
            setSyncState('error');
            setSyncError(msg);
          }
          return { ok: false, found: false, error: msg };
        }

        const json = (await res.json()) as {
          changed?: boolean;
          rev?: number;
          data?: unknown;
        };

        // Lightweight check response when nothing changed on server
        if (json.changed === false) {
          if (!options.silent) {
            setSyncState('saved');
          }
          return { ok: true, found: true, changed: false };
        }

        const remote = normalizeCloudPayload(json.data, DEFAULT_DISCIPLINE_ID);
        if (!remote) {
          if (!options.silent) {
            setSyncState('idle');
          }
          return { ok: false, found: false, error: `По ID ${normalized} пока нет корректных данных.` };
        }

        const mode = options.mode ?? 'merge';
        const localHash = hashDisciplinesPayload(disciplinesRef.current);
        const remoteHash = hashDisciplinesPayload(remote.disciplines);

        if (mode === 'auto-sync') {
          if (remote.rev > syncRevRef.current) {
            if (remoteHash !== localHash) {
              if (options.silent && !autoApplyRef.current && syncRevRef.current > 0) {
                // Background check detected updates from another device -> yellow dot + sync prompt
                const isNewRev = pendingRemoteUpdateRef.current?.rev !== remote.rev;
                const nextPending: PendingRemoteUpdate = {
                  rev: remote.rev,
                  updatedAt: remote.updatedAt,
                  disciplines: remote.disciplines,
                  source: pendingRemoteUpdateRef.current?.source === 'conflict' ? 'conflict' : 'poll',
                };
                pendingRemoteUpdateRef.current = nextPending;
                setPendingRemoteUpdate(nextPending);
                setSyncState('conflict');
                if (isNewRev) {
                  setPendingToastDismissed(false);
                }
                return { ok: true, found: true, changed: true };
              }
              const hasStoredSyncedHash = Boolean(readString(KEYS.lastSyncedHash));
              const localHasUnsyncedChanges =
                hasStoredSyncedHash && localHash !== lastSyncedPayloadHashRef.current;

              if (localHasUnsyncedChanges) {
                const merged = mergeAllDisciplines(disciplinesRef.current, remote.disciplines);
                const mergedHash = hashDisciplinesPayload(merged);
                setDisciplines(merged);
                disciplinesRef.current = merged;
                setSyncRev(remote.rev);
                syncRevRef.current = remote.rev;
                setLastSyncedAt(remote.updatedAt);
                persistLastSyncedHash(remoteHash);
                userMutatedRef.current = false;
                setPendingRemoteUpdate(null);
                pendingRemoteUpdateRef.current = null;
                setPendingToastDismissed(false);
                if (mergedHash !== remoteHash && canPersist) {
                  const pushRes = await pushToCloud(normalized, merged, {
                    action: 'update',
                    baseRev: remote.rev,
                    isConflictRetry: true,
                  });
                  if (pushRes.ok) {
                    showToast('Прогресс объединён и синхронизирован');
                  }
                  return { ok: pushRes.ok, found: true, changed: true };
                }
              } else {
                applyServerSnapshot(remote, 'replace');
                if (options.silent) {
                  showToast('Синхронизировано с другого устройства');
                }
              }
            } else {
              persistLastSyncedHash(remoteHash);
              setSyncRev(remote.rev);
              syncRevRef.current = remote.rev;
              setLastSyncedAt(remote.updatedAt);
              setPendingRemoteUpdate(null);
              pendingRemoteUpdateRef.current = null;
              setPendingToastDismissed(false);
            }
            setSyncState('saved');
            return { ok: true, found: true, changed: remoteHash !== localHash };
          }

          if (syncRevRef.current > remote.rev && localHash !== remoteHash) {
            // Worked offline -> push local changes once
            setSyncState('idle');
            const pushRes = await pushToCloud(normalized, disciplinesRef.current, {
              action: 'update',
              baseRev: remote.rev,
            });
            return { ok: pushRes.ok, found: true, changed: pushRes.ok };
          }

          // Equal revisions -> do nothing (zero POST!)
          persistLastSyncedHash(localHash);
          setSyncRev(remote.rev);
          syncRevRef.current = remote.rev;
          setLastSyncedAt(remote.updatedAt);
          setSyncState('saved');
          return { ok: true, found: true, changed: false };
        }

        // Manual connect or URL import
        if (mode === 'replace') {
          applyServerSnapshot(remote, 'replace');
          setSyncId(normalized);
          syncIdRef.current = normalized;
          setSyncState('saved');
          return { ok: true, found: true, changed: true };
        }

        const merged = mergeAllDisciplines(disciplinesRef.current, remote.disciplines);
        const mergedHash = hashDisciplinesPayload(merged);
        setDisciplines(merged);
        disciplinesRef.current = merged;
        setSyncId(normalized);
        syncIdRef.current = normalized;
        setSyncRev(remote.rev);
        syncRevRef.current = remote.rev;
        setLastSyncedAt(remote.updatedAt);
        lastSyncedPayloadHashRef.current = remoteHash;
        userMutatedRef.current = false;
        setPendingRemoteUpdate(null);
        pendingRemoteUpdateRef.current = null;
        setPendingToastDismissed(false);

        if (mergedHash !== remoteHash && canPersist) {
          // Local had extra progress -> save merged snapshot once
          await pushToCloud(normalized, merged, { action: 'update', baseRev: remote.rev });
        } else {
          lastSyncedPayloadHashRef.current = mergedHash;
          setSyncState('saved');
        }

        return { ok: true, found: true, changed: mergedHash !== localHash };
      } catch {
        const msg = 'Ошибка сети при обращении к серверу синхронизации.';
        if (!options.silent) {
          setSyncState('error');
          setSyncError(msg);
        }
        return { ok: false, found: false, error: msg };
      } finally {
        isFetchingRef.current = false;
      }
    },
    [applyServerSnapshot, canPersist, persistLastSyncedHash, pushToCloud, showToast],
  );

  // Automatic initial cloud sync on mount / F5 if syncId is saved and consent is granted
  useEffect(() => {
    if (initialHydratedRef.current) return;
    if (!syncId || !canPersist) return;
    initialHydratedRef.current = true;
    void fetchFromCloud(syncId, { mode: 'auto-sync', silent: false });
  }, [syncId, canPersist, fetchFromCloud]);

  // Background check for updates from other devices (visibility/focus throttled 2s + every 4s)
  useEffect(() => {
    if (!syncId || !canPersist || isUnconfigured) return;

    const checkUpdates = (force = false) => {
      if (document.visibilityState !== 'visible') return;
      if (!navigator.onLine) return;
      if (!force && Date.now() - lastPollAtRef.current < VISIBILITY_THROTTLE_MS) return;
      if (userMutatedRef.current || pushTimerRef.current) return;

      void fetchFromCloud(syncId, {
        mode: 'auto-sync',
        sinceRev: syncRevRef.current,
        silent: true,
      });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkUpdates(false);
      }
    };
    const onFocus = () => checkUpdates(false);

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);
    const intervalId = window.setInterval(() => checkUpdates(true), POLL_INTERVAL_MS);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(intervalId);
    };
  }, [syncId, canPersist, isUnconfigured, fetchFromCloud]);

  const applyPendingRemoteUpdate = useCallback((targetDisciplineId?: string) => {
    const pending = pendingRemoteUpdateRef.current;
    if (!pending) return;

    if (pushTimerRef.current) {
      window.clearTimeout(pushTimerRef.current);
      pushTimerRef.current = null;
    }

    const remoteFullHash = hashDisciplinesPayload(pending.disciplines);
    const localSnapshot = disciplinesRef.current;
    const localFullHash = hashDisciplinesPayload(localSnapshot);
    const localDirtyGlobal =
      pending.source === 'conflict' ||
      userMutatedRef.current ||
      localFullHash !== lastSyncedPayloadHashRef.current;

    if (targetDisciplineId) {
      const localDisc = localSnapshot[targetDisciplineId] ?? EMPTY_DISCIPLINE;
      const remoteDisc = pending.disciplines[targetDisciplineId] ?? EMPTY_DISCIPLINE;
      const discDirty =
        pending.source === 'conflict' ||
        userMutatedRef.current ||
        localFullHash !== lastSyncedPayloadHashRef.current;

      const nextTargetDisc = discDirty ? mergeProgress(localDisc, remoteDisc) : remoteDisc;
      const nextLocalDisciplines: Record<string, DisciplineProgress> = {
        ...localSnapshot,
        [targetDisciplineId]: nextTargetDisc,
      };
      const remainingIds = getChangedDisciplineIds(nextLocalDisciplines, pending.disciplines);
      const nextTargetHash = hashDisciplinesPayload({ [targetDisciplineId]: nextTargetDisc });
      const remoteTargetHash = hashDisciplinesPayload({ [targetDisciplineId]: remoteDisc });

      setDisciplines(nextLocalDisciplines);
      disciplinesRef.current = nextLocalDisciplines;

      if (nextTargetHash !== remoteTargetHash && syncIdRef.current) {
        // Push only the synced discipline merged onto pending.disciplines so we never overwrite
        // other disciplines that are still newer on the server!
        const outgoingServerSnapshot: Record<string, DisciplineProgress> = {
          ...pending.disciplines,
          [targetDisciplineId]: nextTargetDisc,
        };
        if (remainingIds.length === 0) {
          setSyncRev(pending.rev);
          syncRevRef.current = pending.rev;
          setLastSyncedAt(pending.updatedAt);
          lastSyncedPayloadHashRef.current = remoteFullHash;
          userMutatedRef.current = false;
          setPendingRemoteUpdate(null);
          pendingRemoteUpdateRef.current = null;
          setPendingToastDismissed(false);
        } else {
          const nextPending: PendingRemoteUpdate = {
            ...pending,
            disciplines: outgoingServerSnapshot,
          };
          pendingRemoteUpdateRef.current = nextPending;
          setPendingRemoteUpdate(nextPending);
        }
        void pushToCloud(syncIdRef.current, outgoingServerSnapshot, {
          action: 'update',
          baseRev: pending.rev,
        }).then((res) => {
          if (res.ok) {
            showToast('Прогресс объединён и синхронизирован');
          }
        });
        return;
      }

      if (remainingIds.length === 0) {
        const nextHash = hashDisciplinesPayload(nextLocalDisciplines);
        setSyncRev(pending.rev);
        syncRevRef.current = pending.rev;
        setLastSyncedAt(pending.updatedAt);
        persistLastSyncedHash(nextHash);
        userMutatedRef.current = false;
        setPendingRemoteUpdate(null);
        pendingRemoteUpdateRef.current = null;
        setPendingToastDismissed(false);
        setSyncState('saved');
      } else {
        setPendingRemoteUpdate({ ...pending });
        setSyncState('conflict');
      }
      showToast('Билеты синхронизированы');
      return;
    }

    const nextDisciplines = localDirtyGlobal
      ? mergeAllDisciplines(localSnapshot, pending.disciplines)
      : pending.disciplines;
    const nextHash = hashDisciplinesPayload(nextDisciplines);

    setDisciplines(nextDisciplines);
    disciplinesRef.current = nextDisciplines;
    setSyncRev(pending.rev);
    syncRevRef.current = pending.rev;
    setLastSyncedAt(pending.updatedAt);
    lastSyncedPayloadHashRef.current = remoteFullHash;
    userMutatedRef.current = false;
    setPendingRemoteUpdate(null);
    pendingRemoteUpdateRef.current = null;
    setPendingToastDismissed(false);

    if (nextHash !== remoteFullHash && syncIdRef.current) {
      void pushToCloud(syncIdRef.current, nextDisciplines, {
        action: 'update',
        baseRev: pending.rev,
      }).then((res) => {
        if (res.ok) {
          showToast('Прогресс объединён и синхронизирован');
        }
      });
    } else {
      persistLastSyncedHash(nextHash);
      setSyncState('saved');
      showToast('Данные синхронизированы');
    }
  }, [persistLastSyncedHash, pushToCloud, showToast]);

  const dismissPendingRemoteUpdate = useCallback(() => {
    // Only hide the floating toast; keep pendingRemoteUpdate so the yellow indicator stays active
    setPendingToastDismissed(true);
  }, []);

  const createCloudSync = useCallback(
    async (options: { turnstileToken?: string; website?: string } = {}) => {
      const newId = generateSyncId('TO');
      setSyncState('saving');
      setSyncError(null);

      let pow: PowSolution | undefined;
      try {
        const challengeRes = await fetchPowChallenge();
        if (!challengeRes.ok) {
          if (challengeRes.unconfigured) {
            setSyncState('unconfigured');
          } else {
            setSyncState('error');
          }
          setSyncError(challengeRes.error);
          return { ok: false, id: null, error: challengeRes.error };
        }
        pow = await solvePowChallenge(challengeRes.challenge);
      } catch {
        const msg = 'Не удалось выполнить проверку безопасности. Попробуйте ещё раз.';
        setSyncState('error');
        setSyncError(msg);
        return { ok: false, id: null, error: msg };
      }

      const res = await pushToCloud(newId, disciplinesRef.current, {
        action: 'create',
        baseRev: 0,
        pow,
        turnstileToken: options.turnstileToken,
        website: options.website ?? '',
      });
      if (res.ok) {
        setSyncId(newId);
        syncIdRef.current = newId;
        initialHydratedRef.current = true;
        showToast(`Облачный ID создан: ${newId}`);
        return { ok: true, id: newId };
      }
      return { ok: false, id: null, error: res.error };
    },
    [pushToCloud, showToast],
  );

  const retrySync = useCallback(async () => {
    if (!syncIdRef.current) return false;
    if (pendingRemoteUpdateRef.current) {
      applyPendingRemoteUpdate();
      return true;
    }
    const res = await pushToCloud(syncIdRef.current, disciplinesRef.current, {
      action: 'update',
      baseRev: syncRevRef.current,
    });
    return res.ok;
  }, [applyPendingRemoteUpdate, pushToCloud]);

  const disconnectCloudSync = useCallback(() => {
    if (pushTimerRef.current) {
      window.clearTimeout(pushTimerRef.current);
      pushTimerRef.current = null;
    }
    setSyncId(null);
    syncIdRef.current = null;
    setSyncRev(0);
    syncRevRef.current = 0;
    setLastSyncedAt(null);
    setPendingRemoteUpdate(null);
    pendingRemoteUpdateRef.current = null;
    setPendingToastDismissed(false);
    setSyncState('idle');
    setSyncError(null);
    userMutatedRef.current = false;
    removeKey(KEYS.syncId);
    removeKey(KEYS.syncRev);
    removeKey(KEYS.syncUpdatedAt);
    removeKey(KEYS.lastSyncedHash);
  }, []);

  const applyOfflineCode = useCallback(
    (code: string, mode: 'merge' | 'replace' = 'merge') => {
      const decoded = decodeProgressCode(code, questionIds, flashcardIds);
      if (!decoded) {
        return { ok: false, error: 'Код повреждён или имеет неверный формат.' };
      }
      setDisciplines((prev) => {
        const currentDisc = prev[activeDisciplineId] ?? EMPTY_DISCIPLINE;
        const nextDisc = mode === 'merge' ? mergeProgress(currentDisc, decoded) : decoded;
        userMutatedRef.current = true;
        return { ...prev, [activeDisciplineId]: nextDisc };
      });
      return { ok: true };
    },
    [activeDisciplineId, questionIds, flashcardIds],
  );

  // Hydrate ?sync=TO-... or ?code=... once on mount and immediately strip query params from URL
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

      initialHydratedRef.current = true;
      void fetchFromCloud(cleanedId, { mode: 'merge' }).then((res) => {
        if (res.ok) {
          showToast('Прогресс подключён');
        }
      });
    } else if (codeParam) {
      url.searchParams.delete('code');
      window.history.replaceState({}, '', url.pathname + (url.search || '') + url.hash);

      const res = applyOfflineCode(codeParam, 'merge');
      if (res.ok) {
        showToast('Прогресс перенесён');
      }
    }
  }, [fetchFromCloud, applyOfflineCode, showToast]);

  const activeProgress = disciplines[activeDisciplineId] ?? EMPTY_DISCIPLINE;
  const questionStatuses = activeProgress.questionStatuses;
  const masteredFlashcardIds = activeProgress.masteredFlashcardIds;

  const setQuestionStatus = useCallback(
    (id: string, status: QuestionStatus, disciplineId = activeDisciplineId) => {
      userMutatedRef.current = true;
      setDisciplines((prev) => {
        const currentDisc = prev[disciplineId] ?? EMPTY_DISCIPLINE;
        const prevStatuses = currentDisc.questionStatuses;
        if (status === 'none') {
          if (!(id in prevStatuses)) return prev;
          const nextStatuses = { ...prevStatuses };
          delete nextStatuses[id];
          return {
            ...prev,
            [disciplineId]: { ...currentDisc, questionStatuses: nextStatuses },
          };
        }
        if (prevStatuses[id] === status) return prev;
        return {
          ...prev,
          [disciplineId]: {
            ...currentDisc,
            questionStatuses: { ...prevStatuses, [id]: status },
          },
        };
      });
    },
    [activeDisciplineId],
  );

  const cycleQuestionStatus = useCallback(
    (id: string, disciplineId = activeDisciplineId) => {
      userMutatedRef.current = true;
      setDisciplines((prev) => {
        const currentDisc = prev[disciplineId] ?? EMPTY_DISCIPLINE;
        const current = currentDisc.questionStatuses[id] ?? 'none';
        const nextStatus = nextQuestionStatus(current);
        const nextStatuses = { ...currentDisc.questionStatuses };
        if (nextStatus === 'none') {
          delete nextStatuses[id];
        } else {
          nextStatuses[id] = nextStatus;
        }
        return {
          ...prev,
          [disciplineId]: { ...currentDisc, questionStatuses: nextStatuses },
        };
      });
    },
    [activeDisciplineId],
  );

  const setFlashcardMastered = useCallback(
    (id: string, mastered: boolean, disciplineId = activeDisciplineId) => {
      userMutatedRef.current = true;
      setDisciplines((prev) => {
        const currentDisc = prev[disciplineId] ?? EMPTY_DISCIPLINE;
        const exists = currentDisc.masteredFlashcardIds.includes(id);
        if (mastered && exists) return prev;
        if (!mastered && !exists) return prev;
        const nextCards = mastered
          ? [...currentDisc.masteredFlashcardIds, id]
          : currentDisc.masteredFlashcardIds.filter((item) => item !== id);
        return {
          ...prev,
          [disciplineId]: { ...currentDisc, masteredFlashcardIds: nextCards },
        };
      });
    },
    [activeDisciplineId],
  );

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

  const setFontSizeOption = useCallback((size: FontSizeOption) => {
    if (VALID_FONT_SIZES.includes(size)) {
      setFontSize(size);
    }
  }, []);

  const toggleFocusMode = useCallback(() => {
    setFocusMode((prev) => !prev);
  }, []);

  const masteredFlashcardSet = useMemo(
    () => new Set(masteredFlashcardIds),
    [masteredFlashcardIds],
  );

  const getDisciplineProgress = useCallback(
    (disciplineId: string): DisciplineProgress => disciplines[disciplineId] ?? EMPTY_DISCIPLINE,
    [disciplines],
  );

  const pendingDisciplineIds = useMemo(
    () =>
      pendingRemoteUpdate
        ? getChangedDisciplineIds(disciplines, pendingRemoteUpdate.disciplines)
        : [],
    [disciplines, pendingRemoteUpdate],
  );

  const getPendingAreasForDiscipline = useCallback(
    (disciplineId: string): { questions: boolean; flashcards: boolean } => {
      if (!pendingRemoteUpdate) return { questions: false, flashcards: false };
      return getChangedDisciplineAreas(
        disciplines[disciplineId],
        pendingRemoteUpdate.disciplines[disciplineId],
      );
    },
    [disciplines, pendingRemoteUpdate],
  );

  const dismissImportedNotice = useCallback(() => setImportedNotice(null), []);
  const dismissToast = useCallback(() => setToastMessage(null), []);
  const connectCloudSync = useCallback(
    (id: string, mode: 'merge' | 'replace' = 'merge') => fetchFromCloud(id, { mode }),
    [fetchFromCloud],
  );

  return {
    disciplines,
    getDisciplineProgress,
    questionStatuses,
    masteredFlashcardIds,
    masteredFlashcardSet,
    fontSize,
    consent,
    syncId,
    syncRev,
    syncState,
    syncError,
    lastSyncedAt,
    autoApplyRemote,
    lastStudyRoute,
    importedNotice,
    toastMessage,
    pendingRemoteUpdate,
    pendingBannerUpdate: pendingToastDismissed ? null : pendingRemoteUpdate,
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
    declineToSession,
    dismissImportedNotice,
    dismissToast,
    applyPendingRemoteUpdate,
    dismissPendingRemoteUpdate,
    createCloudSync,
    connectCloudSync,
    retrySync,
    disconnectCloudSync,
    applyOfflineCode,
    toggleFocusMode,
    setFocusMode,
  };
}
