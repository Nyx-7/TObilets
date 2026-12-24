import React, { useEffect, useRef, useState } from 'react';
import { getLoadedKatex, loadKatex } from '../utils/katexLoader';

interface MathFormulaProps {
  tex: string;
  displayMode?: boolean;
  caption?: string;
  className?: string;
}

export const MathFormula: React.FC<MathFormulaProps> = ({
  tex,
  displayMode = false,
  caption,
  className = '',
}) => {
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const [ready, setReady] = useState<boolean>(() => Boolean(getLoadedKatex()));
  const [loadFailed, setLoadFailed] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    const render = (katex: typeof import('katex')['default']) => {
      const el = containerRef.current;
      if (!el || cancelled) return;
      try {
        katex.render(tex, el, {
          displayMode,
          throwOnError: false,
          strict: 'ignore',
          trust: false,
          output: 'html',
        });
        setReady(true);
        setLoadFailed(false);
      } catch {
        setLoadFailed(true);
      }
    };

    const cached = getLoadedKatex();
    if (cached) {
      render(cached);
      return () => {
        cancelled = true;
      };
    }

    loadKatex()
      .then((katex) => {
        if (!cancelled) render(katex);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [tex, displayMode]);

  if (displayMode) {
    return (
      <figure
        className={`my-5 w-full max-w-full overflow-hidden rounded-lg border border-white/[0.08] bg-[#0B0B10]/85 ${className}`}
      >
        <div className="space-scroll w-full overflow-x-auto px-4 py-4 text-center text-[#FAFAFA]">
          <span
            ref={containerRef}
            className={`inline-block align-middle ${ready && !loadFailed ? '' : 'font-mono text-xs text-[#A1A1AA]'}`}
          >
            {ready && !loadFailed ? null : tex}
          </span>
        </div>
        {caption && (
          <figcaption className="border-t border-white/[0.06] bg-white/[0.02] px-4 py-2 text-center text-xs leading-relaxed text-[#A1A1AA]">
            {caption}
          </figcaption>
        )}
      </figure>
    );
  }

  return (
    <span
      ref={containerRef}
      className={`studium-inline-math align-baseline ${
        ready && !loadFailed ? 'text-[#FAFAFA]' : 'font-mono text-[0.9em] text-[#E4E4E7]'
      } ${className}`}
    >
      {ready && !loadFailed ? null : tex}
    </span>
  );
};
