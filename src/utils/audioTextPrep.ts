import type { ContentBlock, ExamQuestion, QuestionStatus } from '../types/exam';

export type AudioPlaybackMode = 'single' | 'loop-one' | 'playlist' | 'loop-all';

export interface AudioWordToken {
  blockIndex: number;
  itemIndex?: number;
  tokenIndex: number;
  raw: string;
  normalized: string;
}

export interface AudioTextSegment {
  blockIndex: number;
  itemIndex?: number;
  kind: 'title' | 'h1' | 'h2' | 'p' | 'ul-item' | 'table-row' | 'script';
  text: string;
  tokens: AudioWordToken[];
}

export interface AudioWordTiming {
  startMs: number;
  endMs: number;
  text: string;
  blockIndex: number;
  itemIndex?: number;
  wordIndex?: number;
}

export interface AudioBlockTiming {
  blockIndex: number;
  itemIndex?: number;
  startMs: number;
  endMs: number;
}

export interface AudioTimingsFile {
  questionId: string;
  voice: string;
  durationMs: number;
  words: AudioWordTiming[];
  blocks: AudioBlockTiming[];
}

export interface AudioManifestItem {
  src: string;
  timingsSrc: string;
  durationMs: number;
  sizeBytes: number;
  textHash: string;
  engine?: string;
  voice?: string;
}

export interface AudioManifest {
  disciplineId: string;
  voice: string;
  engine?: string;
  updatedAt: string;
  items: Record<string, AudioManifestItem>;
}

export interface ActiveAudioCue {
  blockIndex: number;
  itemIndex?: number;
  wordIndex?: number;
  wordText?: string;
}

export interface AudioSeekTarget {
  blockIndex: number;
  itemIndex?: number;
  wordIndex?: number;
}

export function normalizeWordForAudio(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/^[^a-zа-я0-9]+|[^a-zа-я0-9]+$/gi, '')
    .replace(/[^a-zа-я0-9]+/gi, '');
}

/**
 * Splits visible text into word tokens while keeping original token text
 * for exact alignment and highlighting.
 */
