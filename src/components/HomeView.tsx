import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Cloud,
  Dices,
  Download,
  FileText,
  Layers,
  Lock,
  Sparkles,
  Star,
} from 'lucide-react';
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
  const primary = disciplines.find((d) => d.status === 'active') ?? disciplines[0];
  const primaryStats = countStatuses(getProgress(primary?.id ?? DEFAULT_DISCIPLINE_ID));
  const primaryTotal = primary?.stats.questions || 48;
  const masteredPct = Math.round((primaryStats.mastered / primaryTotal) * 100);
  const learningPct = Math.round((primaryStats.learning / primaryTotal) * 100);

  return (
    <div className="animate-page-in mx-auto w-full max-w-[1600px] px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pt-12 lg:pb-16">
      {/* Atmospheric Hero */}
      <header className="max-w-3xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-400/[0.08] px-3 py-1 font-mono text-[11px] font-medium text-sky-200">
          <Sparkles className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
          <span>Учебная обсерватория · Офлайн PWA</span>
        </div>

        <h1 className="font-display mt-4 text-3xl leading-[1.12] font-bold tracking-tight text-[#F8FAFC] sm:text-5xl 2xl:text-[56px] text-balance">
          Готовься к экзаменам спокойно и системно
        </h1>

        <p className="mt-3.5 max-w-2xl text-sm leading-relaxed text-[#E2E8F0]/90 sm:text-base lg:text-lg">
          Единая база лекций, практик, лабораторных и экзаменационных билетов с отслеживанием
          прогресса, быстрым поиском и синхронизацией между телефоном и компьютером — работает
          даже без интернета.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() =>
              lastStudyRoute
                ? onNavigatePath(lastStudyRoute)
                : onOpenDiscipline(DEFAULT_DISCIPLINE_ID, 'tickets')
            }
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-sky-300/40 bg-sky-400/20 px-5 py-2.5 text-sm font-semibold text-[#F8FAFC] shadow-[0_0_28px_rgba(56,189,248,0.18)] transition-all hover:border-sky-300/60 hover:bg-sky-400/28 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 active:scale-[0.98]"
          >
            <span>
              {lastStudyRoute ? 'Продолжить с места остановки' : 'Открыть билеты МДК 01.01'}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenRandomQuiz}
            className="obs-surface obs-surface-interactive inline-flex min-h-[46px] items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-[#E2E8F0] hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.98]"
          >
            <Dices className="h-4 w-4 text-sky-300" aria-hidden="true" />
            <span>Случайный билет</span>
          </button>
        </div>
      </header>

      {/* Discipline Cards Grid (1 -> 2 -> 3 columns on 2K) */}
      <section aria-labelledby="disciplines-heading" className="mt-10 lg:mt-14">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2
              id="disciplines-heading"
              className="font-display text-lg font-semibold text-[#F8FAFC] sm:text-xl"
            >
              Дисциплины
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8] sm:text-sm">
              Выберите предмет — прогресс сохраняется отдельно для каждой базы
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3 2xl:gap-6">
          {disciplines.map((disc) => {
            if (disc.status === 'coming_soon') {
              return (
                <article
                  key={disc.id}
                  onMouseMove={handleSpotlightMove}
                  className="obs-surface spotlight-card flex flex-col justify-between rounded-2xl p-5 opacity-80 sm:p-6"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] font-medium text-[#94A3B8]">
                        {disc.code}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#94A3B8]">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Скоро в базе</span>
                      </span>
                    </div>

                    <h3 className="font-display mt-3.5 text-lg font-semibold text-[#E2E8F0]">
                      {disc.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
                      {disc.description}
                    </p>
                  </div>

                  <p className="mt-5 border-t border-white/[0.06] pt-3.5 font-mono text-[11px] text-[#94A3B8]">
                    Модульная архитектура готова к подключению
                  </p>
                </article>
              );
            }

            const progress = getProgress(disc.id);
            const counts = countStatuses(progress);
            const total = disc.stats.questions || 1;
            const dMasteredPct = Math.round((counts.mastered / total) * 100);
            const dLearningPct = Math.round((counts.learning / total) * 100);

            return (
              <article
                key={disc.id}
                onMouseMove={handleSpotlightMove}
                className="obs-surface obs-surface-interactive spotlight-card flex flex-col justify-between rounded-2xl p-5 sm:p-6 md:col-span-2 2xl:col-span-1"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-sky-400/30 bg-sky-400/12 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-200">
                        {disc.code}
                      </span>
                      {disc.semester && (
                        <span className="font-mono text-[11px] text-[#94A3B8]">{disc.semester}</span>
                      )}
                    </div>
                    {disc.teacher && (
                      <span className="text-xs text-[#94A3B8]">Преп.: {disc.teacher}</span>
                    )}
                  </div>

                  <h3 className="font-display mt-3.5 text-xl leading-snug font-semibold text-[#F8FAFC] sm:text-2xl">
                    {disc.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#E2E8F0]/85">
                    {disc.description}
                  </p>

                  {/* Dual-color mastery progress bar */}
                  <div className="mt-5">
                    <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#E2E8F0]">Прогресс подготовки</span>
                      <span className="font-mono tabular-nums text-[#94A3B8]">
                        <span className="font-semibold text-emerald-300">{counts.mastered}</span>
                        {' / '}
                        {disc.stats.questions}
                        {counts.learning > 0 && (
                          <span className="ml-2 text-amber-300">+{counts.learning} повт.</span>
                        )}
                      </span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                      <div
                        className="h-full bg-emerald-400 transition-[width] duration-300"
                        style={{ width: `${dMasteredPct}%` }}
                      />
                      <div
                        className="h-full bg-amber-400 transition-[width] duration-300"
                        style={{ width: `${dLearningPct}%` }}
                      />
                    </div>
                    <p className="mt-1.5 font-mono text-[11px] text-[#94A3B8]">
                      Освоено {dMasteredPct}% · На повторении {dLearningPct}%
                    </p>
                  </div>

                  {/* Quick section links */}
                  <div className="mt-5 grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenDiscipline(disc.id, 'tickets')}
                      className="flex min-h-[44px] flex-col items-start justify-center rounded-xl border border-white/[0.09] bg-white/[0.03] px-3 py-2 text-left transition-colors hover:border-sky-400/35 hover:bg-sky-400/[0.08]"
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F8FAFC]">
                        <FileText className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                        <span>Билеты</span>
                      </span>
                      <span className="mt-0.5 font-mono text-[11px] text-[#94A3B8] tabular-nums">
                        {disc.stats.questions} шт.
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenDiscipline(disc.id, 'topics')}
                      className="flex min-h-[44px] flex-col items-start justify-center rounded-xl border border-white/[0.09] bg-white/[0.03] px-3 py-2 text-left transition-colors hover:border-sky-400/35 hover:bg-sky-400/[0.08]"
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F8FAFC]">
                        <BookOpen className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                        <span>Темы</span>
                      </span>
                      <span className="mt-0.5 font-mono text-[11px] text-[#94A3B8] tabular-nums">
                        {disc.stats.topics} · {disc.stats.practices} ПР
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenDiscipline(disc.id, 'priority')}
                      className="flex min-h-[44px] flex-col items-start justify-center rounded-xl border border-white/[0.09] bg-white/[0.03] px-3 py-2 text-left transition-colors hover:border-amber-400/35 hover:bg-amber-400/[0.08]"
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F8FAFC]">
                        <Star className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                        <span>Доп.</span>
                      </span>
                      <span className="mt-0.5 font-mono text-[11px] text-[#94A3B8] tabular-nums">
                        Карточки
                      </span>
                    </button>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-white/[0.07] pt-4">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#94A3B8]">
                    <Layers className="h-3.5 w-3.5 text-sky-300/80" aria-hidden="true" />
                    <span>{disc.stats.labs} ЛР · {disc.stats.practices} ПР</span>
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      lastStudyRoute && lastStudyRoute.startsWith(`/d/${disc.id}/`)
                        ? onNavigatePath(lastStudyRoute)
                        : onOpenDiscipline(disc.id, 'tickets')
                    }
                    className="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-medium text-sky-300 transition-colors hover:text-sky-200"
                  >
                    <span>Продолжить</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* How it works — 3 calm hairline-separated steps (zero nested boxes) */}
      <section aria-labelledby="how-heading" className="mt-12 border-t border-white/[0.08] pt-8 lg:mt-16">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h2 id="how-heading" className="font-display text-lg font-semibold text-[#F8FAFC] sm:text-xl">
            Как это работает
          </h2>
          <span className="font-mono text-xs text-[#94A3B8]">
            {masteredPct}% готово · {learningPct}% в повторении
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-8">
          <div className="space-y-2 border-l-2 border-emerald-400/45 pl-4">
            <p className="font-mono text-xs font-semibold text-emerald-300">01 · ОТМЕЧАЙ ПРОГРЕСС</p>
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Три статуса на каждый билет
            </h3>
            <p className="text-sm leading-relaxed text-[#94A3B8]">
              Отмечай билеты как «Не учил», «Повторить» или «Знаю отлично» — случайный тренажёр
              автоматически предлагает слабые места чаще.
            </p>
          </div>

          <div className="space-y-2 border-l-2 border-sky-400/45 pl-4">
            <p className="font-mono text-xs font-semibold text-sky-300">02 · СИНХРОНИЗАЦИЯ</p>
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Один облачный ID на телефон и ПК
            </h3>
            <p className="text-sm leading-relaxed text-[#94A3B8]">
              Создай защищённый код вида <span className="font-mono text-[#E2E8F0]">TO-XXXX-XXXX</span>{' '}
              или используй офлайн QR-код для мгновенного переноса без регистрации.
            </p>
            <button
              type="button"
              onClick={onOpenSync}
              className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-sky-200"
            >
              <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Открыть синхронизацию</span>
            </button>
          </div>

          <div className="space-y-2 border-l-2 border-amber-400/45 pl-4">
            <p className="font-mono text-xs font-semibold text-amber-300">03 · УЧЁБА ОФЛАЙН</p>
            <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
              Установи как приложение
            </h3>
            <p className="text-sm leading-relaxed text-[#94A3B8]">
              Добавь ORBITA на экран телефона или компьютера: все 48 билетов, 36 тем и таблицы
              кэшируются целиком и открываются без сети.
            </p>
            <p className="inline-flex items-center gap-1.5 text-xs text-[#94A3B8]">
              <Download className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span>Кнопка установки в верхней панели</span>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
