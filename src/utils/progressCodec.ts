import type { QuestionStatus } from '../types/exam';

const ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const SYNC_ID_RE = /^[A-Z]{2}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4,6}$/;
const CODEC_VERSION = 1;

export function normalizeSyncId(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidSyncId(id: string): boolean {
  return SYNC_ID_RE.test(normalizeSyncId(id));
}

export function generateSyncId(prefix = 'TO', length = 4, rng: () => number = Math.random): string {
  const safePrefix = prefix.replace(/[^A-Z]/gi, '').toUpperCase().slice(0, 2).padEnd(2, 'X');
  let suffix = '';
  for (let i = 0; i < length; i += 1) {
    const idx = Math.min(ID_ALPHABET.length - 1, Math.floor(rng() * ID_ALPHABET.length));
    suffix += ID_ALPHABET[idx];
  }
  return `${safePrefix}-${suffix}`;
}

export function migrateLegacyLearnedIds(learnedIds: string[]): Record<string, QuestionStatus> {
  const next: Record<string, QuestionStatus> = {};
  for (const id of learnedIds) {
    if (typeof id === 'string' && id.length > 0) {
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

export function sanitizeQuestionStatuses(
  raw: unknown,
): Record<string, QuestionStatus> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, QuestionStatus> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value === 'learning' || value === 'mastered') {
      result[key] = value;
    }
  }
  return result;
}

export function mergeProgress(
  local: { questionStatuses: Record<string, QuestionStatus>; masteredFlashcardIds: string[] },
  remote: { questionStatuses: Record<string, QuestionStatus>; masteredFlashcardIds: string[] },
): { questionStatuses: Record<string, QuestionStatus>; masteredFlashcardIds: string[] } {
  const mergedStatuses: Record<string, QuestionStatus> = { ...local.questionStatuses };
  for (const [id, remoteStatus] of Object.entries(remote.questionStatuses)) {
    const localStatus = mergedStatuses[id];
    if (statusRank(remoteStatus) > statusRank(localStatus)) {
      mergedStatuses[id] = remoteStatus;
    }
  }
  const mergedFlashcards = Array.from(
    new Set([...local.masteredFlashcardIds, ...remote.masteredFlashcardIds]),
  );
  return {
    questionStatuses: mergedStatuses,
    masteredFlashcardIds: mergedFlashcards,
  };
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
): { questionStatuses: Record<string, QuestionStatus>; masteredFlashcardIds: string[] } | null {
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
