import type { DisciplineMeta, ExamData } from '../../types/exam';

export const DEFAULT_DISCIPLINE_ID = 'mdk-01-01';

export const DISCIPLINES: DisciplineMeta[] = [
  {
    id: 'mdk-01-01',
    code: 'МДК 01.01',
    title: 'Техническое обслуживание электрооборудования',
    shortTitle: 'ТО электрооборудования',
    description:
      'Конспекты лекций, практические и лабораторные работы по техническому обслуживанию электрооборудования на электростанциях. Внутри дисциплины также доступны билеты и дополнительные вопросы.',
    teacher: 'Абрамова Л.А.',
    semester: 'Курс 2026',
    status: 'active',
    stats: {
      questions: 48,
      topics: 36,
      practices: 11,
      labs: 4,
    },
    loader: () => import('./mdk-01-01.json') as Promise<{ default: ExamData }>,
  },
  {
    id: 'mdk-01-02',
    code: 'МДК 01.02',
    title: 'Релейная защита и автоматизация',
    shortTitle: 'РЗА и автоматика',
    description:
      'Конспекты по принципам работы защит, уставкам, схемам оперативного тока и наладке терминалов. Раздел готовится к добавлению.',
    status: 'coming_soon',
    stats: {
      questions: 0,
      topics: 0,
      practices: 0,
      labs: 0,
    },
  },
  {
    id: 'mdk-02-01',
    code: 'МДК 02.01',
    title: 'Организация ремонта и диагностики',
    shortTitle: 'Ремонт и диагностика',
    description:
      'Технологические карты ремонта трансформаторов, выключателей, кабельных и воздушных линий, допуски и испытания. Скоро в базе.',
    status: 'coming_soon',
    stats: {
      questions: 0,
      topics: 0,
      practices: 0,
      labs: 0,
    },
  },
];

export function getDisciplineById(id: string | null | undefined): DisciplineMeta | undefined {
  if (!id) return undefined;
  return DISCIPLINES.find((item) => item.id === id);
}

export function getActiveDisciplines(): DisciplineMeta[] {
  return DISCIPLINES.filter((item) => item.status === 'active');
}
