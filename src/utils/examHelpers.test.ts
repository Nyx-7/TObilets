import test from 'node:test';
import assert from 'node:assert/strict';
import type { ExamQuestion, ExamTopic } from '../types/exam';
import {
  buildTopicToQuestionsMap,
  classifyTopicTag,
  computeCompletionPercent,
  extractTopicToc,
  filterQuestions,
  filterTopics,
  formatQuestionNumber,
  matchesTopicType,
  pickRandomQuestion,
  splitParagraphLeadNumber,
  splitParagraphPrefix,
} from './examHelpers';

const QUESTIONS: ExamQuestion[] = [
  {
    id: 'q01',
    number: 1,
    title: 'Вопрос 1',
    category: 'Категория 1',
    isPriority: false,
    priorityTag: null,
    relatedTopicIds: ['t1'],
  },
  {
    id: 'q02',
    number: 2,
    title: 'Вопрос 2',
    category: 'Категория 2',
    isPriority: true,
    priorityTag: 'Доп. вопрос',
    relatedTopicIds: ['t1', 't2'],
  },
];

const TOPICS: ExamTopic[] = [
  {
    id: 't1',
    order: 1,
    title: 'Тема лекция',
    subtitle: 'Лк 1',
    category: 'Категория 1',
    tags: ['Лк 1', 'ПР 2'],
    isPriority: false,
    blocks: [
      { type: 'h1', text: 'Раздел 1' },
      { type: 'p', text: 'Цель работы: изучить' },
      { type: 'h2', text: 'Подраздел' },
    ],
  },
  {
    id: 't2',
    order: 2,
    title: 'Лабораторная работа',
    subtitle: 'ЛР 2',
    category: 'Категория 2',
    tags: ['ЛР 2', 'Приоритет'],
    isPriority: true,
    blocks: [],
  },
  {
    id: 't3',
    order: 3,
    title: 'Шпаргалка',
    subtitle: 'Доп',
    category: 'Категория 2',
    tags: ['Шпаргалка', 'Приоритет'],
    isPriority: true,
    blocks: [],
  },
];

test('formatQuestionNumber pads single digits', () => {
  assert.equal(formatQuestionNumber(1), '#01');
  assert.equal(formatQuestionNumber(14), '#14');
  assert.equal(formatQuestionNumber(102), '#102');
});

test('classifyTopicTag maps Russian exam tags accurately', () => {
  assert.equal(classifyTopicTag('Лк 12'), 'lecture');
  assert.equal(classifyTopicTag('Лекция'), 'lecture');
  assert.equal(classifyTopicTag('ПР 11'), 'practice');
  assert.equal(classifyTopicTag('ЛР 2'), 'lab');
  assert.equal(classifyTopicTag('Приоритет'), 'priority');
  assert.equal(classifyTopicTag('Шпаргалка'), 'notes');
});

test('matchesTopicType and filterTopics filter accurately', () => {
  assert.equal(matchesTopicType(TOPICS[0], 'lecture'), true);
  assert.equal(matchesTopicType(TOPICS[0], 'practice'), true);
  assert.equal(matchesTopicType(TOPICS[0], 'lab'), false);
  assert.equal(filterTopics(TOPICS, { category: 'all', typeFilter: 'lab' }).length, 1);
  assert.equal(filterTopics(TOPICS, { category: 'Категория 2', typeFilter: 'notes' }).length, 1);
  assert.equal(filterTopics(TOPICS, { category: 'all', typeFilter: 'priority' }).length, 2);
});

test('filterQuestions combines category, priority, and status', () => {
  const learned = new Set(['q01']);
  assert.equal(
    filterQuestions(QUESTIONS, { category: 'all', priorityOnly: false, status: 'learned', learnedSet: learned })
      .length,
    1,
  );
  assert.equal(
    filterQuestions(QUESTIONS, { category: 'all', priorityOnly: true, status: 'unlearned', learnedSet: learned })
      .length,
    1,
  );
  assert.equal(
    filterQuestions(QUESTIONS, { category: 'Категория 1', priorityOnly: true, status: 'all', learnedSet: learned })
      .length,
    0,
  );
});

test('buildTopicToQuestionsMap creates reverse backlinks', () => {
  const map = buildTopicToQuestionsMap(QUESTIONS);
  assert.deepEqual(
    map.get('t1')?.map((q) => q.id),
    ['q01', 'q02'],
  );
  assert.deepEqual(
    map.get('t2')?.map((q) => q.id),
    ['q02'],
  );
});

test('extractTopicToc returns h1 and h2 items with unique ids', () => {
  const toc = extractTopicToc(TOPICS[0].blocks, 't1');
  assert.equal(toc.length, 2);
  assert.equal(toc[0].level, 1);
  assert.equal(toc[1].level, 2);
  assert.notEqual(toc[0].id, toc[1].id);
});

test('splitParagraphPrefix and splitParagraphLeadNumber parse formatted paragraphs', () => {
  assert.deepEqual(splitParagraphPrefix('Цель работы: изучить ТТ.'), {
    prefix: 'Цель работы:',
    rest: ' изучить ТТ.',
  });
  assert.equal(splitParagraphPrefix('Обычный абзац'), null);

  assert.deepEqual(splitParagraphLeadNumber('1. Первый пункт'), {
    marker: '1.',
    rest: 'Первый пункт',
  });
  assert.deepEqual(splitParagraphLeadNumber('• Элемент списка'), {
    marker: '•',
    rest: 'Элемент списка',
  });
  assert.equal(splitParagraphLeadNumber('Текст без номера'), null);
});

test('pickRandomQuestion prefers unlearned and reports allLearned', () => {
  const partial = pickRandomQuestion(QUESTIONS, new Set(['q01']), undefined, () => 0);
  assert.equal(partial?.question.id, 'q02');
  assert.equal(partial?.allLearned, false);

  const all = pickRandomQuestion(QUESTIONS, new Set(['q01', 'q02']), 'q01', () => 0);
  assert.equal(all?.question.id, 'q02');
  assert.equal(all?.allLearned, true);
});

test('computeCompletionPercent handles zero and bounds', () => {
  assert.equal(computeCompletionPercent(0, 0), 0);
  assert.equal(computeCompletionPercent(12, 48), 25);
  assert.equal(computeCompletionPercent(50, 48), 100);
});
