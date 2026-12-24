import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatSubscriptTex,
  normalizeUserTex,
  transliterateTitleToId,
} from './mathFormulaHelper';

test('normalizeUserTex fixes forward-slash command typos without breaking fractions', () => {
  assert.equal(normalizeUserTex('/frac{I}{B}'), '\\frac{I}{B}');
  assert.equal(normalizeUserTex('I = /frac{U}{R} + /sqrt{x} /cdot /Delta t'), 'I = \\frac{U}{R} + \\sqrt{x} \\cdot \\Delta t');
  assert.equal(normalizeUserTex('v = 10 m/s'), 'v = 10 m/s');
  assert.equal(normalizeUserTex('/pm 5 /approx /pi /Omega /varphi'), '\\pm 5 \\approx \\pi \\Omega \\varphi');
  assert.equal(normalizeUserTex('a /le b /ge c /neq d'), 'a \\le b \\ge c \\neq d');
});

test('normalizeUserTex wraps bare Cyrillic subscripts safely without double wrapping', () => {
  assert.equal(normalizeUserTex('Z_пет'), 'Z_{\\text{пет}}');
  assert.equal(normalizeUserTex('I_{ном}'), 'I_{\\text{ном}}');
  assert.equal(normalizeUserTex('I_{\\text{ном}}'), 'I_{\\text{ном}}');
  assert.equal(normalizeUserTex('K = /frac{U_вн}{U_{нн}}'), 'K = \\frac{U_{\\text{вн}}}{U_{\\text{нн}}}');
  assert.equal(normalizeUserTex('R_{1} + R_{\\text{кз}}'), 'R_{1} + R_{\\text{кз}}');
});

test('formatSubscriptTex auto-wraps Cyrillic subscripts', () => {
  assert.equal(formatSubscriptTex('I', 'ном'), 'I_{\\text{ном}}');
  assert.equal(formatSubscriptTex('R', '1'), 'R_{1}');
});

test('transliterateTitleToId converts Cyrillic titles into valid discipline slugs', () => {
  assert.equal(transliterateTitleToId('Физика'), 'fizika');
  assert.equal(transliterateTitleToId('Теория музыки'), 'teoriya-muzyki');
  assert.equal(transliterateTitleToId('ОП.09 - Охрана труда!'), 'op-09-ohrana-truda');
  assert.equal(transliterateTitleToId('Щиты и схемы'), 'schity-i-shemy');
});
