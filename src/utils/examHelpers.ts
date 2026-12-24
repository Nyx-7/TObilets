import type {
  ContentBlock,
  ExamQuestion,
  ExamTopic,
  LearnStatusFilter,
  QuestionStatus,
  TopicTypeFilter,
} from '../types/exam';

export type TagTone = 'practice' | 'lab' | 'lecture' | 'priority' | 'notes';

export interface TocItem {
  id: string;
  level: 1 | 2;
  text: string;
  blockIndex: number;
}

export interface StatusCounts {
  none: number;
  learning: number;
  mastered: number;
  total: number;
}

export function formatQuestionNumber(num: number): string {
  return String(num).padStart(2, '0');
}

export function classifyTopicTag(tag: string): TagTone {
  const normalized = tag.trim().toLowerCase();
  if (normalized === 'приоритет') {
    return 'priority';
  }
  if (normalized.startsWith('пр')) {
    return 'practice';
  }
  if (normalized.startsWith('лр')) {
    return 'lab';
  }
  if (normalized.startsWith('лк') || normalized === 'лекция') {
    return 'lecture';
  }
  return 'notes';
}

/**
 * Calm monochrome glass tags per DESIGN.md - color is reserved strictly for priority/status.
 */
export function getTagBadgeClass(tone: TagTone): string {
  if (tone === 'priority') {
    return 'bg-amber-400/10 text-amber-300 border border-amber-400/25';
  }
  return 'bg-white/[0.04] text-[#A1A1AA] border border-white/[0.09]';
}

export function matchesTopicType(topic: ExamTopic, filter: TopicTypeFilter): boolean {
  if (filter === 'all') {
    return true;
  }
  if (filter === 'priority') {
    return topic.isPriority;
  }
  return topic.tags.some((tag) => {
    const low = tag.trim().toLowerCase();
    switch (filter) {
      case 'lecture':
        return low.startsWith('лк') || low === 'лекция';
      case 'practice':
        return low.startsWith('пр') && low !== 'приоритет';
      case 'lab':
        return low.startsWith('лр');
      case 'independent':
        return low === 'ср' || low.startsWith('ср ') || low.startsWith('самостоятельн');
      case 'notes':
        return low === 'шпаргалка' || low === 'доп. конспект';
      default:
        return true;
    }
  });
}

export function getQuestionStatus(
  questionStatuses: Record<string, QuestionStatus>,
  id: string,
): QuestionStatus {
  return questionStatuses[id] ?? 'none';
}

export function countQuestionStatuses(
  questions: ExamQuestion[],
  questionStatuses: Record<string, QuestionStatus>,
): StatusCounts {
  let learning = 0;
  let mastered = 0;
  for (const q of questions) {
    const st = getQuestionStatus(questionStatuses, q.id);
    if (st === 'mastered') {
      mastered += 1;
    } else if (st === 'learning') {
      learning += 1;
    }
  }
  return {
    none: Math.max(0, questions.length - learning - mastered),
    learning,
    mastered,
    total: questions.length,
  };
}

export function filterQuestions(
  questions: ExamQuestion[],
  options: {
    category: string;
    priorityOnly: boolean;
    status: LearnStatusFilter;
    questionStatuses: Record<string, QuestionStatus>;
  },
): ExamQuestion[] {
  const { category, priorityOnly, status, questionStatuses } = options;
  return questions.filter((q) => {
    if (category !== 'all' && q.category !== category) {
      return false;
    }
    if (priorityOnly && !q.isPriority) {
      return false;
    }
    const qStatus = getQuestionStatus(questionStatuses, q.id);
    if (status !== 'all' && qStatus !== status) {
      return false;
    }
    return true;
  });
}

export function filterTopics(
  topics: ExamTopic[],
  options: {
    category: string;
    typeFilter: TopicTypeFilter;
  },
): ExamTopic[] {
  const { category, typeFilter } = options;
  return topics.filter((topic) => {
    if (category !== 'all' && topic.category !== category) {
      return false;
    }
    return matchesTopicType(topic, typeFilter);
  });
}

export function groupTopicsByCategory(
  topics: ExamTopic[],
  orderedCategories: string[],
): Array<{ category: string; topics: ExamTopic[] }> {
  const map = new Map<string, ExamTopic[]>();
  for (const topic of topics) {
    const bucket = map.get(topic.category);
    if (bucket) {
      bucket.push(topic);
    } else {
      map.set(topic.category, [topic]);
    }
  }

  const groups: Array<{ category: string; topics: ExamTopic[] }> = [];
  for (const category of orderedCategories) {
    const items = map.get(category);
    if (items && items.length > 0) {
      groups.push({ category, topics: items });
      map.delete(category);
    }
  }
  for (const [category, items] of map.entries()) {
    groups.push({ category, topics: items });
  }
  return groups;
}

export function extractTopicSections(
  topics: ExamTopic[],
  orderedSections?: string[],
): string[] {
  const present = new Set<string>();
  const encounterOrder: string[] = [];
  for (const topic of topics) {
    const section = typeof topic.section === 'string' ? topic.section.trim() : '';
    if (section && !present.has(section)) {
      present.add(section);
      encounterOrder.push(section);
    }
  }
  if (present.size === 0) {
    return [];
  }

  const result: string[] = [];
  const added = new Set<string>();
  if (Array.isArray(orderedSections)) {
    for (const raw of orderedSections) {
      const section = typeof raw === 'string' ? raw.trim() : '';
      if (section && present.has(section) && !added.has(section)) {
        result.push(section);
        added.add(section);
      }
    }
  }
  for (const section of encounterOrder) {
    if (!added.has(section)) {
      result.push(section);
      added.add(section);
    }
  }
  return result;
}

