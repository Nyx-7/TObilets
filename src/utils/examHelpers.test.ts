import test from 'node:test';
import assert from 'node:assert/strict';
import type { ExamQuestion, ExamTopic, QuestionStatus } from '../types/exam';
import {
  buildSequentialTopicNumbers,
  buildTopicToQuestionsMap,
  classifyTopicTag,
  cleanTopicSubtitle,
  computeCompletionPercent,
  countQuestionStatuses,
  extractTopicSections,
  extractTopicToc,
  filterQuestions,
  filterTopics,
  formatQuestionNumber,
  getTagBadgeClass,
  groupTopicsByCategory,
  matchesTopicType,
  pickRandomQuestion,
  splitParagraphLeadNumber,
  splitParagraphPrefix,
} from './examHelpers.ts';

const sampleQuestions: ExamQuestion[] = [
  {
    id: 'q01',
    number: 1,
    title: 'Гашение дуги',
    category: 'Аппараты до 1 кВ и дуга',
    isPriority: false,
    priorityTag: null,
    relatedTopicIds: ['t02'],
  },
  {
    id: 'q14',
    number: 14,
    title: 'Трансформаторы тока',
    category: 'Изоляция и трансформаторы',
    isPriority: true,
    priorityTag: 'Доп. вопрос: ТТ',
    relatedTopicIds: ['t10', 't12'],
  },
  {
    id: 'q15',
    number: 15,
    title: 'Трансформаторы напряжения',
    category: 'Изоляция и трансформаторы',
    isPriority: true,
    priorityTag: 'Доп. вопрос: ТН',
    relatedTopicIds: ['t10'],
  },
];

const sampleTopics: ExamTopic[] = [
  {
    id: 't02',
    order: 2,
    title: 'Дугогашение',
    subtitle: 'Лекция №1',
    category: 'Аппараты до 1 кВ и дуга',
    tags: ['Лк 1'],
    isPriority: false,
    blocks: [],
  },
  {
    id: 't18b',
    order: 18,
    title: 'ЛР №2',
    subtitle: 'Практикум',
    category: 'Изоляция и трансформаторы',
    tags: ['ЛР 2', 'Приоритет'],
    isPriority: true,
    blocks: [],
  },
  {
    id: 't31',
    order: 31,
    title: 'Такелаж',
    subtitle: 'ПР 11',
    category: 'Охрана труда',
    tags: ['ПР 11'],
    isPriority: true,
    blocks: [],
  },
];

test('formatQuestionNumber pads single digits cleanly', () => {
  assert.equal(formatQuestionNumber(1), '01');
  assert.equal(formatQuestionNumber(14), '14');
});

test('classifyTopicTag and monochrome getTagBadgeClass map tags accurately', () => {
  assert.equal(classifyTopicTag('ПР 11'), 'practice');
  assert.equal(classifyTopicTag('ЛР 2'), 'lab');
  assert.equal(classifyTopicTag('Лк 1'), 'lecture');
  assert.equal(classifyTopicTag('Приоритет'), 'priority');
  assert.match(getTagBadgeClass('priority'), /amber/);
  assert.match(getTagBadgeClass('lecture'), /white\/\[0\.04\]/);
  assert.match(getTagBadgeClass('practice'), /white\/\[0\.04\]/);
});

test('matchesTopicType, filterTopics, and groupTopicsByCategory work accurately', () => {
  assert.equal(matchesTopicType(sampleTopics[1], 'lab'), true);
  assert.equal(matchesTopicType(sampleTopics[1], 'priority'), true);
  assert.equal(filterTopics(sampleTopics, { category: 'all', typeFilter: 'practice' }).length, 1);
  const grouped = groupTopicsByCategory(sampleTopics, ['Изоляция и трансформаторы', 'Аппараты до 1 кВ и дуга']);
  assert.equal(grouped[0].category, 'Изоляция и трансформаторы');
  assert.equal(grouped[2].category, 'Охрана труда');
});

test('filterQuestions and countQuestionStatuses support 3-state statuses', () => {
  const statuses: Record<string, QuestionStatus> = { q01: 'mastered', q14: 'learning' };
  assert.deepEqual(countQuestionStatuses(sampleQuestions, statuses), {
    none: 1,
    learning: 1,
    mastered: 1,
    total: 3,
  });
  assert.deepEqual(
    filterQuestions(sampleQuestions, {
      category: 'all',
      priorityOnly: false,
      status: 'learning',
      questionStatuses: statuses,
    }).map((q) => q.id),
    ['q14'],
  );
  assert.deepEqual(
    filterQuestions(sampleQuestions, {
      category: 'Изоляция и трансформаторы',
      priorityOnly: true,
      status: 'none',
      questionStatuses: statuses,
    }).map((q) => q.id),
    ['q15'],
  );
});

