import type {
  DisciplineMeta,
  DisciplineSection,
  ExamData,
  LibraryConfig,
  LibraryFolder,
} from '../../types/exam';

export const DEFAULT_DISCIPLINE_ID = 'mdk-01-01';

type DisciplineJsonModule = { default: ExamData };
type DisciplineLoader = () => Promise<DisciplineJsonModule>;

// Built-in Vite glob loaders keep lazy code-splitting and guarantee loaders exist
// even if the virtual manifest import fails (e.g. proxy blocking /@id/__x00__ URLs or stale cache).
let JSON_LOADERS: Record<string, DisciplineLoader> = {};
try {
  JSON_LOADERS = import.meta.glob<DisciplineJsonModule>('./*.json');
} catch {
  // Standalone Node unit tests executed outside Vite do not define import.meta.glob
  JSON_LOADERS = {};
}

function getFallbackLoader(id: string): DisciplineLoader | undefined {
  return JSON_LOADERS[`./${id}.json`];
}

const NODE_FALLBACK_LIBRARY: LibraryConfig = {
  schemaVersion: 1,
  folders: [
    {
      id: 'ucheba-electro',
      title: 'Специальность · Электроэнергетика',
      parentId: null,
      icon: 'graduation',
      badge: 'Учёба',
      description:
        'Основные дисциплины, конспекты лекций, практики и экзаменационные билеты по специальности.',
      order: 1,
      defaultExpanded: true,
    },
  ],
  itemFolders: {
    'mdk-01-01': 'ucheba-electro',
    'op-09-ohrana-truda': 'ucheba-electro',
  },
};

const NODE_FALLBACK_DISCIPLINES: DisciplineMeta[] = [
  {
    id: 'mdk-01-01',
    code: 'МДК 01.01',
    title: 'Техническое обслуживание электрооборудования',
    shortTitle: 'ТО электрооборудования',
    direction: 'Электроэнергетика',
    description:
      'Конспекты лекций, практические и лабораторные работы по техническому обслуживанию электрооборудования на электростанциях. Внутри дисциплины также доступны билеты и дополнительные вопросы.',
    teacher: 'Абрамова Л.А.',
    semester: 'Курс 2026',
    order: 1,
    folderId: 'ucheba-electro',
    defaultTab: 'topics',
    status: 'active',
    stats: {
      questions: 48,
      topics: 38,
      practices: 11,
      labs: 4,
    },
  },
  {
    id: 'op-09-ohrana-truda',
    code: 'ОП.9',
    title: 'Охрана труда',
    shortTitle: 'Охрана труда',
    direction: 'Электроэнергетика',
    description:
      'Экзаменационные билеты (№1-40) и 9 дополнительных вопросов по охране труда, электробезопасности, пожарной безопасности и первой помощи.',
    teacher: 'Т.А. Атяшева',
    order: 2,
    folderId: 'ucheba-electro',
    defaultTab: 'questions',
    status: 'active',
    stats: {
      topics: 0,
      lectures: 0,
      practices: 0,
      labs: 0,
      independent: 0,
      questions: 49,
    },
  },
];

function attachLoader(item: DisciplineMeta): DisciplineMeta {
  if (typeof item.loader === 'function') {
    return item;
  }
  const fallbackLoader = getFallbackLoader(item.id);
  return fallbackLoader ? { ...item, loader: fallbackLoader } : item;
}

async function resolveLibraryAndDisciplines(): Promise<{
  disciplines: DisciplineMeta[];
  library: LibraryConfig;
}> {
  try {
    const mod = await import('virtual:disciplines-manifest');
    if (Array.isArray(mod.DISCIPLINES_MANIFEST) && mod.DISCIPLINES_MANIFEST.length > 0) {
      const library: LibraryConfig =
        mod.LIBRARY_CONFIG &&
        typeof mod.LIBRARY_CONFIG === 'object' &&
        Array.isArray(mod.LIBRARY_CONFIG.folders)
          ? mod.LIBRARY_CONFIG
          : NODE_FALLBACK_LIBRARY;
      return {
        disciplines: mod.DISCIPLINES_MANIFEST.map(attachLoader),
        library,
      };
    }
  } catch {
    // Fallback when running outside Vite or if virtual module URL is blocked/stale
  }

  return {
    disciplines: NODE_FALLBACK_DISCIPLINES.map(attachLoader),
    library: NODE_FALLBACK_LIBRARY,
  };
}

const RESOLVED_MANIFEST = await resolveLibraryAndDisciplines();

export const DISCIPLINES: DisciplineMeta[] = RESOLVED_MANIFEST.disciplines;
export const LIBRARY_CONFIG: LibraryConfig = RESOLVED_MANIFEST.library;
export const LIBRARY_FOLDERS: LibraryFolder[] = LIBRARY_CONFIG.folders;

export function getLibraryFolderById(id: string | null | undefined): LibraryFolder | undefined {
  if (!id) return undefined;
  return LIBRARY_FOLDERS.find((folder) => folder.id === id);
}

export function getDisciplineById(id: string | null | undefined): DisciplineMeta | undefined {
  if (!id) return undefined;
  return DISCIPLINES.find((item) => item.id === id);
}

export function getDisciplineDefaultSection(
  discipline: DisciplineMeta | undefined,
): DisciplineSection {
  if (!discipline) return 'topics';
  if (discipline.defaultTab === 'questions') return 'tickets';
  if (discipline.defaultTab === 'topics') return 'topics';
  return (discipline.stats.topics ?? 0) > 0 ? 'topics' : 'tickets';
}

export function getActiveDisciplines(): DisciplineMeta[] {
  return DISCIPLINES.filter((item) => item.status === 'active');
}

export function getActiveDirections(items: DisciplineMeta[] = DISCIPLINES): string[] {
  const seen = new Set<string>();
  for (const item of items) {
    if (item.status === 'active' && item.direction.trim()) {
      seen.add(item.direction.trim());
    }
  }
  return Array.from(seen);
}

export function formatDisciplineStats(stats: DisciplineMeta['stats']): string {
  const parts: string[] = [];
  if (typeof stats.topics === 'number' && stats.topics > 0) {
    parts.push(`${stats.topics} тем`);
  } else if (typeof stats.lectures === 'number' && stats.lectures > 0) {
    parts.push(`${stats.lectures} лекц.`);
  }
  if (typeof stats.practices === 'number' && stats.practices > 0) {
    parts.push(`${stats.practices} ПР`);
  }
  if (typeof stats.labs === 'number' && stats.labs > 0) {
    parts.push(`${stats.labs} ЛР`);
  }
  if (typeof stats.independent === 'number' && stats.independent > 0) {
    parts.push(`${stats.independent} СР`);
  }
  if (typeof stats.questions === 'number' && stats.questions > 0) {
    parts.push(`${stats.questions} билетов`);
  }
  return parts.join(' · ');
}
