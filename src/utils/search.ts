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

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function splitByHighlight(text: string, rawQuery: string): HighlightSegment[] {
  const query = rawQuery.trim();
  if (!query || !text) {
    return [{ text, isMatch: false }];
  }

  const pattern = new RegExp(`(${escapeRegExp(query)})`, 'gi');
  const parts = text.split(pattern);
  const queryLower = query.toLowerCase();

  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      isMatch: part.toLowerCase() === queryLower,
    }));
}

export function buildSnippet(text: string, rawQuery: string, radius = 64): string {
  const cleanText = text.replace(/\s+/g, ' ').trim();
  const query = rawQuery.trim();
  if (!query) {
    return cleanText.slice(0, radius * 2);
  }

  const index = cleanText.toLowerCase().indexOf(query.toLowerCase());
  if (index === -1) {
    return cleanText.length > radius * 2 ? `${cleanText.slice(0, radius * 2)}…` : cleanText;
  }

  const start = Math.max(0, index - radius);
  const end = Math.min(cleanText.length, index + query.length + radius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < cleanText.length ? '…' : '';
  return `${prefix}${cleanText.slice(start, end)}${suffix}`;
}

function findMatchInBlocks(blocks: ContentBlock[], queryLower: string): string | null {
  for (const block of blocks) {
    if (block.type === 'h1' || block.type === 'h2' || block.type === 'p') {
      if (block.text.toLowerCase().includes(queryLower)) {
        return block.text;
      }
    } else if (block.type === 'ul') {
      for (const item of block.items) {
        if (item.toLowerCase().includes(queryLower)) {
          return item;
        }
      }
    } else if (block.type === 'table') {
      for (const header of block.headers) {
        if (header.toLowerCase().includes(queryLower)) {
          return header;
        }
      }
      for (const row of block.rows) {
        for (const cell of row) {
          if (cell.toLowerCase().includes(queryLower)) {
            return cell;
          }
        }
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

export function searchExamData(data: ExamData, rawQuery: string): SearchResults {
  const query = rawQuery.trim();
  if (!query) {
    return { query: '', questions: [], topics: [] };
  }

  const queryLower = query.toLowerCase();
  const exactNumber = parseQuestionNumberQuery(query);

  const questionResults: QuestionSearchResult[] = [];
  for (const question of data.questions) {
    const matchedByNumber = exactNumber !== null && question.number === exactNumber;
    const titleMatches = question.title.toLowerCase().includes(queryLower);
    const categoryMatches = question.category.toLowerCase().includes(queryLower);
    const priorityTagMatches = (question.priorityTag ?? '').toLowerCase().includes(queryLower);

    if (matchedByNumber || titleMatches || categoryMatches || priorityTagMatches) {
      const sourceText = titleMatches
        ? question.title
        : priorityTagMatches && question.priorityTag
          ? `${question.priorityTag} — ${question.title}`
          : question.title;
      questionResults.push({
        question,
        matchedByNumber,
        snippet: buildSnippet(sourceText, matchedByNumber ? '' : query, 72),
      });
    }
  }

  // Put exact ticket number matches first
  questionResults.sort((a, b) => {
    if (a.matchedByNumber !== b.matchedByNumber) {
      return a.matchedByNumber ? -1 : 1;
    }
    return a.question.number - b.question.number;
  });

  const topicResults: TopicSearchResult[] = [];
  for (const topic of data.topics) {
    if (topic.title.toLowerCase().includes(queryLower)) {
      topicResults.push({
        topic,
        snippet: buildSnippet(topic.subtitle || topic.title, query, 68),
        matchedIn: 'title',
      });
      continue;
    }

    const matchingTag = topic.tags.find((t) => t.toLowerCase().includes(queryLower));
    if (matchingTag || topic.subtitle.toLowerCase().includes(queryLower)) {
      topicResults.push({
        topic,
        snippet: buildSnippet(topic.subtitle || topic.tags.join(' · '), query, 68),
        matchedIn: 'tag',
      });
      continue;
    }

    const blockMatch = findMatchInBlocks(topic.blocks, queryLower);
    if (blockMatch) {
      topicResults.push({
        topic,
        snippet: buildSnippet(blockMatch, query, 68),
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
