import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Cloud,
  Dices,
  Download,
  FileText,
  Layers,
  Star,
} from 'lucide-react';
import { APP_NAME, APP_TAGLINE } from '../config/brand';
import type { DisciplineMeta, DisciplineProgress, DisciplineSection } from '../types/exam';
import { DEFAULT_DISCIPLINE_ID } from '../data/disciplines';

interface HomeViewProps {
  disciplines: DisciplineMeta[];
  getProgress: (disciplineId: string) => DisciplineProgress;
  lastStudyRoute: string | null;
  onNavigatePath: (path: string) => void;
  onOpenDiscipline: (disciplineId: string, section: DisciplineSection) => void;
  onOpenRandomQuiz: () => void;
  onOpenSync: () => void;
}

function handleSpotlightMove(event: React.MouseEvent<HTMLElement>): void {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--mouse-x', `${event.clientX - rect.left}px`);
  event.currentTarget.style.setProperty('--mouse-y', `${event.clientY - rect.top}px`);
}

function countStatuses(progress: DisciplineProgress): { mastered: number; learning: number } {
  let mastered = 0;
  let learning = 0;
  for (const status of Object.values(progress.questionStatuses)) {
    if (status === 'mastered') mastered += 1;
    else if (status === 'learning') learning += 1;
  }
  return { mastered, learning };
}

