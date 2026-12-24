import React from 'react';
import type { ContentBlock } from '../types/exam';
import { VisualFormulaBuilder } from './VisualFormulaModal';

type FormulaBlock = Extract<ContentBlock, { type: 'formula' }>;

interface FormulaBlockEditorProps {
  block: FormulaBlock;
  onChange: (next: FormulaBlock) => void;
}

export const FormulaBlockEditor: React.FC<FormulaBlockEditorProps> = ({ block, onChange }) => {
  return (
    <div className="space-y-3">
      <VisualFormulaBuilder
        value={block.tex}
        onChange={(nextTex) => onChange({ ...block, tex: nextTex })}
        defaultLatexOpen={true}
        compact={true}
      />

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
          className="min-h-[38px] w-full rounded-lg border border-white/[0.10] bg-[#07070B]/55 px-3 text-xs text-[#E4E4E7] outline-none transition-all placeholder:text-[#52525B] focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
        />
      </div>
    </div>
  );
};
