export type MathSegment =
  | { type: 'text'; value: string }
  | { type: 'math'; tex: string };

function pushText(segments: MathSegment[], value: string): void {
  if (!value) return;
  const last = segments[segments.length - 1];
  if (last && last.type === 'text') {
    last.value += value;
  } else {
    segments.push({ type: 'text', value });
  }
}

function isWhitespace(ch: string | undefined): boolean {
  return ch !== undefined && /\s/.test(ch);
}

function isDigit(ch: string | undefined): boolean {
  return ch !== undefined && ch >= '0' && ch <= '9';
}

function hasExplicitMathSign(tex: string): boolean {
  return /[\\=^_{}]/.test(tex);
}

/**
 * Safely splits a text string into plain text and inline LaTeX ($...$) segments.
 * Preserves escaped \$ as literal $, avoids false matches on currency ($100),
 * empty $$, whitespace-bounded dollars without math signs, newlines, and unclosed delimiters.
 * Allows accidental edge whitespace inside $ ... $ when explicit math tokens are present.
 */
export function parseInlineMath(input: string): MathSegment[] {
  if (!input.includes('$')) {
    return [{ type: 'text', value: input }];
  }

  const segments: MathSegment[] = [];
  const len = input.length;
  let i = 0;

  while (i < len) {
    const ch = input[i];

    // Escaped dollar sign \$ -> literal $
    if (ch === '\\' && input[i + 1] === '$') {
      pushText(segments, '$');
      i += 2;
      continue;
    }

    if (ch !== '$') {
      pushText(segments, ch);
      i += 1;
      continue;
    }

    // Double dollar $$ stays literal text in inline mode
    if (input[i + 1] === '$') {
      pushText(segments, '$$');
      i += 2;
      continue;
    }

    const next = input[i + 1];
    if (!next) {
      pushText(segments, '$');
      i += 1;
      continue;
    }

    const startsWithSpace = isWhitespace(next);

    // Scan forward for a valid closing $ on the same line
    let j = i + 1;
    let foundClose = -1;
    while (j < len) {
      const inner = input[j];
      if (inner === '\n' || inner === '\r') {
        break;
      }
      if (inner === '\\' && input[j + 1] === '$') {
        j += 2;
        continue;
      }
      if (inner === '$') {
        const prev = input[j - 1];
        const after = input[j + 1];
        const endsWithSpace = isWhitespace(prev);
        const rawInner = input.slice(i + 1, j);
        const trimmedInner = rawInner.trim();

        if (!isDigit(after) && after !== '$' && trimmedInner.length > 0) {
          if (!startsWithSpace && !endsWithSpace) {
            foundClose = j;
            break;
          }
          // Allow padded whitespace only when explicit math signs are present (so "$ 50 $" stays text)
          if (hasExplicitMathSign(trimmedInner)) {
            foundClose = j;
            break;
          }
        }
        // Invalid closing candidate (e.g. "100 $" or "$10+$20" or "$ 50 $")
        break;
      }
      j += 1;
    }

    if (foundClose > i + 1) {
      const rawTex = input.slice(i + 1, foundClose);
      const tex = startsWithSpace || isWhitespace(input[foundClose - 1]) ? rawTex.trim() : rawTex;
      segments.push({ type: 'math', tex });
      i = foundClose + 1;
    } else {
      pushText(segments, '$');
      i += 1;
    }
  }

  return segments.length > 0 ? segments : [{ type: 'text', value: input }];
}
