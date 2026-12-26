export type ListStyle =
  | 'disc'
  | 'dash'
  | 'decimal'
  | 'decimal-paren'
  | 'roman'
  | 'alpha-ru'
  | 'alpha-en'
  | 'check';

export type ContentBlock =
  | { type: 'h1'; text: string }
  | { type: 'h2'; text: string }
  | { type: 'p'; text: string }
  | { type: 'ul'; items: string[]; listStyle?: ListStyle; start?: number }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'formula'; tex: string; caption?: string }
  | {
      type: 'image';
      src: string;
      alt: string;
      caption?: string;
      invertOnDark?: boolean;
      maxWidth?: 'sm' | 'md' | 'lg' | 'full';
      widthPercent?: number;
      align?: 'left' | 'center' | 'right';
      layout?: 'block' | 'float-left' | 'float-right';
    };

export interface ExamQuestion {
  id: string;
  number: number;
  title: string;
  category: string;
  isPriority: boolean;
  priorityTag: string | null;
  relatedTopicIds: string[];
  blocks?: ContentBlock[];
  audioScript?: string;
}

export type TopicKind = 'theme' | 'lecture' | 'practice' | 'lab' | 'cheatsheet';

export interface ExamTopic {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  category: string;
  tags: string[];
  isPriority: boolean;
  kind?: TopicKind;
  section?: string;
  blocks: ContentBlock[];
  audioScript?: string;
}

export interface ExamDisciplineHeader {
  id?: string;
  code?: string;
  title?: string;
  shortTitle?: string;
  direction?: string;
  description?: string;
  teacher?: string;
  semester?: string;
  order?: number;
  defaultTab?: 'topics' | 'questions';
  stats?: DisciplineStats;
}

export interface ExamData {
  schemaVersion?: number;
  discipline?: ExamDisciplineHeader;
  meta: {
    title: string;
    subtitle: string;
    teacher: string;
    totalQuestions: number;
    totalTopics: number;
    priorityTopicIds: string[];
  };
  categories: string[];
  sections?: string[];
  questions: ExamQuestion[];
  topics: ExamTopic[];
  flashcards?: Flashcard[];
}

export interface DisciplineStats {
  topics?: number;
  lectures?: number;
  practices?: number;
  labs?: number;
  independent?: number;
  questions?: number;
}

export type LibraryFolderIcon =
  | 'folder'
  | 'graduation'
  | 'zap'
  | 'atom'
  | 'music'
  | 'book'
  | 'wrench'
  | 'shield'
  | 'code'
  | 'sparkles';

export interface LibraryFolder {
  id: string;
  title: string;
  parentId: string | null;
  icon?: LibraryFolderIcon;
  badge?: string;
  description?: string;
  order: number;
  defaultExpanded?: boolean;
}

export interface LibraryConfig {
  schemaVersion: 1;
  folders: LibraryFolder[];
  itemFolders: Record<string, string | null>;
}

export interface DisciplineMeta {
  id: string;
  code: string;
  title: string;
  shortTitle: string;
  direction: string;
  description: string;
  teacher?: string;
  semester?: string;
  order?: number;
  folderId?: string | null;
  defaultTab?: 'topics' | 'questions';
  status: 'active' | 'coming_soon';
  stats: DisciplineStats;
  loader?: () => Promise<{ default: ExamData }>;
}

export type ActiveTab = 'home' | 'disciplines' | 'questions' | 'topics' | 'priority';
export type DisciplineSection = 'tickets' | 'topics' | 'priority';
export type FontSizeOption = 'sm' | 'md' | 'lg';
export type QuestionStatus = 'none' | 'learning' | 'mastered';
export type LearnStatusFilter = 'all' | 'none' | 'learning' | 'mastered';
export type TopicTypeFilter = 'all' | 'lecture' | 'practice' | 'lab' | 'independent' | 'priority' | 'notes';
export type FlashcardCategory = 'Трансформаторы' | 'СИЗ' | 'ПР №11 (Такелаж)' | (string & {});
export type ConsentState = 'unknown' | 'accepted' | 'session';
export type SyncState =
  | 'idle'
  | 'loading'
  | 'saving'
  | 'saved'
  | 'conflict'
  | 'error'
  | 'unconfigured';

export interface Flashcard {
  id: string;
  category: FlashcardCategory;
  question: string;
  answer: string;
}

export interface DisciplineProgress {
  questionStatuses: Record<string, QuestionStatus>;
  masteredFlashcardIds: string[];
}

export interface CloudProgressPayload {
  schemaVersion: 2;
  rev: number;
  updatedAt: number;
  disciplines: Record<string, DisciplineProgress>;
}

export interface PendingRemoteUpdate {
  rev: number;
  updatedAt: number;
  disciplines: Record<string, DisciplineProgress>;
  source: 'poll' | 'conflict';
}

export interface AppRoute {
  page: 'home' | 'disciplines' | 'discipline';
  disciplineId: string | null;
  section: DisciplineSection | null;
  itemId: string | null;
  folderId?: string | null;
}

export interface LegacySyncedProgressPayload {
  questionStatuses: Record<string, QuestionStatus>;
  masteredFlashcardIds: string[];
  updatedAt?: string | number;
}
