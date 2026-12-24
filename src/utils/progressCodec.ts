import type {
  CloudProgressPayload,
  DisciplineProgress,
  QuestionStatus,
} from '../types/exam';

const ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
// Accept both new 8-char grouped IDs (TO-XXXX-XXXX) and legacy 4..6 char IDs (TO-XXXX)
const SYNC_ID_NEW_RE = /^[A-Z]{2}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/;
const SYNC_ID_LEGACY_RE = /^[A-Z]{2}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4,6}$/;
const DISCIPLINE_ID_RE = /^[a-z0-9-]{2,40}$/;
const QUESTION_KEY_RE = /^q\d{1,3}$/;
const FLASHCARD_ID_RE = /^[a-zA-Z0-9_-]{1,40}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const CODEC_VERSION = 1;

export const DEFAULT_DISCIPLINE_KEY = 'mdk-01-01';

export function normalizeSyncId(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  // Allow user to paste TOXXXXXXXX without dashes or TO-XXXXXXXX
  const compact = cleaned.match(/^([A-Z]{2})-?([23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4})-?([23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4})$/);
  if (compact) {
    return `${compact[1]}-${compact[2]}-${compact[3]}`;
  }
  return cleaned;
}

export function isValidSyncId(id: string): boolean {
  const normalized = normalizeSyncId(id);
  return SYNC_ID_NEW_RE.test(normalized) || SYNC_ID_LEGACY_RE.test(normalized);
}

/**
 * Generates a cryptographically secure 8-character Sync ID (40 bits of entropy):
 * format TO-XXXX-XXXX using crypto.getRandomValues() with unbiased modulo rejection.
 */
