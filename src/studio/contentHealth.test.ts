import test from 'node:test';
import assert from 'node:assert/strict';
import type { ExamData } from '../types/exam';
import { analyzeDisciplineHealth, hasUnclosedDollarFormula } from './contentHealth';

test('hasUnclosedDollarFormula detects unclosed inline/display math and ignores escaped dollars', () => {
  assert.equal(hasUnclosedDollarFormula('Обычный текст без формул'), false);
  assert.equal(hasUnclosedDollarFormula('Формула $U = I \\cdot R$ корректна'), false);
  assert.equal(hasUnclosedDollarFormula('Блок $$E = mc^2$$ и $a + b$'), false);
  assert.equal(hasUnclosedDollarFormula('Цена \\$50 без формулы'), false);
  assert.equal(hasUnclosedDollarFormula('Ошибка $U = I \\cdot R без закрытия'), true);
  assert.equal(hasUnclosedDollarFormula('Незакрытая $$E = mc^2'), true);
});

test('analyzeDisciplineHealth flags empty topics, missing image fields, broken ticket links, duplicates, and unclosed math', () => {
  const sample: ExamData = {
    meta: {
      title: 'Тест',
      subtitle: '',
      teacher: '',
      totalQuestions: 2,
      totalTopics: 2,
      priorityTopicIds: [],
    },
    categories: ['Общее'],
    topics: [
      {
        id: 't-empty',
        order: 1,
        title: 'Пустая тема',
        subtitle: '',
        category: 'Общее',
        tags: [],
        isPriority: false,
        blocks: [{ type: 'p', text: '   ' }],
      },
      {
        id: 't-mixed',
        order: 2,
        title: 'Тема с проблемами',
        subtitle: '',
        category: 'Общее',
        tags: [],
        isPriority: false,
        blocks: [
          { type: 'p', text: 'Формула $I = U/R' },
          { type: 'p', text: '' },
          { type: 'image', src: '', alt: 'Без src' },
          { type: 'image', src: '/images/test/a.png', alt: '' },
        ],
      },
    ],
    questions: [
      {
        id: 'q-1',
        number: 1,
        title: 'Первый билет',
        category: 'Общее',
        isPriority: false,
        priorityTag: null,
        relatedTopicIds: ['missing-topic'],
      },
      {
        id: 'q-2',
        number: 1,
        title: 'Дубликат номера',
        category: 'Общее',
        isPriority: false,
        priorityTag: null,
        relatedTopicIds: ['t-mixed'],
      },
    ],
  };

  const report = analyzeDisciplineHealth(sample);
  const categories = report.issues.map((i) => i.category);
  assert.ok(categories.includes('empty-topic'));
  assert.ok(categories.includes('empty-paragraph'));
  assert.ok(categories.includes('image-missing-src'));
  assert.ok(categories.includes('image-missing-alt'));
  assert.ok(categories.includes('ticket-broken-topic'));
  assert.ok(categories.includes('ticket-empty-answer'));
  assert.ok(categories.includes('ticket-duplicate-number'));
  assert.ok(categories.includes('unclosed-formula'));
  assert.ok(report.errorCount > 0);
  assert.ok(report.warnCount > 0);
});
