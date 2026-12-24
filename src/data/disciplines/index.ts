import type { DisciplineMeta, DisciplineSection } from '../../types/exam';

export const DEFAULT_DISCIPLINE_ID = 'mdk-01-01';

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

async function resolveDisciplinesManifest(): Promise<DisciplineMeta[]> {
  try {
    const mod = await import('virtual:disciplines-manifest');
    if (Array.isArray(mod.DISCIPLINES_MANIFEST) && mod.DISCIPLINES_MANIFEST.length > 0) {
      return mod.DISCIPLINES_MANIFEST;
    }
  } catch {
    // Fallback for standalone Node unit tests executed outside Vite
  }
  return NODE_FALLBACK_DISCIPLINES;
}

export const DISCIPLINES: DisciplineMeta[] = await resolveDisciplinesManifest();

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
