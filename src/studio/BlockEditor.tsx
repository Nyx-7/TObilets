import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Heading1,
  Heading2,
  Image as ImageIcon,
  List,
  Pilcrow,
  Plus,
  Sigma,
  Table2,
  Trash2,
} from 'lucide-react';
import type { ContentBlock } from '../types/exam';
import { FormulaBlockEditor } from './FormulaBlockEditor';
import { ImageBlockEditor } from './ImageBlockEditor';
import { TableBlockEditor } from './TableBlockEditor';

interface BlockEditorProps {
  disciplineId: string;
  blocks: ContentBlock[];
  onChange: (nextBlocks: ContentBlock[]) => void;
}

const BLOCK_META: Record<ContentBlock['type'], { label: string; icon: React.ReactNode }> = {
  h1: { label: 'Заголовок H1', icon: <Heading1 className="h-3.5 w-3.5" aria-hidden="true" /> },
  h2: { label: 'Подзаголовок H2', icon: <Heading2 className="h-3.5 w-3.5" aria-hidden="true" /> },
  p: { label: 'Абзац', icon: <Pilcrow className="h-3.5 w-3.5" aria-hidden="true" /> },
  ul: { label: 'Список', icon: <List className="h-3.5 w-3.5" aria-hidden="true" /> },
  table: { label: 'Таблица', icon: <Table2 className="h-3.5 w-3.5" aria-hidden="true" /> },
  formula: { label: 'Формула', icon: <Sigma className="h-3.5 w-3.5" aria-hidden="true" /> },
  image: { label: 'Картинка', icon: <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" /> },
};

function createEmptyBlock(type: ContentBlock['type']): ContentBlock {
  switch (type) {
    case 'h1':
      return { type: 'h1', text: 'Новый заголовок' };
    case 'h2':
      return { type: 'h2', text: 'Новый подзаголовок' };
    case 'p':
      return { type: 'p', text: '' };
    case 'ul':
      return { type: 'ul', items: [''] };
    case 'table':
      return { type: 'table', headers: ['Параметр', 'Значение'], rows: [['', '']] };
    case 'formula':
      return { type: 'formula', tex: '' };
    case 'image':
      return { type: 'image', src: '', alt: '', invertOnDark: true, maxWidth: 'lg' };
  }
}

const BLOCK_TYPES: ContentBlock['type'][] = ['h1', 'h2', 'p', 'ul', 'table', 'formula', 'image'];

export const BlockEditor: React.FC<BlockEditorProps> = ({ disciplineId, blocks, onChange }) => {
  const [openAddAfter, setOpenAddAfter] = useState<number | null>(null);

  const updateBlock = (idx: number, next: ContentBlock) => {
    const copy = [...blocks];
    copy[idx] = next;
    onChange(copy);
  };

  const moveBlock = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= blocks.length) return;
    const copy = [...blocks];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    onChange(copy);
  };

  const duplicateBlock = (idx: number) => {
    const clone = JSON.parse(JSON.stringify(blocks[idx])) as ContentBlock;
    const copy = [...blocks];
    copy.splice(idx + 1, 0, clone);
    onChange(copy);
  };

  const removeBlock = (idx: number) => {
    onChange(blocks.filter((_, i) => i !== idx));
  };

  const insertAfter = (idx: number, type: ContentBlock['type']) => {
    const copy = [...blocks];
    copy.splice(idx + 1, 0, createEmptyBlock(type));
    onChange(copy);
    setOpenAddAfter(null);
  };

  return (
    <div className="space-y-3">
      {blocks.length === 0 && (
        <div className="rounded-xl border border-dashed border-white/[0.14] bg-white/[0.02] p-6 text-center">
          <p className="text-sm text-[#A1A1AA]">Пока нет блоков контента</p>
          <p className="mt-1 text-xs text-[#71717A]">
            Добавьте первый блок ниже или используйте кнопку «Импорт» сверху.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {BLOCK_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => onChange([createEmptyBlock(type)])}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.25] hover:bg-white/[0.09]"
              >
                {BLOCK_META[type].icon}
                <span>{BLOCK_META[type].label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {blocks.map((block, idx) => {
        const meta = BLOCK_META[block.type];
        return (
          <div key={idx} className="space-y-1.5">
            <div className="rounded-xl border border-white/[0.09] bg-[#0A0A0E]/82 p-3 transition-colors hover:border-white/[0.16]">
              {/* Block toolbar */}
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.10] bg-white/[0.04] text-[#D4D4D8]">
                    {meta.icon}
                  </span>
                  <span className="font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
                    {idx + 1}. {meta.label}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveBlock(idx, -1)}
                    title="Вверх"
                    aria-label="Переместить блок вверх"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-[#A1A1AA] transition-colors hover:border-white/[0.12] hover:bg-white/[0.06] hover:text-[#FAFAFA] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === blocks.length - 1}
                    onClick={() => moveBlock(idx, 1)}
                    title="Вниз"
                    aria-label="Переместить блок вниз"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-[#A1A1AA] transition-colors hover:border-white/[0.12] hover:bg-white/[0.06] hover:text-[#FAFAFA] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateBlock(idx)}
                    title="Дублировать"
                    aria-label="Дублировать блок"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-[#A1A1AA] transition-colors hover:border-white/[0.12] hover:bg-white/[0.06] hover:text-[#FAFAFA]"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeBlock(idx)}
                    title="Удалить блок"
                    aria-label="Удалить блок"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-[#A1A1AA] transition-colors hover:border-[#F87171]/30 hover:bg-[#F87171]/10 hover:text-[#F87171]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Block body */}
              {block.type === 'h1' && (
                <input
                  type="text"
                  value={block.text}
                  onChange={(e) => updateBlock(idx, { type: 'h1', text: e.target.value })}
                  placeholder="Заголовок раздела"
                  className="font-display min-h-[42px] w-full rounded-lg border border-white/[0.08] bg-[#07070A] px-3 text-base font-semibold text-[#FAFAFA] outline-none focus:border-white/[0.28]"
                />
              )}

              {block.type === 'h2' && (
                <input
                  type="text"
                  value={block.text}
                  onChange={(e) => updateBlock(idx, { type: 'h2', text: e.target.value })}
                  placeholder="Подзаголовок"
                  className="font-display min-h-[40px] w-full rounded-lg border border-white/[0.08] bg-[#07070A] px-3 text-sm font-semibold text-[#F4F4F5] outline-none focus:border-white/[0.28]"
                />
              )}

              {block.type === 'p' && (
                <textarea
                  value={block.text}
                  rows={Math.min(10, Math.max(2, Math.ceil(block.text.length / 80)))}
                  onChange={(e) => updateBlock(idx, { type: 'p', text: e.target.value })}
                  placeholder="Текст абзаца. Поддерживаются встроенные формулы $U = I \cdot R$"
                  className="w-full resize-y rounded-lg border border-white/[0.08] bg-[#07070A] px-3 py-2 text-sm leading-relaxed text-[#D4D4D8] outline-none focus:border-white/[0.28]"
                />
              )}

              {block.type === 'ul' && (
                <div className="space-y-2">
                  <textarea
                    value={block.items.join('\n')}
                    rows={Math.min(12, Math.max(3, block.items.length + 1))}
                    onChange={(e) =>
                      updateBlock(idx, {
                        type: 'ul',
                        items: e.target.value.split('\n'),
                      })
                    }
                    placeholder="Каждый пункт с новой строки"
                    className="w-full resize-y rounded-lg border border-white/[0.08] bg-[#07070A] px-3 py-2 text-sm leading-relaxed text-[#D4D4D8] outline-none focus:border-white/[0.28]"
                  />
                  <p className="text-[11px] text-[#71717A]">
                    Каждый пункт списка пишите с новой строки. Поддерживаются формулы $...$.
                  </p>
                </div>
              )}

              {block.type === 'table' && (
                <TableBlockEditor
                  block={block}
                  onChange={(next) => updateBlock(idx, next)}
                />
              )}

              {block.type === 'formula' && (
                <FormulaBlockEditor
                  block={block}
                  onChange={(next) => updateBlock(idx, next)}
                />
              )}

              {block.type === 'image' && (
                <ImageBlockEditor
                  disciplineId={disciplineId}
                  block={block}
                  onChange={(next) => updateBlock(idx, next)}
                />
              )}
            </div>

            {/* + Add block below */}
            <div className="flex flex-wrap items-center gap-1.5 px-1">
              <button
                type="button"
                onClick={() => setOpenAddAfter(openAddAfter === idx ? null : idx)}
                className="inline-flex min-h-[30px] items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[#71717A] transition-colors hover:bg-white/[0.06] hover:text-[#E4E4E7]"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>Блок ниже</span>
              </button>

              {openAddAfter === idx && (
                <div className="flex flex-wrap gap-1">
                  {BLOCK_TYPES.map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => insertAfter(idx, type)}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-white/[0.12] bg-[#121218] px-2 text-[11px] text-[#E4E4E7] transition-colors hover:border-white/[0.26] hover:bg-white/[0.10]"
                    >
                      {BLOCK_META[type].icon}
                      <span>{BLOCK_META[type].label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
