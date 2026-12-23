import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, X } from 'lucide-react';
import type { ContentBlock, FontSizeOption } from '../types/exam';
import {
  getFontSizeClass,
  makeHeadingId,
  splitParagraphLeadNumber,
  splitParagraphPrefix,
} from '../utils/examHelpers';
import { splitByHighlight } from '../utils/search';

type TableBlock = Extract<ContentBlock, { type: 'table' }>;

export const HighlightedText: React.FC<{ text: string; query?: string }> = ({ text, query }) => {
  if (!query || !query.trim()) {
    return <>{text}</>;
  }
  const segments = splitByHighlight(text, query);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.isMatch ? (
          <mark
            key={idx}
            className="rounded bg-white/20 px-0.5 text-white"
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        ),
      )}
    </>
  );
};

interface ContentRendererProps {
  blocks: ContentBlock[];
  idPrefix?: string;
  fontSize?: FontSizeOption;
  highlightQuery?: string;
}

export const ContentRenderer: React.FC<ContentRendererProps> = ({
  blocks,
  idPrefix = 'content',
  fontSize = 'md',
  highlightQuery,
}) => {
  const sizeClass = getFontSizeClass(fontSize);
  const [expandedTable, setExpandedTable] = useState<TableBlock | null>(null);
  const tableTriggerRef = React.useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!expandedTable) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExpandedTable(null);
      }
    };

    const mediaQuery = window.matchMedia('(min-width: 768px)');
    const onViewportChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setExpandedTable(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    mediaQuery.addEventListener('change', onViewportChange);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      mediaQuery.removeEventListener('change', onViewportChange);
    };
  }, [expandedTable]);

  const closeTableDrawer = () => {
    setExpandedTable(null);
    requestAnimationFrame(() => tableTriggerRef.current?.focus());
  };

  return (
    <div className={`${sizeClass} w-full leading-[1.68] text-[#D4D4D8] break-words`}>
      {blocks.map((block, index) => {
        if (block.type === 'h1') {
          return (
            <h1
              key={index}
              id={makeHeadingId(idPrefix, index)}
              className="font-display mt-9 mb-4 scroll-mt-28 border-b border-white/[0.08] pb-2.5 text-[1.26em] font-semibold tracking-[-0.02em] text-[#FAFAFA] first:mt-1 lg:scroll-mt-24 text-balance"
            >
              <HighlightedText text={block.text} query={highlightQuery} />
            </h1>
          );
        }

        if (block.type === 'h2') {
          return (
            <h2
              key={index}
              id={makeHeadingId(idPrefix, index)}
              className="font-display mt-7 mb-2.5 scroll-mt-28 text-[1.06em] font-semibold tracking-[-0.015em] text-[#F4F4F5] lg:scroll-mt-24"
            >
              <HighlightedText text={block.text} query={highlightQuery} />
            </h2>
          );
        }

        if (block.type === 'p') {
          const prefixed = splitParagraphPrefix(block.text);
          if (prefixed) {
            return (
              <p key={index} className="mb-3 max-w-[74ch] text-[#D4D4D8]">
                <strong className="font-semibold text-[#FAFAFA]">
                  <HighlightedText text={prefixed.prefix} query={highlightQuery} />
                </strong>
                <HighlightedText text={prefixed.rest} query={highlightQuery} />
              </p>
            );
          }

          const numbered = splitParagraphLeadNumber(block.text);
          if (numbered) {
            return (
              <p key={index} className="mb-2.5 max-w-[74ch] text-[#D4D4D8]">
                <span className="mr-1.5 font-mono text-[0.9em] font-medium text-[#A1A1AA] tabular-nums">
                  {numbered.marker}
                </span>{' '}
                <HighlightedText text={numbered.rest} query={highlightQuery} />
              </p>
            );
          }

          return (
            <p key={index} className="mb-3 max-w-[74ch] text-[#D4D4D8]">
              <HighlightedText text={block.text} query={highlightQuery} />
            </p>
          );
        }

        if (block.type === 'ul') {
          return (
            <ul
              key={index}
              className="my-3.5 max-w-[74ch] list-disc space-y-1.5 pl-5 marker:text-[#71717A]"
            >
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="text-[#D4D4D8]">
                  <HighlightedText text={item} query={highlightQuery} />
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'table') {
          return (
            <div
              key={index}
              className="my-6 w-full max-w-full overflow-hidden rounded-lg border border-white/[0.08] bg-[#0C0C0F]/80"
            >
              {/* Mobile-only header with compact Развернуть button so table text selects & scrolls freely */}
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] bg-white/[0.025] px-3 py-1.5 md:hidden">
                <span className="font-mono text-[10px] tracking-wider text-[#A1A1AA] uppercase">
                  Таблица · {block.rows.length}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    tableTriggerRef.current = e.currentTarget;
                    setExpandedTable(block);
                  }}
                  aria-label={`Развернуть таблицу полностью (${block.rows.length} строк)`}
                  className="group inline-flex min-h-[28px] items-center gap-1.5 rounded-md border border-white/[0.10] bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.20] hover:bg-white/[0.08] hover:text-[#FAFAFA] active:scale-[0.97]"
                >
                  <Maximize2
                    className="h-3 w-3 shrink-0 text-[#A1A1AA] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:text-[#FAFAFA]"
                    aria-hidden="true"
                  />
                  <span>Развернуть</span>
                </button>
              </div>

              <div className="space-scroll w-full overflow-x-auto">
                <table className="w-full min-w-[480px] border-collapse text-left text-[0.875em]">
                  <thead>
                    <tr className="border-b border-white/[0.08] bg-white/[0.04]">
                      {block.headers.map((header, hIdx) => (
                        <th
                          key={hIdx}
                          scope="col"
                          className="px-4 py-3 font-mono text-[11px] font-medium tracking-wider text-[#F4F4F5] uppercase"
                        >
                          <HighlightedText text={header} query={highlightQuery} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {block.rows.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className="even:bg-white/[0.015]"
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className="px-4 py-3 align-top leading-relaxed text-[#D4D4D8] whitespace-pre-line"
                          >
                            <HighlightedText text={cell} query={highlightQuery} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        }

        return null;
      })}

      {/* Mobile-only slide-up drawer: displays full table without horizontal scrolling */}
      {expandedTable &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="animate-backdrop-in fixed inset-0 z-50 flex items-end bg-black/68 backdrop-blur-sm md:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Полный просмотр таблицы"
            onClick={closeTableDrawer}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="animate-sheet-up flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-white/[0.15] bg-[#09090D]/96 shadow-[0_-18px_60px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
            >
              {/* Grab handle + sticky drawer header */}
              <div className="shrink-0 border-b border-white/[0.08] px-4 pt-2.5 pb-3">
                <div
                  aria-hidden="true"
                  className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-white/[0.18]"
                />
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-sm font-semibold text-[#FAFAFA]">
                      Таблица полностью
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] tracking-wider text-[#A1A1AA] uppercase">
                      {expandedTable.rows.length}{' '}
                      {expandedTable.rows.length === 1
                        ? 'строка'
                        : expandedTable.rows.length < 5
                          ? 'строки'
                          : 'строк'}{' '}
                      · {expandedTable.headers.length}{' '}
                      {expandedTable.headers.length === 1
                        ? 'столбец'
                        : expandedTable.headers.length < 5
                          ? 'столбца'
                          : 'столбцов'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={closeTableDrawer}
                    aria-label="Закрыть таблицу"
                    className="group inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.10] bg-white/[0.04] text-[#A1A1AA] transition-all hover:border-white/[0.22] hover:bg-white/[0.09] hover:text-[#FAFAFA] active:scale-95"
                  >
                    <X
                      className="h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>

              {/* Vertical card-per-row body (zero horizontal scroll) */}
              <div className="space-scroll flex-1 space-y-3 overflow-y-auto overflow-x-hidden px-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                {expandedTable.rows.map((row, rIdx) => {
                  const primaryHeader = expandedTable.headers[0];
                  const primaryCell = row[0] ?? '';
                  const restHeaders = expandedTable.headers.slice(1);

                  return (
                    <article
                      key={rIdx}
                      className="overflow-hidden rounded-xl border border-white/[0.09] bg-white/[0.025]"
                    >
                      <div className="border-b border-white/[0.07] bg-white/[0.035] px-3.5 py-2.5">
                        {primaryHeader && (
                          <p className="font-mono text-[10px] font-medium tracking-wider text-[#71717A] uppercase">
                            <HighlightedText text={primaryHeader} query={highlightQuery} />
                          </p>
                        )}
                        <p className="mt-0.5 text-[13.5px] leading-snug font-semibold text-[#FAFAFA] whitespace-pre-line break-words">
                          <HighlightedText text={primaryCell} query={highlightQuery} />
                        </p>
                      </div>

                      {restHeaders.length > 0 && (
                        <dl className="divide-y divide-white/[0.05]">
                          {restHeaders.map((header, hIdx) => {
                            const cellValue = row[hIdx + 1] ?? '';
                            return (
                              <div key={hIdx} className="px-3.5 py-2.5">
                                <dt className="font-mono text-[10px] font-medium tracking-wider text-[#71717A] uppercase">
                                  <HighlightedText text={header} query={highlightQuery} />
                                </dt>
                                <dd className="mt-1 text-[13px] leading-relaxed text-[#D4D4D8] whitespace-pre-line break-words">
                                  <HighlightedText text={cellValue} query={highlightQuery} />
                                </dd>
                              </div>
                            );
                          })}
                        </dl>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
