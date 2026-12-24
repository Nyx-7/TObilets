import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseImportedContent, parseMarkdownToBlocks } from './contentImporter.ts';

describe('contentImporter', () => {
  it('parses markdown headings, paragraphs, lists, and formulas', () => {
    const md = [
      '# Закон Ома',
      '',
      'Сила тока прямо пропорциональна напряжению',
      'на участке цепи.',
      '',
      '## Формула',
      '$$',
      'I = \\frac{U}{R}',
      '$$',
      '',
      '- I - сила тока, А',
      '- U - напряжение, В',
      '* R - сопротивление, Ом',
      '',
      '$$P = U \\cdot I$$',
    ].join('\n');

    const blocks = parseMarkdownToBlocks(md);
    assert.deepStrictEqual(blocks, [
      { type: 'h1', text: 'Закон Ома' },
      { type: 'p', text: 'Сила тока прямо пропорциональна напряжению на участке цепи.' },
      { type: 'h2', text: 'Формула' },
      { type: 'formula', tex: 'I = \\frac{U}{R}' },
      { type: 'ul', items: ['I - сила тока, А', 'U - напряжение, В', 'R - сопротивление, Ом'] },
      { type: 'formula', tex: 'P = U \\cdot I' },
    ]);
  });

  it('imports JSON ContentBlock[] array and skips invalid entries', () => {
    const json = JSON.stringify([
      { type: 'h2', text: 'Раздел' },
      { type: 'unknown', text: 'bad' },
      { type: 'formula', tex: 'E = mc^2', caption: 'Энергия' },
    ]);
    const res = parseImportedContent(json);
    assert.equal(res.format, 'json-blocks');
    assert.equal(res.blocks.length, 2);
    assert.equal(res.warnings.length, 1);
    assert.deepStrictEqual(res.blocks[1], { type: 'formula', tex: 'E = mc^2', caption: 'Энергия' });
  });

  it('imports fenced JSON ExamTopic with metadata', () => {
    const raw = '```json\n' + JSON.stringify({
      id: 't99',
      title: 'Новая тема',
      subtitle: 'Короткое описание',
      category: 'Электротехника',
      kind: 'lecture',
      section: 'Раздел 1',
      tags: ['ток', 'закон'],
      blocks: [
        { type: 'p', text: 'Текст лекции с $U = IR$.' },
        { type: 'table', headers: ['Параметр', 'Ед.'], rows: [['I', 'А']] },
      ],
    }) + '\n```';

    const res = parseImportedContent(raw);
    assert.equal(res.format, 'json-topic');
    assert.equal(res.topicMeta?.id, 't99');
    assert.equal(res.topicMeta?.title, 'Новая тема');
    assert.equal(res.topicMeta?.kind, 'lecture');
    assert.equal(res.topicMeta?.section, 'Раздел 1');
    assert.deepStrictEqual(res.blocks[1], { type: 'table', headers: ['Параметр', 'Ед.'], rows: [['I', 'А']] });
  });

  it('returns warning on empty input', () => {
    const res = parseImportedContent('   ');
    assert.equal(res.blocks.length, 0);
    assert.equal(res.warnings.length, 1);
  });

  it('falls back to markdown on malformed JSON', () => {
    const res = parseImportedContent('{broken json\n# Заголовок');
    assert.equal(res.format, 'markdown');
    assert.equal(res.warnings.length, 1);
    assert.ok(res.blocks.some((b) => b.type === 'h1' && b.text === 'Заголовок'));
  });

  it('parses markdown tables with formulas, escaped pipes, and strict column alignment', () => {
    const md = [
      'Вводный абзац',
      '| Величина | Обозначение | Примечание |',
      '| --- | :---: | ---: |',
      '| Сила тока | $I$ | Модуль \\|I\\| |',
      '| Напряжение | $U$ |',
      '| Сопротивление | $R$ | Ом | лишняя колонка |',
    ].join('\n');

    const blocks = parseMarkdownToBlocks(md);
    assert.deepStrictEqual(blocks, [
      { type: 'p', text: 'Вводный абзац' },
      {
        type: 'table',
        headers: ['Величина', 'Обозначение', 'Примечание'],
        rows: [
          ['Сила тока', '$I$', 'Модуль |I|'],
          ['Напряжение', '$U$', ''],
          ['Сопротивление', '$R$', 'Ом'],
        ],
      },
    ]);
  });

  it('parses markdown tables without outer pipes', () => {
    const md = ['A | B', '--- | ---', '1 | 2'].join('\n');
    const blocks = parseMarkdownToBlocks(md);
    assert.deepStrictEqual(blocks, [
      { type: 'table', headers: ['A', 'B'], rows: [['1', '2']] },
    ]);
  });

  it('parses ### headings and ordered lists (1. and 1)) with custom start', () => {
    const md = [
      'Абзац перед списком',
      '### Подзаголовок третьего уровня',
      '1. Первый шаг',
      '2. Второй шаг',
      'Абзац перед вторым списком',
      '3) Третий пункт',
      '4) Четвёртый пункт',
    ].join('\n');

    const blocks = parseMarkdownToBlocks(md);
    assert.deepStrictEqual(blocks, [
      { type: 'p', text: 'Абзац перед списком' },
      { type: 'h2', text: 'Подзаголовок третьего уровня' },
      { type: 'ul', items: ['Первый шаг', 'Второй шаг'], listStyle: 'decimal' },
      { type: 'p', text: 'Абзац перед вторым списком' },
      { type: 'ul', items: ['Третий пункт', 'Четвёртый пункт'], listStyle: 'decimal-paren', start: 3 },
    ]);
  });

  it('preserves listStyle, start, widthPercent, align, and layout during JSON sanitize', () => {
    const json = JSON.stringify([
      { type: 'ul', items: ['a', 'b'], listStyle: 'alpha-ru', start: 2 },
      {
        type: 'image',
        src: '/images/test.webp',
        alt: 'Схема',
        widthPercent: 60,
        align: 'center',
        layout: 'float-left',
      },
    ]);
    const res = parseImportedContent(json);
    assert.equal(res.format, 'json-blocks');
    assert.deepStrictEqual(res.blocks, [
      { type: 'ul', items: ['a', 'b'], listStyle: 'alpha-ru', start: 2 },
      {
        type: 'image',
        src: '/images/test.webp',
        alt: 'Схема',
        widthPercent: 60,
        align: 'center',
        layout: 'float-left',
      },
    ]);
  });
});
