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

  return (
    <div className={`${sizeClass} w-full leading-[1.68] text-[#D4D4D8] break-words`}>
      {blocks.map((block, index) => {
        if (block.type === 'h1') {
          return (
            <h1
              key={index}
              id={makeHeadingId(idPrefix, index)}
              className="font-display mt-9 mb-4 scroll-mt-24 border-b border-white/[0.08] pb-2.5 text-[1.26em] font-semibold tracking-[-0.02em] text-[#FAFAFA] first:mt-1 text-balance"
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
              className="font-display mt-7 mb-2.5 scroll-mt-24 text-[1.06em] font-semibold tracking-[-0.015em] text-[#F4F4F5]"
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
              className="space-scroll my-6 w-full max-w-full overflow-x-auto rounded-lg border border-white/[0.08] bg-[#0C0C0F]/80"
            >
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
          );
        }

        return null;
      })}
    </div>
  );
};
