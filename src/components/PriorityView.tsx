import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  RotateCcw,
  Shield,
  Shuffle,
  Star,
  Truck,
  Zap,
} from 'lucide-react';
import { APP_NAME } from '../config/brand';
import type { ExamData, Flashcard, FlashcardCategory, FontSizeOption } from '../types/exam';
import { FLASHCARD_CATEGORIES, FLASHCARDS } from '../data/flashcards';
import { cleanTopicSubtitle, getCheatSheetTopic } from '../utils/examHelpers';
import { ContentRenderer } from './ContentRenderer';
import { FontSizeControl } from './FontSizeControl';

interface PriorityViewProps {
  data: ExamData;
  disciplineId: string;
  disciplineCode: string;
  flashcards?: Flashcard[];
  onGoHome: () => void;
  onGoDisciplineRoot: () => void;
  masteredSet: Set<string>;
  onSetFlashcardMastered: (id: string, mastered: boolean) => void;
  onOpenTopic: (topicId: string) => void;
  fontSize: FontSizeOption;
  onDecreaseFont: () => void;
  onIncreaseFont: () => void;
}

interface OverviewBlockConfig {
  id: string;
  title: string;
  thesis: string;
  topicIds: string[];
  icon: React.FC<{ className?: string; 'aria-hidden'?: boolean }>;
}

const OVERVIEW_BLOCKS: OverviewBlockConfig[] = [
  {
    id: 'transformers',
    title: 'Трансформаторы (ТТ, ТН, силовые + ЛР №2)',
    thesis:
      'ТТ - режим КЗ, нельзя размыкать; ТН - режим ХХ, нельзя замыкать. Проверка коэффициента трансформации - строго одновременно двумя вольтметрами >=0,5.',
    topicIds: ['t10', 't12', 't18', 't18b'],
    icon: Zap,
  },
  {
    id: 'ppe',
    title: 'СИЗ до 1000 В и свыше 1000 В',
    thesis:
      'Ловушка: перчатки до 1 кВ - основное СИЗ, выше 1 кВ - дополнительное; сроки испытаний: 6 / 12 / 24 / 36 мес.',
    topicIds: ['t30b', 't30'],
    icon: Shield,
  },
  {
    id: 'rigging',
    title: 'Практическая работа №11 (Такелаж и стропы)',
    thesis:
      'Грузы >60 кг, промышленный такелаж 50-1100 т, оптимальные углы 60-90° / α <= 45°, запасы прочности K = 5 / 6 / 7.',
    topicIds: ['t31'],
    icon: Truck,
  },
];

const TOPIC_SHORT_LABELS: Record<string, string> = {
  t10: 'ТТ и ТН (Лк 12-13)',
  t12: 'Изоляция',
  t18: 'ТО трансформаторов',
  t18b: 'ЛР №2',
  t30b: 'СИЗ',
  t30: 'ОТМ и ПР №10',
  t31: 'ПР №11 (Такелаж)',
};

