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
import type { ExamData, Flashcard, FlashcardCategory, FontSizeOption } from '../types/exam';
import { FLASHCARD_CATEGORIES, FLASHCARDS } from '../data/flashcards';
import { getCheatSheetTopic } from '../utils/examHelpers';
import { ContentRenderer } from './ContentRenderer';

interface PriorityViewProps {
  data: ExamData;
  masteredSet: Set<string>;
  onSetFlashcardMastered: (id: string, mastered: boolean) => void;
  onOpenTopic: (topicId: string) => void;
  fontSize: FontSizeOption;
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
      'ТТ — режим КЗ, нельзя размыкать; ТН — режим ХХ, нельзя замыкать. Проверка коэффициента трансформации — строго одновременно двумя вольтметрами ≥0,5.',
    topicIds: ['t10', 't12', 't18', 't18b'],
    icon: Zap,
  },
  {
    id: 'ppe',
    title: 'СИЗ до 1000 В и свыше 1000 В',
    thesis:
      'Ловушка: перчатки до 1 кВ — основное СИЗ, выше 1 кВ — дополнительное; сроки испытаний: 6 / 12 / 24 / 36 мес.',
    topicIds: ['t30b', 't30'],
    icon: Shield,
  },
  {
    id: 'rigging',
    title: 'Практическая работа №11 (Такелаж и стропы)',
    thesis:
      'Грузы >60 кг, промышленный такелаж 50–1100 т, оптимальные углы 60–90° / α ≤ 45°, запасы прочности K = 5 / 6 / 7.',
    topicIds: ['t31'],
    icon: Truck,
  },
];

const TOPIC_SHORT_LABELS: Record<string, string> = {
  t10: 'ТТ и ТН (Лк 12–13)',
  t12: 'Изоляция (t12)',
  t18: 'ТО тр-ров (t18)',
  t18b: 'ЛР №2 (t18b)',
  t30b: 'СИЗ (t30b)',
  t30: 'ОТМ и ПР №10 (t30)',
  t31: 'ПР №11 (t31)',
};

