import type { ContentBlock, ExamTopic, ListStyle, TopicKind } from '../types/exam';

export interface ImportResult {
  format: 'json-topic' | 'json-blocks' | 'markdown';
  blocks: ContentBlock[];
  topicMeta?: Partial<Pick<ExamTopic, 'id' | 'title' | 'subtitle' | 'category' | 'tags' | 'isPriority' | 'kind' | 'section'>>;
  warnings: string[];
}

const VALID_KINDS: TopicKind[] = ['theme', 'lecture', 'practice', 'lab', 'cheatsheet'];
const VALID_WIDTHS = ['sm', 'md', 'lg', 'full'] as const;
const VALID_LIST_STYLES: ListStyle[] = [
  'disc',
  'dash',
  'decimal',
  'decimal-paren',
  'roman',
  'alpha-ru',
  'alpha-en',
  'check',
];
const VALID_IMAGE_ALIGNS = ['left', 'center', 'right'] as const;
const VALID_IMAGE_LAYOUTS = ['block', 'float-left', 'float-right'] as const;

function sanitizeBlock(raw: unknown): ContentBlock | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  switch (obj.type) {
    case 'h1':
    case 'h2':
    case 'p':
      if (typeof obj.text !== 'string') return null;
      return { type: obj.type, text: obj.text };
    case 'ul':
      if (!Array.isArray(obj.items)) return null;
      return {
        type: 'ul',
        items: obj.items.filter((i): i is string => typeof i === 'string').map((s) => s.trim()).filter(Boolean),
        ...(typeof obj.listStyle === 'string' && (VALID_LIST_STYLES as string[]).includes(obj.listStyle)
          ? { listStyle: obj.listStyle as ListStyle }
          : {}),
        ...(typeof obj.start === 'number' && Number.isFinite(obj.start) && obj.start >= 1
          ? { start: Math.floor(obj.start) }
          : {}),
      };
    case 'table':
      if (!Array.isArray(obj.headers) || !Array.isArray(obj.rows)) return null;
      return {
        type: 'table',
        headers: obj.headers.map((h) => String(h ?? '')),
        rows: obj.rows
          .filter((r): r is unknown[] => Array.isArray(r))
          .map((row) => row.map((c) => String(c ?? ''))),
      };
    case 'formula':
      if (typeof obj.tex !== 'string' || !obj.tex.trim()) return null;
      return {
        type: 'formula',
        tex: obj.tex.trim(),
        ...(typeof obj.caption === 'string' && obj.caption.trim() ? { caption: obj.caption.trim() } : {}),
      };
    case 'image':
      if (typeof obj.src !== 'string' || !obj.src.trim()) return null;
      return {
        type: 'image',
        src: obj.src.trim(),
        alt: typeof obj.alt === 'string' ? obj.alt : '',
        ...(typeof obj.caption === 'string' && obj.caption.trim() ? { caption: obj.caption.trim() } : {}),
        ...(typeof obj.invertOnDark === 'boolean' ? { invertOnDark: obj.invertOnDark } : {}),
        ...(typeof obj.maxWidth === 'string' && (VALID_WIDTHS as readonly string[]).includes(obj.maxWidth)
          ? { maxWidth: obj.maxWidth as (typeof VALID_WIDTHS)[number] }
          : {}),
        ...(typeof obj.widthPercent === 'number' && Number.isFinite(obj.widthPercent)
          ? { widthPercent: Math.max(20, Math.min(100, Math.round(obj.widthPercent))) }
          : {}),
        ...(typeof obj.align === 'string' && (VALID_IMAGE_ALIGNS as readonly string[]).includes(obj.align)
          ? { align: obj.align as (typeof VALID_IMAGE_ALIGNS)[number] }
          : {}),
        ...(typeof obj.layout === 'string' && (VALID_IMAGE_LAYOUTS as readonly string[]).includes(obj.layout)
          ? { layout: obj.layout as (typeof VALID_IMAGE_LAYOUTS)[number] }
          : {}),
      };
    default:
      return null;
  }
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return match ? match[1].trim() : trimmed;
}

