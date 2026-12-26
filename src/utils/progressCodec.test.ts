import test from 'node:test';
import assert from 'node:assert/strict';
import type { QuestionStatus } from '../types/exam';
import {
  decodeProgressCode,
  encodeProgressCode,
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
} from './progressCodec.ts';
import {
  hasForbiddenKeys,
  isValidSyncIdFormat,
  validateAndBuildV2Payload,
} from '../../api/sync.ts';
import { buildRoutePath, isStudyRoute, parseRoute } from './router.ts';

test('generateSyncId produces valid 8-char grouped CSPRNG IDs and validates legacy IDs', () => {
  const id = generateSyncId('TO', (buf) => {
    for (let i = 0; i < buf.length; i += 1) {
      buf[i] = (i * 7 + 3) % 256;
    }
    return buf;
  });
  assert.match(id, /^TO-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
  assert.equal(isValidSyncId(id), true);
  assert.equal(isValidSyncIdFormat(id), true);
  assert.equal(normalizeSyncId('to7k4m9p2x'), 'TO-7K4M-9P2X');
  assert.equal(isValidSyncId('to-7k4m'), true);
  assert.equal(isValidSyncIdFormat('TO-7K4M'), true);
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

test('normalizeCloudPayload migrates legacy v1 payloads to v2 multi-discipline schema', () => {
  const v2 = normalizeCloudPayload({
    questionStatuses: { q01: 'mastered', q9999: 'mastered' },
    masteredFlashcardIds: ['fc01', 'fc01', 'bad space'],
    updatedAt: '2026-12-20T10:00:00.000Z',
  });
  assert.ok(v2);
  assert.equal(v2.schemaVersion, 2);
  assert.equal(v2.rev, 1);
  assert.deepEqual(v2.disciplines['mdk-01-01'], {
    questionStatuses: { q01: 'mastered' },
    masteredFlashcardIds: ['fc01'],
  });
});

test('hashDisciplinesPayload is deterministic and order-independent', () => {
  const a = hashDisciplinesPayload({
    'mdk-01-01': {
      questionStatuses: { q02: 'learning', q01: 'mastered' },
      masteredFlashcardIds: ['fc02', 'fc01'],
    },
    'mdk-01-02': { questionStatuses: {}, masteredFlashcardIds: [] },
  });
  const b = hashDisciplinesPayload({
    'mdk-01-01': {
      questionStatuses: { q01: 'mastered', q02: 'learning' },
      masteredFlashcardIds: ['fc01', 'fc02', 'fc01'],
    },
  });
  assert.equal(a, b);
});

test('mergeAllDisciplines merges multiple disciplines cleanly', () => {
  const merged = mergeAllDisciplines(
    {
      'mdk-01-01': { questionStatuses: { q01: 'learning' }, masteredFlashcardIds: ['fc01'] },
    },
    {
      'mdk-01-01': { questionStatuses: { q01: 'mastered' }, masteredFlashcardIds: ['fc02'] },
      'mdk-01-02': { questionStatuses: { q03: 'learning' }, masteredFlashcardIds: [] },
    },
  );
  assert.deepEqual(merged['mdk-01-01'], {
    questionStatuses: { q01: 'mastered' },
    masteredFlashcardIds: ['fc01', 'fc02'],
  });
  assert.deepEqual(merged['mdk-01-02'], {
    questionStatuses: { q03: 'learning' },
    masteredFlashcardIds: [],
  });
});

test('getChangedDisciplineIds and getChangedDisciplineAreas detect exact dirty discipline and area', () => {
  const local = {
    'mdk-01-01': { questionStatuses: { q01: 'mastered' as QuestionStatus }, masteredFlashcardIds: ['fc01'] },
    'op-09-ohrana-truda': { questionStatuses: { q02: 'learning' as QuestionStatus }, masteredFlashcardIds: [] },
  };
  const remote = {
    'mdk-01-01': { questionStatuses: { q01: 'mastered' as QuestionStatus, q16: 'mastered' as QuestionStatus }, masteredFlashcardIds: ['fc01'] },
    'op-09-ohrana-truda': { questionStatuses: { q02: 'learning' as QuestionStatus }, masteredFlashcardIds: [] },
  };

  assert.deepEqual(getChangedDisciplineIds(local, remote), ['mdk-01-01']);
  assert.deepEqual(getChangedDisciplineAreas(local['mdk-01-01'], remote['mdk-01-01']), {
    questions: true,
    flashcards: false,
  });
  assert.deepEqual(getChangedDisciplineAreas(local['op-09-ohrana-truda'], remote['op-09-ohrana-truda']), {
    questions: false,
    flashcards: false,
  });

  const cardChanged = {
    ...remote,
    'op-09-ohrana-truda': { questionStatuses: { q02: 'learning' as QuestionStatus }, masteredFlashcardIds: ['fc09'] },
  };
  assert.deepEqual(getChangedDisciplineIds(local, cardChanged), ['mdk-01-01', 'op-09-ohrana-truda']);
  assert.deepEqual(getChangedDisciplineAreas(local['op-09-ohrana-truda'], cardChanged['op-09-ohrana-truda']), {
    questions: false,
    flashcards: true,
  });
});

test('API security guards reject prototype pollution and enforce v2 allowlist schema', () => {
  const polluted = JSON.parse('{"__proto__":{"admin":true}}');
  assert.equal(hasForbiddenKeys(polluted), true);
  assert.equal(validateAndBuildV2Payload(polluted), null);

  const nestedPolluted = JSON.parse('{"schemaVersion":2,"disciplines":{"mdk-01-01":{"constructor":{}}}}');
  assert.equal(hasForbiddenKeys(nestedPolluted), true);
  assert.equal(validateAndBuildV2Payload(nestedPolluted), null);

  assert.equal(validateAndBuildV2Payload({ questionStatuses: { q01: 'mastered' } }, { allowLegacy: false }), null);

  const valid = validateAndBuildV2Payload({
    schemaVersion: 2,
    rev: 3,
    updatedAt: 1700000000000,
    extraUntrusted: 'drop-me',
    disciplines: {
      'mdk-01-01': {
        questionStatuses: { q01: 'mastered', evil: 'mastered', q02: 'invalid' },
        masteredFlashcardIds: ['fc01', 'fc01', 'bad/id'],
      },
      'BAD ID!': {
        questionStatuses: { q01: 'mastered' },
        masteredFlashcardIds: [],
      },
    },
  });
  assert.deepEqual(valid, {
    schemaVersion: 2,
    rev: 3,
    updatedAt: 1700000000000,
    disciplines: {
      'mdk-01-01': {
        questionStatuses: { q01: 'mastered' },
        masteredFlashcardIds: ['fc01'],
      },
    },
  });
});

test('router parses and builds History API routes safely', () => {
  assert.deepEqual(parseRoute('/'), {
    page: 'home',
    disciplineId: null,
    section: null,
    itemId: null,
    folderId: null,
  });
  assert.deepEqual(parseRoute('/library'), {
    page: 'disciplines',
    disciplineId: null,
    section: null,
    itemId: null,
    folderId: null,
  });
  assert.deepEqual(parseRoute('/disciplines'), {
    page: 'disciplines',
    disciplineId: null,
    section: null,
    itemId: null,
    folderId: null,
  });
  const folderRoute = parseRoute('/library/f/ucheba-electro');
  assert.deepEqual(folderRoute, {
    page: 'disciplines',
    disciplineId: null,
    section: null,
    itemId: null,
    folderId: 'ucheba-electro',
  });
  assert.equal(buildRoutePath(folderRoute), '/library/f/ucheba-electro');
  assert.equal(buildRoutePath({ page: 'disciplines', disciplineId: null, section: null, itemId: null, folderId: null }), '/library');
  assert.equal(parseRoute('/library/f/missing-folder').folderId, null);

  const ticketRoute = parseRoute('/d/mdk-01-01/tickets/q14');
  assert.deepEqual(ticketRoute, {
    page: 'discipline',
    disciplineId: 'mdk-01-01',
    section: 'tickets',
    itemId: 'q14',
    folderId: 'ucheba-electro',
  });
  assert.equal(buildRoutePath(ticketRoute), '/d/mdk-01-01/tickets/q14');
  assert.equal(isStudyRoute('/d/mdk-01-01/tickets/q14'), true);
  assert.equal(isStudyRoute('/'), false);

  // Unknown discipline safely falls back to Home
  assert.equal(parseRoute('/d/nonexistent/tickets').page, 'home');
  assert.equal(parseRoute('/d/mdk-01-02/tickets').page, 'home');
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

test('router and progress codec support op-09-ohrana-truda (49 questions, 0 flashcards)', () => {
  const opRoute = parseRoute('/d/op-09-ohrana-truda/tickets/q49');
  assert.deepEqual(opRoute, {
    page: 'discipline',
    disciplineId: 'op-09-ohrana-truda',
    section: 'tickets',
    itemId: 'q49',
    folderId: 'ucheba-electro',
  });
  assert.equal(buildRoutePath(opRoute), '/d/op-09-ohrana-truda/tickets/q49');

  const questionIds = Array.from({ length: 49 }, (_, i) => `q${String(i + 1).padStart(2, '0')}`);
  const statuses: Record<string, QuestionStatus> = {
    q01: 'learning',
    q40: 'mastered',
    q49: 'mastered',
  };
  const code = encodeProgressCode(questionIds, statuses, [], []);
  const decoded = decodeProgressCode(code, questionIds, []);
  assert.deepEqual(decoded, {
    questionStatuses: statuses,
    masteredFlashcardIds: [],
  });
});