export const HomeView: React.FC<HomeViewProps> = ({
  disciplines,
  getProgress,
  lastStudyRoute,
  onNavigatePath,
  onOpenDiscipline,
  onOpenRandomQuiz,
  onOpenSync,
}) => {
  const activeDisciplines = disciplines.filter((d) => d.status === 'active');
  const primary = activeDisciplines[0] ?? disciplines[0];
  const primaryCounts = countStatuses(getProgress(primary?.id ?? DEFAULT_DISCIPLINE_ID));
  const primaryTotal = primary?.stats.questions || 48;
  const masteredPct = Math.round((primaryCounts.mastered / primaryTotal) * 100);
  const learningPct = Math.round((primaryCounts.learning / primaryTotal) * 100);

  return (
    <div className="animate-page-in mx-auto w-full max-w-[1440px] px-4 pt-8 pb-28 sm:px-6 lg:px-8 lg:pt-14 lg:pb-20">
      {/* Clean restrained Hero */}
      <header className="max-w-3xl">
        <p className="font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
          {APP_NAME} · {APP_TAGLINE}
        </p>

        <h1 className="font-display mt-3 text-3xl leading-[1.12] font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-5xl text-balance">
          Готовься к экзаменам спокойно и системно
        </h1>

        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
          Единая база лекций, практик, лабораторных и экзаменационных билетов с отслеживанием
          прогресса, быстрым поиском и синхронизацией между телефоном и компьютером - работает
          даже без интернета.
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
            <span>
              {lastStudyRoute ? 'Продолжить с места остановки' : 'Открыть теорию'}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenRandomQuiz}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-white/[0.12] bg-white/[0.06] px-4 py-2 text-sm font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.11] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98]"
          >
            <Dices className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />
            <span>Случайный билет</span>
          </button>
        </div>
      </header>

      {/* Primary real discipline card (zero placeholder cards) */}
      <section aria-labelledby="discipline-heading" className="mt-10 lg:mt-14">
        <h2 id="discipline-heading" className="sr-only">
          Активная дисциплина
        </h2>

        <div className="space-y-4">
          {activeDisciplines.map((disc) => {
            const progress = getProgress(disc.id);
            const counts = countStatuses(progress);
            const total = disc.stats.questions || 1;
            const dMasteredPct = Math.round((counts.mastered / total) * 100);
            const dLearningPct = Math.round((counts.learning / total) * 100);

            return (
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

                    <div className="mt-5 max-w-xl">
                      <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[#D4D4D8]">Прогресс подготовки</span>
                        <span className="font-mono tabular-nums text-[#71717A]">
                          <span className="font-semibold text-[#34D399]">{counts.mastered}</span>
                          {' / '}
                          {disc.stats.questions}
                          {counts.learning > 0 && (
                            <span className="ml-2 text-[#EAB308]">+{counts.learning} повт.</span>
                          )}
                        </span>
                      </div>
                      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                        <div
                          className="h-full bg-[#34D399] transition-[width] duration-300"
                          style={{ width: `${dMasteredPct}%` }}
                        />
                        <div
                          className="h-full bg-[#EAB308] transition-[width] duration-300"
                          style={{ width: `${dLearningPct}%` }}
                        />
                      </div>
                      <p className="mt-1.5 font-mono text-[11px] text-[#71717A]">
                        Освоено {dMasteredPct}% · На повторении {dLearningPct}%
                      </p>
                    </div>
                  </div>

                  {/* Quick section entry buttons */}
                  <div className="grid shrink-0 grid-cols-1 gap-2 sm:grid-cols-3 lg:w-[440px]">
                    <button
                      type="button"
                      onClick={() => onOpenDiscipline(disc.id, 'topics')}
                      className="flex min-h-[72px] flex-col items-start justify-between rounded-md border border-white/[0.11] bg-white/[0.03] p-3.5 text-left transition-colors hover:border-white/[0.20] hover:bg-white/[0.07]"
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FAFAFA]">
                        <BookOpen className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
                        <span>Теория</span>
                      </span>
                      <span className="mt-2 font-mono text-[11px] text-[#A1A1AA] tabular-nums">
                        {disc.stats.topics} тем · {disc.stats.practices} ПР
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenDiscipline(disc.id, 'tickets')}
                      className="flex min-h-[72px] flex-col items-start justify-between rounded-md border border-white/[0.11] bg-white/[0.03] p-3.5 text-left transition-colors hover:border-white/[0.20] hover:bg-white/[0.07]"
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FAFAFA]">
                        <FileText className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
                        <span>Билеты</span>
                      </span>
                      <span className="mt-2 font-mono text-[11px] text-[#A1A1AA] tabular-nums">
                        {disc.stats.questions} шт.
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenDiscipline(disc.id, 'priority')}
                      className="flex min-h-[72px] flex-col items-start justify-between rounded-md border border-white/[0.11] bg-white/[0.03] p-3.5 text-left transition-colors hover:border-white/[0.20] hover:bg-white/[0.07]"
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FAFAFA]">
                        <Star className="h-3.5 w-3.5 text-[#EAB308]" aria-hidden="true" />
                        <span>Доп.</span>
                      </span>
                      <span className="mt-2 font-mono text-[11px] text-[#A1A1AA] tabular-nums">
                        Карточки
                      </span>
                    </button>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#71717A]">
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{disc.stats.labs} ЛР · {disc.stats.practices} ПР · таблицы и схемы</span>
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      lastStudyRoute && lastStudyRoute.startsWith(`/d/${disc.id}/`)
                        ? onNavigatePath(lastStudyRoute)
                        : onOpenDiscipline(disc.id, 'tickets')
                    }
                    className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-[#FAFAFA] transition-colors hover:text-[#D4D4D8]"
                  >
                    <span>Продолжить</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3 concise capability cards */}
      <section aria-labelledby="how-heading" className="mt-10 border-t border-white/[0.07] pt-8 lg:mt-14">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 id="how-heading" className="font-display text-base font-semibold tracking-[-0.015em] text-[#FAFAFA] sm:text-lg">
            Возможности
          </h2>
          <span className="font-mono text-xs text-[#71717A] tabular-nums">
            {masteredPct}% готово · {learningPct}% в повторении
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="obs-surface rounded-lg p-5">
            <p className="font-mono text-[11px] font-medium text-[#71717A]">01 · ПРОГРЕСС</p>
            <h3 className="font-display mt-2 text-base font-semibold text-[#FAFAFA]">
              Три статуса на каждый билет
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
              Отмечай билеты как «Не учил», «Повторить» или «Знаю отлично» - тренажёр
              автоматически предлагает слабые места чаще.
            </p>
          </div>

          <div className="obs-surface rounded-lg p-5">
            <p className="font-mono text-[11px] font-medium text-[#71717A]">02 · СИНХРОНИЗАЦИЯ</p>
            <h3 className="font-display mt-2 text-base font-semibold text-[#FAFAFA]">
              Один ID на телефон и ПК
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
              Создай защищённый код <span className="font-mono text-[#D4D4D8]">TO-XXXX-XXXX</span>{' '}
              или перенеси данные офлайн по QR-коду без регистрации.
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
              Установка как приложение
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
              Добавь «{APP_NAME}» на экран телефона или компьютера: все 48 билетов, 36 тем и таблицы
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
