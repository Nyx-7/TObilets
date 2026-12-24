import type { ContentBlock, ExamData, ExamQuestion, ExamTopic } from '../types/exam';

export interface HighlightSegment {
  text: string;
  isMatch: boolean;
}

export interface QuestionSearchResult {
  question: ExamQuestion;
  matchedByNumber: boolean;
  snippet: string;
}

export interface TopicSearchResult {
  topic: ExamTopic;
  snippet: string;
  matchedIn: 'title' | 'tag' | 'content';
}

export interface SearchResults {
  query: string;
  questions: QuestionSearchResult[];
  topics: TopicSearchResult[];
}

export type SearchMaterialType =
  | 'theme'
  | 'lecture'
  | 'practice'
  | 'lab'
  | 'independent'
  | 'cheatsheet'
  | 'ticket';
export type SearchTypeFilter = 'all' | SearchMaterialType;

export interface SearchableDisciplineEntry {
  disciplineId: string;
  disciplineCode: string;
  disciplineTitle: string;
  data: ExamData;
}

export interface MultiSearchResultItem {
  key: string;
  disciplineId: string;
  disciplineCode: string;
  kind: 'topic' | 'question';
  materialType: SearchMaterialType;
  id: string;
  title: string;
  snippet: string;
  badge: string;
  number?: number;
  order?: number;
  score: number;
}

export interface MultiSearchResponse {
  query: string;
  items: MultiSearchResultItem[];
  typeCounts: Record<SearchTypeFilter, number>;
}

export function normalizeForSearch(value: string): string {
  return value.toLowerCase().replace(/ё/g, 'е');
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function splitByHighlight(text: string, rawQuery: string): HighlightSegment[] {
  const query = rawQuery.trim();
  if (!query || !text) {
    return [{ text, isMatch: false }];
  }

  const normalizedQuery = normalizeForSearch(query);
  const patternStr = escapeRegExp(query).replace(/[её]/gi, '[её]');
  const pattern = new RegExp(`(${patternStr})`, 'gi');
  const parts = text.split(pattern);

  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      isMatch: normalizeForSearch(part) === normalizedQuery,
    }));
}

