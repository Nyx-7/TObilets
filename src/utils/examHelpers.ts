import type {
  ContentBlock,
  ExamQuestion,
  ExamTopic,
  LearnStatusFilter,
  TopicTypeFilter,
} from '../types/exam';

export type TagTone = 'practice' | 'lab' | 'lecture' | 'priority' | 'notes';

export interface TocItem {
  id: string;
  level: 1 | 2;
  text: string;
  blockIndex: number;
}

export function formatQuestionNumber(num: number): string {
  return `#${String(num).padStart(2, '0')}`;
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

export function getTagBadgeClass(tone: TagTone): string {
  switch (tone) {
    case 'priority':
      return 'bg-amber-400/10 text-amber-300 border border-amber-400/25';
    case 'practice':
      return 'bg-indigo-400/10 text-indigo-300 border border-indigo-400/25';
    case 'lab':
      return 'bg-teal-400/10 text-teal-300 border border-teal-400/25';
    case 'lecture':
      return 'bg-slate-400/10 text-slate-300 border border-white/12';
    case 'notes':
    default:
      return 'bg-sky-400/10 text-sky-300 border border-sky-400/25';
  }
}

export function matchesTopicType(topic: ExamTopic, filter: TopicTypeFilter): boolean {
  if (filter === 'all') {
    return true;
  }
  if (filter === 'priority') {
    return topic.isPriority;
  }
  return topic.tags.some((tag) => {
    const t = tag.trim();
    const low = t.toLowerCase();
    switch (filter) {
      case 'lecture':
        return low.startsWith('лк') || low === 'лекция';
      case 'practice':
        return low.startsWith('пр');
      case 'lab':
        return low.startsWith('лр');
      case 'notes':
        return low === 'шпаргалка' || low === 'доп. конспект';
      default:
        return true;
    }
  });
}

export function filterQuestions(
  questions: ExamQuestion[],
  options: {
    category: string;
    priorityOnly: boolean;
    status: LearnStatusFilter;
    learnedSet: Set<string>;
  },
): ExamQuestion[] {
  const { category, priorityOnly, status, learnedSet } = options;
  return questions.filter((q) => {
    if (category !== 'all' && q.category !== category) {
      return false;
    }
    if (priorityOnly && !q.isPriority) {
      return false;
    }
    const isLearned = learnedSet.has(q.id);
    if (status === 'learned' && !isLearned) {
      return false;
    }
    if (status === 'unlearned' && isLearned) {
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
    topics.find((t) => t.id === 't33') ??
    topics.find((t) => t.tags.some((tag) => tag.trim().toLowerCase() === 'шпаргалка'))
  );
}

export function pickRandomQuestion(
  questions: ExamQuestion[],
  learnedSet: Set<string>,
  excludeId?: string,
  rng: () => number = Math.random,
): { question: ExamQuestion; allLearned: boolean } | null {
  if (questions.length === 0) {
    return null;
  }
  const unlearned = questions.filter((q) => !learnedSet.has(q.id));
  const allLearned = unlearned.length === 0;
  const basePool = allLearned ? questions : unlearned;
  const candidates =
    basePool.length > 1 && excludeId ? basePool.filter((q) => q.id !== excludeId) : basePool;
  const index = Math.min(candidates.length - 1, Math.floor(rng() * candidates.length));
  return { question: candidates[index], allLearned };
}

export function getFontSizeClass(size: 'sm' | 'md' | 'lg'): string {
  switch (size) {
    case 'sm':
      return 'text-[14px]';
    case 'lg':
      return 'text-[18px]';
    case 'md':
    default:
      return 'text-[16px]';
  }
}

export function computeCompletionPercent(learnedCount: number, totalCount: number): number {
  if (totalCount <= 0) {
    return 0;
  }
  return Math.round((Math.min(learnedCount, totalCount) / totalCount) * 100);
}
