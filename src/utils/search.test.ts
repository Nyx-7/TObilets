import test from 'node:test';
import assert from 'node:assert/strict';
import type { ExamData } from '../types/exam';
import {
  buildSnippet,
  escapeRegExp,
  inferTopicMaterialType,
  parseQuestionNumberQuery,
  searchExamData,
  searchMultiDisciplines,
  splitByHighlight,
} from './search';

const SAMPLE_DATA: ExamData = {
  meta: {
    title: 'Test',
    subtitle: 'Sub',
    teacher: 'Teacher',
    totalQuestions: 2,
    totalTopics: 2,
    priorityTopicIds: ['t2'],
  },
  categories: ['Категория А', 'Категория Б'],
  questions: [
    {
      id: 'q01',
      number: 1,
      title: 'Способы гашения дуги переменного тока.',
      category: 'Категория А',
      isPriority: false,
      priorityTag: null,
      relatedTopicIds: ['t1'],
    },
    {
      id: 'q14',
      number: 14,
      title: 'Назначение, типы и конструкции измерительных трансформаторов тока.',
      category: 'Категория Б',
      isPriority: true,
      priorityTag: 'Доп. вопрос: ТТ',
      relatedTopicIds: ['t2'],
    },
  ],
  topics: [
    {
      id: 't1',
      order: 1,
      title: 'Электрическая дуга',
      subtitle: 'Лекция №1',
      category: 'Категория А',
      tags: ['Лк 1'],
      isPriority: false,
      blocks: [
        { type: 'h1', text: 'Гашение дуги' },
        { type: 'ul', items: ['Удлинение дуги', 'Магнитное дутье в камере'] },
      ],
    },
    {
      id: 't2',
      order: 2,
      title: 'Трансформаторы и контроль масла',
      subtitle: 'Лекция №13',
      category: 'Категория Б',
      tags: ['Лк 13', 'Приоритет'],
      isPriority: true,
      blocks: [
        { type: 'h2', text: 'Сравнение режимов' },
        {
          type: 'table',
          headers: ['Параметр', 'Значение'],
          rows: [
            ['Силикагель', 'Сухой - голубой\nУвлажненный - розовый'],
            ['Спецсимволы', '100/√3 В (R+1)'],
          ],
        },
      ],
    },
  ],
};

const DIRECT_BLOCKS_DATA: ExamData = {
  meta: {
    title: 'Охрана труда',
    subtitle: 'ОП.9',
    teacher: 'Атяшева Т.А.',
    totalQuestions: 1,
    totalTopics: 0,
    priorityTopicIds: [],
  },
  categories: ['Билеты'],
  questions: [
    {
      id: 'q01',
      number: 1,
      title: 'Общие требования безопасности.',
      category: 'Билеты',
      isPriority: false,
      priorityTag: null,
      relatedTopicIds: [],
      blocks: [
        { type: 'h2', text: 'Инструктаж на рабочем месте' },
        { type: 'p', text: 'Первичный инструктаж проводится до начала самостоятельной работы.' },
        { type: 'ul', items: ['Огнетушитель углекислотный ОУ-5'] },
      ],
    },
  ],
  topics: [],
};

test('escapeRegExp neutralizes regex metacharacters', () => {
  assert.equal(escapeRegExp('100/√3 (R+1)*?'), '100/√3 \\(R\\+1\\)\\*\\?');
});

test('parseQuestionNumberQuery parses plain and hash-prefixed numbers', () => {
  assert.equal(parseQuestionNumberQuery('14'), 14);
  assert.equal(parseQuestionNumberQuery('#14'), 14);
  assert.equal(parseQuestionNumberQuery(' #04 '), 4);
  assert.equal(parseQuestionNumberQuery('дуга'), null);
  assert.equal(parseQuestionNumberQuery('0'), null);
});

test('searchExamData prioritizes exact question number lookup', () => {
  const res = searchExamData(SAMPLE_DATA, '#14');
  assert.equal(res.questions.length, 1);
  assert.equal(res.questions[0].question.id, 'q14');
  assert.equal(res.questions[0].matchedByNumber, true);
});

test('searchExamData finds Cyrillic matches inside ul items and table rows', () => {
  const ulRes = searchExamData(SAMPLE_DATA, 'магнитное дутье');
  assert.equal(ulRes.topics.length, 1);
  assert.equal(ulRes.topics[0].topic.id, 't1');
  assert.equal(ulRes.topics[0].matchedIn, 'content');

  const tableRes = searchExamData(SAMPLE_DATA, 'силикагель');
  assert.equal(tableRes.topics.length, 1);
  assert.equal(tableRes.topics[0].topic.id, 't2');
  assert.match(tableRes.topics[0].snippet, /Силикагель/);
});

