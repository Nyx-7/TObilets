import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractQuestionAudioSegments,
  findActiveCueAtTime,
  findSeekTimeMs,
  formatAudioTime,
  resolveNextQuestionId,
  tokenizeWordsForHighlight,
} from './audioTextPrep.ts';

test('tokenizeWordsForHighlight extracts indexed normalized tokens and strips inline math delimiters', () => {
  const tokens = tokenizeWordsForHighlight('Закон Ома: $I = U / R$, т.е. ток.', 2, 1);
  assert.equal(tokens[0].raw, 'Закон');
  assert.equal(tokens[0].normalized, 'закон');
  assert.equal(tokens[0].blockIndex, 2);
  assert.equal(tokens[0].itemIndex, 1);
  assert.equal(tokens[0].tokenIndex, 0);
  assert.ok(tokens.some((t) => t.normalized === 'ток'));
  assert.ok(tokens.every((t) => !t.raw.includes('$')));
});

test('extractQuestionAudioSegments extracts title, headings, paragraphs, list items, and table rows', () => {
  const segments = extractQuestionAudioSegments({
    title: 'Охрана труда и ТБ',
    blocks: [
      { type: 'h1', text: 'Общие положения' },
      { type: 'p', text: 'Электроустановки требуют защиты.' },
      { type: 'ul', items: ['Пункт первый', 'Пункт второй'] },
      { type: 'table', headers: ['Параметр', 'Значение'], rows: [['Напряжение', '380 В']] },
      { type: 'formula', tex: 'I=U/R' },
    ],
  });

  assert.equal(segments.length, 6);
  assert.equal(segments[0].kind, 'title');
  assert.equal(segments[0].blockIndex, -1);
  assert.equal(segments[1].kind, 'h1');
  assert.equal(segments[1].blockIndex, 0);
  assert.equal(segments[3].kind, 'ul-item');
  assert.equal(segments[3].itemIndex, 0);
  assert.equal(segments[4].itemIndex, 1);
  assert.equal(segments[5].kind, 'table-row');
  assert.equal(segments[5].text, 'Напряжение. 380 В');
});

test('extractQuestionAudioSegments prefers custom audioScript when provided', () => {
  const segments = extractQuestionAudioSegments({
    title: 'Длинный заголовок',
    audioScript: 'Спокойный пересказ билета своими словами.',
    blocks: [{ type: 'p', text: 'Этот блок не дублируется.' }],
  });
  assert.equal(segments.length, 1);
  assert.equal(segments[0].kind, 'script');
  assert.equal(segments[0].tokens.length, 5);
});

test('findActiveCueAtTime and findSeekTimeMs resolve word and block cues', () => {
  const timings = {
    questionId: 'q01',
    voice: 'ru-RU-SvetlanaNeural',
    durationMs: 3000,
    words: [
      { startMs: 0, endMs: 400, text: 'Первое', blockIndex: 0, wordIndex: 0 },
      { startMs: 450, endMs: 900, text: 'слово', blockIndex: 0, wordIndex: 1 },
      { startMs: 1200, endMs: 1700, text: 'второй', blockIndex: 1, itemIndex: 0, wordIndex: 0 },
    ],
    blocks: [
      { blockIndex: 0, startMs: 0, endMs: 950 },
      { blockIndex: 1, itemIndex: 0, startMs: 1150, endMs: 1800 },
    ],
  };

  assert.deepEqual(findActiveCueAtTime(timings, 500), {
    blockIndex: 0,
    wordIndex: 1,
    wordText: 'слово',
  });
  assert.deepEqual(findActiveCueAtTime(timings, 1300), {
    blockIndex: 1,
    itemIndex: 0,
    wordIndex: 0,
    wordText: 'второй',
  });
  assert.equal(findSeekTimeMs(timings, { blockIndex: 0, wordIndex: 1 }), 450);
  assert.equal(findSeekTimeMs(timings, { blockIndex: 1, itemIndex: 0 }), 1150);
  assert.equal(formatAudioTime(72000), '01:12');
  assert.equal(formatAudioTime(0), '00:00');
});

test('resolveNextQuestionId handles all 4 modes and skipMastered', () => {
  const questions = [{ id: 'q01' }, { id: 'q02' }, { id: 'q03' }];
  const statuses = { q01: 'none' as const, q02: 'mastered' as const, q03: 'learning' as const };

  assert.equal(
    resolveNextQuestionId({
      questions,
      currentId: 'q01',
      direction: 1,
      mode: 'single',
      skipMastered: false,
      questionStatuses: statuses,
    }),
    null,
  );
  assert.equal(
    resolveNextQuestionId({
      questions,
      currentId: 'q01',
      direction: 1,
      mode: 'loop-one',
      skipMastered: false,
      questionStatuses: statuses,
    }),
    'q01',
  );
  assert.equal(
    resolveNextQuestionId({
      questions,
      currentId: 'q01',
      direction: 1,
      mode: 'playlist',
      skipMastered: true,
      questionStatuses: statuses,
    }),
    'q03',
  );
  assert.equal(
    resolveNextQuestionId({
      questions,
      currentId: 'q03',
      direction: 1,
      mode: 'playlist',
      skipMastered: false,
      questionStatuses: statuses,
    }),
    null,
  );
  assert.equal(
    resolveNextQuestionId({
      questions,
      currentId: 'q03',
      direction: 1,
      mode: 'loop-all',
      skipMastered: true,
      questionStatuses: statuses,
    }),
    'q01',
  );
});
