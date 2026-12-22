import test from 'node:test';
import assert from 'node:assert/strict';
import type { QuestionStatus } from '../types/exam';
import {
  decodeProgressCode,
  encodeProgressCode,
  generateSyncId,
  isValidSyncId,
  mergeProgress,
  migrateLegacyLearnedIds,
  nextQuestionStatus,
} from './progressCodec.ts';

test('generateSyncId produces valid ambiguity-free IDs', () => {
  const id = generateSyncId('TO', 4, () => 0.42);
  assert.match(id, /^TO-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
  assert.equal(isValidSyncId(id), true);
  assert.equal(isValidSyncId('to-7k4m'), true);
  assert.equal(isValidSyncId('TO-0O1I'), false);
  assert.equal(isValidSyncId('bad'), false);
});

test('migrateLegacyLearnedIds maps old boolean arrays to mastered status', () => {
  assert.deepEqual(migrateLegacyLearnedIds(['q01', 'q14']), {
    q01: 'mastered',
    q14: 'mastered',
  });
});

test('nextQuestionStatus cycles none -> learning -> mastered -> none', () => {
  assert.equal(nextQuestionStatus('none'), 'learning');
  assert.equal(nextQuestionStatus('learning'), 'mastered');
  assert.equal(nextQuestionStatus('mastered'), 'none');
});

test('mergeProgress keeps stronger status and unions flashcards', () => {
  const merged = mergeProgress(
    { questionStatuses: { q01: 'learning', q02: 'mastered' }, masteredFlashcardIds: ['fc01'] },
    { questionStatuses: { q01: 'mastered', q02: 'learning', q03: 'learning' }, masteredFlashcardIds: ['fc02', 'fc01'] },
  );
  assert.deepEqual(merged.questionStatuses, {
    q01: 'mastered',
    q02: 'mastered',
    q03: 'learning',
  });
  assert.deepEqual(merged.masteredFlashcardIds, ['fc01', 'fc02']);
});

test('encodeProgressCode / decodeProgressCode round-trips 48 questions + 15 flashcards compactly', () => {
  const questionIds = Array.from({ length: 48 }, (_, i) => `q${String(i + 1).padStart(2, '0')}`);
  const flashcardIds = Array.from({ length: 15 }, (_, i) => `fc${String(i + 1).padStart(2, '0')}`);
  const statuses: Record<string, QuestionStatus> = {
    q01: 'mastered',
    q04: 'learning',
    q14: 'mastered',
    q30: 'learning',
    q48: 'mastered',
  };
  const masteredCards = ['fc01', 'fc06', 'fc15'];

  const code = encodeProgressCode(questionIds, statuses, flashcardIds, masteredCards);
  assert.ok(code.length <= 24, `expected compact code, got ${code.length}`);

  const decoded = decodeProgressCode(code, questionIds, flashcardIds);
  assert.deepEqual(decoded, {
    questionStatuses: statuses,
    masteredFlashcardIds: masteredCards,
  });
  assert.equal(decodeProgressCode('invalid!!!', questionIds, flashcardIds), null);
});
