import assert from 'node:assert/strict';
import test from 'node:test';
import { parseInlineMath } from './mathParser';

test('plain text without dollar returns single text segment', () => {
  assert.deepEqual(parseInlineMath('Обычный текст без формул'), [
    { type: 'text', value: 'Обычный текст без формул' },
  ]);
});

test('single inline formula with surrounding text and punctuation', () => {
  assert.deepEqual(parseInlineMath('Сопротивление ($Z_{\\text{пет}}$), Ом.'), [
    { type: 'text', value: 'Сопротивление (' },
    { type: 'math', tex: 'Z_{\\text{пет}}' },
    { type: 'text', value: '), Ом.' },
  ]);
});

test('multiple inline formulas in one sentence', () => {
  assert.deepEqual(parseInlineMath('Если $U = 220$ В и $I = 10$ А, то $R = 22$ Ом'), [
    { type: 'text', value: 'Если ' },
    { type: 'math', tex: 'U = 220' },
    { type: 'text', value: ' В и ' },
    { type: 'math', tex: 'I = 10' },
    { type: 'text', value: ' А, то ' },
    { type: 'math', tex: 'R = 22' },
    { type: 'text', value: ' Ом' },
  ]);
});

test('escaped dollar stays literal text', () => {
  assert.deepEqual(parseInlineMath('Цена \\$100 и формула $a + b$'), [
    { type: 'text', value: 'Цена $100 и формула ' },
    { type: 'math', tex: 'a + b' },
  ]);
});

test('escaped dollar inside math does not close early', () => {
  assert.deepEqual(parseInlineMath('Пример $\\$x + 1$ готов'), [
    { type: 'text', value: 'Пример ' },
    { type: 'math', tex: '\\$x + 1' },
    { type: 'text', value: ' готов' },
  ]);
});

test('unclosed dollar stays plain text', () => {
  assert.deepEqual(parseInlineMath('Формула $a + b без закрытия'), [
    { type: 'text', value: 'Формула $a + b без закрытия' },
  ]);
});

test('currency and whitespace-bounded dollars stay plain text', () => {
  assert.deepEqual(parseInlineMath('Цена $100 и $200, также $ 50 $ и 50$'), [
    { type: 'text', value: 'Цена $100 и $200, также $ 50 $ и 50$' },
  ]);
});

test('empty double dollar stays literal text', () => {
  assert.deepEqual(parseInlineMath('Символы $$ в тексте'), [
    { type: 'text', value: 'Символы $$ в тексте' },
  ]);
});

test('inline math does not span across newlines', () => {
  assert.deepEqual(parseInlineMath('Строка $1\nстрока $2'), [
    { type: 'text', value: 'Строка $1\nстрока $2' },
  ]);
});

test('adjacent closing dollar followed by digit stays plain text', () => {
  assert.deepEqual(parseInlineMath('$10+$20'), [
    { type: 'text', value: '$10+$20' },
  ]);
});

test('padded inline math with explicit math signs trims whitespace and renders', () => {
  assert.deepEqual(parseInlineMath('Формула $ I = \\frac{U}{R} $ для цепи'), [
    { type: 'text', value: 'Формула ' },
    { type: 'math', tex: 'I = \\frac{U}{R}' },
    { type: 'text', value: ' для цепи' },
  ]);
  assert.deepEqual(parseInlineMath('Здесь $ a_{1} $ и $ x^2 $'), [
    { type: 'text', value: 'Здесь ' },
    { type: 'math', tex: 'a_{1}' },
    { type: 'text', value: ' и ' },
    { type: 'math', tex: 'x^2' },
  ]);
});

test('padded inline dollar without math signs remains plain text', () => {
  assert.deepEqual(parseInlineMath('Оплата $ 100 $ или $ привет $'), [
    { type: 'text', value: 'Оплата $ 100 $ или $ привет $' },
  ]);
});
