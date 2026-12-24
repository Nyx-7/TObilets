import { normalizeUserTex } from '../utils/mathFormulaHelper';

export type MathNode =
  | { id: string; type: 'text'; value: string }
  | { id: string; type: 'frac'; num: MathNode[]; den: MathNode[] }
  | { id: string; type: 'sup'; base: MathNode[]; exp: MathNode[] }
  | { id: string; type: 'sub'; base: MathNode[]; sub: MathNode[] }
  | { id: string; type: 'subsup'; base: MathNode[]; sub: MathNode[]; sup: MathNode[] }
  | { id: string; type: 'sqrt'; body: MathNode[]; index?: MathNode[] }
  | { id: string; type: 'paren'; body: MathNode[] };

export type SlotKey = 'num' | 'den' | 'base' | 'exp' | 'sub' | 'sup' | 'body' | 'index';

export interface MathTreeToTexOptions {
  previewPlaceholders?: boolean;
}

let idCounter = 0;

export function nextMathNodeId(prefix = 'm'): string {
  idCounter += 1;
  return `${prefix}${idCounter.toString(36)}`;
}

export function createTextNode(value = '', id = nextMathNodeId('t')): Extract<MathNode, { type: 'text' }> {
  return { id, type: 'text', value };
}

export function createEmptySlot(): MathNode[] {
  return [createTextNode('')];
}

const CYRILLIC_RE = /[а-яА-ЯёЁ]/;
const CYRILLIC_RUN_RE = /[а-яА-ЯёЁ][а-яА-ЯёЁ0-9.\-]*/g;

const UNICODE_TO_TEX: Array<[string, string]> = [
  ['·', '\\cdot'],
  ['×', '\\times'],
  ['±', '\\pm'],
  ['≈', '\\approx'],
  ['≠', '\\neq'],
  ['≤', '\\le'],
  ['≥', '\\ge'],
  ['→', '\\to'],
  ['∞', '\\infty'],
  ['φ', '\\varphi'],
  ['Δ', '\\Delta'],
  ['Ω', '\\Omega'],
  ['π', '\\pi'],
  ['α', '\\alpha'],
  ['β', '\\beta'],
  ['γ', '\\gamma'],
  ['ω', '\\omega'],
  ['λ', '\\lambda'],
  ['μ', '\\mu'],
  ['ρ', '\\rho'],
  ['η', '\\eta'],
  ['Σ', '\\sum'],
];

const TEX_TO_UNICODE: Array<[string, string]> = [
  ['\\varphi', 'φ'],
  ['\\cdot', '·'],
  ['\\times', '×'],
  ['\\approx', '≈'],
  ['\\neq', '≠'],
  ['\\leq', '≤'],
  ['\\geq', '≥'],
  ['\\le', '≤'],
  ['\\ge', '≥'],
  ['\\pm', '±'],
  ['\\to', '→'],
  ['\\infty', '∞'],
  ['\\Delta', 'Δ'],
  ['\\Omega', 'Ω'],
  ['\\alpha', 'α'],
  ['\\beta', 'β'],
  ['\\gamma', 'γ'],
  ['\\omega', 'ω'],
  ['\\lambda', 'λ'],
  ['\\mu', 'μ'],
  ['\\rho', 'ρ'],
  ['\\eta', 'η'],
  ['\\pi', 'π'],
  ['\\sum', 'Σ'],
  ['\\%', '%'],
];

const UNICODE_TO_TEX_MAP = new Map<string, string>(UNICODE_TO_TEX);