export const PriorityView: React.FC<PriorityViewProps> = ({
  data,
  masteredSet,
  onSetFlashcardMastered,
  onOpenTopic,
  fontSize,
}) => {
  const [cardFilter, setCardFilter] = useState<'all' | FlashcardCategory>('all');
  const [shuffleOrder, setShuffleOrder] = useState<string[] | null>(null);
  const [cardIndex, setCardIndex] = useState<number>(0);
  const [answerVisible, setAnswerVisible] = useState<boolean>(false);

  const topicMap = useMemo(() => {
    const map = new Map(data.topics.map((t) => [t.id, t]));
    return map;
  }, [data.topics]);

  const cheatSheetTopic = useMemo(() => getCheatSheetTopic(data.topics), [data.topics]);

  const filteredCards: Flashcard[] = useMemo(() => {
    const base =
      cardFilter === 'all' ? FLASHCARDS : FLASHCARDS.filter((c) => c.category === cardFilter);
    if (!shuffleOrder) {
      return base;
    }
    const orderIndex = new Map(shuffleOrder.map((id, i) => [id, i]));
    return [...base].sort((a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0));
  }, [cardFilter, shuffleOrder]);

  useEffect(() => {
    setCardIndex(0);
    setAnswerVisible(false);
  }, [cardFilter]);

  const safeIndex = filteredCards.length > 0 ? Math.min(cardIndex, filteredCards.length - 1) : 0;
  const currentCard = filteredCards[safeIndex] ?? null;

  const masteredTotal = useMemo(
    () => FLASHCARDS.filter((c) => masteredSet.has(c.id)).length,
    [masteredSet],
  );

  const handleShuffle = () => {
    const ids = FLASHCARDS.map((c) => c.id);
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
      className="mx-auto w-full max-w-[1440px] px-3 pt-4 pb-24 sm:px-5 lg:px-6 lg:pb-12"
    >
      {/* Header */}
      <div className="mb-6">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
          <Star className="h-3.5 w-3.5 fill-amber-300" aria-hidden="true" />
          <span>Приоритет экзамена</span>
        </div>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#F1F5F9] sm:text-3xl text-balance">
          Дополнительные вопросы преподавателя
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#7C8BA1]">
          Ключевые темы, по которым чаще всего задают уточняющие вопросы: трансформаторы, СИЗ до и свыше 1000 В и такелажные работы.
        </p>
      </div>

      {/* 3 overview quick-jump cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {OVERVIEW_BLOCKS.map((block) => {
          const Icon = block.icon;
          const existingTopics = block.topicIds
            .map((id) => topicMap.get(id))
            .filter((t) => Boolean(t));

          return (
            <div
              key={block.id}
              className="space-card flex h-full flex-col rounded-2xl p-5"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-400/10 text-amber-300">
                <Icon className="h-5 w-5" aria-hidden={true} />
              </div>

              <h2 className="mt-4 text-base leading-snug font-semibold text-[#F1F5F9]">
                {block.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#CBD5E1]/90">
                {block.thesis}
              </p>

              {existingTopics.length > 0 && (
                <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
                  {existingTopics.map((topic) => {
                    if (!topic) return null;
                    const shortLabel =
                      TOPIC_SHORT_LABELS[topic.id] ??
                      (topic.tags[0] && topic.tags[0] !== 'Приоритет'
                        ? `${topic.tags[0]} (${topic.id})`
                        : topic.title);
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => onOpenTopic(topic.id)}
                        title={topic.title}
                        className="inline-flex min-h-[36px] items-center rounded-lg border border-sky-400/25 bg-sky-400/10 px-2.5 py-1 text-xs font-medium text-sky-300 transition-colors hover:border-sky-400/45 hover:bg-sky-400/18 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
                      >
                        {shortLabel}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Interactive 15 Flashcards Trainer */}
      <div className="space-card mt-8 rounded-2xl p-4 sm:p-6 lg:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#F1F5F9] sm:text-xl">
              Блиц-тренажёр по приоритетным вопросам
            </h2>
            <p className="mt-0.5 text-xs text-[#7C8BA1] sm:text-sm">
              Уверенно знаю{' '}
              <span className="font-mono font-semibold text-emerald-300 tabular-nums">
                {masteredTotal}
              </span>{' '}
              из{' '}
              <span className="font-mono tabular-nums text-[#CBD5E1]">{FLASHCARDS.length}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={handleShuffle}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-sky-400/35 hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97]"
          >
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Перемешать</span>
          </button>
        </div>

        {/* Category filter chips */}
        <div className="no-scrollbar mt-4 flex items-center gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Категории флеш-карточек">
          <button
            type="button"
            onClick={() => setCardFilter('all')}
            className={`min-h-[38px] shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
              cardFilter === 'all'
                ? 'border-amber-400/35 bg-amber-400/12 text-amber-200'
                : 'border-white/[0.08] bg-white/[0.02] text-[#7C8BA1] hover:text-[#CBD5E1]'
            }`}
          >
            Все ({FLASHCARDS.length})
          </button>
          {FLASHCARD_CATEGORIES.map((cat) => {
            const count = FLASHCARDS.filter((c) => c.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCardFilter(cat)}
                className={`min-h-[38px] shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
                  cardFilter === cat
                    ? 'border-amber-400/35 bg-amber-400/12 text-amber-200'
                    : 'border-white/[0.08] bg-white/[0.02] text-[#7C8BA1] hover:text-[#CBD5E1]'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        {/* Mastered progress bar */}
        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
          <div
            className="h-full origin-left rounded-full bg-emerald-400 transition-transform duration-300 ease-out"
            style={{
              transform: `scaleX(${FLASHCARDS.length > 0 ? masteredTotal / FLASHCARDS.length : 0})`,
            }}
          />
        </div>

        {/* Active card */}
        {currentCard && (
          <div className="mt-5">
            <button
              type="button"
              onClick={() => setAnswerVisible((prev) => !prev)}
              aria-expanded={answerVisible}
              className="group relative flex min-h-[210px] w-full flex-col justify-between rounded-2xl border border-white/[0.1] bg-[#0A0F1C]/90 p-5 text-left transition-all duration-200 hover:border-sky-400/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 sm:p-7"
            >
              <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-amber-300">{currentCard.category}</span>
                <div className="flex items-center gap-2">
                  {masteredSet.has(currentCard.id) && (
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Усвоено</span>
                    </span>
                  )}
                  <span className="font-mono tabular-nums text-[#7C8BA1]">
                    {safeIndex + 1} / {filteredCards.length}
                  </span>
                </div>
              </div>

              <div className="my-5">
                <p className="text-base leading-relaxed font-semibold text-[#F1F5F9] sm:text-lg">
                  {currentCard.question}
                </p>

                {answerVisible ? (
                  <div className="animate-surface-in mt-5 border-t border-white/10 pt-4">
                    <p className="mb-1 text-xs font-medium text-sky-300">Ответ:</p>
                    <p className="text-sm leading-relaxed text-[#CBD5E1] sm:text-[15px]">
                      {currentCard.answer}
                    </p>
                  </div>
                ) : (
                  <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 group-hover:text-sky-200">
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Нажмите, чтобы показать ответ</span>
                  </p>
                )}
              </div>
            </button>

            {/* Controls */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Предыдущая карточка"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.03] text-[#CBD5E1] hover:border-sky-400/35 hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97]"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Следующая карточка"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.03] text-[#CBD5E1] hover:border-sky-400/35 hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97]"
                >
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAnswerMark(false)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-2 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-400/18 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 active:scale-[0.97] sm:text-sm"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Повторить</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAnswerMark(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-400/12 px-4 py-2 text-xs font-medium text-emerald-200 transition-colors hover:bg-emerald-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 active:scale-[0.97] sm:text-sm"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Знаю</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Embedded full cheat sheet (t33) */}
      {cheatSheetTopic && (
        <article className="space-card mt-8 rounded-2xl p-4 sm:p-6 lg:p-8">
          <header className="mb-6 border-b border-white/[0.08] pb-4">
            <span className="text-xs font-medium text-amber-300">Сводная шпаргалка</span>
            <h2 className="mt-1 text-xl font-semibold text-[#F1F5F9] sm:text-2xl text-balance">
              {cheatSheetTopic.title}
            </h2>
            <p className="mt-1.5 text-sm text-[#7C8BA1]">{cheatSheetTopic.subtitle}</p>
          </header>

          <ContentRenderer
            blocks={cheatSheetTopic.blocks}
            idPrefix={`priority-${cheatSheetTopic.id}`}
            fontSize={fontSize}
          />
        </article>
      )}
    </section>
  );
};
