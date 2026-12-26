import type { ContentBlock, ExamData } from '../types/exam';

export type HealthSeverity = 'error' | 'warn';

export type HealthCategory =
  | 'empty-topic'
  | 'empty-paragraph'
  | 'image-missing-src'
  | 'image-missing-alt'
  | 'ticket-empty-answer'
  | 'ticket-broken-topic'
  | 'ticket-duplicate-number'
  | 'unclosed-formula';

export interface ContentHealthIssue {
  id: string;
  severity: HealthSeverity;
  category: HealthCategory;
  targetType: 'topic' | 'ticket';
  targetId: string;
  targetLabel: string;
  message: string;
}

export interface ContentHealthReport {
  issues: ContentHealthIssue[];
  errorCount: number;
  warnCount: number;
}

export function hasUnclosedDollarFormula(text: string): boolean {
  if (!text || !text.includes('$')) return false;

  // Strip escaped \$ first, then check $$ pairs and remaining single $
  let unescaped = '';
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '\\' && text[i + 1] === '$') {
      i += 1;
      continue;
    }
    unescaped += text[i];
  }

  // Count $$ display math delimiters
  const displayParts = unescaped.split('$$');
  if ((displayParts.length - 1) % 2 !== 0) {
    return true;
  }

  // Remove $$...$$ blocks (keep text outside display math)
  let inlineCandidate = '';
  for (let i = 0; i < displayParts.length; i += 2) {
    inlineCandidate += displayParts[i];
    if (i + 2 < displayParts.length) {
      inlineCandidate += ' ';
    }
  }

  let singleCount = 0;
  for (let i = 0; i < inlineCandidate.length; i += 1) {
    if (inlineCandidate[i] === '$') {
      singleCount += 1;
    }
  }
  return singleCount % 2 !== 0;
}

function blockHasVisibleContent(block: ContentBlock): boolean {
  switch (block.type) {
    case 'h1':
    case 'h2':
    case 'p':
      return block.text.trim().length > 0;
    case 'ul':
      return block.items.some((item) => item.trim().length > 0);
    case 'table':
      return (
        block.headers.some((h) => h.trim().length > 0) ||
        block.rows.some((row) => row.some((cell) => cell.trim().length > 0))
      );
    case 'formula':
      return block.tex.trim().length > 0;
    case 'image':
      return block.src.trim().length > 0;
    default:
      return false;
  }
}

function scanBlocksForIssues(
  blocks: ContentBlock[],
  targetType: 'topic' | 'ticket',
  targetId: string,
  targetLabel: string,
  issues: ContentHealthIssue[],
): void {
  blocks.forEach((block, index) => {
    const num = index + 1;
    if (block.type === 'p') {
      if (!block.text.trim()) {
        issues.push({
          id: `${targetType}:${targetId}:empty-p:${num}`,
          severity: 'warn',
          category: 'empty-paragraph',
          targetType,
          targetId,
          targetLabel,
          message: `Пустой абзац (блок #${num}).`,
        });
      } else if (hasUnclosedDollarFormula(block.text)) {
        issues.push({
          id: `${targetType}:${targetId}:formula-p:${num}`,
          severity: 'error',
          category: 'unclosed-formula',
          targetType,
          targetId,
          targetLabel,
          message: `Незакрытый знак формулы "$" в абзаце (блок #${num}).`,
        });
      }
    } else if (block.type === 'h1' || block.type === 'h2') {
      if (hasUnclosedDollarFormula(block.text)) {
        issues.push({
          id: `${targetType}:${targetId}:formula-h:${num}`,
          severity: 'error',
          category: 'unclosed-formula',
          targetType,
          targetId,
          targetLabel,
          message: `Незакрытый знак формулы "$" в заголовке (блок #${num}).`,
        });
      }
    } else if (block.type === 'ul') {
      block.items.forEach((item, itemIdx) => {
        if (hasUnclosedDollarFormula(item)) {
          issues.push({
            id: `${targetType}:${targetId}:formula-ul:${num}:${itemIdx}`,
            severity: 'error',
            category: 'unclosed-formula',
            targetType,
            targetId,
            targetLabel,
            message: `Незакрытый знак формулы "$" в пункте ${itemIdx + 1} списка (блок #${num}).`,
          });
        }
      });
    } else if (block.type === 'table') {
      const cells = [...block.headers, ...block.rows.flat()];
      if (cells.some((cell) => hasUnclosedDollarFormula(cell))) {
        issues.push({
          id: `${targetType}:${targetId}:formula-tbl:${num}`,
          severity: 'error',
          category: 'unclosed-formula',
          targetType,
          targetId,
          targetLabel,
          message: `Незакрытый знак формулы "$" в таблице (блок #${num}).`,
        });
      }
    } else if (block.type === 'image') {
      if (!block.src.trim()) {
        issues.push({
          id: `${targetType}:${targetId}:img-src:${num}`,
          severity: 'error',
          category: 'image-missing-src',
          targetType,
          targetId,
          targetLabel,
          message: `Изображение без ссылки src (блок #${num}).`,
        });
      } else if (!block.alt.trim()) {
        issues.push({
          id: `${targetType}:${targetId}:img-alt:${num}`,
          severity: 'warn',
          category: 'image-missing-alt',
          targetType,
          targetId,
          targetLabel,
          message: `У изображения нет описания alt (блок #${num}).`,
        });
      }
    }
  });
}

