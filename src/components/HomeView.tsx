import React from 'react';
import { ArrowRight, Cloud, Layers } from 'lucide-react';
import { APP_NAME, APP_TAGLINE } from '../config/brand';
import type { DisciplineMeta, DisciplineSection, SyncState } from '../types/exam';
import { Footer } from './Footer';

interface HomeViewProps {
  disciplines: DisciplineMeta[];
  lastStudyRoute: string | null;
  syncId: string | null;
  syncState: SyncState;
  onNavigatePath: (path: string) => void;
  onOpenDiscipline: (disciplineId: string, section: DisciplineSection) => void;
  onOpenSync: () => void;
  onOpenWelcome: () => void;
}

function handleSpotlightMove(event: React.MouseEvent<HTMLElement>): void {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--mouse-x', `${event.clientX - rect.left}px`);
  event.currentTarget.style.setProperty('--mouse-y', `${event.clientY - rect.top}px`);
}

export const HomeView: React.FC<HomeViewProps> = ({
  disciplines,
  lastStudyRoute,
  syncId,
  syncState,
  onNavigatePath,
  onOpenDiscipline,
  onOpenSync,
  onOpenWelcome,
}) => {
  const activeDisciplines = disciplines.filter((d) => d.status === 'active');
  const isSingle = activeDisciplines.length === 1;

  return (
    <div className="animate-page-in flex min-h-[calc(100vh-56px)] w-full flex-col justify-between">
      <div className="mx-auto w-full max-w-[1120px] px-4 pt-10 pb-16 sm:px-6 lg:px-8 lg:pt-14">
        {/* Clean restrained Hero */}
        <header className="relative z-10 max-w-3xl">
          <p className="font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
            {APP_NAME} · {APP_TAGLINE}
          </p>

          <h1 className="font-display mt-3 text-3xl leading-[1.12] font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-5xl text-balance">
            Учебные материалы и конспекты в одном месте
          </h1>

          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
            Лекции, практические и лабораторные работы с оглавлением, поиском и синхронизацией
            между устройствами - работает полностью без интернета.
          </p>

          {lastStudyRoute && (
            <div className="mt-6">
              <button
                type="button"
                onClick={() => onNavigatePath(lastStudyRoute)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#FAFAFA] px-5 py-2.5 text-sm font-medium text-[#09090B] transition-colors hover:bg-[#E4E4E7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 active:scale-[0.98]"
              >
                <span>Продолжить</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </header>

        {/* Disciplines directory */}
        <section aria-labelledby="discipline-heading" className="mt-10 lg:mt-14">
          <h2
            id="discipline-heading"
            className="font-display mb-4 text-base font-semibold tracking-[-0.015em] text-[#FAFAFA] sm:text-lg"
          >
            Дисциплины
          </h2>

          <div
            className={
              isSingle
                ? 'max-w-[680px]'
                : 'grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3'
            }
          >
            {activeDisciplines.map((disc) => (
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
                className="obs-surface obs-surface-interactive spotlight-card flex h-full cursor-pointer flex-col justify-between rounded-xl p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35 sm:p-6"
              >
                <div>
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
                  <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">{disc.description}</p>
                </div>

                <div className="mt-6 flex flex-col gap-4 border-t border-white/[0.07] pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="inline-flex items-center gap-1.5 font-mono text-xs text-[#A1A1AA] tabular-nums">
                    <Layers className="h-3.5 w-3.5 shrink-0 text-[#71717A]" aria-hidden="true" />
                    <span>
                      {disc.stats.topics} тем · {disc.stats.practices} ПР · {disc.stats.labs} ЛР ·{' '}
                      {disc.stats.questions} билетов
                    </span>
                  </p>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenDiscipline(disc.id, 'topics');
                    }}
                    className="inline-flex min-h-[40px] w-full shrink-0 items-center justify-center gap-2 rounded-md bg-[#FAFAFA] px-4 py-2 text-sm font-medium text-[#09090B] transition-colors hover:bg-[#E4E4E7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 active:scale-[0.98] sm:w-auto"
                  >
                    <span>Открыть</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* 3 concise capability cards */}
        <section
          aria-labelledby="how-heading"
          className="mt-10 border-t border-white/[0.07] pt-8 lg:mt-14"
        >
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
                Конспекты с оглавлением, таблицы, поиск по всему тексту и разделы самопроверки
                внутри каждой дисциплины.
              </p>
            </div>

            <div className="obs-surface rounded-xl p-5">
              <p className="font-mono text-[11px] font-medium text-[#A1A1AA]">02 · СИНХРОНИЗАЦИЯ</p>
              <h3 className="font-display mt-2 text-base font-semibold text-[#FAFAFA]">
                Один ID на телефон и ПК
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
                Создай код <span className="font-mono text-[#E4E4E7]">TO-XXXX-XXXX</span> или
                перенеси отметки офлайн по QR-коду без регистрации.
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

      <Footer
        syncId={syncId}
        syncState={syncState}
        onOpenWelcome={onOpenWelcome}
        onOpenSync={onOpenSync}
      />
    </div>
  );
};
