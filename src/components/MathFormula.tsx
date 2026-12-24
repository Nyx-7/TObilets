import React, { useEffect, useState } from 'react';
import { getLoadedKatex, loadKatex } from '../utils/katexLoader';
import { normalizeUserTex } from '../utils/mathFormulaHelper';

interface MathFormulaProps {
  tex: string;
  displayMode?: boolean;
  caption?: string;
  captionNode?: React.ReactNode;
  className?: string;
}

type KatexModule = typeof import('katex')['default'];

function renderSafe(
  katex: KatexModule,
  tex: string,
  displayMode: boolean,
): string | null {
  try {
    const cleanTex = normalizeUserTex(tex);
    return katex.renderToString(cleanTex, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
      output: 'html',
    });
  } catch {
    return null;
  }
}

export const MathFormula: React.FC<MathFormulaProps> = ({
  tex,
  displayMode = false,
  caption,
  captionNode,
  className = '',
}) => {
  const [html, setHtml] = useState<string | null>(() => {
    const cached = getLoadedKatex();
    return cached ? renderSafe(cached, tex, displayMode) : null;
  });

  useEffect(() => {
    let cancelled = false;
    const cached = getLoadedKatex();
    if (cached) {
      setHtml(renderSafe(cached, tex, displayMode));
      return () => {
        cancelled = true;
      };
    }

    setHtml(null);
    loadKatex()
      .then((katex) => {
        if (!cancelled) {
          setHtml(renderSafe(katex, tex, displayMode));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHtml(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [tex, displayMode]);

  const renderedCaption = captionNode ?? caption;

  if (displayMode) {
    return (
      <figure
        className={`my-5 w-full max-w-full overflow-hidden rounded-lg border border-white/[0.08] bg-[#0B0B10]/85 ${className}`}
      >
        <div className="space-scroll w-full overflow-x-auto px-4 py-4 text-center text-[#FAFAFA]">
          {html !== null ? (
            <span
              className="inline-block align-middle"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          ) : (
            <span className="inline-block align-middle font-mono text-xs text-[#A1A1AA]">
              {tex}
            </span>
          )}
        </div>
        {renderedCaption && (
          <figcaption className="border-t border-white/[0.06] bg-white/[0.02] px-4 py-2 text-center text-xs leading-relaxed text-[#A1A1AA]">
            {renderedCaption}
          </figcaption>
        )}
      </figure>
    );
  }

  if (html !== null) {
    return (
      <span
        className={`studium-inline-math align-baseline text-[#FAFAFA] ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      className={`studium-inline-math align-baseline font-mono text-[0.9em] text-[#E4E4E7] ${className}`}
    >
      {tex}
    </span>
  );
};
