import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractTrailingToken,
  findVerticalJumpTarget,
  listFocusOrder,
  mathTreeToTex,
  texToMathTree,
  unwrapStructureContaining,
  type MathNode,
} from './mathTree';

test('texToMathTree and mathTreeToTex round-trip Ohm law fraction', () => {
  const tree = texToMathTree('I = \\frac{U}{R}');
  const frac = tree.find((n) => n.type === 'frac');
  assert.ok(frac && frac.type === 'frac');
  assert.equal(mathTreeToTex(tree), 'I = \\frac{U}{R}');
});

test('texToMathTree parses Cyrillic subscripts and nested fraction into editable nodes', () => {
  const input = 'Z_{\\text{пет}} = Z_{\\text{п}} + \\frac{Z_{\\text{т}}}{3}';
  const tree = texToMathTree(input);
  assert.equal(tree.filter((n) => n.type === 'sub').length, 2);
  const frac = tree.find((n) => n.type === 'frac');
  assert.ok(frac && frac.type === 'frac');
  assert.ok(frac.num.some((n) => n.type === 'sub'));

  const out = mathTreeToTex(tree);
  assert.equal(out, 'Z_{\\text{пет}} = Z_{\\text{п}} + \\frac{Z_{\\text{т}}}{3}');
});

test('texToMathTree parses combined subscript and superscript in either order', () => {
  const treeA = texToMathTree('I_{\\text{кз}}^{(1)}');
  const ssA = treeA.find((n) => n.type === 'subsup');
  assert.ok(ssA && ssA.type === 'subsup');
  assert.equal(mathTreeToTex(treeA), 'I_{\\text{кз}}^{(1)}');

  const treeB = texToMathTree('I^2_R');
  const ssB = treeB.find((n) => n.type === 'subsup');
  assert.ok(ssB && ssB.type === 'subsup');
  assert.equal(mathTreeToTex(treeB), 'I_{R}^{2}');
});

test('texToMathTree parses square root, nth root, and adaptive parentheses', () => {
  const sqrtTree = texToMathTree('Z = \\sqrt{R^2 + X^2}');
  const sqrt = sqrtTree.find((n) => n.type === 'sqrt');
  assert.ok(sqrt && sqrt.type === 'sqrt');
  assert.equal(mathTreeToTex(sqrtTree), 'Z = \\sqrt{R^{2} + X^{2}}');

  const nthTree = texToMathTree('\\sqrt[3]{U \\cdot I}');
  assert.equal(mathTreeToTex(nthTree), '\\sqrt[3]{U \\cdot I}');

  const parenTree = texToMathTree('\\left(\\frac{a}{b}\\right)^{2}');
  const sup = parenTree.find((n) => n.type === 'sup');
  assert.ok(sup && sup.type === 'sup');
  assert.ok(sup.base.some((n) => n.type === 'paren'));
  assert.equal(mathTreeToTex(parenTree), '{\\left(\\frac{a}{b}\\right)}^{2}');
});

test('mathTreeToTex converts unicode math operators, greek letters, and Cyrillic text', () => {
  const nodes: MathNode[] = [
    { id: 't1', type: 'text', value: 'Δφ ≈ 2·π × 5 ≤ 10 ≥ 1 ≠ 0 ± 0.5 → Ω' },
  ];
  const tex = mathTreeToTex(nodes);
  assert.ok(tex.includes('\\Delta'));
  assert.ok(tex.includes('\\varphi'));
  assert.ok(tex.includes('\\approx'));
  assert.ok(tex.includes('\\cdot'));
  assert.ok(tex.includes('\\times'));
  assert.ok(tex.includes('\\le'));
  assert.ok(tex.includes('\\ge'));
  assert.ok(tex.includes('\\neq'));
  assert.ok(tex.includes('\\pm'));
  assert.ok(tex.includes('\\to'));
  assert.ok(tex.includes('\\Omega'));

  const cyrSub = texToMathTree('U_вн');
  assert.equal(mathTreeToTex(cyrSub), 'U_{\\text{вн}}');
});

test('mathTreeToTex uses \\square only for previewPlaceholders', () => {
  const emptyFrac: MathNode[] = [
    {
      id: 'f1',
      type: 'frac',
      num: [{ id: 'n1', type: 'text', value: '' }],
      den: [{ id: 'd1', type: 'text', value: '' }],
    },
  ];
  assert.equal(mathTreeToTex(emptyFrac, { previewPlaceholders: false }), '\\frac{}{}');
  assert.equal(mathTreeToTex(emptyFrac, { previewPlaceholders: true }), '\\frac{\\square}{\\square}');
});

test('extractTrailingToken isolates trailing token for smart insertion', () => {
  assert.deepEqual(extractTrailingToken('P = I'), { head: 'P = ', token: 'I' });
  assert.deepEqual(extractTrailingToken('Z'), { head: '', token: 'Z' });
  assert.deepEqual(extractTrailingToken('a + '), { head: 'a + ', token: '' });
});

test('listFocusOrder, vertical jump, and unwrapStructureContaining work smoothly', () => {
  const tree = texToMathTree('\\frac{U}{R}');
  const order = listFocusOrder(tree);
  assert.ok(order.length >= 4);

  const frac = tree.find((n) => n.type === 'frac');
  assert.ok(frac && frac.type === 'frac');
  const numId = frac.num[0].id;
  const denId = frac.den[0].id;

  assert.equal(findVerticalJumpTarget(tree, numId, 'down'), denId);
  assert.equal(findVerticalJumpTarget(tree, denId, 'up'), numId);

  const unwrapped = unwrapStructureContaining(tree, denId);
  assert.equal(unwrapped.changed, true);
  assert.equal(mathTreeToTex(unwrapped.nodes), 'U');
});