test('splitByHighlight handles regex chars and case-insensitive matching', () => {
  const segments = splitByHighlight('Режим (R+1) для проверки', '(r+1)');
  assert.deepEqual(segments, [
    { text: 'Режим ', isMatch: false },
    { text: '(R+1)', isMatch: true },
    { text: ' для проверки', isMatch: false },
  ]);
});

test('buildSnippet truncates long text around match with ellipsis', () => {
  const longText = `${'А'.repeat(100)} трансформатор тока ${'Б'.repeat(100)}`;
  const snippet = buildSnippet(longText, 'трансформатор', 15);
  assert.ok(snippet.startsWith('…'));
  assert.ok(snippet.endsWith('…'));
  assert.ok(snippet.includes('трансформатор'));
});

test('searchMultiDisciplines normalizes ё/е and ranks exact ticket number first', () => {
  const res = searchMultiDisciplines(
    [
      {
        disciplineId: 'mdk-01-01',
        disciplineCode: 'МДК 01.01',
        disciplineTitle: 'ТО электрооборудования',
        data: SAMPLE_DATA,
      },
    ],
    'дутьё',
  );
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].id, 't1');
  assert.equal(res.items[0].badge, 'МДК 01.01 · Лекция');

  const ticketRes = searchMultiDisciplines(
    [
      {
        disciplineId: 'mdk-01-01',
        disciplineCode: 'МДК 01.01',
        disciplineTitle: 'ТО электрооборудования',
        data: SAMPLE_DATA,
      },
    ],
    '#14',
    { type: 'ticket' },
  );
  assert.equal(ticketRes.items.length, 1);
  assert.equal(ticketRes.items[0].id, 'q14');
  assert.equal(ticketRes.items[0].badge, 'МДК 01.01 · Билет #14');
  assert.equal(ticketRes.typeCounts.ticket, 1);
});

test('searchExamData and searchMultiDisciplines index question.blocks content', () => {
  const singleRes = searchExamData(DIRECT_BLOCKS_DATA, 'ОУ-5');
  assert.equal(singleRes.questions.length, 1);
  assert.equal(singleRes.questions[0].question.id, 'q01');
  assert.match(singleRes.questions[0].snippet, /ОУ-5/);

  const multiEntries = [
    {
      disciplineId: 'mdk-01-01',
      disciplineCode: 'МДК 01.01',
      disciplineTitle: 'ТО электрооборудования',
      data: SAMPLE_DATA,
    },
    {
      disciplineId: 'op-09-ohrana-truda',
      disciplineCode: 'ОП.9',
      disciplineTitle: 'Охрана труда',
      data: DIRECT_BLOCKS_DATA,
    },
  ];

  const headingRes = searchMultiDisciplines(multiEntries, 'инструктаж на рабочем');
  assert.equal(headingRes.items.length, 1);
  assert.equal(headingRes.items[0].disciplineId, 'op-09-ohrana-truda');
  assert.equal(headingRes.items[0].badge, 'ОП.9 · Билет #01');
  assert.equal(headingRes.items[0].score, 600);

  const listRes = searchMultiDisciplines(multiEntries, 'углекислотный');
  assert.equal(listRes.items.length, 1);
  assert.equal(listRes.items[0].id, 'q01');
  assert.equal(listRes.items[0].score, 360);
});

test('inferTopicMaterialType matches Cyrillic short tags (СР, ЛР, ПР)', () => {
  const base = {
    id: 'tx',
    order: 1,
    title: 'Тема',
    subtitle: '',
    category: 'Общая',
    isPriority: false,
    blocks: [],
  };
  assert.equal(inferTopicMaterialType({ ...base, tags: ['СР 1'] }), 'independent');
  assert.equal(inferTopicMaterialType({ ...base, tags: ['Самостоятельная'] }), 'independent');
  assert.equal(inferTopicMaterialType({ ...base, tags: ['ЛР 2'] }), 'lab');
  assert.equal(inferTopicMaterialType({ ...base, tags: ['ПР 11'] }), 'practice');
  assert.equal(inferTopicMaterialType({ ...base, tags: ['Лк 1'] }), 'lecture');
});

test('inferTopicMaterialType prioritizes explicit topic.kind values', () => {
  const base = {
    id: 'tk',
    order: 1,
    title: 'Материал',
    subtitle: '',
    category: 'Общая',
    tags: [],
    isPriority: false,
    blocks: [],
  };
  assert.equal(inferTopicMaterialType({ ...base, kind: 'theme' }), 'theme');
  assert.equal(inferTopicMaterialType({ ...base, kind: 'lecture' }), 'lecture');
  assert.equal(inferTopicMaterialType({ ...base, kind: 'practice' }), 'practice');
  assert.equal(inferTopicMaterialType({ ...base, kind: 'lab' }), 'lab');
  assert.equal(inferTopicMaterialType({ ...base, kind: 'cheatsheet' }), 'cheatsheet');
});

