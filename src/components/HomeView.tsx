import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Cloud,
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
  masteredCount: number;
  learningCount: number;
  totalQuestions: number;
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
  masteredCount,
  learningCount,
  totalQuestions,
  onNavigatePath,
  onOpenDiscipline,
  onOpenSync,
}) => {
  const activeDisciplines = disciplines.filter((d) => d.status === 'active');
  const firstDiscipline = activeDisciplines[0];

  const handlePrimaryHeroAction = () => {
    if (lastStudyRoute) {
      onNavigatePath(lastStudyRoute);
      return;
    }
    onOpenDiscipline(firstDiscipline?.id ?? DEFAULT_DISCIPLINE_ID, 'topics');
  };

  return (
    <div className="animate-page-in mx-auto w-full max-w-[1160px] px-4 pt-8 pb-24 sm:px-6 lg:px-8 lg:pt-14 lg:pb-16">
      {/* Clean restrained Hero */}
      <header className="relative z-10 max-w-3xl">
        <p className="font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
          {APP_NAME} · {APP_TAGLINE}
        </p>

        <h1 className="font-display mt-3 text-3xl leading-[1.12] font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-5xl text-balance">
          Учебные материалы и конспекты в одном месте
        </h1>

        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
          Лекции, практические и лабораторные работы с оглавлением, поиском и синхронизацией между
          устройствами - работает полностью без интернета.
        </p>

        <div className="mt-6">
          <button
            type="button"
            onClick={handlePrimaryHeroAction}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#FAFAFA] px-5 py-2.5 text-sm font-medium text-[#09090B] transition-colors hover:bg-[#E4E4E7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 active:scale-[0.98]"
          >
            <span>
              {lastStudyRoute
                ? 'Продолжить'
                : `Открыть ${firstDiscipline?.code ?? 'материалы'}`}
            </span>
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
          {activeDisciplines.map((disc) => {
            const discTotal = totalQuestions || disc.stats.questions;
            const masteredRatio = discTotal > 0 ? Math.min(1, masteredCount / discTotal) : 0;
            const learningRatio =
              discTotal > 0 ? Math.min(1 - masteredRatio, learningCount / discTotal) : 0;

            return (
              <article
                key={disc.id}
                role="link"
                tabIndex={0}
                onMouseMove={handleSpotlightMove}
                onClick={() => onOpenDiscipline(disc.id, 'topics')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenDiscipline(disc.id, 'topics');
                  }
                }}
                aria-label={`Открыть дисциплину ${disc.code}: ${disc.title}`}
                className="obs-surface obs-surface-interactive spotlight-card cursor-pointer rounded-xl p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35 sm:p-7"
              >
                <div className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_auto] md:items-center md:gap-8">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="rounded-md border border-white/[0.14] bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-medium text-[#FAFAFA]">
                        {disc.code}
                      </span>
                      {disc.teacher && (
                        <span className="text-xs text-[#A1A1AA]">Преп.: {disc.teacher}</span>
                      )}
                    </div>

                    <h3 className="font-display mt-3.5 text-xl leading-snug font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-2xl">
                      {disc.title}
                    </h3>
                    <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#A1A1AA]">
                      {disc.description}
                    </p>

                    <div className="mt-4 inline-flex items-center gap-1.5 font-mono text-xs text-[#D4D4D8] tabular-nums">
                      <Layers className="h-3.5 w-3.5 text-[#71717A]" aria-hidden="true" />
                      <span>
                        {disc.stats.topics} тем · {disc.stats.practices} ПР · {disc.stats.labs} ЛР
                      </span>
                    </div>

                    {/* Compact dual-color preparation progress bar */}
                    {discTotal > 0 && (
                      <div className="mt-4 max-w-md">
                        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                          <span className="text-[#A1A1AA]">
                            Освоено{' '}
                            <span className="font-mono font-medium text-[#FAFAFA] tabular-nums">
                              {masteredCount}
                            </span>{' '}
                            из{' '}
                            <span className="font-mono text-[#D4D4D8] tabular-nums">
                              {discTotal}
                            </span>{' '}
                            билетов
                          </span>
                          {learningCount > 0 && (
                            <span className="font-mono text-[11px] text-[#EAB308] tabular-nums">
                              Повторить: {learningCount}
                            </span>
                          )}
                        </div>
                        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className="h-full bg-[#34D399] transition-[width] duration-300"
                            style={{ width: `${masteredRatio * 100}%` }}
                          />
                          <div
                            className="h-full bg-[#EAB308] transition-[width] duration-300"
                            style={{ width: `${learningRatio * 100}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 md:justify-end">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDiscipline(disc.id, 'topics');
                      }}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#FAFAFA] px-5 py-2.5 text-sm font-medium text-[#09090B] transition-colors hover:bg-[#E4E4E7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 active:scale-[0.98] md:w-auto md:min-w-[148px]"
                    >
                      <span>Открыть</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Quick discipline section links */}
                <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-4">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenDiscipline(disc.id, 'topics');
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-white/[0.09] bg-white/[0.03] px-3 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.20] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
                    <span>Теория ({disc.stats.topics})</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenDiscipline(disc.id, 'tickets');
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-white/[0.09] bg-white/[0.03] px-3 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.20] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
                    <span>Билеты ({disc.stats.questions})</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenDiscipline(disc.id, 'priority');
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-white/[0.09] bg-white/[0.03] px-3 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-[#EAB308]/35 hover:bg-[#EAB308]/10 hover:text-[#FAFAFA]"
                  >
                    <Star className="h-3.5 w-3.5 text-[#EAB308]" aria-hidden="true" />
                    <span>Доп. вопросы</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3 concise capability cards */}
      <section aria-labelledby="how-heading" className="mt-10 border-t border-white/[0.07] pt-8 lg:mt-14">
        <h2
          id="how-heading"
          className="font-display mb-5 text-base font-semibold tracking-[-0.015em] text-[#FAFAFA] sm:text-lg"
        >
          Возможности
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:gap-5">
          <div className="obs-surface rounded-xl p-5">
            <p className="font-mono text-[11px] font-medium text-[#A1A1AA]">01 · СТРУКТУРА</p>
            <h3 className="font-display mt-2 text-base font-semibold text-[#FAFAFA]">
              Лекции, практики и лабораторные
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
              Конспекты с оглавлением, таблицы, поиск по всему тексту и разделы самопроверки внутри
              каждой дисциплины.
            </p>
          </div>

          <div className="obs-surface rounded-xl p-5">
            <p className="font-mono text-[11px] font-medium text-[#A1A1AA]">02 · СИНХРОНИЗАЦИЯ</p>
            <h3 className="font-display mt-2 text-base font-semibold text-[#FAFAFA]">
              Один ID на телефон и ПК
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
              Создай код <span className="font-mono text-[#E4E4E7]">TO-XXXX-XXXX</span> или перенеси
              отметки офлайн по QR-коду без регистрации.
            </p>
            <button
              type="button"
              onClick={onOpenSync}
              className="mt-3 inline-flex min-h-[34px] items-center gap-1.5 text-xs font-medium text-[#FAFAFA] transition-colors hover:text-[#D4D4D8] hover:underline hover:underline-offset-4"
            >
              <Cloud className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
              <span>Открыть синхронизацию</span>
            </button>
          </div>

          <div className="obs-surface rounded-xl p-5">
            <p className="font-mono text-[11px] font-medium text-[#A1A1AA]">03 · ОФЛАЙН</p>
            <h3 className="font-display mt-2 text-base font-semibold text-[#FAFAFA]">
              Работает без интернета
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
              Добавь «{APP_NAME}» на экран телефона или компьютера: все лекции, темы и таблицы
              кэшируются и открываются без сети.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
