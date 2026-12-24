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
});