export function tokenizeWordsForHighlight(
  text: string,
  blockIndex = 0,
  itemIndex?: number,
): AudioWordToken[] {
  if (!text) return [];
  const cleaned = text.replace(/\$\$([\s\S]*?)\$\$/g, ' ').replace(/\$([^$\n]+)\$/g, ' $1 ');
  const rawTokens = cleaned.match(/[A-Za-zА-Яа-яЁё0-9]+(?:[-'][A-Za-zА-Яа-яЁё0-9]+)*/g) ?? [];
  const tokens: AudioWordToken[] = [];
  for (let i = 0; i < rawTokens.length; i += 1) {
    const raw = rawTokens[i];
    const normalized = normalizeWordForAudio(raw);
    if (!normalized) continue;
    tokens.push({
      blockIndex,
      ...(itemIndex !== undefined ? { itemIndex } : {}),
      tokenIndex: tokens.length,
      raw,
      normalized,
    });
  }
  return tokens;
}

export function extractQuestionAudioSegments(
  question: Pick<ExamQuestion, 'title' | 'blocks' | 'audioScript'>,
): AudioTextSegment[] {
  const segments: AudioTextSegment[] = [];

  if (question.audioScript && question.audioScript.trim()) {
    const scriptText = question.audioScript.trim();
    segments.push({
      blockIndex: -1,
      kind: 'script',
      text: scriptText,
      tokens: tokenizeWordsForHighlight(scriptText, -1),
    });
    return segments;
  }

  const title = (question.title ?? '').trim();
  if (title) {
    segments.push({
      blockIndex: -1,
      kind: 'title',
      text: title,
      tokens: tokenizeWordsForHighlight(title, -1),
    });
  }

  const blocks: ContentBlock[] = Array.isArray(question.blocks) ? question.blocks : [];
  for (let blockIndex = 0; blockIndex < blocks.length; blockIndex += 1) {
    const block = blocks[blockIndex];
    if (block.type === 'h1' || block.type === 'h2' || block.type === 'p') {
      const text = (block.text ?? '').trim();
      if (!text) continue;
      segments.push({
        blockIndex,
        kind: block.type,
        text,
        tokens: tokenizeWordsForHighlight(text, blockIndex),
      });
    } else if (block.type === 'ul') {
      const items = Array.isArray(block.items) ? block.items : [];
      for (let itemIndex = 0; itemIndex < items.length; itemIndex += 1) {
        const text = (items[itemIndex] ?? '').trim();
        if (!text) continue;
        segments.push({
          blockIndex,
          itemIndex,
          kind: 'ul-item',
          text,
          tokens: tokenizeWordsForHighlight(text, blockIndex, itemIndex),
        });
      }
    } else if (block.type === 'table') {
      const rows = Array.isArray(block.rows) ? block.rows : [];
      for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
        const row = Array.isArray(rows[rowIndex]) ? rows[rowIndex] : [];
        const line = row
          .map((cell) => String(cell ?? '').trim())
          .filter(Boolean)
          .join('. ');
        if (!line) continue;
        segments.push({
          blockIndex,
          itemIndex: rowIndex,
          kind: 'table-row',
          text: line,
          tokens: tokenizeWordsForHighlight(line, blockIndex, rowIndex),
        });
      }
    }
  }

  return segments;
}

export function formatAudioTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '00:00';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function findActiveCueAtTime(
  timings: AudioTimingsFile | null | undefined,
  timeMs: number,
): ActiveAudioCue | null {
  if (!timings || !Number.isFinite(timeMs) || timeMs < 0) return null;

  const words = timings.words;
  if (Array.isArray(words) && words.length > 0) {
    let lo = 0;
    let hi = words.length - 1;
    let foundIdx = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const w = words[mid];
      if (timeMs < w.startMs) {
        hi = mid - 1;
      } else if (timeMs > w.endMs) {
        lo = mid + 1;
      } else {
        foundIdx = mid;
        break;
      }
    }
    if (foundIdx === -1 && hi >= 0 && timeMs - words[hi].endMs <= 650) {
      foundIdx = hi;
    }
    if (foundIdx >= 0) {
      const w = words[foundIdx];
      return {
        blockIndex: w.blockIndex,
        ...(w.itemIndex !== undefined ? { itemIndex: w.itemIndex } : {}),
        ...(w.wordIndex !== undefined ? { wordIndex: w.wordIndex } : {}),
        wordText: w.text,
      };
    }
  }

  const blocks = timings.blocks;
  if (Array.isArray(blocks) && blocks.length > 0) {
    for (const b of blocks) {
      if (timeMs >= b.startMs && timeMs <= b.endMs) {
        return {
          blockIndex: b.blockIndex,
          ...(b.itemIndex !== undefined ? { itemIndex: b.itemIndex } : {}),
        };
      }
    }
  }

  return null;
}

export function findSeekTimeMs(
  timings: AudioTimingsFile | null | undefined,
  target: AudioSeekTarget,
): number | null {
  if (!timings) return null;
  if (target.wordIndex !== undefined) {
    const exactWord = timings.words.find(
      (w) =>
        w.blockIndex === target.blockIndex &&
        (w.itemIndex ?? -1) === (target.itemIndex ?? -1) &&
        w.wordIndex === target.wordIndex,
    );
    if (exactWord) return exactWord.startMs;
  }

  const exactBlock = timings.blocks.find(
    (b) =>
      b.blockIndex === target.blockIndex &&
      (b.itemIndex ?? -1) === (target.itemIndex ?? -1),
  );
  if (exactBlock) return exactBlock.startMs;

  const anyInBlock = timings.words.find((w) => w.blockIndex === target.blockIndex);
  if (anyInBlock) return anyInBlock.startMs;

  return null;
}

export function resolveNextQuestionId(params: {
  questions: Array<{ id: string }>;
  currentId: string;
  direction: 1 | -1;
  mode: AudioPlaybackMode;
  skipMastered: boolean;
  questionStatuses: Record<string, QuestionStatus>;
  isManualSkip?: boolean;
}): string | null {
  const {
    questions,
    currentId,
    direction,
    mode,
    skipMastered,
    questionStatuses,
    isManualSkip = false,
  } = params;

  if (questions.length === 0) return null;
  const currentIdx = questions.findIndex((q) => q.id === currentId);
  if (currentIdx === -1) return questions[0].id;

  if (!isManualSkip) {
    if (mode === 'single') return null;
    if (mode === 'loop-one') return currentId;
  }

  const wrap = isManualSkip || mode === 'loop-all';
  const count = questions.length;

  for (let step = 1; step <= count; step += 1) {
    const rawIdx = currentIdx + direction * step;
    if (!wrap && (rawIdx < 0 || rawIdx >= count)) {
      return null;
    }
    const idx = ((rawIdx % count) + count) % count;
    const candidate = questions[idx];
    if (!candidate) continue;
    if (candidate.id === currentId && step === count) {
      return wrap ? candidate.id : null;
    }
    if (skipMastered && !isManualSkip && questionStatuses[candidate.id] === 'mastered') {
      continue;
    }
    return candidate.id;
  }

  return null;
}
