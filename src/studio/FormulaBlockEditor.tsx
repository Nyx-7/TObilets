import React, { useRef } from 'react';
import type { ContentBlock } from '../types/exam';
import { MathFormula } from '../components/MathFormula';

type FormulaBlock = Extract<ContentBlock, { type: 'formula' }>;

interface FormulaBlockEditorProps {
  block: FormulaBlock;
  onChange: (next: FormulaBlock) => void;
}

const SNIPPETS: Array<{ label: string; insert: string }> = [
  { label: 'Дробь', insert: '\\frac{a}{b}' },
  { label: 'Степень', insert: '^{2}' },
  { label: 'Индекс', insert: '_{1}' },
  { label: 'Корень', insert: '\\sqrt{x}' },
  { label: '·', insert: ' \\cdot ' },
  { label: '±', insert: '\\pm ' },
  { label: 'φ', insert: '\\varphi' },
  { label: 'Δ', insert: '\\Delta ' },
  { label: 'Ω', insert: '\\Omega' },
  { label: 'Σ', insert: '\\sum_{i=1}^{n} ' },
  { label: 'текст', insert: '\\text{А}' },
];

export const FormulaBlockEditor: React.FC<FormulaBlockEditorProps> = ({ block, onChange }) => {
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const insertSnippet = (snippet: string) => {
    const el = inputRef.current;
    if (!el) {
      onChange({ ...block, tex: `${block.tex}${snippet}` });
      return;
    }
    const start = el.selectionStart ?? block.tex.length;
    const end = el.selectionEnd ?? block.tex.length;
    const nextTex = block.tex.slice(0, start) + snippet + block.tex.slice(end);
    onChange({ ...block, tex: nextTex });
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + snippet.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {SNIPPETS.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => insertSnippet(s.insert)}
            className="inline-flex min-h-[34px] items-center justify-center rounded-md border border-white/[0.10] bg-white/[0.04] px-2.5 font-mono text-xs text-[#E4E4E7] transition-colors hover:border-white/[0.24] hover:bg-white/[0.10] hover:text-[#FAFAFA]"
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <label className="block font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
          LaTeX
        </label>
        <textarea
          ref={inputRef}
          value={block.tex}
          rows={2}
          onChange={(e) => onChange({ ...block, tex: e.target.value })}
          placeholder="I = \frac{U}{R}"
          className="w-full resize-y rounded-lg border border-white/[0.10] bg-[#07070A] px-3 py-2 font-mono text-xs leading-relaxed text-[#FAFAFA] outline-none placeholder:text-[#52525B] focus:border-white/[0.28]"
        />
      </div>

      <div className="space-y-1.5">
        <label className="block font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
          Подпись (необязательно)
        </label>
        <input
          type="text"
          value={block.caption ?? ''}
          onChange={(e) =>
            onChange({
              ...block,
              ...(e.target.value ? { caption: e.target.value } : { caption: undefined }),
            })
          }
          placeholder="Закон Ома для участка цепи"
          className="min-h-[38px] w-full rounded-lg border border-white/[0.10] bg-[#07070A] px-3 text-xs text-[#E4E4E7] outline-none placeholder:text-[#52525B] focus:border-white/[0.28]"
        />
      </div>

      <div className="rounded-lg border border-white/[0.08] bg-[#07070A]/80 px-3 py-1">
        <p className="pt-2 font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
          Живое превью
        </p>
        {block.tex.trim() ? (
          <MathFormula tex={block.tex} displayMode={true} caption={block.caption} />
        ) : (
          <p className="py-4 text-center text-xs text-[#71717A]">
            Введите формулу LaTeX для предпросмотра
          </p>
        )}
      </div>
    </div>
  );
};
