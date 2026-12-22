import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, FileText, Search, Star, X } from 'lucide-react';
import type { ExamData } from '../types/exam';
import { classifyTopicTag, formatQuestionNumber, getTagBadgeClass } from '../utils/examHelpers';
import { searchExamData } from '../utils/search';
import { HighlightedText } from './ContentRenderer';

interface SearchOverlayProps {
  isOpen: boolean;
  data: ExamData | null;
  onClose: () => void;
  onSelectQuestion: (questionId: string, highlightQuery: string) => void;
  onSelectTopic: (topicId: string, highlightQuery: string) => void;
  triggerRef: React.RefObject<HTMLElement | null>;
}

export const SearchOverlay: React.FC<SearchOverlayProps> = ({
  isOpen,
  data,
  onClose,
  onSelectQuestion,
  onSelectTopic,
  triggerRef,
}) => {
  const [query, setQuery] = useState<string>('');
  const inputRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      const frame = requestAnimationFrame(() => {
        inputRef.current?.focus();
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
  }, [isOpen, onClose, triggerRef]);

  const results = useMemo(
    () => (data ? searchExamData(data, query) : { questions: [], topics: [] }),
    [data, query],
  );
  const totalResults = results.questions.length + results.topics.length;

  if (!isOpen) {
    return null;
  }

  const handleClear = () => {
    setQuery('');
    inputRef.current?.focus();
  };

  const quickQueries = ['14', 'силикагель', 'ТШЛ-10', 'перчатки', 'строп', 'РПН'];

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-start justify-center bg-[#050507]/80 px-3 pt-[6vh] pb-6 backdrop-blur-md sm:px-6 sm:pt-[10vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Глобальный поиск по билетам и конспектам"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="obs-glass-strong animate-surface-in flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] shadow-2xl">
        <div className="flex items-center gap-2 border-b border-white/[0.08] px-3 py-2.5 sm:px-4">
          <Search className="h-5 w-5 shrink-0 text-[#A1A1AA]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Поиск по билету (#14), теме, маркировке или таблице…"
            aria-label="Поисковый запрос"
            className="min-h-[44px] min-w-0 flex-1 bg-transparent text-sm text-[#FAFAFA] placeholder-[#71717A] focus:outline-none sm:text-base"
          />
          {query && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Очистить поиск"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть поиск"
            className="inline-flex min-h-[38px] shrink-0 items-center rounded-lg border border-white/[0.1] bg-white/[0.03] px-2.5 font-mono text-[11px] text-[#A1A1AA] transition-colors hover:border-white/25 hover:text-[#FAFAFA]"
          >
            Esc
          </button>
        </div>

        <div className="space-scroll flex-1 overflow-y-auto p-3 sm:p-4">
          {!query.trim() ? (
            <div className="py-6 text-center">
              <p className="text-sm text-[#D4D4D8]">
                Введите номер билета, термин или марку оборудования
              </p>
              <p className="mt-1 text-xs text-[#A1A1AA]">
                Поиск проходит по заголовкам, спискам и содержимому всех таблиц
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {quickQueries.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setQuery(sample);
                      inputRef.current?.focus();
                    }}
                    className="inline-flex min-h-[36px] items-center rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 font-mono text-xs text-[#D4D4D8] transition-colors hover:border-white/[0.24] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          ) : !data ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-10 text-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/15 border-t-[#FAFAFA]" />
              <p className="text-xs text-[#A1A1AA]">Загрузка базы материалов...</p>
            </div>
          ) : totalResults === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-[#FAFAFA]">
                Ничего не найдено по запросу «{query}»
              </p>
              <p className="mt-1 text-xs text-[#A1A1AA]">
                Попробуйте сократить слово или ввести номер билета (например, 14).
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {results.questions.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-2 px-1 font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
                    <FileText className="h-3.5 w-3.5 text-[#71717A]" aria-hidden="true" />
                    <span>Билеты ({results.questions.length})</span>
                  </div>
                  <ul className="divide-y divide-white/[0.06]">
                    {results.questions.map(({ question, snippet }) => (
                      <li key={question.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectQuestion(question.id, query.trim());
                            onClose();
                          }}
                          className="w-full rounded-lg p-3 text-left transition-colors hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                        >
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                            <span className="font-mono font-semibold text-[#FAFAFA] tabular-nums">
                              #{formatQuestionNumber(question.number)}
                            </span>
                            <span className="text-[#A1A1AA]">{question.category}</span>
                            {question.isPriority && (
                              <span className="inline-flex items-center gap-1 text-amber-300">
                                <Star className="h-2.5 w-2.5 fill-amber-300" aria-hidden="true" />
                                <span>{question.priorityTag ?? 'Приоритет'}</span>
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-sm leading-snug text-[#FAFAFA]">
                            <HighlightedText text={snippet} query={query} />
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {results.topics.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-2 px-1 font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
                    <BookOpen className="h-3.5 w-3.5 text-[#71717A]" aria-hidden="true" />
                    <span>Темы и конспекты ({results.topics.length})</span>
                  </div>
                  <ul className="divide-y divide-white/[0.06]">
                    {results.topics.map(({ topic, snippet }) => (
                      <li key={topic.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectTopic(topic.id, query.trim());
                            onClose();
                          }}
                          className="w-full rounded-lg p-3 text-left transition-colors hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="font-mono font-medium text-[#A1A1AA] tabular-nums">
                              ТЕМА {String(topic.order).padStart(2, '0')}
                            </span>
                            {topic.tags.slice(0, 3).map((tag) => (
                              <span
                                key={tag}
                                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${getTagBadgeClass(
                                  classifyTopicTag(tag),
                                )}`}
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                          <p className="mt-1 text-sm font-medium text-[#FAFAFA]">
                            <HighlightedText text={topic.title} query={query} />
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                            <HighlightedText text={snippet} query={query} />
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