function encodePlainTextSegment(raw: string): string {
  if (!raw) return '';

  let out = '';
  let i = 0;

  while (i < raw.length) {
    // Preserve already written \command or \text{...}
    if (raw.startsWith('\\text{', i)) {
      const close = findMatchingBrace(raw, i + 5);
      if (close >= 0) {
        out += raw.slice(i, close + 1);
        i = close + 1;
        continue;
      }
    }
    if (raw[i] === '\\' && raw[i + 1] && /[a-zA-Z%]/.test(raw[i + 1])) {
      let j = i + 1;
      if (raw[j] === '%') {
        j += 1;
      } else {
        while (j < raw.length && /[a-zA-Z]/.test(raw[j])) j += 1;
      }
      out += raw.slice(i, j);
      i = j;
      continue;
    }

    const ch = raw[i];
    if (ch === '%') {
      out += '\\%';
      i += 1;
      continue;
    }

    const texCmd = UNICODE_TO_TEX_MAP.get(ch);
    if (texCmd) {
      const nextCh = raw[i + 1];
      const needsSpace = nextCh !== undefined && /[a-zA-Z]/.test(nextCh);
      const isOperator =
        texCmd === '\\cdot' ||
        texCmd === '\\times' ||
        texCmd === '\\pm' ||
        texCmd === '\\approx' ||
        texCmd === '\\neq' ||
        texCmd === '\\le' ||
        texCmd === '\\ge' ||
        texCmd === '\\to';
      if (isOperator) {
        const prevChar = out.length > 0 ? out[out.length - 1] : '';
        const prefix = prevChar && !/\s/.test(prevChar) && prevChar !== '{' ? ' ' : '';
        const suffix = nextCh !== undefined && !/\s/.test(nextCh) ? ' ' : needsSpace ? ' ' : '';
        out += `${prefix}${texCmd}${suffix}`;
      } else {
        out += needsSpace ? `${texCmd} ` : texCmd;
      }
      i += 1;
      continue;
    }

    if (CYRILLIC_RE.test(ch)) {
      CYRILLIC_RUN_RE.lastIndex = i;
      const match = CYRILLIC_RUN_RE.exec(raw);
      if (match && match.index === i) {
        out += `\\text{${match[0]}}`;
        i += match[0].length;
        continue;
      }
    }

    out += ch;
    i += 1;
  }

  return out;
}

function slotToTex(nodes: MathNode[] | undefined, previewPlaceholders: boolean): string {
  if (!nodes || nodes.length === 0) {
    return previewPlaceholders ? '\\square' : '';
  }
  const inner = mathTreeToTex(nodes, { previewPlaceholders }).trim();
  if (!inner) {
    return previewPlaceholders ? '\\square' : '';
  }
  return inner;
}

function formatBaseTex(nodes: MathNode[], previewPlaceholders: boolean): string {
  const inner = slotToTex(nodes, previewPlaceholders);
  if (!inner) return previewPlaceholders ? '\\square' : '';
  // Wrap compound bases in braces only when needed for LaTeX script precedence
  if (
    inner.length === 1 ||
    /^\\[a-zA-Z]+$/.test(inner) ||
    /^\\text\{[^{}]*\}$/.test(inner) ||
    /^\\square$/.test(inner)
  ) {
    return inner;
  }
  return `{${inner}}`;
}

/**
 * Converts a visual MathNode tree into valid LaTeX.
 * When previewPlaceholders=true, empty slots render as \square for clear WYSIWYG preview.
 */
export function mathTreeToTex(nodes: MathNode[], options: MathTreeToTexOptions = {}): string {
  const preview = Boolean(options.previewPlaceholders);
  let out = '';

  for (const node of nodes) {
    switch (node.type) {
      case 'text': {
        out += encodePlainTextSegment(node.value);
        break;
      }
      case 'frac': {
        const num = slotToTex(node.num, preview);
        const den = slotToTex(node.den, preview);
        out += `\\frac{${num}}{${den}}`;
        break;
      }
      case 'sup': {
        const base = formatBaseTex(node.base, preview);
        const exp = slotToTex(node.exp, preview);
        out += `${base}^{${exp}}`;
        break;
      }
      case 'sub': {
        const base = formatBaseTex(node.base, preview);
        const sub = slotToTex(node.sub, preview);
        out += `${base}_{${sub}}`;
        break;
      }
      case 'subsup': {
        const base = formatBaseTex(node.base, preview);
        const sub = slotToTex(node.sub, preview);
        const sup = slotToTex(node.sup, preview);
        out += `${base}_{${sub}}^{${sup}}`;
        break;
      }
      case 'sqrt': {
        const body = slotToTex(node.body, preview);
        if (node.index !== undefined) {
          const idx = slotToTex(node.index, false);
          if (idx) {
            out += `\\sqrt[${idx}]{${body}}`;
          } else {
            out += `\\sqrt{${body}}`;
          }
        } else {
          out += `\\sqrt{${body}}`;
        }
        break;
      }
      case 'paren': {
        const body = slotToTex(node.body, preview);
        out += `\\left(${body}\\right)`;
        break;
      }
    }
  }

  return out;
}

