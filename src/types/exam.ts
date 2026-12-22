export type ContentBlock =
  | { type: 'h1'; text: string }
  | { type: 'h2'; text: string }
  | { type: 'p'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] };

export interface ExamQuestion {
  id: string;
  number: number;
  title: string;
  category: string;
  isPriority: boolean;
  priorityTag: string | null;
  relatedTopicIds: string[];
}

export interface ExamTopic {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  category: string;
  tags: string[];
  isPriority: boolean;
  blocks: ContentBlock[];
}

export interface ExamData {
  meta: {
    title: string;
    subtitle: string;
    teacher: string;
    totalQuestions: number;
    totalTopics: number;
    priorityTopicIds: string[];
  };
  categories: string[];
  questions: ExamQuestion[];
  topics: ExamTopic[];
}

export type ActiveTab = 'questions' | 'topics' | 'priority';
export type FontSizeOption = 'sm' | 'md' | 'lg';
export type QuestionStatus = 'none' | 'learning' | 'mastered';
export type LearnStatusFilter = 'all' | 'none' | 'learning' | 'mastered';
export type TopicTypeFilter = 'all' | 'lecture' | 'practice' | 'lab' | 'priority' | 'notes';
export type FlashcardCategory = 'Трансформаторы' | 'СИЗ' | 'ПР №11 (Такелаж)';
export type ConsentState = 'unknown' | 'accepted' | 'session';
export type SyncState = 'idle' | 'loading' | 'saving' | 'saved' | 'error' | 'unconfigured';

export interface Flashcard {
  id: string;
  category: FlashcardCategory;
  question: string;
  answer: string;
}

export interface SyncedProgressPayload {
  questionStatuses: Record<string, QuestionStatus>;
  masteredFlashcardIds: string[];
  updatedAt: string;
}

export interface ExamProgressState {
  questionStatuses: Record<string, QuestionStatus>;
  masteredFlashcardIds: string[];
  fontSize: FontSizeOption;
  activeTab: ActiveTab;
}