export function buildSnippet(text: string, rawQuery: string, radius = 64): string {
  const cleanText = text.replace(/\s+/g, ' ').trim();
  const query = rawQuery.trim();
  if (!query) {
    return cleanText.slice(0, radius * 2);
  }

  const index = normalizeForSearch(cleanText).indexOf(normalizeForSearch(query));
  if (index === -1) {
    return cleanText.length > radius * 2 ? `${cleanText.slice(0, radius * 2)}…` : cleanText;
  }

  const start = Math.max(0, index - radius);
  const end = Math.min(cleanText.length, index + query.length + radius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < cleanText.length ? '…' : '';
  return `${prefix}${cleanText.slice(start, end)}${suffix}`;
}

function findMatchInBlocks(
  blocks: ContentBlock[],
  queryNorm: string,
): { text: string; isHeading: boolean } | null {
  for (const block of blocks) {
    if (block.type === 'h1' || block.type === 'h2') {
      if (normalizeForSearch(block.text).includes(queryNorm)) {
        return { text: block.text, isHeading: true };
      }
    }
  }
  for (const block of blocks) {
    if (block.type === 'p') {
      if (normalizeForSearch(block.text).includes(queryNorm)) {
        return { text: block.text, isHeading: false };
      }
    } else if (block.type === 'ul') {
      for (const item of block.items) {
        if (normalizeForSearch(item).includes(queryNorm)) {
          return { text: item, isHeading: false };
        }
      }
    } else if (block.type === 'table') {
      for (const header of block.headers) {
        if (normalizeForSearch(header).includes(queryNorm)) {
          return { text: header, isHeading: false };
        }
      }
      for (const row of block.rows) {
        for (const cell of row) {
          if (normalizeForSearch(cell).includes(queryNorm)) {
            return { text: cell, isHeading: false };
          }
        }
      }
    } else if (block.type === 'formula') {
      if (block.caption && normalizeForSearch(block.caption).includes(queryNorm)) {
        return { text: block.caption, isHeading: false };
      }
      if (normalizeForSearch(block.tex).includes(queryNorm)) {
        return {
          text: block.caption ? `${block.caption}: ${block.tex}` : block.tex,
          isHeading: false,
        };
      }
    } else if (block.type === 'image') {
      if (block.caption && normalizeForSearch(block.caption).includes(queryNorm)) {
        return { text: block.caption, isHeading: false };
      }
      if (normalizeForSearch(block.alt).includes(queryNorm)) {
        return { text: block.alt, isHeading: false };
      }
    }
  }
  return null;
}

export function parseQuestionNumberQuery(rawQuery: string): number | null {
  const trimmed = rawQuery.trim();
  const match = /^#?\s*(\d{1,3})$/.exec(trimmed);
  if (!match) {
    return null;
  }
  const num = Number.parseInt(match[1], 10);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export function inferTopicMaterialType(topic: ExamTopic): Exclude<SearchMaterialType, 'ticket'> {
  if (topic.kind === 'theme') return 'theme';
  if (topic.kind === 'lecture') return 'lecture';
  if (topic.kind === 'practice') return 'practice';
  if (topic.kind === 'lab') return 'lab';
  if (topic.kind === 'cheatsheet') return 'cheatsheet';

  const combined = normalizeForSearch(`${topic.title} ${topic.subtitle} ${topic.tags.join(' ')}`);
  if (/(?:^|[^а-яa-z0-9])лр(?:$|[^а-яa-z0-9])|лабораторн/.test(combined)) {
    return 'lab';
  }
  if (/(?:^|[^а-яa-z0-9])пр(?:$|[^а-яa-z0-9])|практич|такелаж/.test(combined)) {
    return 'practice';
  }
  if (/(?:^|[^а-яa-z0-9])ср(?:$|[^а-яa-z0-9])|самостоятельн/.test(combined)) {
    return 'independent';
  }
  return 'lecture';
}

const MATERIAL_TYPE_LABELS: Record<SearchMaterialType, string> = {
  theme: 'Тема',
  lecture: 'Лекция',
  practice: 'ПР',
  lab: 'ЛР',
  independent: 'СР',
  cheatsheet: 'Шпаргалка',
  ticket: 'Билет',
};

export function searchExamData(data: ExamData, rawQuery: string): SearchResults {
  const query = rawQuery.trim();
  if (!query) {
    return { query: '', questions: [], topics: [] };
  }

  const queryNorm = normalizeForSearch(query);
  const exactNumber = parseQuestionNumberQuery(query);

  const questionResults: QuestionSearchResult[] = [];
  for (const question of data.questions) {
    const matchedByNumber = exactNumber !== null && question.number === exactNumber;
    const titleMatches = normalizeForSearch(question.title).includes(queryNorm);
    const categoryMatches = normalizeForSearch(question.category).includes(queryNorm);
    const priorityTagMatches = normalizeForSearch(question.priorityTag ?? '').includes(queryNorm);

    const blockMatch =
      question.blocks && question.blocks.length > 0
        ? findMatchInBlocks(question.blocks, queryNorm)
        : null;

    if (matchedByNumber || titleMatches || categoryMatches || priorityTagMatches || blockMatch) {
      const sourceText = titleMatches
        ? question.title
        : priorityTagMatches && question.priorityTag
          ? `${question.priorityTag} - ${question.title}`
          : blockMatch
            ? blockMatch.text
            : question.title;
      questionResults.push({
        question,
        matchedByNumber,
        snippet: buildSnippet(sourceText, matchedByNumber ? '' : query, 72),
      });
    }
  }

  questionResults.sort((a, b) => {
    if (a.matchedByNumber !== b.matchedByNumber) {
      return a.matchedByNumber ? -1 : 1;
    }
    return a.question.number - b.question.number;
  });

  const topicResults: TopicSearchResult[] = [];
  for (const topic of data.topics) {
    if (normalizeForSearch(topic.title).includes(queryNorm)) {
      topicResults.push({
        topic,
        snippet: buildSnippet(topic.subtitle || topic.title, query, 68),
        matchedIn: 'title',
      });
      continue;
    }

    const matchingTag = topic.tags.find((t) => normalizeForSearch(t).includes(queryNorm));
    if (matchingTag || normalizeForSearch(topic.subtitle).includes(queryNorm)) {
      topicResults.push({
        topic,
        snippet: buildSnippet(topic.subtitle || topic.tags.join(' · '), query, 68),
        matchedIn: 'tag',
      });
      continue;
    }

    const blockMatch = findMatchInBlocks(topic.blocks, queryNorm);
    if (blockMatch) {
      topicResults.push({
        topic,
        snippet: buildSnippet(blockMatch.text, query, 68),
        matchedIn: 'content',
      });
    }
  }

  return {
    query,
    questions: questionResults,
    topics: topicResults,
  };
}

export function getAvailableMaterialTypes(
  entries: SearchableDisciplineEntry[],
  disciplineId: string | null = null,
): Record<SearchMaterialType, number> {
  const counts: Record<SearchMaterialType, number> = {
    theme: 0,
    lecture: 0,
    practice: 0,
    lab: 0,
    independent: 0,
    cheatsheet: 0,
    ticket: 0,
  };

  for (const entry of entries) {
    if (disciplineId && entry.disciplineId !== disciplineId) continue;
    counts.ticket += entry.data.questions.length;
    for (const topic of entry.data.topics) {
      counts[inferTopicMaterialType(topic)] += 1;
    }
  }

  return counts;
}

export function searchMultiDisciplines(
  entries: SearchableDisciplineEntry[],
  rawQuery: string,
  options: { disciplineId?: string | null; type?: SearchTypeFilter } = {},
): MultiSearchResponse {
  const query = rawQuery.trim();
  const emptyCounts: Record<SearchTypeFilter, number> = {
    all: 0,
    theme: 0,
    lecture: 0,
    practice: 0,
    lab: 0,
    independent: 0,
    cheatsheet: 0,
    ticket: 0,
  };

  if (!query) {
    return { query: '', items: [], typeCounts: emptyCounts };
  }

  const queryNorm = normalizeForSearch(query);
  const exactNumber = parseQuestionNumberQuery(query);
  const scopeDisciplineId = options.disciplineId ?? null;
  const activeType = options.type ?? 'all';

  const allMatches: MultiSearchResultItem[] = [];

  for (const entry of entries) {
    if (scopeDisciplineId && entry.disciplineId !== scopeDisciplineId) continue;
    const discTitleMatch =
      normalizeForSearch(entry.disciplineCode).includes(queryNorm) ||
      normalizeForSearch(entry.disciplineTitle).includes(queryNorm);

    // Search exam questions / tickets
    for (const question of entry.data.questions) {
      const matchedByNumber = exactNumber !== null && question.number === exactNumber;
      const titleMatch = normalizeForSearch(question.title).includes(queryNorm);
      const categoryMatch = normalizeForSearch(question.category).includes(queryNorm);
      const priorityMatch = normalizeForSearch(question.priorityTag ?? '').includes(queryNorm);

      const blockMatch =
        question.blocks && question.blocks.length > 0
          ? findMatchInBlocks(question.blocks, queryNorm)
          : null;

      if (!matchedByNumber && !titleMatch && !categoryMatch && !priorityMatch && !blockMatch) {
        continue;
      }

      let score = 40;
      if (matchedByNumber) score = 1000;
      else if (titleMatch) score = 720;
      else if (blockMatch?.isHeading) score = 600;
      else if (priorityMatch) score = 560;
      else if (categoryMatch) score = 420;
      else if (blockMatch) score = 360;

      const sourceText = titleMatch
        ? question.title
        : blockMatch?.isHeading
          ? blockMatch.text
          : priorityMatch && question.priorityTag
            ? `${question.priorityTag} - ${question.title}`
            : blockMatch
              ? blockMatch.text
              : question.category;

      allMatches.push({
        key: `${entry.disciplineId}:q:${question.id}`,
        disciplineId: entry.disciplineId,
        disciplineCode: entry.disciplineCode,
        kind: 'question',
        materialType: 'ticket',
        id: question.id,
        title: question.title,
        snippet: matchedByNumber
          ? question.category
          : buildSnippet(sourceText, query, 72),
        badge: `${entry.disciplineCode} · Билет #${String(question.number).padStart(2, '0')}`,
        number: question.number,
        score,
      });
    }

    // Search topics (lectures, practices, labs, independent)
    for (const topic of entry.data.topics) {
      const materialType = inferTopicMaterialType(topic);
      const titleMatch = normalizeForSearch(topic.title).includes(queryNorm);
      const subtitleMatch = normalizeForSearch(topic.subtitle).includes(queryNorm);
      const tagMatch = topic.tags.some((t) => normalizeForSearch(t).includes(queryNorm));
      const blockMatch = findMatchInBlocks(topic.blocks, queryNorm);

      if (!titleMatch && !subtitleMatch && !tagMatch && !blockMatch && !discTitleMatch) {
        continue;
      }

      let score = 100;
      let snippetSource = topic.subtitle || topic.title;
      if (titleMatch) {
        score = 820;
        snippetSource = topic.subtitle || topic.tags.join(' · ') || topic.title;
      } else if (blockMatch?.isHeading) {
        score = 620;
        snippetSource = blockMatch.text;
      } else if (subtitleMatch || tagMatch) {
        score = 540;
        snippetSource = topic.subtitle || topic.tags.join(' · ');
      } else if (blockMatch) {
        score = 340;
        snippetSource = blockMatch.text;
      } else if (discTitleMatch) {
        score = 180;
        snippetSource = topic.subtitle || entry.disciplineTitle;
      }

      allMatches.push({
        key: `${entry.disciplineId}:t:${topic.id}`,
        disciplineId: entry.disciplineId,
        disciplineCode: entry.disciplineCode,
        kind: 'topic',
        materialType,
        id: topic.id,
        title: topic.title,
        snippet: buildSnippet(snippetSource, titleMatch ? '' : query, 72),
        badge: `${entry.disciplineCode} · ${MATERIAL_TYPE_LABELS[materialType]}`,
        order: topic.order,
        score,
      });
    }
  }

  // Sort strictly by relevance score, then ticket number / topic order
  allMatches.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.kind !== b.kind) return a.kind === 'question' ? -1 : 1;
    return (a.number ?? a.order ?? 0) - (b.number ?? b.order ?? 0);
  });

  const typeCounts: Record<SearchTypeFilter, number> = {
    all: allMatches.length,
    theme: 0,
    lecture: 0,
    practice: 0,
    lab: 0,
    independent: 0,
    cheatsheet: 0,
    ticket: 0,
  };
  for (const item of allMatches) {
    typeCounts[item.materialType] += 1;
  }

  const filtered =
    activeType === 'all' ? allMatches : allMatches.filter((item) => item.materialType === activeType);

  return {
    query,
    items: filtered,
    typeCounts,
  };
}