function findMatchingBrace(input: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findMatchingBracket(input: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findMatchingLeftRightParen(input: string, startAfterLeft: number): number {
  let depth = 1;
  let i = startAfterLeft;
  while (i < input.length) {
    if (input.startsWith('\\left(', i)) {
      depth += 1;
      i += 6;
      continue;
    }
    if (input.startsWith('\\right)', i)) {
      depth -= 1;
      if (depth === 0) return i;
      i += 7;
      continue;
    }
    if (input[i] === '\\') {
      i += 2;
      continue;
    }
    i += 1;
  }
  return -1;
}

function readScriptArg(input: string, startIdx: number): { content: string; nextIdx: number } {
  let i = startIdx;
  while (i < input.length && input[i] === ' ') i += 1;
  if (i >= input.length) return { content: '', nextIdx: i };

  if (input[i] === '{') {
    const close = findMatchingBrace(input, i);
    if (close >= 0) {
      return { content: input.slice(i + 1, close), nextIdx: close + 1 };
    }
    return { content: input.slice(i + 1), nextIdx: input.length };
  }

  if (input[i] === '\\') {
    if (input.startsWith('\\text{', i)) {
      const close = findMatchingBrace(input, i + 5);
      if (close >= 0) {
        return { content: input.slice(i, close + 1), nextIdx: close + 1 };
      }
    }
    let j = i + 1;
    while (j < input.length && /[a-zA-Z]/.test(input[j])) j += 1;
    if (j === i + 1 && j < input.length) j += 1;
    return { content: input.slice(i, j), nextIdx: j };
  }

  return { content: input[i], nextIdx: i + 1 };
}

/**
 * Splits a text string into { head, token } where token is the last variable/number/symbol
 * right before cursor (used for smart insertion of frac, sup, sub, subsup).
 */
export function extractTrailingToken(text: string): { head: string; token: string } {
  const trimmedEnd = text.replace(/ +$/, '');
  if (!trimmedEnd) return { head: text, token: '' };

  const match = /^(.*?)([a-zA-Zа-яА-ЯёЁ0-9φΔΩπαβγωςλμρηΣ∞]+)$/.exec(trimmedEnd);
  if (!match) return { head: text, token: '' };

  const rawToken = match[2];
  // If user typed something like "P = I", take only "I"
  // If user typed a multi-char word like "sin" or "U1", keep it intact as token
  return {
    head: match[1],
    token: rawToken,
  };
}

function appendText(nodes: MathNode[], chunk: string): void {
  if (!chunk) return;
  const last = nodes[nodes.length - 1];
  if (last && last.type === 'text') {
    last.value += chunk;
  } else {
    nodes.push(createTextNode(chunk));
  }
}

function popTrailingBase(nodes: MathNode[]): MathNode[] {
  const last = nodes[nodes.length - 1];
  if (!last) return createEmptySlot();

  if (last.type !== 'text') {
    nodes.pop();
    return [last];
  }

  const { head, token } = extractTrailingToken(last.value);
  if (!token) return createEmptySlot();

  if (head) {
    last.value = head;
  } else {
    nodes.pop();
  }
  return [createTextNode(token)];
}

/**
 * Ensures every node list starts and ends cleanly for editing (no missing inputs).
 */
export function ensureEditableNodes(rawNodes: MathNode[]): MathNode[] {
  const result: MathNode[] = [];
  for (const node of rawNodes) {
    if (node.type === 'text') {
      const prev = result[result.length - 1];
      if (prev && prev.type === 'text') {
        prev.value += node.value;
      } else {
        result.push(node);
      }
      continue;
    }

    // Ensure there is always a text node before and after each structural node
    // so users can click before/after fractions, powers, etc.
    const prev = result[result.length - 1];
    if (!prev || prev.type !== 'text') {
      result.push(createTextNode(''));
    }

    switch (node.type) {
      case 'frac':
        result.push({
          ...node,
          num: ensureEditableNodes(node.num),
          den: ensureEditableNodes(node.den),
        });
        break;
      case 'sup':
        result.push({
          ...node,
          base: ensureEditableNodes(node.base),
          exp: ensureEditableNodes(node.exp),
        });
        break;
      case 'sub':
        result.push({
          ...node,
          base: ensureEditableNodes(node.base),
          sub: ensureEditableNodes(node.sub),
        });
        break;
      case 'subsup':
        result.push({
          ...node,
          base: ensureEditableNodes(node.base),
          sub: ensureEditableNodes(node.sub),
          sup: ensureEditableNodes(node.sup),
        });
        break;
      case 'sqrt':
        result.push({
          ...node,
          body: ensureEditableNodes(node.body),
          ...(node.index !== undefined ? { index: ensureEditableNodes(node.index) } : {}),
        });
        break;
      case 'paren':
        result.push({
          ...node,
          body: ensureEditableNodes(node.body),
        });
        break;
    }
  }

  if (result.length === 0) {
    return [createTextNode('')];
  }
  if (result[result.length - 1].type !== 'text') {
    result.push(createTextNode(''));
  }
  return result;
}

function parseTexSegment(input: string): MathNode[] {
  const nodes: MathNode[] = [];
  let i = 0;

  while (i < input.length) {
    // \frac{num}{den}, \dfrac, \tfrac
    if (
      input.startsWith('\\frac', i) ||
      input.startsWith('\\dfrac', i) ||
      input.startsWith('\\tfrac', i)
    ) {
      const cmdLen = input.startsWith('\\frac', i) ? 5 : 6;
      const numArg = readScriptArg(input, i + cmdLen);
      const denArg = readScriptArg(input, numArg.nextIdx);
      nodes.push({
        id: nextMathNodeId('f'),
        type: 'frac',
        num: ensureEditableNodes(parseTexSegment(numArg.content)),
        den: ensureEditableNodes(parseTexSegment(denArg.content)),
      });
      i = denArg.nextIdx;
      continue;
    }

    // \sqrt[index]{body} or \sqrt{body}
    if (input.startsWith('\\sqrt', i)) {
      let j = i + 5;
      while (j < input.length && input[j] === ' ') j += 1;
      let indexNodes: MathNode[] | undefined;
      if (input[j] === '[') {
        const closeBracket = findMatchingBracket(input, j);
        if (closeBracket >= 0) {
          indexNodes = ensureEditableNodes(parseTexSegment(input.slice(j + 1, closeBracket)));
          j = closeBracket + 1;
        }
      }
      const bodyArg = readScriptArg(input, j);
      nodes.push({
        id: nextMathNodeId('r'),
        type: 'sqrt',
        body: ensureEditableNodes(parseTexSegment(bodyArg.content)),
        ...(indexNodes ? { index: indexNodes } : {}),
      });
      i = bodyArg.nextIdx;
      continue;
    }

    // \left( ... \right)
    if (input.startsWith('\\left(', i)) {
      const closeIdx = findMatchingLeftRightParen(input, i + 6);
      if (closeIdx >= 0) {
        const inner = input.slice(i + 6, closeIdx);
        nodes.push({
          id: nextMathNodeId('p'),
          type: 'paren',
          body: ensureEditableNodes(parseTexSegment(inner)),
        });
        i = closeIdx + 7;
        continue;
      }
    }

    // \text{...} -> plain text inside text slot
    if (input.startsWith('\\text{', i)) {
      const close = findMatchingBrace(input, i + 5);
      if (close >= 0) {
        appendText(nodes, input.slice(i + 6, close));
        i = close + 1;
        continue;
      }
    }

    // Explicit space command \; \, \quad -> single space
    if (
      input.startsWith('\\;', i) ||
      input.startsWith('\\,', i) ||
      input.startsWith('\\ ', i)
    ) {
      appendText(nodes, ' ');
      i += 2;
      continue;
    }

    // Subscript / Superscript (including combined sub+sup in either order)
    if (input[i] === '_' || input[i] === '^') {
      const firstKind = input[i];
      const firstArg = readScriptArg(input, i + 1);
      let nextIdx = firstArg.nextIdx;
      while (nextIdx < input.length && input[nextIdx] === ' ') nextIdx += 1;

      const base = popTrailingBase(nodes);

      if (input[nextIdx] === '_' || input[nextIdx] === '^') {
        const secondKind = input[nextIdx];
        if (secondKind !== firstKind) {
          const secondArg = readScriptArg(input, nextIdx + 1);
          const subRaw = firstKind === '_' ? firstArg.content : secondArg.content;
          const supRaw = firstKind === '^' ? firstArg.content : secondArg.content;
          nodes.push({
            id: nextMathNodeId('ss'),
            type: 'subsup',
            base: ensureEditableNodes(base),
            sub: ensureEditableNodes(parseTexSegment(subRaw)),
            sup: ensureEditableNodes(parseTexSegment(supRaw)),
          });
          i = secondArg.nextIdx;
          continue;
        }
      }

      if (firstKind === '_') {
        nodes.push({
          id: nextMathNodeId('sb'),
          type: 'sub',
          base: ensureEditableNodes(base),
          sub: ensureEditableNodes(parseTexSegment(firstArg.content)),
        });
      } else {
        nodes.push({
          id: nextMathNodeId('sp'),
          type: 'sup',
          base: ensureEditableNodes(base),
          exp: ensureEditableNodes(parseTexSegment(firstArg.content)),
        });
      }
      i = firstArg.nextIdx;
      continue;
    }

    // Standalone braced group directly before ^ or _ (e.g. {I}^2 or {a+b}_{1})
    if (input[i] === '{') {
      const close = findMatchingBrace(input, i);
      if (close >= 0) {
        let peek = close + 1;
        while (peek < input.length && input[peek] === ' ') peek += 1;
        const inner = input.slice(i + 1, close);
        if (input[peek] === '_' || input[peek] === '^') {
          const firstKind = input[peek];
          const firstArg = readScriptArg(input, peek + 1);
          let nextIdx = firstArg.nextIdx;
          while (nextIdx < input.length && input[nextIdx] === ' ') nextIdx += 1;
          const base = ensureEditableNodes(parseTexSegment(inner));

          if ((input[nextIdx] === '_' || input[nextIdx] === '^') && input[nextIdx] !== firstKind) {
            const secondArg = readScriptArg(input, nextIdx + 1);
            const subRaw = firstKind === '_' ? firstArg.content : secondArg.content;
            const supRaw = firstKind === '^' ? firstArg.content : secondArg.content;
            nodes.push({
              id: nextMathNodeId('ss'),
              type: 'subsup',
              base,
              sub: ensureEditableNodes(parseTexSegment(subRaw)),
              sup: ensureEditableNodes(parseTexSegment(supRaw)),
            });
            i = secondArg.nextIdx;
            continue;
          }

          if (firstKind === '_') {
            nodes.push({
              id: nextMathNodeId('sb'),
              type: 'sub',
              base,
              sub: ensureEditableNodes(parseTexSegment(firstArg.content)),
            });
          } else {
            nodes.push({
              id: nextMathNodeId('sp'),
              type: 'sup',
              base,
              exp: ensureEditableNodes(parseTexSegment(firstArg.content)),
            });
          }
          i = firstArg.nextIdx;
          continue;
        }

        // Plain grouped braces without script: flatten into parent list
        const parsedInner = parseTexSegment(inner);
        for (const child of parsedInner) {
          if (child.type === 'text') appendText(nodes, child.value);
          else nodes.push(child);
        }
        i = close + 1;
        continue;
      }
    }

    // Known LaTeX symbol commands -> readable Unicode
    if (input[i] === '\\') {
      let matched = false;
      for (const [cmd, uni] of TEX_TO_UNICODE) {
        if (input.startsWith(cmd, i)) {
          const afterIdx = i + cmd.length;
          const afterChar = input[afterIdx];
          const isWordCmd = /^\\[a-zA-Z]+$/.test(cmd);
          if (!isWordCmd || afterChar === undefined || !/[a-zA-Z]/.test(afterChar)) {
            appendText(nodes, uni);
            i = afterIdx;
            // Swallow a single separating space after word commands like "\varphi x"
            if (isWordCmd && input[i] === ' ' && /[a-zA-Z]/.test(input[i + 1] ?? '')) {
              i += 1;
            }
            matched = true;
            break;
          }
        }
      }
      if (matched) continue;

      // Preserve unknown LaTeX command intact
      let j = i + 1;
      while (j < input.length && /[a-zA-Z]/.test(input[j])) j += 1;
      if (j === i + 1 && j < input.length) j += 1;
      appendText(nodes, input.slice(i, j));
      i = j;
      continue;
    }

    appendText(nodes, input[i]);
    i += 1;
  }

  return nodes;
}

/**
 * Parses LaTeX back into an editable visual MathNode tree.
 */
export function texToMathTree(tex: string): MathNode[] {
  if (!tex || !tex.trim()) {
    return [createTextNode('')];
  }
  const normalized = normalizeUserTex(tex.trim());
  return ensureEditableNodes(parseTexSegment(normalized));
}

export function hasVisibleContent(nodes: MathNode[]): boolean {
  for (const node of nodes) {
    if (node.type === 'text') {
      if (node.value.trim().length > 0) return true;
    } else {
      return true;
    }
  }
  return false;
}

/**
 * Updates a text node value anywhere inside the tree.
 */
export function updateTextNodeById(nodes: MathNode[], targetId: string, nextValue: string): MathNode[] {
  return nodes.map((node) => {
    if (node.type === 'text') {
      return node.id === targetId ? { ...node, value: nextValue } : node;
    }
    switch (node.type) {
      case 'frac':
        return {
          ...node,
          num: updateTextNodeById(node.num, targetId, nextValue),
          den: updateTextNodeById(node.den, targetId, nextValue),
        };
      case 'sup':
        return {
          ...node,
          base: updateTextNodeById(node.base, targetId, nextValue),
          exp: updateTextNodeById(node.exp, targetId, nextValue),
        };
      case 'sub':
        return {
          ...node,
          base: updateTextNodeById(node.base, targetId, nextValue),
          sub: updateTextNodeById(node.sub, targetId, nextValue),
        };
      case 'subsup':
        return {
          ...node,
          base: updateTextNodeById(node.base, targetId, nextValue),
          sub: updateTextNodeById(node.sub, targetId, nextValue),
          sup: updateTextNodeById(node.sup, targetId, nextValue),
        };
      case 'sqrt':
        return {
          ...node,
          body: updateTextNodeById(node.body, targetId, nextValue),
          ...(node.index !== undefined
            ? { index: updateTextNodeById(node.index, targetId, nextValue) }
            : {}),
        };
      case 'paren':
        return {
          ...node,
          body: updateTextNodeById(node.body, targetId, nextValue),
        };
    }
  });
}

/**
 * Replaces a specific text node (at caret split position) with [before, insertedNode, after].
 */
export function replaceTextNodeWithStructure(
  nodes: MathNode[],
  targetId: string,
  beforeText: string,
  structure: MathNode,
  afterText: string,
): MathNode[] {
  const next: MathNode[] = [];
  let replaced = false;

  for (const node of nodes) {
    if (node.type === 'text' && node.id === targetId) {
      replaced = true;
      next.push(createTextNode(beforeText));
      next.push(structure);
      next.push(createTextNode(afterText));
      continue;
    }

    if (node.type === 'text') {
      next.push(node);
      continue;
    }

    switch (node.type) {
      case 'frac': {
        const num = replaceTextNodeWithStructure(node.num, targetId, beforeText, structure, afterText);
        const den = replaceTextNodeWithStructure(node.den, targetId, beforeText, structure, afterText);
        next.push(num !== node.num || den !== node.den ? { ...node, num, den } : node);
        break;
      }
      case 'sup': {
        const base = replaceTextNodeWithStructure(node.base, targetId, beforeText, structure, afterText);
        const exp = replaceTextNodeWithStructure(node.exp, targetId, beforeText, structure, afterText);
        next.push(base !== node.base || exp !== node.exp ? { ...node, base, exp } : node);
        break;
      }
      case 'sub': {
        const base = replaceTextNodeWithStructure(node.base, targetId, beforeText, structure, afterText);
        const sub = replaceTextNodeWithStructure(node.sub, targetId, beforeText, structure, afterText);
        next.push(base !== node.base || sub !== node.sub ? { ...node, base, sub } : node);
        break;
      }
      case 'subsup': {
        const base = replaceTextNodeWithStructure(node.base, targetId, beforeText, structure, afterText);
        const sub = replaceTextNodeWithStructure(node.sub, targetId, beforeText, structure, afterText);
        const sup = replaceTextNodeWithStructure(node.sup, targetId, beforeText, structure, afterText);
        next.push(
          base !== node.base || sub !== node.sub || sup !== node.sup
            ? { ...node, base, sub, sup }
            : node,
        );
        break;
      }
      case 'sqrt': {
        const body = replaceTextNodeWithStructure(node.body, targetId, beforeText, structure, afterText);
        const index = node.index
          ? replaceTextNodeWithStructure(node.index, targetId, beforeText, structure, afterText)
          : undefined;
        next.push(
          body !== node.body || index !== node.index
            ? { ...node, body, ...(index !== undefined ? { index } : {}) }
            : node,
        );
        break;
      }
      case 'paren': {
        const body = replaceTextNodeWithStructure(node.body, targetId, beforeText, structure, afterText);
        next.push(body !== node.body ? { ...node, body } : node);
        break;
      }
    }
  }

  return replaced ? ensureEditableNodes(next) : nodes;
}

/**
 * Unwraps or removes a structural node containing the given leaf text node id.
 * Returns { nodes, focusId } where focusId is the best neighboring text node to focus.
 */
export function unwrapStructureContaining(
  nodes: MathNode[],
  leafTextId: string,
): { nodes: MathNode[]; changed: boolean; focusId: string | null } {
  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (node.type === 'text') continue;

    // First recurse into nested children
    const slots = getNodeSlots(node);
    for (const [, slotNodes] of slots) {
      const nested = unwrapStructureContaining(slotNodes, leafTextId);
      if (nested.changed) {
        const updatedNode = replaceSlotInNode(node, slotNodes, nested.nodes);
        const copy = [...nodes];
        copy[i] = updatedNode;
        return { nodes: ensureEditableNodes(copy), changed: true, focusId: nested.focusId };
      }
    }

    // If leafTextId is a direct child text node inside this structure, unwrap this structure
    const isDirectEmptyChild = slots.some(([, slotNodes]) =>
      slotNodes.some((n) => n.type === 'text' && n.id === leafTextId),
    );
    if (isDirectEmptyChild) {
      const keepNodes =
        node.type === 'sup' || node.type === 'sub' || node.type === 'subsup'
          ? node.base
          : node.type === 'frac'
            ? hasVisibleContent(node.num)
              ? node.num
              : node.den
            : node.type === 'sqrt' || node.type === 'paren'
              ? node.body
              : [];

      const before = nodes.slice(0, i);
      const after = nodes.slice(i + 1);
      const prevText = before[before.length - 1];
      const focusTarget =
        (prevText && prevText.type === 'text' ? prevText.id : null) ??
        findFirstTextId(keepNodes) ??
        findFirstTextId(after);

      const merged = ensureEditableNodes([...before, ...keepNodes, ...after]);
      return { nodes: merged, changed: true, focusId: focusTarget };
    }
  }

  return { nodes, changed: false, focusId: null };
}

function getNodeSlots(node: Exclude<MathNode, { type: 'text' }>): Array<[SlotKey, MathNode[]]> {
  switch (node.type) {
    case 'frac':
      return [
        ['num', node.num],
        ['den', node.den],
      ];
    case 'sup':
      return [
        ['base', node.base],
        ['exp', node.exp],
      ];
    case 'sub':
      return [
        ['base', node.base],
        ['sub', node.sub],
      ];
    case 'subsup':
      return [
        ['base', node.base],
        ['sub', node.sub],
        ['sup', node.sup],
      ];
    case 'sqrt':
      return node.index !== undefined
        ? [
            ['index', node.index],
            ['body', node.body],
          ]
        : [['body', node.body]];
    case 'paren':
      return [['body', node.body]];
  }
}

function replaceSlotInNode(
  node: Exclude<MathNode, { type: 'text' }>,
  oldSlot: MathNode[],
  newSlot: MathNode[],
): MathNode {
  switch (node.type) {
    case 'frac':
      return node.num === oldSlot ? { ...node, num: newSlot } : { ...node, den: newSlot };
    case 'sup':
      return node.base === oldSlot ? { ...node, base: newSlot } : { ...node, exp: newSlot };
    case 'sub':
      return node.base === oldSlot ? { ...node, base: newSlot } : { ...node, sub: newSlot };
    case 'subsup':
      if (node.base === oldSlot) return { ...node, base: newSlot };
      if (node.sub === oldSlot) return { ...node, sub: newSlot };
      return { ...node, sup: newSlot };
    case 'sqrt':
      if (node.index === oldSlot) return { ...node, index: newSlot };
      return { ...node, body: newSlot };
    case 'paren':
      return { ...node, body: newSlot };
  }
}

export function findFirstTextId(nodes: MathNode[]): string | null {
  for (const node of nodes) {
    if (node.type === 'text') return node.id;
    const slots = getNodeSlots(node);
    for (const [, slot] of slots) {
      const id = findFirstTextId(slot);
      if (id) return id;
    }
  }
  return null;
}

export function findLastTextId(nodes: MathNode[]): string | null {
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const node = nodes[i];
    if (node.type === 'text') return node.id;
    const slots = getNodeSlots(node);
    for (let j = slots.length - 1; j >= 0; j -= 1) {
      const id = findLastTextId(slots[j][1]);
      if (id) return id;
    }
  }
  return null;
}