export function buildTopicToQuestionsMap(questions: ExamQuestion[]): Map<string, ExamQuestion[]> {
  const map = new Map<string, ExamQuestion[]>();
  for (const question of questions) {
    for (const topicId of question.relatedTopicIds) {
      const existing = map.get(topicId);
      if (existing) {
        existing.push(question);
      } else {
        map.set(topicId, [question]);
      }
    }
  }
  return map;
}

export function makeHeadingId(prefix: string, blockIndex: number): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '-');
  return `${safePrefix}-h-${blockIndex}`;
}

export function extractTopicToc(blocks: ContentBlock[], idPrefix: string): TocItem[] {
  const items: TocItem[] = [];
  blocks.forEach((block, index) => {
    if (block.type === 'h1' || block.type === 'h2') {
      items.push({
        id: makeHeadingId(idPrefix, index),
        level: block.type === 'h1' ? 1 : 2,
        text: block.text,
        blockIndex: index,
      });
    }
  });
  return items;
}

const KNOWN_PARAGRAPH_PREFIXES = [
  'Цель работы:',
  'Цель занятия:',
  'Цель:',
  'Тема:',
  'Вывод:',
  'Задание:',
  'Важно запомнить:',
  'Назначение:',
];

export function splitParagraphPrefix(text: string): { prefix: string; rest: string } | null {
  for (const prefix of KNOWN_PARAGRAPH_PREFIXES) {
    if (text.startsWith(prefix)) {
      return {
        prefix,
        rest: text.slice(prefix.length),
      };
    }
  }
  return null;
}

const LEAD_NUMBER_RE = /^(\d+\.|•)\s+/;

export function splitParagraphLeadNumber(text: string): { marker: string; rest: string } | null {
  const match = LEAD_NUMBER_RE.exec(text);
  if (!match) {
    return null;
  }
  return {
    marker: match[1],
    rest: text.slice(match[0].length),
  };
}

export function getCheatSheetTopic(topics: ExamTopic[]): ExamTopic | undefined {
  return (
    topics.find((t) => t.kind === 'cheatsheet') ??
    topics.find((t) => t.id === 't33') ??
    topics.find((t) => t.tags.some((tag) => tag.trim().toLowerCase() === 'шпаргалка'))
  );
}

export function pickRandomQuestion(
  questions: ExamQuestion[],
  questionStatuses: Record<string, QuestionStatus>,
  excludeId?: string,
  rng: () => number = Math.random,
): { question: ExamQuestion; allMastered: boolean } | null {
  if (questions.length === 0) {
    return null;
  }
  const notMastered = questions.filter(
    (q) => getQuestionStatus(questionStatuses, q.id) !== 'mastered',
  );
  const allMastered = notMastered.length === 0;
  const basePool = allMastered ? questions : notMastered;
  const candidates =
    basePool.length > 1 && excludeId ? basePool.filter((q) => q.id !== excludeId) : basePool;
  const index = Math.min(candidates.length - 1, Math.floor(rng() * candidates.length));
  return { question: candidates[index], allMastered };
}

export function getFontSizeClass(size: 'sm' | 'md' | 'lg'): string {
  switch (size) {
    case 'sm':
      return 'text-[14.5px]';
    case 'lg':
      return 'text-[17.5px]';
    case 'md':
    default:
      return 'text-[16px]';
  }
}

export function computeCompletionPercent(masteredCount: number, totalCount: number): number {
  if (totalCount <= 0) {
    return 0;
  }
  return Math.round((Math.min(masteredCount, totalCount) / totalCount) * 100);
}

const RAW_PHOTO_TAIL_RE =
  /\s*\([^)]*(?:IMG\d+|\d{4,})\.(?:jpe?g|png|webp|heic)\)/gi;
const RAW_SOURCE_PREFIX_RE = /^[^|]+\|\s*Источник:\s*/i;

/**
 * Strips raw camera filenames (e.g. (62606.jpg), (IMG20261222174814.jpg)) and
 * redundant discipline prefix from topic subtitles at render time without
 * mutating the underlying dataset.
 */
export function cleanTopicSubtitle(subtitle: string): string {
  const withoutPrefix = subtitle.replace(RAW_SOURCE_PREFIX_RE, '');
  const withoutPhotos = withoutPrefix.replace(RAW_PHOTO_TAIL_RE, '');
  return withoutPhotos
    .replace(/,\s*конспект тетради\s*$/i, ', конспект тетради')
    .replace(/\s{2,}/g, ' ')
    .replace(/[,;\s]+$/, '')
    .trim();
}

/**
 * Builds a deterministic, gapless 1..N numbering map matching category display order.
 */
export function buildSequentialTopicNumbers(
  groups: Array<{ category: string; topics: ExamTopic[] }>,
): Map<string, number> {
  const map = new Map<string, number>();
  let idx = 1;
  for (const group of groups) {
    for (const topic of group.topics) {
      map.set(topic.id, idx);
      idx += 1;
    }
  }
  return map;
}

