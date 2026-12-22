import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, FileText, Search, Star, X } from 'lucide-react';
import type { ExamData } from '../types/exam';
import { classifyTopicTag, formatQuestionNumber, getTagBadgeClass } from '../utils/examHelpers';
import { searchExamData } from '../utils/search';
import { HighlightedText } from './ContentRenderer';

interface SearchOverlayProps {
  isOpen: boolean;
  data: ExamData;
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

  // Manage focus entry & restoration to trigger on close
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

  const results = useMemo(() => searchExamData(data, query), [data, query]);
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
      className="animate-backdrop-in fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-3 pt-[6vh] pb-6 backdrop-blur-md sm:px-6 sm:pt-[10vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Глобальный поиск по билетам и конспектам"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="animate-surface-in flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0B101D]/95 shadow-2xl">
        {/* Search input header */}
        <div className="flex items-center gap-2 border-b border-white/[0.08] px-3 py-2.5 sm:px-4">
          <Search className="h-5 w-5 shrink-0 text-sky-400" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Поиск по билету (#14), теме, маркировке или таблице…"
            aria-label="Поисковый запрос"
            className="min-h-[44px] min-w-0 flex-1 bg-transparent text-sm text-[#F1F5F9] placeholder-[#7C8BA1] focus:outline-none sm:text-base"
          />
          {query && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Очистить поиск"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#7C8BA1] transition-colors hover:bg-white/[0.08] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть поиск"
            className="inline-flex min-h-[38px] shrink-0 items-center rounded-lg border border-white/[0.1] bg-white/[0.03] px-2.5 font-mono text-[11px] text-[#7C8BA1] transition-colors hover:border-white/25 hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
          >
            Esc
          </button>
        </div>

        {/* Results body */}
        <div className="space-scroll flex-1 overflow-y-auto p-3 sm:p-4">
          {!query.trim() ? (
            <div className="py-6 text-center">
              <p className="text-sm text-[#CBD5E1]">
                Введите номер билета, термин или марку оборудования
              </p>
              <p className="mt-1 text-xs text-[#7C8BA1]">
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
                    className="inline-flex min-h-[36px] items-center rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 font-mono text-xs text-[#CBD5E1] transition-colors hover:border-sky-400/35 hover:bg-sky-400/10 hover:text-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          ) : totalResults === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-[#F1F5F9]">Ничего не найдено по запросу «{query}»</p>
              <p className="mt-1 text-xs text-[#7C8BA1]">
                Попробуйте сократить слово или ввести номер билета (например, 14).
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Questions group */}
              {results.questions.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-2 px-1 text-xs font-semibold tracking-wider text-[#7C8BA1] uppercase">
                    <FileText className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                    <span>Билеты ({results.questions.length})</span>
                  </div>
                  <ul className="space-y-1.5">
                    {results.questions.map(({ question, snippet }) => (
                      <li key={question.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectQuestion(question.id, query.trim());
                            onClose();
                          }}
                          className="w-full rounded-xl border border-transparent bg-white/[0.025] p-3 text-left transition-colors hover:border-sky-400/30 hover:bg-sky-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
                        >
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                            <span className="font-mono font-semibold text-sky-400 tabular-nums">
                              {formatQuestionNumber(question.number)}
                            </span>
                            <span className="text-[#7C8BA1]">{question.category}</span>
                            {question.isPriority && (
                              <span className="inline-flex items-center gap-1 text-amber-300">
                                <Star className="h-2.5 w-2.5 fill-amber-300" aria-hidden="true" />
                                <span>{question.priorityTag ?? 'Приоритет'}</span>
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-sm leading-snug text-[#F1F5F9]">
                            <HighlightedText text={snippet} query={query} />
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Topics group */}
              {results.topics.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-2 px-1 text-xs font-semibold tracking-wider text-[#7C8BA1] uppercase">
                    <BookOpen className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
                    <span>Темы и конспекты ({results.topics.length})</span>
                  </div>
                  <ul className="space-y-1.5">
                    {results.topics.map(({ topic, snippet }) => (
                      <li key={topic.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectTopic(topic.id, query.trim());
                            onClose();
                          }}
                          className="w-full rounded-xl border border-transparent bg-white/[0.025] p-3 text-left transition-colors hover:border-sky-400/30 hover:bg-sky-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="font-mono font-semibold text-teal-300 tabular-nums">
                              Тема {String(topic.order).padStart(2, '0')}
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
                          <p className="mt-1 text-sm font-medium text-[#F1F5F9]">
                            <HighlightedText text={topic.title} query={query} />
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[#7C8BA1]">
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