export function analyzeDisciplineHealth(data: ExamData | null): ContentHealthReport {
  if (!data) {
    return { issues: [], errorCount: 0, warnCount: 0 };
  }

  const issues: ContentHealthIssue[] = [];
  const topicIds = new Set(data.topics.map((t) => t.id));

  for (const topic of data.topics) {
    const label = topic.title.trim() || topic.id;
    const blocks = Array.isArray(topic.blocks) ? topic.blocks : [];
    const hasContent = blocks.some(blockHasVisibleContent);

    if (blocks.length === 0 || !hasContent) {
      issues.push({
        id: `topic:${topic.id}:empty`,
        severity: 'error',
        category: 'empty-topic',
        targetType: 'topic',
        targetId: topic.id,
        targetLabel: label,
        message: 'Материал пустой или не содержит заполненных блоков.',
      });
    } else {
      scanBlocksForIssues(blocks, 'topic', topic.id, label, issues);
    }

    if (hasUnclosedDollarFormula(topic.title)) {
      issues.push({
        id: `topic:${topic.id}:formula-title`,
        severity: 'error',
        category: 'unclosed-formula',
        targetType: 'topic',
        targetId: topic.id,
        targetLabel: label,
        message: 'Незакрытый знак формулы "$" в названии материала.',
      });
    }
  }

  const numberCounts = new Map<number, number>();
  for (const q of data.questions) {
    numberCounts.set(q.number, (numberCounts.get(q.number) ?? 0) + 1);
  }

  for (const q of data.questions) {
    const label = `Билет #${String(q.number).padStart(2, '0')} · ${q.title.trim() || q.id}`;
    const blocks = Array.isArray(q.blocks) ? q.blocks : [];
    const hasBlockAnswer = blocks.some(blockHasVisibleContent);
    const validRelated = (q.relatedTopicIds ?? []).filter((id) => topicIds.has(id));

    if ((numberCounts.get(q.number) ?? 0) > 1) {
      issues.push({
        id: `ticket:${q.id}:dup-num`,
        severity: 'error',
        category: 'ticket-duplicate-number',
        targetType: 'ticket',
        targetId: q.id,
        targetLabel: label,
        message: `Дублируется номер билета #${q.number}.`,
      });
    }

    for (const relId of q.relatedTopicIds ?? []) {
      if (!topicIds.has(relId)) {
        issues.push({
          id: `ticket:${q.id}:broken:${relId}`,
          severity: 'error',
          category: 'ticket-broken-topic',
          targetType: 'ticket',
          targetId: q.id,
          targetLabel: label,
          message: `Битая связь с несуществующей темой "${relId}".`,
        });
      }
    }

    if (!hasBlockAnswer && validRelated.length === 0) {
      issues.push({
        id: `ticket:${q.id}:empty-answer`,
        severity: 'warn',
        category: 'ticket-empty-answer',
        targetType: 'ticket',
        targetId: q.id,
        targetLabel: label,
        message: 'Нет блоков ответа и нет привязанных тем.',
      });
    }

    if (blocks.length > 0) {
      scanBlocksForIssues(blocks, 'ticket', q.id, label, issues);
    }

    if (hasUnclosedDollarFormula(q.title)) {
      issues.push({
        id: `ticket:${q.id}:formula-title`,
        severity: 'error',
        category: 'unclosed-formula',
        targetType: 'ticket',
        targetId: q.id,
        targetLabel: label,
        message: 'Незакрытый знак формулы "$" в формулировке билета.',
      });
    }
  }

  let errorCount = 0;
  let warnCount = 0;
  for (const issue of issues) {
    if (issue.severity === 'error') errorCount += 1;
    else warnCount += 1;
  }

  return { issues, errorCount, warnCount };
}
