import test from 'node:test';
import assert from 'node:assert/strict';
import type { DisciplineMeta, LibraryConfig, LibraryFolder } from '../types/exam';
import {
  canMoveFolder,
  computeFolderStats,
  getChildFolders,
  getDescendantFolderIds,
  getDisciplineFolderPathLabels,
  getFlattenedFolderOptions,
  getFolderPath,
  removeFolderAndLiftChildren,
  sanitizeFolderIdSlug,
} from './libraryTree';

const FOLDERS: LibraryFolder[] = [
  { id: 'root-a', title: 'Учёба', parentId: null, order: 2 },
  { id: 'root-b', title: 'Хобби', parentId: null, order: 1 },
  { id: 'electro', title: 'Электроэнергетика', parentId: 'root-a', order: 1 },
  { id: 'sem-4', title: 'Семестр 4', parentId: 'electro', order: 1 },
  { id: 'exams', title: 'Экзамены', parentId: 'sem-4', order: 1 },
  { id: 'music', title: 'Музыка', parentId: 'root-b', order: 1 },
];

const DISCIPLINES: DisciplineMeta[] = [
  {
    id: 'mdk-01-01',
    code: 'МДК 01.01',
    title: 'ТО электрооборудования',
    shortTitle: 'ТО ЭО',
    direction: 'Электроэнергетика',
    description: 'Конспекты',
    folderId: 'exams',
    status: 'active',
    stats: { topics: 10, practices: 4, labs: 2, questions: 40 },
  },
  {
    id: 'op-09',
    code: 'ОП.9',
    title: 'Охрана труда',
    shortTitle: 'Охрана труда',
    direction: 'Электроэнергетика',
    description: 'Билеты',
    folderId: 'electro',
    status: 'active',
    stats: { questions: 49 },
  },
  {
    id: 'loose',
    code: 'DOC',
    title: 'Памятка',
    shortTitle: 'Памятка',
    direction: 'Общие',
    description: 'В корне',
    folderId: null,
    status: 'active',
    stats: { topics: 2 },
  },
];

test('getChildFolders sorts by order then title', () => {
  const roots = getChildFolders(FOLDERS, null);
  assert.deepEqual(roots.map((f) => f.id), ['root-b', 'root-a']);
});

test('getFolderPath builds 4-level path from root to leaf', () => {
  const path = getFolderPath(FOLDERS, 'exams');
  assert.deepEqual(path.map((f) => f.id), ['root-a', 'electro', 'sem-4', 'exams']);
  assert.deepEqual(getDisciplineFolderPathLabels(FOLDERS, 'exams'), [
    'Учёба',
    'Электроэнергетика',
    'Семестр 4',
    'Экзамены',
  ]);
});

test('getFolderPath terminates safely on cyclic parent references', () => {
  const cyclic: LibraryFolder[] = [
    { id: 'aa', title: 'A', parentId: 'bb', order: 1 },
    { id: 'bb', title: 'B', parentId: 'aa', order: 2 },
  ];
  const path = getFolderPath(cyclic, 'aa');
  assert.equal(path.length, 2);
});

test('getDescendantFolderIds finds nested descendants and ignores cycles', () => {
  const desc = getDescendantFolderIds(FOLDERS, 'root-a');
  assert.deepEqual(Array.from(desc).sort(), ['electro', 'exams', 'sem-4']);

  const cyclic: LibraryFolder[] = [
    { id: 'aa', title: 'A', parentId: 'bb', order: 1 },
    { id: 'bb', title: 'B', parentId: 'aa', order: 2 },
  ];
  assert.deepEqual(Array.from(getDescendantFolderIds(cyclic, 'aa')), ['bb']);
});

test('canMoveFolder blocks self-move, descendant-move, and missing target', () => {
  assert.equal(canMoveFolder(FOLDERS, 'root-a', null), true);
  assert.equal(canMoveFolder(FOLDERS, 'root-a', 'music'), true);
  assert.equal(canMoveFolder(FOLDERS, 'root-a', 'root-a'), false);
  assert.equal(canMoveFolder(FOLDERS, 'root-a', 'electro'), false);
  assert.equal(canMoveFolder(FOLDERS, 'root-a', 'exams'), false);
  assert.equal(canMoveFolder(FOLDERS, 'root-a', 'does-not-exist'), false);
});

test('computeFolderStats aggregates recursively across arbitrary depth', () => {
  const stats = computeFolderStats(FOLDERS, DISCIPLINES, 'root-a');
  assert.equal(stats.directFolders, 1);
  assert.equal(stats.directDisciplines, 0);
  assert.equal(stats.totalFolders, 3);
  assert.equal(stats.totalDisciplines, 2);
  assert.equal(stats.totalTopics, 16);
  assert.equal(stats.totalQuestions, 89);
  assert.equal(stats.totalMaterials, 105);
  assert.ok(stats.previewTitles.includes('Электроэнергетика'));
  assert.ok(stats.previewTitles.includes('Охрана труда'));
});

test('removeFolderAndLiftChildren promotes child folders and disciplines one level up', () => {
  const config: LibraryConfig = {
    schemaVersion: 1,
    folders: FOLDERS,
    itemFolders: {
      'mdk-01-01': 'exams',
      'op-09': 'electro',
      loose: null,
    },
  };
  const next = removeFolderAndLiftChildren(config, 'electro');
  assert.equal(next.folders.some((f) => f.id === 'electro'), false);
  const sem4 = next.folders.find((f) => f.id === 'sem-4');
  assert.equal(sem4?.parentId, 'root-a');
  assert.equal(next.itemFolders['op-09'], 'root-a');
  assert.equal(next.itemFolders['mdk-01-01'], 'exams');
  assert.equal(next.itemFolders.loose, null);
});

test('getFlattenedFolderOptions returns depth-first tree excluding specified branch', () => {
  const options = getFlattenedFolderOptions(FOLDERS, new Set(['sem-4']));
  assert.deepEqual(
    options.map((o) => `${o.depth}:${o.folder.id}`),
    ['0:root-b', '1:music', '0:root-a', '1:electro'],
  );
});

test('sanitizeFolderIdSlug transliterates cyrillic and guarantees valid slug length', () => {
  assert.equal(sanitizeFolderIdSlug('Специальность · Электро'), 'spetsialnost-elektro');
  assert.equal(sanitizeFolderIdSlug('1'), 'folder-1');
});