export function generateSyncId(
  prefix = 'TO',
  getRandomBytes?: (buf: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer>,
): string {
  const safePrefix = prefix.replace(/[^A-Z]/gi, '').toUpperCase().slice(0, 2).padEnd(2, 'X');
  const filler = getRandomBytes
    ? getRandomBytes
    : (buf: Uint8Array<ArrayBuffer>) => {
        if (typeof globalThis.crypto?.getRandomValues === 'function') {
          return globalThis.crypto.getRandomValues(buf);
        }
        throw new Error('CSPRNG crypto.getRandomValues is unavailable');
      };

  const chars: string[] = [];
  const buf = new Uint8Array(new ArrayBuffer(16));
  while (chars.length < 8) {
    filler(buf);
    for (let i = 0; i < buf.length && chars.length < 8; i += 1) {
      // 256 is an exact multiple of 32 (ID_ALPHABET.length), so zero modulo bias.
      chars.push(ID_ALPHABET[buf[i] % ID_ALPHABET.length]);
    }
  }
  return `${safePrefix}-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
}

export function migrateLegacyLearnedIds(learnedIds: string[]): Record<string, QuestionStatus> {
  const next: Record<string, QuestionStatus> = {};
  for (const id of learnedIds) {
    if (typeof id === 'string' && QUESTION_KEY_RE.test(id)) {
      next[id] = 'mastered';
    }
  }
  return next;
}

export function statusRank(status: QuestionStatus | undefined): number {
  if (status === 'mastered') return 2;
  if (status === 'learning') return 1;
  return 0;
}

export function nextQuestionStatus(current: QuestionStatus | undefined): QuestionStatus {
  if (current === 'learning') return 'mastered';
  if (current === 'mastered') return 'none';
  return 'learning';
}

export function sanitizeQuestionStatuses(raw: unknown): Record<string, QuestionStatus> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, QuestionStatus> = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key) || !QUESTION_KEY_RE.test(key)) continue;
    if (value === 'learning' || value === 'mastered') {
      result[key] = value;
      count += 1;
      if (count >= 300) break;
    }
  }
  return result;
}

export function sanitizeFlashcardIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && FLASHCARD_ID_RE.test(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item);
      if (out.length >= 200) break;
    }
  }
  return out;
}

export function sanitizeDisciplinesMap(raw: unknown): Record<string, DisciplineProgress> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const out: Record<string, DisciplineProgress> = {};
  let count = 0;
  for (const [discId, discVal] of Object.entries(raw as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(discId) || !DISCIPLINE_ID_RE.test(discId)) continue;
    if (!discVal || typeof discVal !== 'object' || Array.isArray(discVal)) continue;
    const rec = discVal as Record<string, unknown>;
    out[discId] = {
      questionStatuses: sanitizeQuestionStatuses(rec.questionStatuses),
      masteredFlashcardIds: sanitizeFlashcardIds(rec.masteredFlashcardIds),
    };
    count += 1;
    if (count >= 30) break;
  }
  return out;
}

export function normalizeCloudPayload(
  raw: unknown,
  fallbackDisciplineId = DEFAULT_DISCIPLINE_KEY,
): CloudProgressPayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;

  if (obj.schemaVersion === 2 && obj.disciplines && typeof obj.disciplines === 'object') {
    const revRaw = typeof obj.rev === 'number' && Number.isInteger(obj.rev) ? obj.rev : 0;
    const rev = Math.max(0, Math.min(1_000_000, revRaw));
    const updatedAt =
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
        ? obj.updatedAt
        : Date.now();
    return {
      schemaVersion: 2,
      rev,
      updatedAt,
      disciplines: sanitizeDisciplinesMap(obj.disciplines),
    };
  }

  // Backward compatibility: migrate legacy v1 payload into disciplines['mdk-01-01']
  if ('questionStatuses' in obj || 'masteredFlashcardIds' in obj) {
    const parsedTime =
      typeof obj.updatedAt === 'number'
        ? obj.updatedAt
        : typeof obj.updatedAt === 'string'
          ? Date.parse(obj.updatedAt) || Date.now()
          : Date.now();
    return {
      schemaVersion: 2,
      rev: 1,
      updatedAt: parsedTime,
      disciplines: {
        [fallbackDisciplineId]: {
          questionStatuses: sanitizeQuestionStatuses(obj.questionStatuses),
          masteredFlashcardIds: sanitizeFlashcardIds(obj.masteredFlashcardIds),
        },
      },
    };
  }

  return null;
}

/**
 * Produces a deterministic, order-independent canonical JSON hash string of all
 * discipline progress records so we never trigger spurious POST /api/sync loops.
 */
export function hashDisciplinesPayload(disciplines: Record<string, DisciplineProgress>): string {
  const discIds = Object.keys(disciplines).sort();
  const normalized: Array<[string, Array<[string, QuestionStatus]>, string[]]> = [];

  for (const id of discIds) {
    const entry = disciplines[id];
    if (!entry) continue;
    const qEntries = Object.entries(entry.questionStatuses)
      .filter(([, st]) => st === 'learning' || st === 'mastered')
      .sort(([a], [b]) => a.localeCompare(b));
    const fIds = Array.from(new Set(entry.masteredFlashcardIds)).sort();
    if (qEntries.length === 0 && fIds.length === 0) continue;
    normalized.push([id, qEntries, fIds]);
  }

  return JSON.stringify(normalized);
}

export function mergeProgress(
  local: DisciplineProgress,
  remote: DisciplineProgress,
): DisciplineProgress {
  const mergedStatuses: Record<string, QuestionStatus> = { ...local.questionStatuses };
  for (const [id, remoteStatus] of Object.entries(remote.questionStatuses)) {
    const localStatus = mergedStatuses[id];
    if (statusRank(remoteStatus) > statusRank(localStatus)) {
      mergedStatuses[id] = remoteStatus;
    }
  }
  const mergedFlashcards = Array.from(
    new Set([...local.masteredFlashcardIds, ...remote.masteredFlashcardIds]),
  ).sort();
  return {
    questionStatuses: mergedStatuses,
    masteredFlashcardIds: mergedFlashcards,
  };
}

export function mergeAllDisciplines(
  local: Record<string, DisciplineProgress>,
  remote: Record<string, DisciplineProgress>,
): Record<string, DisciplineProgress> {
  const allIds = new Set([...Object.keys(local), ...Object.keys(remote)]);
  const merged: Record<string, DisciplineProgress> = {};
  for (const id of allIds) {
    merged[id] = mergeProgress(
      local[id] ?? { questionStatuses: {}, masteredFlashcardIds: [] },
      remote[id] ?? { questionStatuses: {}, masteredFlashcardIds: [] },
    );
  }
  return merged;
}

export function getChangedDisciplineIds(
  local: Record<string, DisciplineProgress>,
  remote: Record<string, DisciplineProgress>,
): string[] {
  const allIds = Array.from(new Set([...Object.keys(local), ...Object.keys(remote)])).sort();
  const changed: string[] = [];
  for (const id of allIds) {
    const localDisc = local[id] ?? { questionStatuses: {}, masteredFlashcardIds: [] };
    const remoteDisc = remote[id] ?? { questionStatuses: {}, masteredFlashcardIds: [] };
    const areas = getChangedDisciplineAreas(localDisc, remoteDisc);
    if (areas.questions || areas.flashcards) {
      changed.push(id);
    }
  }
  return changed;
}

export function getChangedDisciplineAreas(
  local: DisciplineProgress | undefined,
  remote: DisciplineProgress | undefined,
): { questions: boolean; flashcards: boolean } {
  const localQ = sanitizeQuestionStatuses(local?.questionStatuses);
  const remoteQ = sanitizeQuestionStatuses(remote?.questionStatuses);
  const qKeys = new Set([...Object.keys(localQ), ...Object.keys(remoteQ)]);
  let questionsChanged = false;
  for (const k of qKeys) {
    if (localQ[k] !== remoteQ[k]) {
      questionsChanged = true;
      break;
    }
  }

  const localF = sanitizeFlashcardIds(local?.masteredFlashcardIds).sort();
  const remoteF = sanitizeFlashcardIds(remote?.masteredFlashcardIds).sort();
  const flashcardsChanged =
    localF.length !== remoteF.length || localF.some((id, idx) => id !== remoteF[idx]);

  return { questions: questionsChanged, flashcards: flashcardsChanged };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array | null {
  try {
    const cleaned = input.trim().replace(/-/g, '+').replace(/_/g, '/');
    if (!cleaned || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) {
      return null;
    }
    const padLen = (4 - (cleaned.length % 4)) % 4;
    const padded = cleaned + '='.repeat(padLen);
    if (typeof atob === 'function') {
      const binary = atob(padded);
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        out[i] = binary.charCodeAt(i);
      }
      return out;
    }
    return new Uint8Array(Buffer.from(padded, 'base64'));
  } catch {
    return null;
  }
}

/**
 * Encodes all question statuses (2 bits each) and flashcard mastery (1 bit each)
 * into a compact Base64URL string (~20 chars for 48 questions + 15 flashcards).
 */
export function encodeProgressCode(
  questionIds: string[],
  questionStatuses: Record<string, QuestionStatus>,
  flashcardIds: string[],
  masteredFlashcardIds: string[],
): string {
  const qBytes = Math.ceil(questionIds.length / 4);
  const fBytes = Math.ceil(flashcardIds.length / 8);
  const bytes = new Uint8Array(1 + qBytes + fBytes);
  bytes[0] = CODEC_VERSION;

  for (let i = 0; i < questionIds.length; i += 1) {
    const status = questionStatuses[questionIds[i]] ?? 'none';
    const bits = status === 'mastered' ? 2 : status === 'learning' ? 1 : 0;
    const byteIndex = 1 + Math.floor(i / 4);
    const shift = (i % 4) * 2;
    bytes[byteIndex] |= bits << shift;
  }

  const masteredSet = new Set(masteredFlashcardIds);
  for (let i = 0; i < flashcardIds.length; i += 1) {
    if (masteredSet.has(flashcardIds[i])) {
      const byteIndex = 1 + qBytes + Math.floor(i / 8);
      const bit = i % 8;
      bytes[byteIndex] |= 1 << bit;
    }
  }

  return bytesToBase64Url(bytes);
}

export function decodeProgressCode(
  code: string,
  questionIds: string[],
  flashcardIds: string[],
): DisciplineProgress | null {
  const bytes = base64UrlToBytes(code);
  const qBytes = Math.ceil(questionIds.length / 4);
  const fBytes = Math.ceil(flashcardIds.length / 8);
  const expectedLength = 1 + qBytes + fBytes;

  if (!bytes || bytes.length !== expectedLength || bytes[0] !== CODEC_VERSION) {
    return null;
  }

  const questionStatuses: Record<string, QuestionStatus> = {};
  for (let i = 0; i < questionIds.length; i += 1) {
    const byteIndex = 1 + Math.floor(i / 4);
    const shift = (i % 4) * 2;
    const bits = (bytes[byteIndex] >> shift) & 0b11;
    if (bits === 3) {
      return null;
    }
    if (bits === 1) {
      questionStatuses[questionIds[i]] = 'learning';
    } else if (bits === 2) {
      questionStatuses[questionIds[i]] = 'mastered';
    }
  }

  const masteredFlashcardIds: string[] = [];
  for (let i = 0; i < flashcardIds.length; i += 1) {
    const byteIndex = 1 + qBytes + Math.floor(i / 8);
    const bit = i % 8;
    if ((bytes[byteIndex] >> bit) & 1) {
      masteredFlashcardIds.push(flashcardIds[i]);
    }
  }

  return { questionStatuses, masteredFlashcardIds };
}