export function parseMarkdownToBlocks(input: string): ContentBlock[] {
  const normalized = input.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const blocks: ContentBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Block formula $$ ... $$ (single-line or multi-line)
    if (trimmed.startsWith('$$')) {
      const rest = trimmed.slice(2);
      const closingSameLine = rest.indexOf('$$');
      if (closingSameLine >= 0) {
        const tex = rest.slice(0, closingSameLine).trim();
        if (tex) {
          blocks.push({ type: 'formula', tex });
        }
        i += 1;
        continue;
      }

      const formulaLines: string[] = [];
      if (rest.trim()) formulaLines.push(rest);
      i += 1;
      while (i < lines.length) {
        const nextLine = lines[i];
        const endIdx = nextLine.indexOf('$$');
        if (endIdx >= 0) {
          const tail = nextLine.slice(0, endIdx).trim();
          if (tail) formulaLines.push(tail);
          i += 1;
          break;
        }
        formulaLines.push(nextLine);
        i += 1;
      }
      const tex = formulaLines.join('\n').trim();
      if (tex) {
        blocks.push({ type: 'formula', tex });
      }
      continue;
    }

    // Headings
    if (/^##\s+/.test(trimmed)) {
      blocks.push({ type: 'h2', text: trimmed.replace(/^##\s+/, '').trim() });
      i += 1;
      continue;
    }
    if (/^#\s+/.test(trimmed)) {
      blocks.push({ type: 'h1', text: trimmed.replace(/^#\s+/, '').trim() });
      i += 1;
      continue;
    }

    // Markdown table (| H1 | H2 | followed by | --- | --- |)
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1].trim())
    ) {
      const splitRow = (line: string): string[] =>
        line
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());

      const headers = splitRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes('|')) break;
        const cells = splitRow(rowLine);
        while (cells.length < headers.length) cells.push('');
        rows.push(cells.slice(0, Math.max(headers.length, cells.length)));
        i += 1;
      }
      if (headers.length > 0) {
        blocks.push({ type: 'table', headers, rows });
      }
      continue;
    }

    // Unordered list (- or *)
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, '').trim());
        i += 1;
      }
      if (items.length > 0) {
        blocks.push({ type: 'ul', items });
      }
      continue;
    }

    // Paragraph (join contiguous plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const l = lines[i].trim();
      if (
        !l ||
        l.startsWith('$$') ||
        /^##?\s+/.test(l) ||
        /^[-*]\s+/.test(l) ||
        (l.includes('|') &&
          i + 1 < lines.length &&
          /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1].trim()))
      ) {
        break;
      }
      paraLines.push(l);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'p', text: paraLines.join(' ') });
    }
  }

  return blocks;
}

export function parseImportedContent(rawInput: string): ImportResult {
  const input = rawInput.trim();
  const warnings: string[] = [];
  if (!input) {
    return { format: 'markdown', blocks: [], warnings: ['Поле ввода пустое.'] };
  }

  const unfenced = stripJsonCodeFence(input);
  if (unfenced.startsWith('{') || unfenced.startsWith('[')) {
    try {
      const parsed = JSON.parse(unfenced) as unknown;
      if (Array.isArray(parsed)) {
        const blocks = parsed
          .map((item) => sanitizeBlock(item))
          .filter((b): b is ContentBlock => b !== null);
        if (blocks.length < parsed.length) {
          warnings.push(`Пропущено некорректных блоков: ${parsed.length - blocks.length}.`);
        }
        return { format: 'json-blocks', blocks, warnings };
      }

      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj.blocks)) {
          const blocks = obj.blocks
            .map((item) => sanitizeBlock(item))
            .filter((b): b is ContentBlock => b !== null);
          if (blocks.length < obj.blocks.length) {
            warnings.push(`Пропущено некорректных блоков: ${obj.blocks.length - blocks.length}.`);
          }
          const topicMeta: ImportResult['topicMeta'] = {};
          if (typeof obj.id === 'string' && obj.id.trim()) topicMeta.id = obj.id.trim();
          if (typeof obj.title === 'string' && obj.title.trim()) topicMeta.title = obj.title.trim();
          if (typeof obj.subtitle === 'string') topicMeta.subtitle = obj.subtitle.trim();
          if (typeof obj.category === 'string' && obj.category.trim()) topicMeta.category = obj.category.trim();
          if (Array.isArray(obj.tags)) {
            topicMeta.tags = obj.tags.filter((t): t is string => typeof t === 'string').map((s) => s.trim()).filter(Boolean);
          }
          if (typeof obj.isPriority === 'boolean') topicMeta.isPriority = obj.isPriority;
          if (typeof obj.kind === 'string' && (VALID_KINDS as string[]).includes(obj.kind)) {
            topicMeta.kind = obj.kind as TopicKind;
          }
          if (typeof obj.section === 'string' && obj.section.trim()) topicMeta.section = obj.section.trim();
          return { format: 'json-topic', blocks, topicMeta, warnings };
        }

        const single = sanitizeBlock(obj);
        if (single) {
          return { format: 'json-blocks', blocks: [single], warnings };
        }
      }
      warnings.push('JSON распознан, но не содержит массива блоков. Текст обработан как Markdown.');
    } catch {
      warnings.push('Не удалось разобрать JSON. Текст обработан как Markdown.');
    }
  }

  return {
    format: 'markdown',
    blocks: parseMarkdownToBlocks(input),
    warnings,
  };
}