export const PriorityView: React.FC<PriorityViewProps> = ({
  data,
  disciplineId,
  disciplineCode,
  flashcards,
  onGoHome,
  onGoDisciplineRoot,
  masteredSet,
  onSetFlashcardMastered,
  onOpenTopic,
  fontSize,
  onDecreaseFont,
  onIncreaseFont,
}) => {
  const [cardFilter, setCardFilter] = useState<'all' | FlashcardCategory>('all');
  const [shuffleOrder, setShuffleOrder] = useState<string[] | null>(null);
  const [cardIndex, setCardIndex] = useState<number>(0);
  const [answerVisible, setAnswerVisible] = useState<boolean>(false);

  const isMdk = disciplineId === 'mdk-01-01';
  const activeFlashcards = useMemo<Flashcard[]>(() => {
    if (flashcards) return flashcards;
    if (data.flashcards && data.flashcards.length > 0) return data.flashcards;
    return isMdk ? FLASHCARDS : [];
  }, [flashcards, data.flashcards, isMdk]);

  const activeCategories = useMemo<FlashcardCategory[]>(() => {
    if (isMdk && activeFlashcards === FLASHCARDS) return FLASHCARD_CATEGORIES;
    const seen = new Set<FlashcardCategory>();
    for (const card of activeFlashcards) {
      if (card.category) seen.add(card.category);
    }
    return Array.from(seen);
  }, [activeFlashcards, isMdk]);

  const topicMap = useMemo(() => new Map(data.topics.map((t) => [t.id, t])), [data.topics]);
  const cheatSheetTopic = useMemo(() => getCheatSheetTopic(data.topics), [data.topics]);

  const filteredCards: Flashcard[] = useMemo(() => {
    const base =
      cardFilter === 'all'
        ? activeFlashcards
        : activeFlashcards.filter((c) => c.category === cardFilter);
    if (!shuffleOrder) return base;
    const orderIndex = new Map(shuffleOrder.map((id, i) => [id, i]));
    return [...base].sort((a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0));
  }, [activeFlashcards, cardFilter, shuffleOrder]);

  useEffect(() => {
    setCardFilter('all');
    setShuffleOrder(null);
    setCardIndex(0);
    setAnswerVisible(false);
  }, [disciplineId]);

  useEffect(() => {
    setCardIndex(0);
    setAnswerVisible(false);
  }, [cardFilter]);

  const safeIndex = filteredCards.length > 0 ? Math.min(cardIndex, filteredCards.length - 1) : 0;
  const currentCard = filteredCards[safeIndex] ?? null;

  const masteredTotal = useMemo(
    () => activeFlashcards.filter((c) => masteredSet.has(c.id)).length,
    [activeFlashcards, masteredSet],
  );

  const handleShuffle = () => {
    const ids = activeFlashcards.map((c) => c.id);
    for (let i = ids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setShuffleOrder(ids);
    setCardIndex(0);
    setAnswerVisible(false);
  };

  const goPrev = () => {
    if (filteredCards.length === 0) return;
    setCardIndex((prev) => (prev > 0 ? prev - 1 : filteredCards.length - 1));
    setAnswerVisible(false);
  };

  const goNext = () => {
    if (filteredCards.length === 0) return;
    setCardIndex((prev) => (prev + 1) % filteredCards.length);
    setAnswerVisible(false);
  };

  const handleAnswerMark = (mastered: boolean) => {
    if (!currentCard) return;
    onSetFlashcardMastered(currentCard.id, mastered);
    if (filteredCards.length > 1) {
      setCardIndex((prev) => (prev + 1) % filteredCards.length);
      setAnswerVisible(false);
    }
  };

  return (
    <section
      aria-label="Дополнительные вопросы и приоритетная подготовка"
      className="animate-page-in mx-auto w-full max-w-[1440px] px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:pb-16 xl:px-10"
    >
      <header className="mb-7">
        <nav
          aria-label="Хлебные крошки"
          className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-[#A1A1AA]"
        >
          <button
            type="button"
            onClick={onGoHome}
            className="cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
          >
            {APP_NAME}
          </button>
          <span className="text-white/20">/</span>
          <button
            type="button"
            onClick={onGoDisciplineRoot}
            className="cursor-pointer transition-colors hover:text-[#FAFAFA] hover:underline hover:underline-offset-4"
          >
            {disciplineCode}
          </button>
          <span className="text-white/20">/</span>
          <span className="text-[#E4E4E7]">Доп. вопросы</span>
        </nav>

        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#EAB308]">
          <Star className="h-3.5 w-3.5 fill-[#EAB308]" aria-hidden="true" />
          <span>Приоритет экзамена</span>
        </div>
        <h1 className="font-display mt-2 text-2xl font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-3xl text-balance">
          Дополнительные вопросы преподавателя
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#A1A1AA]">
          {isMdk
            ? 'Три ключевых блока, по которым чаще всего задают уточняющие вопросы: трансформаторы, СИЗ до и выше 1000 В и такелажные работы.'
            : 'Блиц-тренажёр по карточкам и сводная шпаргалка по выбранной дисциплине.'}
        </p>
      </header>

      {/* 3 overview cards (only for mdk-01-01) */}
      {isMdk && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {OVERVIEW_BLOCKS.map((block) => {
            const Icon = block.icon;
            const existingTopics = block.topicIds
              .map((id) => topicMap.get(id))
              .filter((t): t is NonNullable<typeof t> => Boolean(t));

            return (
              <div key={block.id} className="obs-surface flex h-full flex-col rounded-lg p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[#EAB308]/25 bg-[#EAB308]/10 text-[#EAB308]">
                  <Icon className="h-4 w-4" aria-hidden={true} />
                </div>

                <h2 className="font-display mt-4 text-base leading-snug font-semibold text-[#FAFAFA]">
                  {block.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#D4D4D8]">{block.thesis}</p>

                {existingTopics.length > 0 && (
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
                    {existingTopics.map((topic) => (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => onOpenTopic(topic.id)}
                        title={topic.title}
                        className="inline-flex min-h-[34px] items-center rounded-md border border-white/[0.11] bg-white/[0.04] px-2.5 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-white/[0.20] hover:bg-white/[0.08] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                      >
                        {TOPIC_SHORT_LABELS[topic.id] ?? topic.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Flashcards trainer */}
      {activeFlashcards.length > 0 && (
        <div className={`obs-surface ${isMdk ? 'mt-8' : 'mt-2'} rounded-lg p-5 sm:p-7`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold tracking-[-0.015em] text-[#FAFAFA] sm:text-xl">
                Блиц-тренажёр по приоритетным вопросам
              </h2>
            <p className="mt-0.5 text-xs text-[#A1A1AA] sm:text-sm">
              Усвоено{' '}
              <span className="font-mono font-semibold text-[#34D399] tabular-nums">
                {masteredTotal}
              </span>{' '}
              из{' '}
              <span className="font-mono tabular-nums text-[#D4D4D8]">{activeFlashcards.length}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={handleShuffle}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-md border border-white/[0.11] bg-white/[0.04] px-3.5 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-white/[0.20] hover:bg-white/[0.08] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.97]"
          >
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Перемешать</span>
          </button>
        </div>

        <div
          className="no-scrollbar mt-4 flex items-center gap-1.5 overflow-x-auto pb-1"
          role="group"
          aria-label="Категории флеш-карточек"
        >
          <button
            type="button"
            onClick={() => setCardFilter('all')}
            className={`min-h-[34px] shrink-0 rounded-md border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
              cardFilter === 'all'
                ? 'border-[#EAB308]/35 bg-[#EAB308]/12 text-[#FDE047]'
                : 'border-white/[0.08] bg-white/[0.025] text-[#A1A1AA] hover:text-[#FAFAFA]'
            }`}
          >
            Все ({activeFlashcards.length})
          </button>
          {activeCategories.map((cat) => {
            const count = activeFlashcards.filter((c) => c.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCardFilter(cat)}
                className={`min-h-[34px] shrink-0 rounded-md border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                  cardFilter === cat
                    ? 'border-[#EAB308]/35 bg-[#EAB308]/12 text-[#FDE047]'
                    : 'border-white/[0.08] bg-white/[0.025] text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
          <div
            className="h-full origin-left rounded-full bg-[#34D399] transition-transform duration-300 ease-out"
            style={{
              transform: `scaleX(${activeFlashcards.length > 0 ? masteredTotal / activeFlashcards.length : 0})`,
            }}
          />
        </div>

        {currentCard && (
          <div className="mt-5">
            <button
              type="button"
              onClick={() => setAnswerVisible((prev) => !prev)}
              aria-expanded={answerVisible}
              className="group flex min-h-[200px] w-full flex-col justify-between rounded-lg border border-white/[0.08] bg-[#09090B]/80 p-5 text-left transition-colors hover:border-white/[0.20] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 sm:p-7"
            >
              <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#EAB308]">{currentCard.category}</span>
                <div className="flex items-center gap-2.5">
                  {masteredSet.has(currentCard.id) && (
                    <span className="inline-flex items-center gap-1 text-[#34D399]">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Усвоено</span>
                    </span>
                  )}
                  <span className="font-mono tabular-nums text-[#71717A]">
                    {safeIndex + 1} / {filteredCards.length}
                  </span>
                </div>
              </div>

              <div className="my-5">
                <p className="font-display text-base leading-relaxed font-semibold text-[#FAFAFA] sm:text-lg">
                  {currentCard.question}
                </p>

                {answerVisible ? (
                  <div className="animate-surface-in mt-5 border-t border-white/[0.08] pt-4">
                    <p className="mb-1 text-xs font-medium text-[#A1A1AA]">Ответ:</p>
                    <p className="text-sm leading-relaxed text-[#D4D4D8] sm:text-[15px]">
                      {currentCard.answer}
                    </p>
                  </div>
                ) : (
                  <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] group-hover:text-[#FAFAFA]">
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Нажмите, чтобы показать ответ</span>
                  </p>
                )}
              </div>
            </button>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Предыдущая карточка"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-white/[0.11] bg-white/[0.03] text-[#D4D4D8] hover:border-white/[0.20] hover:bg-white/[0.07] hover:text-[#FAFAFA] active:scale-[0.97]"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Следующая карточка"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-white/[0.11] bg-white/[0.03] text-[#D4D4D8] hover:border-white/[0.20] hover:bg-white/[0.07] hover:text-[#FAFAFA] active:scale-[0.97]"
                >
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAnswerMark(false)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[#EAB308]/30 bg-[#EAB308]/10 px-4 text-xs font-medium text-[#FDE047] transition-colors hover:bg-[#EAB308]/18 active:scale-[0.97] sm:text-sm"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Повторить</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAnswerMark(true)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[#34D399]/35 bg-[#34D399]/12 px-4 text-xs font-medium text-[#6EE7B7] transition-colors hover:bg-[#34D399]/20 active:scale-[0.97] sm:text-sm"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Знаю</span>
                </button>
              </div>
            </div>
          </div>
        )}
        </div>
      )}

      {/* Cheat sheet t33 */}
      {cheatSheetTopic && (
        <article className="mt-10 border-t border-white/[0.08] pt-8">
          <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="font-mono text-xs font-medium text-[#EAB308] uppercase">
                Сводная шпаргалка
              </span>
              <h2 className="font-display mt-1.5 text-xl font-semibold tracking-[-0.015em] text-[#FAFAFA] sm:text-2xl text-balance">
                {cheatSheetTopic.title}
              </h2>
              <p className="mt-1.5 text-sm text-[#A1A1AA]">
                {cleanTopicSubtitle(cheatSheetTopic.subtitle)}
              </p>
            </div>
            <FontSizeControl
              fontSize={fontSize}
              onDecrease={onDecreaseFont}
              onIncrease={onIncreaseFont}
            />
          </header>

          <ContentRenderer
            key={cheatSheetTopic.id}
            blocks={cheatSheetTopic.blocks}
            idPrefix={`priority-${cheatSheetTopic.id}`}
            fontSize={fontSize}
          />
        </article>
      )}
    </section>
  );
};
