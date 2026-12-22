import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Dices, ExternalLink, Eye, Star, X } from 'lucide-react';
import type { ExamData, ExamTopic, FontSizeOption } from '../types/exam';
import { formatQuestionNumber, pickRandomQuestion } from '../utils/examHelpers';
import { ContentRenderer } from './ContentRenderer';

interface RandomQuizModalProps {
  isOpen: boolean;
  data: ExamData;
  learnedSet: Set<string>;
  fontSize: FontSizeOption;
  onClose: () => void;
  onMarkLearned: (questionId: string) => void;
  onOpenQuestionFull: (questionId: string) => void;
  triggerRef: React.RefObject<HTMLElement | null>;
}

export const RandomQuizModal: React.FC<RandomQuizModalProps> = ({
  isOpen,
  data,
  learnedSet,
  fontSize,
  onClose,
  onMarkLearned,
  onOpenQuestionFull,
  triggerRef,
}) => {
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [allLearnedNotice, setAllLearnedNotice] = useState<boolean>(false);
  const [answerShown, setAnswerShown] = useState<boolean>(false);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef<boolean>(false);

  const topicMap = useMemo(
    () => new Map(data.topics.map((t) => [t.id, t])),
    [data.topics],
  );

  const rollNext = (excludeId?: string, overrideLearned?: Set<string>) => {
    const picked = pickRandomQuestion(data.questions, overrideLearned ?? learnedSet, excludeId);
    if (!picked) {
      setCurrentId(null);
      return;
    }
    setCurrentId(picked.question.id);
    setAllLearnedNotice(picked.allLearned);
    setAnswerShown(false);
  };

  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      rollNext();
      const frame = requestAnimationFrame(() => {
        closeBtnRef.current?.focus();
      });
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      };
      window.addEventListener('keydown', handleKeyDown);

      return () => {
        cancelAnimationFrame(frame);
        document.body.style.overflow = prevOverflow;
        window.removeEventListener('keydown', handleKeyDown);
      };
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  const question = data.questions.find((q) => q.id === currentId) ?? data.questions[0] ?? null;
  const relatedTopics: ExamTopic[] = question
    ? question.relatedTopicIds
        .map((id) => topicMap.get(id))
        .filter((t): t is ExamTopic => Boolean(t))
    : [];

  const handleMarkAndNext = () => {
    if (!question) return;
    onMarkLearned(question.id);
    const nextLearned = new Set(learnedSet);
    nextLearned.add(question.id);
    rollNext(question.id, nextLearned);
  };

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-md sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Тренажёр по случайному билету"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="animate-surface-in flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0B101D]/95 shadow-2xl">
        {/* Modal header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F1F5F9]">
            <Dices className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <span>Случайный билет</span>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Закрыть тренажёр"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#7C8BA1] transition-colors hover:bg-white/[0.08] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="space-scroll flex-1 overflow-y-auto p-4 sm:p-6">
          {allLearnedNotice && (
            <div className="mb-4 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-2.5 text-xs text-emerald-200">
              Все билеты отмечены как выученные — показываю случайный билет для повторения.
            </div>
          )}

          {question ? (
            <>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs">
                <span className="font-mono text-sm font-semibold text-sky-400 tabular-nums">
                  Билет {formatQuestionNumber(question.number)}
                </span>
                <span aria-hidden="true" className="text-white/20">·</span>
                <span className="text-[#7C8BA1]">{question.category}</span>
                {question.priorityTag && (
                  <>
                    <span aria-hidden="true" className="text-white/20">·</span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                      <Star className="h-3 w-3 fill-amber-300" aria-hidden="true" />
                      <span>{question.priorityTag}</span>
                    </span>
                  </>
                )}
              </div>

              <h2 className="mt-3 text-xl leading-snug font-semibold text-[#F1F5F9] sm:text-2xl text-balance">
                {question.title}
              </h2>

              {!answerShown ? (
                <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] px-6 py-10 text-center">
                  <p className="text-sm text-[#7C8BA1]">
                    Попробуйте сформулировать ответ самостоятельно, затем проверьте себя по конспекту.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAnswerShown(true)}
                    className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-sky-400/35 bg-sky-400/12 px-5 py-2.5 text-sm font-medium text-sky-200 transition-colors hover:bg-sky-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97]"
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    <span>Показать ответ</span>
                  </button>
                </div>
              ) : (
                <div className="animate-surface-in mt-6 space-y-8 border-t border-white/[0.08] pt-5">
                  {relatedTopics.length === 0 ? (
                    <p className="text-sm text-[#7C8BA1]">Связанные темы отсутствуют.</p>
                  ) : (
                    relatedTopics.map((topic, idx) => (
                      <div key={topic.id} className={idx > 0 ? 'border-t border-white/10 pt-6' : ''}>
                        <p className="mb-2 text-xs font-medium text-sky-300">
                          Тема {topic.order}: {topic.title}
                        </p>
                        <ContentRenderer
                          blocks={topic.blocks}
                          idPrefix={`quiz-${question.id}-${topic.id}`}
                          fontSize={fontSize}
                        />
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          ) : (
            <p className="py-10 text-center text-sm text-[#7C8BA1]">База билетов пуста.</p>
          )}
        </div>

        {/* Footer actions */}
        {question && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#090D18]/90 px-4 py-3 sm:px-6">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => rollNext(question.id)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-sky-400/35 hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97]"
              >
                <Dices className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Другой случайный билет</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenQuestionFull(question.id);
                  onClose();
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-sky-400/35 hover:text-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97]"
              >
                <span>Открыть полностью</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleMarkAndNext}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-400/15 px-4 py-2 text-xs font-medium text-emerald-200 transition-colors hover:bg-emerald-400/22 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 active:scale-[0.97]"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>Выучил — следующий</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
