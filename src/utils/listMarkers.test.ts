import assert from 'node:assert/strict';
import test from 'node:test';
import { formatListMarker, isOrderedListStyle, toRomanNumeral } from './listMarkers';

test('formatListMarker handles unordered markers', () => {
  assert.equal(formatListMarker('disc', 0), '•');
  assert.equal(formatListMarker('dash', 2), '-');
  assert.equal(formatListMarker('check', 1), '✓');
});

test('formatListMarker handles decimal and decimal-paren with custom start', () => {
  assert.equal(formatListMarker('decimal', 0), '1.');
  assert.equal(formatListMarker('decimal', 2, 5), '7.');
  assert.equal(formatListMarker('decimal-paren', 0, 3), '3)');
  assert.equal(formatListMarker('decimal-paren', 1, 3), '4)');
});

test('formatListMarker converts roman numerals accurately', () => {
  assert.equal(toRomanNumeral(1), 'I');
  assert.equal(toRomanNumeral(4), 'IV');
  assert.equal(toRomanNumeral(9), 'IX');
  assert.equal(toRomanNumeral(14), 'XIV');
  assert.equal(formatListMarker('roman', 0), 'I.');
  assert.equal(formatListMarker('roman', 3), 'IV.');
  assert.equal(formatListMarker('roman', 0, 9), 'IX.');
});

test('formatListMarker supports Russian and Latin alphabets including wrap-around', () => {
  assert.equal(formatListMarker('alpha-ru', 0), 'а)');
  assert.equal(formatListMarker('alpha-ru', 1), 'б)');
  assert.equal(formatListMarker('alpha-ru', 2, 3), 'д)');
  assert.equal(formatListMarker('alpha-en', 0), 'a)');
  assert.equal(formatListMarker('alpha-en', 25), 'z)');
  assert.equal(formatListMarker('alpha-en', 26), 'aa)');
});

test('isOrderedListStyle distinguishes numbered and bulleted styles', () => {
  assert.equal(isOrderedListStyle('decimal'), true);
  assert.equal(isOrderedListStyle('roman'), true);
  assert.equal(isOrderedListStyle('alpha-ru'), true);
  assert.equal(isOrderedListStyle('disc'), false);
  assert.equal(isOrderedListStyle('dash'), false);
  assert.equal(isOrderedListStyle('check'), false);
  assert.equal(isOrderedListStyle(undefined), false);
});