test('buildTopicToQuestionsMap creates reverse backlinks', () => {
  const map = buildTopicToQuestionsMap(sampleQuestions);
  assert.deepEqual(
    map.get('t10')?.map((q) => q.number),
    [14, 15],
  );
});

test('extractTopicToc returns h1 and h2 items with unique ids', () => {
  const toc = extractTopicToc(
    [
      { type: 'h1', text: 'Раздел' },
      { type: 'p', text: 'Текст' },
      { type: 'h2', text: 'Подраздел' },
    ],
    'topic-t10',
  );
  assert.equal(toc.length, 2);
  assert.equal(toc[0].level, 1);
  assert.equal(toc[1].level, 2);
  assert.notEqual(toc[0].id, toc[1].id);
});

test('splitParagraphPrefix and splitParagraphLeadNumber parse formatted paragraphs', () => {
  assert.deepEqual(splitParagraphPrefix('Цель работы: проверить обмотки.'), {
    prefix: 'Цель работы:',
    rest: ' проверить обмотки.',
  });
  assert.deepEqual(splitParagraphLeadNumber('1. Удлинение дуги.'), {
    marker: '1.',
    rest: 'Удлинение дуги.',
  });
});

test('pickRandomQuestion prefers none/learning over mastered and reports allMastered', () => {
  const picked = pickRandomQuestion(sampleQuestions, { q01: 'mastered', q14: 'learning' }, undefined, () => 0);
  assert.equal(picked?.allMastered, false);
  assert.equal(picked?.question.id, 'q14');

  const allDone = pickRandomQuestion(
    sampleQuestions,
    { q01: 'mastered', q14: 'mastered', q15: 'mastered' },
    'q01',
    () => 0,
  );
  assert.equal(allDone?.allMastered, true);
  assert.notEqual(allDone?.question.id, 'q01');
});

test('computeCompletionPercent handles zero and bounds', () => {
  assert.equal(computeCompletionPercent(0, 0), 0);
  assert.equal(computeCompletionPercent(12, 48), 25);
  assert.equal(computeCompletionPercent(60, 48), 100);
});

test('cleanTopicSubtitle removes raw photo filenames and redundant prefix', () => {
  assert.equal(
    cleanTopicSubtitle('МДК 01.01 | Источник: Лекция №5 (08.09.26), конспект тетради (62606.jpg)'),
    'Лекция №5 (08.09.26), конспект тетради',
  );
  assert.equal(
    cleanTopicSubtitle('МДК 01.01 | Источник: Тетрадь лабораторных работ (IMG20261222174814.jpg)'),
    'Тетрадь лабораторных работ',
  );
});

test('buildSequentialTopicNumbers assigns gapless 1..N numbers across category groups', () => {
  const grouped = groupTopicsByCategory(sampleTopics, [
    'Аппараты до 1 кВ и дуга',
    'Изоляция и трансформаторы',
    'Охрана труда',
  ]);
  const seq = buildSequentialTopicNumbers(grouped);
  assert.equal(seq.get('t02'), 1);
  assert.equal(seq.get('t18b'), 2);
  assert.equal(seq.get('t31'), 3);
});

test('matchesTopicType matches independent (СР) tags cleanly', () => {
  const srTopic: ExamTopic = {
    id: 't99',
    order: 99,
    title: 'Расчет',
    subtitle: 'СР 1',
    category: 'Практика',
    tags: ['СР 1'],
    isPriority: false,
    blocks: [],
  };
  const fullWordTopic: ExamTopic = {
    ...srTopic,
    id: 't100',
    tags: ['Самостоятельная'],
  };
  assert.equal(matchesTopicType(srTopic, 'independent'), true);
  assert.equal(matchesTopicType(fullWordTopic, 'independent'), true);
  assert.equal(matchesTopicType(sampleTopics[0], 'independent'), false);
});

test('extractTopicSections returns unique sections honoring orderedSections', () => {
  assert.deepEqual(extractTopicSections(sampleTopics), []);

  const singleSectionTopics: ExamTopic[] = [
    { ...sampleTopics[0], section: '  Механика ' },
    { ...sampleTopics[1], section: 'Механика' },
  ];
  assert.deepEqual(extractTopicSections(singleSectionTopics), ['Механика']);

  const multiTopics: ExamTopic[] = [
    { ...sampleTopics[0], section: 'Оптика' },
    { ...sampleTopics[1], section: 'Механика' },
    { ...sampleTopics[2], section: 'Термодинамика' },
    { ...sampleTopics[0], id: 't99', section: '  ' },
  ];
  assert.deepEqual(extractTopicSections(multiTopics), [
    'Оптика',
    'Механика',
    'Термодинамика',
  ]);
  assert.deepEqual(
    extractTopicSections(multiTopics, ['Электричество', 'Термодинамика', 'Механика']),
    ['Термодинамика', 'Механика', 'Оптика'],
  );
});
