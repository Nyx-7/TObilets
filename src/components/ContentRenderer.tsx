import React from 'react';
import type { ContentBlock, FontSizeOption } from '../types/exam';
import {
  getFontSizeClass,
  makeHeadingId,
  splitParagraphLeadNumber,
  splitParagraphPrefix,
} from '../utils/examHelpers';
import { splitByHighlight } from '../utils/search';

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
            className="rounded bg-sky-400/25 px-0.5 text-sky-100"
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

  return (
    <div className={`${sizeClass} leading-relaxed text-[#CBD5E1] w-full break-words`}>
      {blocks.map((block, index) => {
        if (block.type === 'h1') {
          return (
            <h1
              key={index}
              id={makeHeadingId(idPrefix, index)}
              className="mt-8 mb-4 scroll-mt-24 border-b border-white/10 pb-2 text-[1.28em] font-semibold tracking-tight text-[#F1F5F9] first:mt-2 text-balance"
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
              className="mt-6 mb-2.5 scroll-mt-24 text-[1.08em] font-semibold text-sky-300/95"
            >
              <HighlightedText text={block.text} query={highlightQuery} />
            </h2>
          );
        }

        if (block.type === 'p') {
          const prefixed = splitParagraphPrefix(block.text);
          if (prefixed) {
            return (
              <p key={index} className="mb-3 max-w-3xl leading-relaxed text-[#CBD5E1]">
                <strong className="font-semibold text-[#F1F5F9]">
                  <HighlightedText text={prefixed.prefix} query={highlightQuery} />
                </strong>
                <HighlightedText text={prefixed.rest} query={highlightQuery} />
              </p>
            );
          }

          const numbered = splitParagraphLeadNumber(block.text);
          if (numbered) {
            return (
              <p key={index} className="mb-2.5 max-w-3xl leading-relaxed text-[#CBD5E1]">
                <span className="mr-1.5 font-mono text-[0.92em] font-medium text-sky-400 tabular-nums">
                  {numbered.marker}
                </span>{' '}
                <HighlightedText text={numbered.rest} query={highlightQuery} />
              </p>
            );
          }

          return (
            <p key={index} className="mb-3 max-w-3xl leading-relaxed text-[#CBD5E1]">
              <HighlightedText text={block.text} query={highlightQuery} />
            </p>
          );
        }

        if (block.type === 'ul') {
          return (
            <ul
              key={index}
              className="my-3 max-w-3xl list-disc space-y-1.5 pl-5 marker:text-sky-400/70"
            >
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="leading-relaxed text-[#CBD5E1]">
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
              className="space-scroll my-5 w-full max-w-full overflow-x-auto rounded-xl border border-white/10 bg-[#0A0F1C]/85"
            >
              <table className="w-full min-w-[480px] border-collapse text-left text-[0.875em]">
                <thead>
                  <tr className="bg-sky-950/45">
                    {block.headers.map((header, hIdx) => (
                      <th
                        key={hIdx}
                        scope="col"
                        className="px-4 py-3 text-xs font-semibold tracking-wider text-sky-200 uppercase"
                      >
                        <HighlightedText text={header} query={highlightQuery} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className="border-t border-white/[0.06] even:bg-white/[0.02]"
                    >
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className="px-4 py-3 align-top leading-relaxed text-[#CBD5E1] whitespace-pre-line"
                        >
                          <HighlightedText text={cell} query={highlightQuery} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        return null;
      })}
    </div>
  );
};
