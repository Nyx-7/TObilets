import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Circle,
  Dices,
  ExternalLink,
  Eye,
  RotateCcw,
  Star,
  X,
} from 'lucide-react';
import type { ExamData, ExamQuestion, ExamTopic, FontSizeOption, QuestionStatus } from '../types/exam';
import { formatQuestionNumber, pickRandomQuestion } from '../utils/examHelpers';
import { ContentRenderer } from './ContentRenderer';
import { useModalHistoryBack } from '../hooks/useModalHistoryBack';
import { useSwipeSheet } from '../hooks/useSwipeSheet';

interface RandomQuizModalProps {
  isOpen: boolean;
  data: ExamData | null;
  questionStatuses: Record<string, QuestionStatus>;
  fontSize: FontSizeOption;
  onClose: () => void;
  onSetStatus: (questionId: string, status: QuestionStatus) => void;
  onOpenQuestionFull: (questionId: string) => void;
  triggerRef: React.RefObject<HTMLElement | null>;
}

export const RandomQuizModal: React.FC<RandomQuizModalProps> = ({
  isOpen,
  data,
  questionStatuses,
  fontSize,
  onClose,
  onSetStatus,
  onOpenQuestionFull,
  triggerRef,
}) => {
  const [currentQuestion, setCurrentQuestion] = useState<ExamQuestion | null>(null);
  const [allMastered, setAllMastered] = useState<boolean>(false);
  const [revealed, setRevealed] = useState<boolean>(false);
  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const topicMap = useMemo(() => {
    const map = new Map<string, ExamTopic>();
    if (!data) return map;
    for (const topic of data.topics) {
      map.set(topic.id, topic);
    }
    return map;
  }, [data]);

  const drawNext = (excludeId?: string) => {
    if (!data) return;
    const picked = pickRandomQuestion(data.questions, questionStatuses, excludeId);
    if (picked) {
      setCurrentQuestion(picked.question);
      setAllMastered(picked.allMastered);
      setRevealed(false);
    }
  };

  useEffect(() => {
    if (isOpen && data && !wasOpenRef.current) {
      drawNext();
    } else if (!isOpen && wasOpenRef.current) {
      triggerRef.current?.focus();
    }
    wasOpenRef.current = isOpen;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, data]);

  useModalHistoryBack(isOpen, onClose, 'random-quiz');

  const isMobileViewport =
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : false;
  const sheet = useSwipeSheet({
    isOpen,
    onClose,
    enabled: isOpen && isMobileViewport,
  });

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        sheet.handleAnimatedClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, sheet.handleAnimatedClose]);

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  if (!isOpen || !data || !currentQuestion) {
    return null;
  }

  const relatedTopics = currentQuestion.relatedTopicIds
    .map((id) => topicMap.get(id))
    .filter((t): t is ExamTopic => Boolean(t));

  const handleMarkAndNext = (status: QuestionStatus) => {
    onSetStatus(currentQuestion.id, status);
    const updatedStatuses = { ...questionStatuses, [currentQuestion.id]: status };
    const picked = pickRandomQuestion(data.questions, updatedStatuses, currentQuestion.id);
    if (picked) {
      setCurrentQuestion(picked.question);
      setAllMastered(picked.allMastered);
      setRevealed(false);
    }
  };

  return (
    <div
      ref={sheet.backdropRef}
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-[#050507]/80 p-0 backdrop-blur-md sm:items-center sm:p-6"
      onClick={sheet.handleAnimatedClose}
      role="dialog"
      aria-modal="true"
      aria-label="Случайный билет"
    >
      <div
        ref={sheet.sheetRef}
        className="obs-glass-strong animate-sheet-up sm:animate-surface-in flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border-t border-white/[0.12] pb-[env(safe-area-inset-bottom,0px)] shadow-2xl sm:rounded-2xl sm:border sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div {...sheet.dragHandleProps} className="group/handle border-b border-white/[0.08]">
          <div className="flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true">
            <span className="h-1 w-10 rounded-full bg-white/20 transition-colors group-active/handle:bg-white/40" />
          </div>
          <div className="flex items-center justify-between gap-3 px-5 pt-2 pb-3 sm:px-7 sm:py-3.5">
            <div className="flex items-center gap-2 text-sm font-medium text-[#FAFAFA]">
              <Dices className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />
              <span>Тренажёр: случайный билет</span>
            </div>
            <button
              type="button"
              onClick={sheet.handleAnimatedClose}
              aria-label="Закрыть окно случайного билета"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div ref={sheet.scrollBodyRef} className="space-scroll flex-1 overflow-y-auto px-5 py-6 sm:px-8">
          {allMastered && (
            <div className="mb-5 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
              Все билеты отмечены как «Знаю отлично» - случайное повторение.
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono text-sm font-semibold text-[#FAFAFA] tabular-nums">
              БИЛЕТ {formatQuestionNumber(currentQuestion.number)}
            </span>
            <span aria-hidden="true" className="text-white/20">
              /
            </span>
            <span className="text-[#A1A1AA]">{currentQuestion.category}</span>
            {currentQuestion.isPriority && (
              <span className="inline-flex items-center gap-1 rounded border border-amber-400/25 bg-amber-400/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-300">
                <Star className="h-2.5 w-2.5 fill-amber-300" aria-hidden="true" />
                <span>{currentQuestion.priorityTag ?? 'Приоритет'}</span>
              </span>
            )}
          </div>

          <h2 className="font-display mt-3.5 text-xl leading-snug font-semibold text-[#FAFAFA] sm:text-[26px] text-balance">
            {currentQuestion.title}
          </h2>

          {!revealed ? (
            <div className="mt-7 rounded-2xl border border-dashed border-white/[0.14] bg-white/[0.02] px-6 py-10 text-center">
              <p className="mx-auto max-w-md text-sm leading-relaxed text-[#A1A1AA]">
                Попробуйте сформулировать ключевые тезисы устно, а затем раскройте полный конспект
                для самопроверки.
              </p>
              <button
                type="button"
                onClick={() => setRevealed(true)}
                className="mt-6 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#FAFAFA] px-6 py-2.5 text-sm font-semibold text-[#09090B] transition-colors hover:bg-white active:scale-[0.98]"
              >
                <Eye className="h-4 w-4 text-[#09090B]" aria-hidden="true" />
                <span>Показать ответ</span>
              </button>
            </div>
          ) : (
            <div className="animate-surface-in mt-6 space-y-8 border-t border-white/[0.08] pt-6">
              {currentQuestion.blocks && currentQuestion.blocks.length > 0 ? (
                <ContentRenderer
                  key={`quiz-direct-${currentQuestion.id}`}
                  blocks={currentQuestion.blocks}
                  idPrefix={`quiz-${currentQuestion.id}-direct`}
                  fontSize={fontSize}
                />
              ) : relatedTopics.length > 0 ? (
                relatedTopics.map((topic, idx) => (
                  <div
                    key={topic.id}
                    className={idx > 0 ? 'border-t border-white/[0.07] pt-6' : ''}
                  >
                    <p className="mb-3 font-mono text-xs text-[#A1A1AA]">
                      ТЕМА {String(topic.order).padStart(2, '0')} · {topic.title}
                    </p>
                    <ContentRenderer
                      key={`quiz-${currentQuestion.id}-${topic.id}`}
                      blocks={topic.blocks}
                      idPrefix={`quiz-${currentQuestion.id}-${topic.id}`}
                      fontSize={fontSize}
                    />
                  </div>
                ))
              ) : (
                <p className="text-sm text-[#A1A1AA]">
                  К этому билету пока не добавлен текст ответа.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Footer: utility actions + 3-state assessment buttons */}
        <div className="flex flex-col gap-2.5 border-t border-white/[0.08] bg-[#09090B]/80 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => drawNext(currentQuestion.id)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3.5 text-xs font-medium text-[#D4D4D8] transition-colors hover:bg-white/[0.09] hover:text-[#FAFAFA] active:scale-[0.97]"
            >
              <Dices className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Другой</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const targetId = currentQuestion.id;
                onClose();
                onOpenQuestionFull(targetId);
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3.5 text-xs font-medium text-[#D4D4D8] transition-colors hover:bg-white/[0.09] hover:text-[#FAFAFA]"
            >
              <span>Открыть полностью</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 sm:flex sm:items-center">
            <button
              type="button"
              onClick={() => handleMarkAndNext('none')}
              className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3 text-xs font-medium text-[#A1A1AA] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA] active:scale-[0.97]"
            >
              <Circle className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Не учил</span>
            </button>
            <button
              type="button"
              onClick={() => handleMarkAndNext('learning')}
              className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl border border-amber-400/30 bg-amber-400/12 px-3 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-400/22 active:scale-[0.97]"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Повторить</span>
            </button>
            <button
              type="button"
              onClick={() => handleMarkAndNext('mastered')}
              className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl border border-emerald-400/35 bg-emerald-400/14 px-3 text-xs font-medium text-emerald-200 transition-colors hover:bg-emerald-400/24 active:scale-[0.97]"
            >
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Знаю</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
