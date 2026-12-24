import test from 'node:test';
import assert from 'node:assert/strict';
import type { DisciplineMeta } from '../types/exam';
import {
  sortDisciplinesWithPins,
  togglePinnedDisciplineId,
} from './pinnedDisciplines.ts';

const sampleDisciplines: DisciplineMeta[] = [
  {
    id: 'mdk-01-01',
    code: 'МДК 01.01',
    title: 'ТО электрооборудования',
    shortTitle: 'МДК 01.01',
    direction: 'Электроэнергетика',
    description: '',
    status: 'active',
    stats: {},
  },
  {
    id: 'op-09-ohrana-truda',
    code: 'ОП.9',
    title: 'Охрана труда',
    shortTitle: 'ОП.9',
    direction: 'Электроэнергетика',
    description: '',
    status: 'active',
    stats: {},
  },
  {
    id: 'physics',
    code: 'ЕН.02',
    title: 'Физика',
    shortTitle: 'Физика',
    direction: 'Естественные науки',
    description: '',
    status: 'active',
    stats: {},
  },
];

test('togglePinnedDisciplineId adds, removes, deduplicates, and rejects invalid ids', () => {
  assert.deepEqual(togglePinnedDisciplineId([], 'physics'), ['physics']);
  assert.deepEqual(togglePinnedDisciplineId(['physics', 'physics'], 'op-09-ohrana-truda'), [
    'physics',
    'op-09-ohrana-truda',
  ]);
  assert.deepEqual(togglePinnedDisciplineId(['physics', 'op-09-ohrana-truda'], 'physics'), [
    'op-09-ohrana-truda',
  ]);
  assert.deepEqual(togglePinnedDisciplineId(['physics'], '../evil'), ['physics']);
  assert.deepEqual(togglePinnedDisciplineId(['physics'], 'UPPER'), ['physics']);
});

test('sortDisciplinesWithPins keeps pinned disciplines first in pin order', () => {
  assert.deepEqual(
    sortDisciplinesWithPins(sampleDisciplines, []).map((d) => d.id),
    ['mdk-01-01', 'op-09-ohrana-truda', 'physics'],
  );
  assert.deepEqual(
    sortDisciplinesWithPins(sampleDisciplines, ['physics', 'op-09-ohrana-truda']).map((d) => d.id),
    ['physics', 'op-09-ohrana-truda', 'mdk-01-01'],
  );
  assert.deepEqual(
    sortDisciplinesWithPins(sampleDisciplines, ['nonexistent', 'physics']).map((d) => d.id),
    ['physics', 'mdk-01-01', 'op-09-ohrana-truda'],
  );
});
