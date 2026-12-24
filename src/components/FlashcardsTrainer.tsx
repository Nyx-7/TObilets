import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  RotateCcw,
  Shuffle,
} from 'lucide-react';
import type { Flashcard, FlashcardCategory } from '../types/exam';
import { FLASHCARD_CATEGORIES, FLASHCARDS } from '../data/flashcards';

interface FlashcardsTrainerProps {
  disciplineId: string;
  flashcards: Flashcard[];
  masteredSet: Set<string>;
  onSetFlashcardMastered: (id: string, mastered: boolean) => void;
}

export const FlashcardsTrainer: React.FC<FlashcardsTrainerProps> = ({
  disciplineId,
  flashcards,
  masteredSet,
  onSetFlashcardMastered,
}) => {
  const [cardFilter, setCardFilter] = useState<'all' | FlashcardCategory>('all');
  const [shuffleOrder, setShuffleOrder] = useState<string[] | null>(null);
  const [cardIndex, setCardIndex] = useState<number>(0);
  const [answerVisible, setAnswerVisible] = useState<boolean>(false);
  const [enterKey, setEnterKey] = useState<number>(0);

  const cardRef = useRef<HTMLDivElement>(null);
  const hintNextRef = useRef<HTMLSpanElement>(null);
  const hintPrevRef = useRef<HTMLSpanElement>(null);
  const suppressClickRef = useRef<boolean>(false);
  const flyTimerRef = useRef<number | null>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    locked: boolean;
    startX: number;
    startY: number;
    lastDx: number;
    samples: Array<{ x: number; t: number }>;
  }>({
    active: false,
    pointerId: null,
    locked: false,
    startX: 0,
    startY: 0,
    lastDx: 0,
    samples: [],
  });

  const isMdk = disciplineId === 'mdk-01-01';

  const activeCategories = useMemo<FlashcardCategory[]>(() => {
    if (isMdk && flashcards === FLASHCARDS) return FLASHCARD_CATEGORIES;
    const seen = new Set<FlashcardCategory>();
    for (const card of flashcards) {
      if (card.category) seen.add(card.category);
    }
    return Array.from(seen);
  }, [flashcards, isMdk]);

  const filteredCards: Flashcard[] = useMemo(() => {
    const base =
      cardFilter === 'all'
        ? flashcards
        : flashcards.filter((c) => c.category === cardFilter);
    if (!shuffleOrder) return base;
    const orderIndex = new Map(shuffleOrder.map((id, i) => [id, i]));
    return [...base].sort((a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0));
  }, [flashcards, cardFilter, shuffleOrder]);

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
    () => flashcards.filter((c) => masteredSet.has(c.id)).length,
    [flashcards, masteredSet],
  );

  const handleShuffle = () => {
    const ids = flashcards.map((c) => c.id);
    for (let i = ids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setShuffleOrder(ids);
    setCardIndex(0);
    setAnswerVisible(false);
  };

  useEffect(() => {
    return () => {
      if (flyTimerRef.current !== null) {
        window.clearTimeout(flyTimerRef.current);
      }
    };
  }, []);

  const resetCardStyles = () => {
    if (cardRef.current) {
      cardRef.current.style.transform = '';
      cardRef.current.style.opacity = '';
      cardRef.current.style.transition = '';
      cardRef.current.style.willChange = '';
    }
    if (hintNextRef.current) hintNextRef.current.style.opacity = '0';
    if (hintPrevRef.current) hintPrevRef.current.style.opacity = '0';
  };

  const goPrev = () => {
    if (filteredCards.length === 0) return;
    resetCardStyles();
    setCardIndex((prev) => (prev > 0 ? prev - 1 : filteredCards.length - 1));
    setAnswerVisible(false);
    setEnterKey((k) => k + 1);
  };

  const goNext = () => {
    if (filteredCards.length === 0) return;
    resetCardStyles();
    setCardIndex((prev) => (prev + 1) % filteredCards.length);
    setAnswerVisible(false);
    setEnterKey((k) => k + 1);
  };

  const handleAnswerMark = (mastered: boolean) => {
    if (!currentCard) return;
    onSetFlashcardMastered(currentCard.id, mastered);
    if (filteredCards.length > 1) {
      goNext();
    }
  };

  const computeVelocityX = (samples: Array<{ x: number; t: number }>, now: number) => {
    const recent = samples.filter((s) => now - s.t <= 90);
    if (recent.length < 2) return 0;
    const first = recent[0];
    const last = recent[recent.length - 1];
    const dt = last.t - first.t;
    return dt > 0 ? (last.x - first.x) / dt : 0;
  };

  const handleCardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (flyTimerRef.current !== null || filteredCards.length <= 1) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    suppressClickRef.current = false;
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      locked: false,
      startX: e.clientX,
      startY: e.clientY,
      lastDx: 0,
      samples: [{ x: e.clientX, t: e.timeStamp || performance.now() }],
    };
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    const now = e.timeStamp || performance.now();

    if (!d.locked) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        d.active = false;
        return;
      }
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        d.locked = true;
        suppressClickRef.current = true;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore unsupported capture
        }
      } else {
        return;
      }
    }

    d.lastDx = dx;
    d.samples.push({ x: e.clientX, t: now });
    if (d.samples.length > 12) d.samples.shift();

    const cardEl = cardRef.current;
    if (cardEl) {
      cardEl.style.transition = 'none';
      cardEl.style.willChange = 'transform, opacity';
      cardEl.style.transform = `translate3d(${dx}px, ${Math.abs(dx) * 0.04}px, 0) rotate(${dx * 0.03}deg)`;
    }
    const hintAlpha = Math.min(1, Math.abs(dx) / 85);
    if (hintNextRef.current) {
      hintNextRef.current.style.opacity = dx < -10 ? String(hintAlpha) : '0';
    }
    if (hintPrevRef.current) {
      hintPrevRef.current.style.opacity = dx > 10 ? String(hintAlpha) : '0';
    }
  };

  const handleCardPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const wasLocked = d.locked;
    const dx = d.lastDx;
    const vx = computeVelocityX(d.samples, e.timeStamp || performance.now());

    d.active = false;
    d.pointerId = null;
    d.locked = false;
    d.lastDx = 0;
    d.samples = [];

    if (!wasLocked) return;

    const shouldCommit = Math.abs(dx) > 85 || Math.abs(vx) > 0.5;
    const cardEl = cardRef.current;
    if (hintNextRef.current) hintNextRef.current.style.opacity = '0';
    if (hintPrevRef.current) hintPrevRef.current.style.opacity = '0';

    if (shouldCommit && cardEl) {
      const direction = dx < 0 ? -1 : 1;
      const travelX = direction * Math.max(360, window.innerWidth * 0.72);
      cardEl.style.transition = 'transform 200ms cubic-bezier(0.32, 0.72, 0, 1), opacity 200ms ease-out';
      cardEl.style.transform = `translate3d(${travelX}px, 24px, 0) rotate(${direction * 11}deg)`;
      cardEl.style.opacity = '0';
      flyTimerRef.current = window.setTimeout(() => {
        flyTimerRef.current = null;
        if (direction < 0) goNext();
        else goPrev();
      }, 200);
    } else if (cardEl) {
      cardEl.style.transition = 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)';
      cardEl.style.transform = 'translate3d(0, 0, 0) rotate(0deg)';
      window.setTimeout(() => {
        if (!dragRef.current.active && flyTimerRef.current === null) {
          resetCardStyles();
        }
      }, 270);
    }
  };

  const handleCardClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    setAnswerVisible((prev) => !prev);
  };

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setAnswerVisible((prev) => !prev);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    }
  };

  if (flashcards.length === 0) {
    return null;
  }

  return (
    <div className="obs-surface rounded-lg p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-[-0.015em] text-[#FAFAFA] sm:text-xl">
            Блиц-тренажёр по карточкам
          </h2>
          <p className="mt-0.5 text-xs text-[#A1A1AA] sm:text-sm">
            Усвоено{' '}
            <span className="font-mono font-semibold text-[#34D399] tabular-nums">
              {masteredTotal}
            </span>{' '}
            из{' '}
            <span className="font-mono text-[#D4D4D8] tabular-nums">{flashcards.length}</span>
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
          Все ({flashcards.length})
        </button>
        {activeCategories.map((cat) => {
          const count = flashcards.filter((c) => c.category === cat).length;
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
            transform: `scaleX(${flashcards.length > 0 ? masteredTotal / flashcards.length : 0})`,
          }}
        />
      </div>

      {currentCard && (
        <div className="mt-5">
          <div className="relative overflow-hidden rounded-lg">
            {/* Swipe directional hint badges */}
            <span
              ref={hintPrevRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-4 left-4 z-10 rounded-full border border-white/[0.16] bg-[#0B0B10]/85 px-3 py-1 font-mono text-[11px] font-medium text-[#FAFAFA] opacity-0 backdrop-blur-md transition-opacity duration-100"
            >
              ← Предыдущая
            </span>
            <span
              ref={hintNextRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-4 right-4 z-10 rounded-full border border-white/[0.16] bg-[#0B0B10]/85 px-3 py-1 font-mono text-[11px] font-medium text-[#FAFAFA] opacity-0 backdrop-blur-md transition-opacity duration-100"
            >
              Следующая →
            </span>

            <div
              key={`${currentCard.id}-${enterKey}`}
              ref={cardRef}
              role="button"
              tabIndex={0}
              onClick={handleCardClick}
              onKeyDown={handleCardKeyDown}
              onPointerDown={handleCardPointerDown}
              onPointerMove={handleCardPointerMove}
              onPointerUp={handleCardPointerEnd}
              onPointerCancel={handleCardPointerEnd}
              aria-expanded={answerVisible}
              style={{ touchAction: 'pan-y' }}
              className="flashcard-enter group flex min-h-[200px] w-full cursor-pointer select-none flex-col justify-between rounded-lg border border-white/[0.08] bg-[#09090B]/80 p-5 text-left transition-colors hover:border-white/[0.20] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 sm:p-7"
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
                  <span className="font-mono text-[#71717A] tabular-nums">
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
                    <span>Нажмите для ответа или свайпните</span>
                  </p>
                )}
              </div>
            </div>
          </div>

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
  );
};
