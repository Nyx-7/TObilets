import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Cloud,
  Download,
  FileText,
  Layers,
  Star,
} from 'lucide-react';
import { APP_NAME, APP_TAGLINE } from '../config/brand';
import type { DisciplineMeta, DisciplineSection } from '../types/exam';
import { DEFAULT_DISCIPLINE_ID } from '../data/disciplines';

interface HomeViewProps {
  disciplines: DisciplineMeta[];
  lastStudyRoute: string | null;
  onNavigatePath: (path: string) => void;
  onOpenDiscipline: (disciplineId: string, section: DisciplineSection) => void;
  onOpenSync: () => void;
}

function handleSpotlightMove(event: React.MouseEvent<HTMLElement>): void {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--mouse-x', `${event.clientX - rect.left}px`);
  event.currentTarget.style.setProperty('--mouse-y', `${event.clientY - rect.top}px`);
}

export const HomeView: React.FC<HomeViewProps> = ({
  disciplines,
  lastStudyRoute,
  onNavigatePath,
  onOpenDiscipline,
  onOpenSync,
}) => {
  const activeDisciplines = disciplines.filter((d) => d.status === 'active');

  return (
    <div className="animate-page-in mx-auto w-full max-w-[1440px] px-4 pt-8 pb-16 sm:px-6 lg:px-8 lg:pt-14 lg:pb-20">
      {/* Clean restrained Hero focused on theory & lectures */}
      <header className="max-w-3xl">
        <p className="font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
          {APP_NAME} · {APP_TAGLINE}
        </p>

        <h1 className="font-display mt-3 text-3xl leading-[1.12] font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-5xl text-balance">
          Лекции, теория и конспекты в одном месте
        </h1>

        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
          Структурированная база знаний с лекциями, практическими и лабораторными работами,
          таблицами, поиском по тексту и синхронизацией между устройствами - работает даже без
          интернета.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              lastStudyRoute
                ? onNavigatePath(lastStudyRoute)
                : onOpenDiscipline(DEFAULT_DISCIPLINE_ID, 'topics')
            }
            className="inline-flex min-h-[42px] items-center gap-2 rounded-md bg-[#FAFAFA] px-4 py-2 text-sm font-medium text-[#09090B] transition-colors hover:bg-[#E4E4E7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 active:scale-[0.98]"
          >
            <span>{lastStudyRoute ? 'Продолжить чтение' : 'Открыть теорию'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Disciplines directory */}
      <section aria-labelledby="discipline-heading" className="mt-10 lg:mt-14">
        <h2
          id="discipline-heading"
          className="font-display mb-4 text-base font-semibold tracking-[-0.015em] text-[#FAFAFA] sm:text-lg"
        >
          Дисциплины
        </h2>

        <div className="space-y-4">
          {activeDisciplines.map((disc) => (
            <article
              key={disc.id}
              onMouseMove={handleSpotlightMove}
              className="obs-surface obs-surface-interactive spotlight-card rounded-lg p-5 sm:p-7"
            >
              <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 max-w-2xl flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-white/[0.14] bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-medium text-[#FAFAFA]">
                      {disc.code}
                    </span>
                    {disc.semester && (
                      <span className="font-mono text-[11px] text-[#71717A]">{disc.semester}</span>
                    )}
                    {disc.teacher && (
                      <span className="text-xs text-[#A1A1AA]">Преп.: {disc.teacher}</span>
                    )}
                  </div>

                  <h3 className="font-display mt-3.5 text-xl leading-snug font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-2xl">
                    {disc.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                    {disc.description}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#A1A1AA]">
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[#D4D4D8]">
                      <Layers className="h-3.5 w-3.5 text-[#71717A]" aria-hidden="true" />
                      <span>
                        {disc.stats.topics} тем · {disc.stats.practices} ПР · {disc.stats.labs} ЛР
                      </span>
                    </span>
                    <span className="text-white/15" aria-hidden="true">
                      |
                    </span>
                    <span className="text-[#71717A]">Таблицы, схемы и конспекты</span>
                  </div>
                </div>

                {/* Primary entry into discipline */}
                <div className="flex shrink-0 flex-col gap-3 lg:w-[240px] lg:items-end">
                  <button
                    type="button"
                    onClick={() => onOpenDiscipline(disc.id, 'topics')}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md bg-[#FAFAFA] px-4 py-2 text-sm font-medium text-[#09090B] transition-colors hover:bg-[#E4E4E7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 active:scale-[0.98]"
                  >
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                    <span>Открыть теорию</span>
                  </button>
                  {lastStudyRoute && lastStudyRoute.startsWith(`/d/${disc.id}/`) && (
                    <button
                      type="button"
                      onClick={() => onNavigatePath(lastStudyRoute)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#FAFAFA]"
                    >
                      <span>Вернуться к материалу</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {/* Discipline-scoped internal sections */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                  <span className="text-[#71717A]">Материалы внутри:</span>
                  <button
                    type="button"
                    onClick={() => onOpenDiscipline(disc.id, 'topics')}
                    className="inline-flex items-center gap-1.5 font-medium text-[#D4D4D8] transition-colors hover:text-[#FAFAFA]"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-[#71717A]" aria-hidden="true" />
                    <span>Теория ({disc.stats.topics})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDiscipline(disc.id, 'tickets')}
                    className="inline-flex items-center gap-1.5 font-medium text-[#D4D4D8] transition-colors hover:text-[#FAFAFA]"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#71717A]" aria-hidden="true" />
                    <span>Билеты ({disc.stats.questions})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDiscipline(disc.id, 'priority')}
                    className="inline-flex items-center gap-1.5 font-medium text-[#D4D4D8] transition-colors hover:text-[#FAFAFA]"
                  >
                    <Star className="h-3.5 w-3.5 text-[#EAB308]" aria-hidden="true" />
                    <span>Доп. вопросы</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 3 concise capability cards */}
      <section aria-labelledby="how-heading" className="mt-10 border-t border-white/[0.07] pt-8 lg:mt-14">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2
            id="how-heading"
            className="font-display text-base font-semibold tracking-[-0.015em] text-[#FAFAFA] sm:text-lg"
          >
            Возможности
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="obs-surface rounded-lg p-5">
            <p className="font-mono text-[11px] font-medium text-[#71717A]">01 · СТРУКТУРА</p>
            <h3 className="font-display mt-2 text-base font-semibold text-[#FAFAFA]">
              Лекции, практики и лабораторные
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
              Каждая дисциплина собрана в одном месте: конспекты с оглавлением, таблицы, поиск по
              тексту и отдельные разделы для проверки знаний внутри предмета.
            </p>
          </div>

          <div className="obs-surface rounded-lg p-5">
            <p className="font-mono text-[11px] font-medium text-[#71717A]">02 · СИНХРОНИЗАЦИЯ</p>
            <h3 className="font-display mt-2 text-base font-semibold text-[#FAFAFA]">
              Один ID на телефон и ПК
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
              Создай защищённый код <span className="font-mono text-[#D4D4D8]">TO-XXXX-XXXX</span>{' '}
              или перенеси отметки офлайн по QR-коду без регистрации.
            </p>
            <button
              type="button"
              onClick={onOpenSync}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#FAFAFA] transition-colors hover:text-[#D4D4D8]"
            >
              <Cloud className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
              <span>Открыть синхронизацию</span>
            </button>
          </div>

          <div className="obs-surface rounded-lg p-5">
            <p className="font-mono text-[11px] font-medium text-[#71717A]">03 · ОФЛАЙН</p>
            <h3 className="font-display mt-2 text-base font-semibold text-[#FAFAFA]">
              Работает без интернета
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
              Добавь «{APP_NAME}» на экран телефона или компьютера: все лекции, темы и таблицы
              кэшируются целиком и открываются без сети.
            </p>
            <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-[#71717A]">
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Кнопка установки в верхней панели</span>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
