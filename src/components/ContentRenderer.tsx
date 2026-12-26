import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ImageOff, Maximize2, Minus, Plus, X } from 'lucide-react';
import type { ContentBlock, FontSizeOption } from '../types/exam';
import {
  getFontSizeClass,
  makeHeadingId,
  splitParagraphLeadNumber,
  splitParagraphPrefix,
} from '../utils/examHelpers';
import { splitByHighlight } from '../utils/search';
import { parseInlineMath } from '../utils/mathParser';
import { formatListMarker, isOrderedListStyle } from '../utils/listMarkers';
import { useModalHistoryBack } from '../hooks/useModalHistoryBack';
import { useSwipeSheet } from '../hooks/useSwipeSheet';
import { MathFormula } from './MathFormula';
import { ImageLightbox, type LightboxImage } from './ImageLightbox';
import type { ActiveAudioCue, AudioSeekTarget } from '../utils/audioTextPrep';

type TableBlock = Extract<ContentBlock, { type: 'table' }>;
type ImageBlock = Extract<ContentBlock, { type: 'image' }>;

const IMAGE_MAX_WIDTH_CLASS: Record<NonNullable<ImageBlock['maxWidth']>, string> = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-3xl',
  full: 'max-w-full',
};

export function isSafeImageSrc(rawSrc: string): boolean {
  if (typeof rawSrc !== 'string') return false;
  const src = rawSrc.trim();
  if (!src || /[\u0000-\u001f\u007f\\]/.test(src)) return false;
  if (src.startsWith('//')) return false;
  if (src.startsWith('/images/') || src.startsWith('./images/')) {
    return !src.split('/').includes('..');
  }
  try {
    const parsed = new URL(src);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

interface TableScalePreset {
  label: string;
  tableClass: string;
  thClass: string;
  tdClass: string;
}

const TABLE_SCALES: TableScalePreset[] = [
  {
    label: '70%',
    tableClass: 'min-w-0 text-[0.38em] md:text-[0.72em]',
    thClass: 'px-1 py-1 font-mono text-[6.5px] leading-tight font-medium tracking-normal text-[#F4F4F5] uppercase md:px-2.5 md:py-2 md:text-[10px] md:tracking-wide',
    tdClass: 'px-1 py-1 align-top leading-tight text-[#D4D4D8] whitespace-pre-line break-words md:px-2.5 md:py-2 md:leading-snug',
  },
  {
    label: '85%',
    tableClass: 'min-w-0 text-[0.45em] md:text-[0.82em]',
    thClass: 'px-1.5 py-1 font-mono text-[7.5px] leading-tight font-medium tracking-normal text-[#F4F4F5] uppercase md:px-3 md:py-2 md:text-[10.5px] md:tracking-wide',
    tdClass: 'px-1.5 py-1 align-top leading-snug text-[#D4D4D8] whitespace-pre-line break-words md:px-3 md:py-2 md:leading-normal',
  },
  {
    label: '100%',
    tableClass: 'min-w-0 text-[0.52em] md:text-[0.94em]',
    thClass: 'px-1.5 py-1.5 font-mono text-[8px] leading-tight font-medium tracking-normal text-[#F4F4F5] uppercase md:px-3.5 md:py-2.5 md:text-[11px] md:tracking-wider',
    tdClass: 'px-1.5 py-1.5 align-top leading-snug text-[#D4D4D8] whitespace-pre-line break-words md:px-3.5 md:py-2.5 md:leading-relaxed',
  },
  {
    label: '125%',
    tableClass: 'min-w-0 text-[0.64em] md:text-[1.06em]',
    thClass: 'px-2 py-2 font-mono text-[9px] leading-tight font-medium tracking-wide text-[#F4F4F5] uppercase md:px-4 md:py-3 md:text-[12px] md:tracking-wider',
    tdClass: 'px-2 py-2 align-top leading-snug text-[#D4D4D8] whitespace-pre-line break-words md:px-4 md:py-3 md:leading-relaxed',
  },
  {
    label: '150%',
    tableClass: 'min-w-[340px] text-[0.76em] md:min-w-[600px] md:text-[1.18em]',
    thClass: 'px-2.5 py-2 font-mono text-[10px] leading-snug font-medium tracking-wide text-[#F4F4F5] uppercase md:px-4 md:py-3 md:text-[13px] md:tracking-wider',
    tdClass: 'px-2.5 py-2 align-top leading-normal text-[#D4D4D8] whitespace-pre-line md:px-4 md:py-3.5 md:leading-relaxed',
  },
  {
    label: '180%',
    tableClass: 'min-w-[480px] text-[0.875em] md:min-w-[740px] md:text-[1.3em]',
    thClass: 'px-4 py-3 font-mono text-[11px] font-medium tracking-wider text-[#F4F4F5] uppercase md:px-5 md:py-3.5 md:text-[14px]',
    tdClass: 'px-4 py-3 align-top leading-relaxed text-[#D4D4D8] whitespace-pre-line md:px-5 md:py-4',
  },
];

const DEFAULT_TABLE_SCALE_INDEX = 2; // 100% (previous 55% baseline)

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

const AUDIO_WORD_SPLIT_RE = /([A-Za-zА-Яа-яЁё0-9]+(?:[-'][A-Za-zА-Яа-яЁё0-9]+)*)/g;

const KaraokeText: React.FC<{
  text: string;
  query?: string;
  blockIndex: number;
  itemIndex?: number;
  activeWordIndex?: number;
  startTokenIndex: number;
  interactive?: boolean;
  onSeekWord?: (target: AudioSeekTarget) => void;
}> = ({
  text,
  query,
  blockIndex,
  itemIndex,
  activeWordIndex,
  startTokenIndex,
  interactive,
  onSeekWord,
}) => {
  const parts = text.split(AUDIO_WORD_SPLIT_RE);
  let cursor = startTokenIndex;
  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        const isWord = /[A-Za-zА-Яа-яЁё0-9]/.test(part);
        if (!isWord) {
          return <HighlightedText key={idx} text={part} query={query} />;
        }
        const wordIdx = cursor;
        cursor += 1;
        const isCurrent = activeWordIndex !== undefined && wordIdx === activeWordIndex;
        return (
          <span
            key={idx}
            onClick={
              interactive && onSeekWord
                ? (e) => {
                    if (window.matchMedia('(pointer: coarse)').matches) {
                      e.stopPropagation();
                      onSeekWord({
                        blockIndex,
                        ...(itemIndex !== undefined ? { itemIndex } : {}),
                        wordIndex: wordIdx,
                      });
                    }
                  }
                : undefined
            }
            onDoubleClick={
              interactive && onSeekWord
                ? (e) => {
                    e.stopPropagation();
                    onSeekWord({
                      blockIndex,
                      ...(itemIndex !== undefined ? { itemIndex } : {}),
                      wordIndex: wordIdx,
                    });
                  }
                : undefined
            }
            className={
              isCurrent
                ? 'audio-word-active rounded bg-white/22 px-0.5 text-[#FAFAFA] shadow-[0_0_12px_rgba(255,255,255,0.18)] transition-colors duration-150'
                : interactive
                  ? 'cursor-pointer rounded transition-colors duration-150 hover:bg-white/[0.07]'
                  : undefined
            }
          >
            <HighlightedText text={part} query={query} />
          </span>
        );
      })}
    </>
  );
};

interface RichTextAudioProps {
  blockIndex: number;
  itemIndex?: number;
  activeWordIndex?: number;
  wordOffset?: number;
  interactive?: boolean;
  onSeekWord?: (target: AudioSeekTarget) => void;
}

const RichText: React.FC<{ text: string; query?: string; audio?: RichTextAudioProps }> = ({
  text,
  query,
  audio,
}) => {
  const showAudioTokens = Boolean(
    audio && (audio.interactive || audio.activeWordIndex !== undefined),
  );

  if (!text.includes('$')) {
    if (showAudioTokens && audio) {
      return (
        <KaraokeText
          text={text}
          query={query}
          blockIndex={audio.blockIndex}
          itemIndex={audio.itemIndex}
          activeWordIndex={audio.activeWordIndex}
          startTokenIndex={audio.wordOffset ?? 0}
          interactive={audio.interactive}
          onSeekWord={audio.onSeekWord}
        />
      );
    }
    return <HighlightedText text={text} query={query} />;
  }
  const segments = parseInlineMath(text);
  let tokenCursor = audio?.wordOffset ?? 0;
  return (
    <>
      {segments.map((seg, idx) => {
        if (seg.type === 'math') {
          const mathWords = seg.tex.match(/[A-Za-zА-Яа-яЁё0-9]+(?:[-'][A-Za-zА-Яа-яЁё0-9]+)*/g);
          tokenCursor += mathWords ? mathWords.length : 0;
          return <MathFormula key={idx} tex={seg.tex} displayMode={false} />;
        }
        if (showAudioTokens && audio) {
          const segStart = tokenCursor;
          const plainWords = seg.value.match(/[A-Za-zА-Яа-яЁё0-9]+(?:[-'][A-Za-zА-Яа-яЁё0-9]+)*/g);
          tokenCursor += plainWords ? plainWords.length : 0;
          return (
            <KaraokeText
              key={idx}
              text={seg.value}
              query={query}
              blockIndex={audio.blockIndex}
              itemIndex={audio.itemIndex}
              activeWordIndex={audio.activeWordIndex}
              startTokenIndex={segStart}
              interactive={audio.interactive}
              onSeekWord={audio.onSeekWord}
            />
          );
        }
        return <HighlightedText key={idx} text={seg.value} query={query} />;
      })}
    </>
  );
};

interface ContentImageBlockProps {
  block: ImageBlock;
  onOpen: (image: LightboxImage) => void;
}

const ContentImageBlock: React.FC<ContentImageBlockProps> = ({ block, onOpen }) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const safe = isSafeImageSrc(block.src);

  const layout = block.layout ?? 'block';
  const align = block.align ?? 'center';
  const hasWidthPercent =
    typeof block.widthPercent === 'number' && Number.isFinite(block.widthPercent);
  const clampedPercent = hasWidthPercent
    ? Math.max(30, Math.min(100, Math.round(block.widthPercent!)))
    : layout !== 'block'
      ? 45
      : null;

  const widthClass = clampedPercent !== null
    ? 'w-full sm:w-[var(--img-w)]'
    : `w-full ${IMAGE_MAX_WIDTH_CLASS[block.maxWidth ?? 'lg']}`;

  const placementClass =
    layout === 'float-left'
      ? 'my-6 mx-auto md:float-left md:mt-1 md:mr-6 md:mb-3 md:ml-0'
      : layout === 'float-right'
        ? 'my-6 mx-auto md:float-right md:mt-1 md:mr-0 md:mb-3 md:ml-6'
        : align === 'left'
          ? 'my-6 mr-auto ml-0'
          : align === 'right'
            ? 'my-6 ml-auto mr-0'
            : 'my-6 mx-auto';

  const figureStyle =
    clampedPercent !== null
      ? ({ '--img-w': `${clampedPercent}%` } as React.CSSProperties)
      : undefined;

  useEffect(() => {
    if (!safe) return;
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setStatus('loaded');
    } else {
      setStatus('loading');
    }
  }, [block.src, safe]);

  if (!safe) {
    return (
      <figure style={figureStyle} className={`${placementClass} ${widthClass}`}>
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-[#0B0B10] px-4 py-8 text-center">
          <ImageOff className="h-5 w-5 text-[#71717A]" aria-hidden="true" />
          <p className="text-xs text-[#A1A1AA]">Недопустимый адрес изображения</p>
        </div>
        {block.caption && (
          <figcaption className="mt-2 text-center text-xs leading-relaxed text-[#A1A1AA]">
            {block.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  const handleOpen = () => {
    if (status !== 'loaded') return;
    onOpen({
      src: block.src,
      alt: block.alt,
      caption: block.caption,
      invertOnDark: block.invertOnDark,
    });
  };

  return (
    <figure style={figureStyle} className={`${placementClass} ${widthClass}`}>
      <div
        className={`group relative overflow-hidden rounded-xl border border-white/[0.1] transition-[transform,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:hover:scale-100 ${
          status === 'loaded'
            ? 'hover:z-10 hover:scale-[1.025] hover:border-white/[0.3] hover:shadow-[0_16px_42px_-12px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.08)] has-[:active]:scale-[0.995]'
            : ''
        } ${block.invertOnDark ? 'bg-[#0B0B10]' : 'bg-[#FAFAFA]'}`}
      >
        {status === 'loading' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 animate-pulse bg-[#0B0B10]"
          />
        )}

        {status === 'error' ? (
          <div className="flex flex-col items-center justify-center gap-2 bg-[#0B0B10] px-4 py-10 text-center">
            <ImageOff className="h-5 w-5 text-[#71717A]" aria-hidden="true" />
            <p className="text-xs font-medium text-[#D4D4D8]">
              Изображение недоступно офлайн
            </p>
            {block.alt && (
              <p className="max-w-md text-[11px] leading-relaxed text-[#71717A]">
                {block.alt}
              </p>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={handleOpen}
            aria-label={`Открыть изображение на весь экран: ${block.caption || block.alt}`}
            className={`relative block w-full cursor-pointer p-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/40 sm:p-3 ${
              status === 'loading' ? 'min-h-48 sm:min-h-60' : ''
            }`}
          >
            <img
              ref={imgRef}
              src={block.src}
              alt={block.alt}
              loading="lazy"
              decoding="async"
              onLoad={() => setStatus('loaded')}
              onError={() => setStatus('error')}
              className={`mx-auto block h-auto max-h-[540px] w-full object-contain transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.015] motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${
                status === 'loaded' ? 'opacity-100' : 'opacity-0'
              } ${block.invertOnDark ? 'diagram-invert-dark' : 'rounded-lg'}`}
            />
            {status === 'loaded' && (
              <span
                aria-hidden="true"
                className="absolute top-2.5 right-2.5 inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-white/[0.2] bg-[#09090D]/78 px-2 text-[#E4E4E7] shadow-[0_4px_14px_rgba(0,0,0,0.45)] backdrop-blur-md transition-[transform,background-color,border-color,color,box-shadow,padding,filter] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:border-white/[0.45] group-hover:bg-[#14141B]/92 group-hover:px-2.5 group-hover:text-white group-hover:shadow-[0_8px_22px_rgba(0,0,0,0.65)] group-active:scale-95 group-focus-visible:border-white/70 group-focus-visible:text-white hover:ring-1 hover:ring-white/55 hover:brightness-125 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
              >
                <Maximize2 className="h-3.5 w-3.5 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110" />
                <span className="hidden overflow-hidden whitespace-nowrap text-[11px] font-medium tracking-wide transition-[max-width,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:inline-block sm:max-w-0 sm:opacity-0 sm:group-hover:ml-1.5 sm:group-hover:max-w-[5.5rem] sm:group-hover:opacity-100 sm:group-focus-visible:ml-1.5 sm:group-focus-visible:max-w-[5.5rem] sm:group-focus-visible:opacity-100">
                  Расширить
                </span>
              </span>
            )}
          </button>
        )}
      </div>

      {block.caption && (
        <figcaption className="mt-2.5 text-center text-xs leading-relaxed text-[#A1A1AA]">
          {block.caption}
        </figcaption>
      )}
    </figure>
  );
};

interface ContentRendererProps {
  blocks: ContentBlock[];
  idPrefix?: string;
  fontSize?: FontSizeOption;
  highlightQuery?: string;
  activeAudioCue?: ActiveAudioCue | null;
  audioInteractive?: boolean;
  onSeekToAudioTarget?: (target: AudioSeekTarget) => void;
}

function countAudioWords(text: string): number {
  const cleaned = text.replace(/\$\$([\s\S]*?)\$\$/g, ' ').replace(/\$([^$\n]+)\$/g, ' $1 ');
  return cleaned.match(/[A-Za-zА-Яа-яЁё0-9]+(?:[-'][A-Za-zА-Яа-яЁё0-9]+)*/g)?.length ?? 0;
}

export const ContentRenderer: React.FC<ContentRendererProps> = ({
  blocks,
  idPrefix = 'content',
  fontSize = 'md',
  highlightQuery,
  activeAudioCue = null,
  audioInteractive = false,
  onSeekToAudioTarget,
}) => {
  const sizeClass = getFontSizeClass(fontSize);
  const [expandedTable, setExpandedTable] = useState<TableBlock | null>(null);
  const [lightboxImage, setLightboxImage] = useState<LightboxImage | null>(null);
  const [tableScales, setTableScales] = useState<Record<number, number>>({});
  const tableTriggerRef = React.useRef<HTMLButtonElement | null>(null);

  const changeTableScale = (tableIndex: number, delta: number) => {
    setTableScales((prev) => {
      const current = prev[tableIndex] ?? DEFAULT_TABLE_SCALE_INDEX;
      const next = Math.max(0, Math.min(TABLE_SCALES.length - 1, current + delta));
      if (next === current) return prev;
      return { ...prev, [tableIndex]: next };
    });
  };

  const resetTableScale = (tableIndex: number) => {
    setTableScales((prev) => {
      if (!(tableIndex in prev) || prev[tableIndex] === DEFAULT_TABLE_SCALE_INDEX) return prev;
      const next = { ...prev };
      delete next[tableIndex];
      return next;
    });
  };

  const finishCloseTableDrawer = () => {
    setExpandedTable(null);
    requestAnimationFrame(() => tableTriggerRef.current?.focus());
  };

  useModalHistoryBack(Boolean(expandedTable), finishCloseTableDrawer, 'table-drawer');

  const tableSheet = useSwipeSheet({
    isOpen: Boolean(expandedTable),
    onClose: finishCloseTableDrawer,
    enabled: Boolean(expandedTable),
  });

  useEffect(() => {
    if (!expandedTable) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        tableSheet.handleAnimatedClose();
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
  }, [expandedTable, tableSheet.handleAnimatedClose]);

  const closeTableDrawer = () => {
    tableSheet.handleAnimatedClose();
  };

  return (
    <div className={`${sizeClass} w-full leading-[1.68] text-[#D4D4D8] break-words`}>
      {blocks.map((block, index) => {
        const isBlockActive = Boolean(activeAudioCue && activeAudioCue.blockIndex === index);
        const blockAudioClass = isBlockActive
          ? 'audio-block-active border-l-2 border-[#FAFAFA]/45 pl-3 transition-all duration-200'
          : audioInteractive
            ? 'border-l-2 border-transparent pl-0 transition-all duration-200'
            : '';
        const getBlockAudioProps = (
          itemIndex?: number,
          wordOffset = 0,
        ): RichTextAudioProps | undefined => {
          if (!audioInteractive && !isBlockActive) return undefined;
          const matchesItem =
            isBlockActive &&
            (itemIndex === undefined || activeAudioCue?.itemIndex === itemIndex);
          return {
            blockIndex: index,
            ...(itemIndex !== undefined ? { itemIndex } : {}),
            ...(matchesItem && activeAudioCue?.wordIndex !== undefined
              ? { activeWordIndex: activeAudioCue.wordIndex }
              : {}),
            wordOffset,
            interactive: audioInteractive,
            onSeekWord: onSeekToAudioTarget,
          };
        };

        if (block.type === 'h1') {
          return (
            <h1
              key={index}
              id={makeHeadingId(idPrefix, index)}
              data-audio-block={`${index}`}
              onDoubleClick={
                audioInteractive && onSeekToAudioTarget
                  ? () => onSeekToAudioTarget({ blockIndex: index })
                  : undefined
              }
              className={`font-display clear-both mt-9 mb-4 scroll-mt-28 border-b border-white/[0.08] pb-2.5 text-[1.26em] font-semibold tracking-[-0.02em] text-[#FAFAFA] first:mt-1 lg:scroll-mt-24 text-balance ${blockAudioClass}`}
            >
              <RichText text={block.text} query={highlightQuery} audio={getBlockAudioProps()} />
            </h1>
          );
        }

        if (block.type === 'h2') {
          return (
            <h2
              key={index}
              id={makeHeadingId(idPrefix, index)}
              data-audio-block={`${index}`}
              onDoubleClick={
                audioInteractive && onSeekToAudioTarget
                  ? () => onSeekToAudioTarget({ blockIndex: index })
                  : undefined
              }
              className={`font-display clear-both mt-7 mb-2.5 scroll-mt-28 text-[1.06em] font-semibold tracking-[-0.015em] text-[#F4F4F5] lg:scroll-mt-24 ${blockAudioClass}`}
            >
              <RichText text={block.text} query={highlightQuery} audio={getBlockAudioProps()} />
            </h2>
          );
        }

        if (block.type === 'p') {
          const prefixed = splitParagraphPrefix(block.text);
          if (prefixed) {
            const prefixWords = countAudioWords(prefixed.prefix);
            return (
              <p
                key={index}
                data-audio-block={`${index}`}
                onDoubleClick={
                  audioInteractive && onSeekToAudioTarget
                    ? () => onSeekToAudioTarget({ blockIndex: index })
                    : undefined
                }
                className={`mb-3 max-w-[74ch] text-[#D4D4D8] ${blockAudioClass}`}
              >
                <strong className="font-semibold text-[#FAFAFA]">
                  <RichText
                    text={prefixed.prefix}
                    query={highlightQuery}
                    audio={getBlockAudioProps(undefined, 0)}
                  />
                </strong>
                <RichText
                  text={prefixed.rest}
                  query={highlightQuery}
                  audio={getBlockAudioProps(undefined, prefixWords)}
                />
              </p>
            );
          }

          const numbered = splitParagraphLeadNumber(block.text);
          if (numbered) {
            const markerWords = countAudioWords(numbered.marker);
            return (
              <p
                key={index}
                data-audio-block={`${index}`}
                onDoubleClick={
                  audioInteractive && onSeekToAudioTarget
                    ? () => onSeekToAudioTarget({ blockIndex: index })
                    : undefined
                }
                className={`mb-2.5 max-w-[74ch] text-[#D4D4D8] ${blockAudioClass}`}
              >
                <span className="mr-1.5 font-mono text-[0.9em] font-medium text-[#A1A1AA] tabular-nums">
                  {numbered.marker}
                </span>{' '}
                <RichText
                  text={numbered.rest}
                  query={highlightQuery}
                  audio={getBlockAudioProps(undefined, markerWords)}
                />
              </p>
            );
          }

          return (
            <p
              key={index}
              data-audio-block={`${index}`}
              onDoubleClick={
                audioInteractive && onSeekToAudioTarget
                  ? () => onSeekToAudioTarget({ blockIndex: index })
                  : undefined
              }
              className={`mb-3 max-w-[74ch] text-[#D4D4D8] ${blockAudioClass}`}
            >
              <RichText text={block.text} query={highlightQuery} audio={getBlockAudioProps()} />
            </p>
          );
        }

        if (block.type === 'ul') {
          const style = block.listStyle ?? 'disc';
          if (style === 'disc') {
            return (
              <ul
                key={index}
                className="my-3.5 max-w-[74ch] list-disc space-y-1.5 pl-5 marker:text-[#71717A]"
              >
                {block.items.map((item, itemIdx) => {
                  const isItemActive =
                    isBlockActive && activeAudioCue?.itemIndex === itemIdx;
                  return (
                    <li
                      key={itemIdx}
                      data-audio-block={`${index}-${itemIdx}`}
                      onDoubleClick={
                        audioInteractive && onSeekToAudioTarget
                          ? () => onSeekToAudioTarget({ blockIndex: index, itemIndex: itemIdx })
                          : undefined
                      }
                      className={`text-[#D4D4D8] ${
                        isItemActive
                          ? 'audio-block-active rounded-r border-l-2 border-[#FAFAFA]/45 pl-3 transition-all duration-200'
                          : ''
                      }`}
                    >
                      <RichText
                        text={item}
                        query={highlightQuery}
                        audio={getBlockAudioProps(itemIdx)}
                      />
                    </li>
                  );
                })}
              </ul>
            );
          }

          const ListTag = isOrderedListStyle(style) ? 'ol' : 'ul';
          const startNum =
            typeof block.start === 'number' && Number.isFinite(block.start) && block.start >= 1
              ? Math.floor(block.start)
              : 1;

          return (
            <ListTag
              key={index}
              className="my-3.5 max-w-[74ch] list-none space-y-1.5 pl-0"
            >
              {block.items.map((item, itemIdx) => {
                const marker = formatListMarker(style, itemIdx, startNum);
                const isItemActive =
                  isBlockActive && activeAudioCue?.itemIndex === itemIdx;
                return (
                  <li
                    key={itemIdx}
                    data-audio-block={`${index}-${itemIdx}`}
                    onDoubleClick={
                      audioInteractive && onSeekToAudioTarget
                        ? () => onSeekToAudioTarget({ blockIndex: index, itemIndex: itemIdx })
                        : undefined
                    }
                    className={`grid grid-cols-[auto_1fr] items-baseline gap-2.5 text-[#D4D4D8] ${
                      isItemActive
                        ? 'audio-block-active rounded-r border-l-2 border-[#FAFAFA]/45 pl-3 transition-all duration-200'
                        : ''
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`font-mono text-[0.9em] select-none tabular-nums ${
                        style === 'check' ? 'font-semibold text-[#34D399]' : 'text-[#A1A1AA]'
                      }`}
                    >
                      {marker}
                    </span>
                    <span className="min-w-0">
                      <RichText
                        text={item}
                        query={highlightQuery}
                        audio={getBlockAudioProps(itemIdx)}
                      />
                    </span>
                  </li>
                );
              })}
            </ListTag>
          );
        }

        if (block.type === 'formula') {
          return (
            <div key={index} className="clear-both">
              <MathFormula
                tex={block.tex}
                displayMode={true}
                caption={block.caption}
                captionNode={
                  block.caption ? (
                    <RichText text={block.caption} query={highlightQuery} />
                  ) : undefined
                }
              />
            </div>
          );
        }

        if (block.type === 'image') {
          return (
            <ContentImageBlock
              key={index}
              block={block}
              onOpen={setLightboxImage}
            />
          );
        }

        if (block.type === 'table') {
          const scaleIndex = tableScales[index] ?? DEFAULT_TABLE_SCALE_INDEX;
          const preset = TABLE_SCALES[scaleIndex];
          const isMinScale = scaleIndex === 0;
          const isMaxScale = scaleIndex === TABLE_SCALES.length - 1;
          const isDefaultScale = scaleIndex === DEFAULT_TABLE_SCALE_INDEX;

          return (
            <div
              key={index}
              className="clear-both my-6 w-full max-w-full overflow-hidden rounded-lg border border-white/[0.08] bg-[#0C0C0F]/80"
            >
              {/* Compact table toolbar with per-table - / + scale controls and mobile-only Развернуть button */}
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5 sm:px-3 md:px-4 md:py-2">
                <span className="truncate font-mono text-[10px] tracking-wider text-[#A1A1AA] uppercase md:text-[11px] md:font-medium md:text-[#D4D4D8]">
                  Таблица · {block.rows.length}
                </span>

                <div className="flex shrink-0 items-center gap-1.5">
                  <div
                    role="group"
                    aria-label="Масштаб таблицы"
                    className="inline-flex items-center overflow-hidden rounded-md border border-white/[0.10] bg-white/[0.04] md:border-white/[0.14]"
                  >
                    <button
                      type="button"
                      onClick={() => changeTableScale(index, -1)}
                      disabled={isMinScale}
                      aria-label="Уменьшить масштаб таблицы"
                      title="Уменьшить таблицу"
                      className="inline-flex h-7 w-7 items-center justify-center text-[#D4D4D8] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA] disabled:opacity-35 disabled:hover:bg-transparent md:h-8 md:w-8 md:text-[#FAFAFA]"
                    >
                      <Minus className="h-3 w-3 md:h-3.5 md:w-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => resetTableScale(index)}
                      disabled={isDefaultScale}
                      aria-label={isDefaultScale ? 'Масштаб 100%' : 'Сбросить масштаб таблицы к 100%'}
                      title={isDefaultScale ? 'Масштаб 100%' : 'Нажмите для сброса к 100%'}
                      className={`inline-flex h-7 min-w-[42px] items-center justify-center border-x border-white/[0.08] px-1 font-mono text-[10px] tabular-nums transition-colors md:h-8 md:min-w-[52px] md:px-2 md:text-[11px] md:font-medium ${
                        isDefaultScale
                          ? 'cursor-default text-[#71717A] md:text-[#D4D4D8]'
                          : 'text-[#FAFAFA] hover:bg-white/[0.08]'
                      }`}
                    >
                      {preset.label}
                    </button>

                    <button
                      type="button"
                      onClick={() => changeTableScale(index, 1)}
                      disabled={isMaxScale}
                      aria-label="Увеличить масштаб таблицы"
                      title="Увеличить таблицу"
                      className="inline-flex h-7 w-7 items-center justify-center text-[#D4D4D8] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA] disabled:opacity-35 disabled:hover:bg-transparent md:h-8 md:w-8 md:text-[#FAFAFA]"
                    >
                      <Plus className="h-3 w-3 md:h-3.5 md:w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      tableTriggerRef.current = e.currentTarget;
                      setExpandedTable(block);
                    }}
                    aria-label={`Развернуть таблицу полностью (${block.rows.length} строк)`}
                    className="group inline-flex h-7 items-center gap-1.5 rounded-md border border-white/[0.10] bg-white/[0.04] px-2.5 text-[11px] font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.20] hover:bg-white/[0.08] hover:text-[#FAFAFA] active:scale-[0.97] md:hidden"
                  >
                    <Maximize2
                      className="h-3 w-3 shrink-0 text-[#A1A1AA] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:text-[#FAFAFA]"
                      aria-hidden="true"
                    />
                    <span>Развернуть</span>
                  </button>
                </div>
              </div>

              <div className="space-scroll w-full overflow-x-auto">
                <table className={`w-full border-collapse text-left ${preset.tableClass}`}>
                  <thead>
                    <tr className="border-b border-white/[0.08] bg-white/[0.04]">
                      {block.headers.map((header, hIdx) => (
                        <th
                          key={hIdx}
                          scope="col"
                          className={preset.thClass}
                        >
                          <RichText text={header} query={highlightQuery} />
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
                            className={preset.tdClass}
                          >
                            <RichText text={cell} query={highlightQuery} />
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

      <div className="clear-both" aria-hidden="true" />

      {/* Mobile-only slide-up drawer: displays full table without horizontal scrolling */}
      {expandedTable &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tableSheet.backdropRef}
            className="animate-backdrop-in fixed inset-0 z-50 flex items-end bg-black/68 backdrop-blur-sm md:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Полный просмотр таблицы"
            onClick={closeTableDrawer}
          >
            <div
              ref={tableSheet.sheetRef}
              onClick={(e) => e.stopPropagation()}
              className="animate-sheet-up flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-white/[0.15] bg-[#09090D]/96 shadow-[0_-18px_60px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
            >
              {/* Grab handle + sticky drawer header */}
              <div
                {...tableSheet.dragHandleProps}
                className="group/handle shrink-0 border-b border-white/[0.08] px-4 pt-2.5 pb-3"
              >
                <div
                  aria-hidden="true"
                  className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-white/[0.18] transition-colors group-active/handle:bg-white/40"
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
              <div
                ref={tableSheet.scrollBodyRef}
                className="space-scroll flex-1 space-y-3 overflow-y-auto overflow-x-hidden px-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
              >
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
                            <RichText text={primaryHeader} query={highlightQuery} />
                          </p>
                        )}
                        <p className="mt-0.5 text-[13.5px] leading-snug font-semibold text-[#FAFAFA] whitespace-pre-line break-words">
                          <RichText text={primaryCell} query={highlightQuery} />
                        </p>
                      </div>

                      {restHeaders.length > 0 && (
                        <dl className="divide-y divide-white/[0.05]">
                          {restHeaders.map((header, hIdx) => {
                            const cellValue = row[hIdx + 1] ?? '';
                            return (
                              <div key={hIdx} className="px-3.5 py-2.5">
                                <dt className="font-mono text-[10px] font-medium tracking-wider text-[#71717A] uppercase">
                                  <RichText text={header} query={highlightQuery} />
                                </dt>
                                <dd className="mt-1 text-[13px] leading-relaxed text-[#D4D4D8] whitespace-pre-line break-words">
                                  <RichText text={cellValue} query={highlightQuery} />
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

      <ImageLightbox
        image={lightboxImage}
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
};
