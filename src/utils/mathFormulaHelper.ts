const SLASH_COMMAND_RE =
  /(^|[\s=+\-([{,;*])\/(frac|sqrt|cdot|pm|times|Delta|Omega|varphi|pi|alpha|beta|text|sum|le|ge|neq|approx)(?![a-zA-Z])/g;

const CYRILLIC_RE = /[а-яА-ЯёЁ]/;

/**
 * Finds the matching closing brace index for an opening '{' at openIdx.
 * Returns -1 if unbalanced.
 */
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

/**
 * Wraps bare Cyrillic tokens inside subscript/superscript expressions (e.g. Z_пет or I_{ном})
 * into \text{...} without double-wrapping existing \text{...} blocks.
 */
function wrapBareCyrillicInScripts(input: string): string {
  let out = '';
  let i = 0;

  while (i < input.length) {
    // Preserve existing \text{...} blocks untouched
    if (input.startsWith('\\text{', i)) {
      const closeIdx = findMatchingBrace(input, i + 5);
      if (closeIdx >= 0) {
        out += input.slice(i, closeIdx + 1);
        i = closeIdx + 1;
        continue;
      }
    }

    const ch = input[i];
    if (ch === '_' || ch === '^') {
      const next = input[i + 1];
      if (next === '{') {
        const closeIdx = findMatchingBrace(input, i + 1);
        if (closeIdx >= 0) {
          const inner = input.slice(i + 2, closeIdx);
          if (CYRILLIC_RE.test(inner) && !inner.includes('\\text{')) {
            out += `${ch}{\\text{${inner}}}`;
          } else if (CYRILLIC_RE.test(inner)) {
            out += `${ch}{${wrapBareCyrillicRuns(inner)}}`;
          } else {
            out += input.slice(i, closeIdx + 1);
          }
          i = closeIdx + 1;
          continue;
        }
      } else if (next && CYRILLIC_RE.test(next)) {
        let j = i + 1;
        while (j < input.length && /[а-яА-ЯёЁ0-9-]/.test(input[j])) {
          j += 1;
        }
        const word = input.slice(i + 1, j);
        out += `${ch}{\\text{${word}}}`;
        i = j;
        continue;
      }
    }

    out += ch;
    i += 1;
  }

  return out;
}

function wrapBareCyrillicRuns(segment: string): string {
  let out = '';
  let i = 0;
  while (i < segment.length) {
    if (segment.startsWith('\\text{', i)) {
      const closeIdx = findMatchingBrace(segment, i + 5);
      if (closeIdx >= 0) {
        out += segment.slice(i, closeIdx + 1);
        i = closeIdx + 1;
        continue;
      }
    }
    if (CYRILLIC_RE.test(segment[i])) {
      let j = i;
      while (j < segment.length && /[а-яА-ЯёЁ.]/.test(segment[j])) {
        j += 1;
      }
      out += `\\text{${segment.slice(i, j)}}`;
      i = j;
      continue;
    }
    out += segment[i];
    i += 1;
  }
  return out;
}

/**
 * Normalizes common user LaTeX typos:
 * - Fixes forward slash before known commands (e.g. /frac -> \frac)
 * - Wraps bare Cyrillic subscripts/superscripts in \text{...} (e.g. Z_пет -> Z_{\text{пет}})
 */
export function normalizeUserTex(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const fixedSlashes = raw.replace(SLASH_COMMAND_RE, '$1\\$2');
  return wrapBareCyrillicInScripts(fixedSlashes);
}

/**
 * Builds a clean inline subscript expression, auto-wrapping Cyrillic in \text{...}.
 */
export function formatSubscriptTex(base: string, sub: string): string {
  const b = base.trim() || 'x';
  const s = sub.trim();
  if (!s) return b;
  const wrappedSub = CYRILLIC_RE.test(s) && !s.includes('\\text{') ? `\\text{${s}}` : s;
  return `${b}_{${wrappedSub}}`;
}

const RU_TRANSLIT: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'e',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

/**
 * Transliterates a Russian/mixed discipline title into a valid discipline slug
 * matching /^[a-z0-9-]{2,40}$/.
 */
export function transliterateTitleToId(title: string): string {
  const lower = title.trim().toLowerCase();
  let mapped = '';
  for (const ch of lower) {
    if (ch in RU_TRANSLIT) mapped += RU_TRANSLIT[ch];
    else mapped += ch;
  }
  return mapped
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}