export function listFocusOrder(nodes: MathNode[]): string[] {
  const order: string[] = [];
  for (const node of nodes) {
    if (node.type === 'text') {
      order.push(node.id);
    } else {
      for (const [, slot] of getNodeSlots(node)) {
        order.push(...listFocusOrder(slot));
      }
    }
  }
  return order;
}

/**
 * Finds the opposite slot's first text node inside the nearest enclosing frac/subsup
 * so ArrowUp / ArrowDown jumps cleanly between numerator and denominator (or sup and sub).
 */
export function findVerticalJumpTarget(
  nodes: MathNode[],
  leafTextId: string,
  direction: 'up' | 'down',
): string | null {
  function walk(list: MathNode[]): { found: boolean; target: string | null } {
    for (const node of list) {
      if (node.type === 'text') {
        if (node.id === leafTextId) return { found: true, target: null };
        continue;
      }

      const slots = getNodeSlots(node);
      for (const [slotKey, slotNodes] of slots) {
        const res = walk(slotNodes);
        if (res.found) {
          if (res.target) return res;
          if (node.type === 'frac') {
            if (direction === 'down' && slotKey === 'num') {
              return { found: true, target: findFirstTextId(node.den) };
            }
            if (direction === 'up' && slotKey === 'den') {
              return { found: true, target: findFirstTextId(node.num) };
            }
          }
          if (node.type === 'subsup') {
            if (direction === 'up' && slotKey === 'sub') {
              return { found: true, target: findFirstTextId(node.sup) };
            }
            if (direction === 'down' && slotKey === 'sup') {
              return { found: true, target: findFirstTextId(node.sub) };
            }
          }
          return { found: true, target: null };
        }
      }
    }
    return { found: false, target: null };
  }

  return walk(nodes).target;
}
