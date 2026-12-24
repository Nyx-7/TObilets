import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  GripVertical,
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
import type { ContentBlock, ListStyle } from '../types/exam';
import { parseInlineMath } from '../utils/mathParser';
import { isOrderedListStyle } from '../utils/listMarkers';
import { MathFormula } from '../components/MathFormula';
import { FormulaBlockEditor } from './FormulaBlockEditor';
import { ImageBlockEditor } from './ImageBlockEditor';
import { TableBlockEditor } from './TableBlockEditor';
import { VisualFormulaModal } from './VisualFormulaModal';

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

const LIST_STYLE_OPTIONS: Array<{ id: ListStyle; label: string }> = [
  { id: 'disc', label: '• Точки' },
  { id: 'dash', label: '- Тире' },
  { id: 'decimal', label: '1. Числа' },
  { id: 'decimal-paren', label: '1) Скобки' },
  { id: 'roman', label: 'I. Римские' },
  { id: 'alpha-ru', label: 'а) Буквы' },
  { id: 'alpha-en', label: 'a) Lat' },
  { id: 'check', label: '✓ Галочки' },
];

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
      return { type: 'image', src: '', alt: '', invertOnDark: true, widthPercent: 80, align: 'center', layout: 'block' };
  }
}

const BLOCK_TYPES: ContentBlock['type'][] = ['h1', 'h2', 'p', 'ul', 'table', 'formula', 'image'];

interface FormulaChipRef {
  tex: string;
  start: number;
  end: number;
}

function findInlineFormulaChips(text: string): FormulaChipRef[] {
  if (!text.includes('$')) return [];
  const chips: FormulaChipRef[] = [];
  const segs = parseInlineMath(text);
  let cursor = 0;
  for (const seg of segs) {
    if (seg.type === 'text') {
      cursor += seg.value.length;
    } else {
      const idx = text.indexOf('$', cursor);
      if (idx < 0) break;
      const closeIdx = text.indexOf('$', idx + 1 + seg.tex.length);
      if (closeIdx < 0) break;
      chips.push({ tex: seg.tex, start: idx, end: closeIdx + 1 });
      cursor = closeIdx + 1;
    }
  }
  return chips;
}

interface FormulaModalTarget {
  blockIndex: number;
  initialTex: string;
  replaceStart?: number;
  replaceEnd?: number;
}

export const BlockEditor: React.FC<BlockEditorProps> = ({ disciplineId, blocks, onChange }) => {
  const [openAddAfter, setOpenAddAfter] = useState<number | null>(null);
  const [armedDragIndex, setArmedDragIndex] = useState<number | null>(null);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);

  const textareaRefs = useRef<Record<number, HTMLTextAreaElement | null>>({});
  const lastSelectionRef = useRef<Record<number, { start: number; end: number }>>({});
  const [formulaModal, setFormulaModal] = useState<FormulaModalTarget | null>(null);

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

  const reorderBlock = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || fromIdx >= blocks.length) return;
    const copy = [...blocks];
    const [moved] = copy.splice(fromIdx, 1);
    const adjusted = toIdx > fromIdx ? toIdx - 1 : toIdx;
    copy.splice(Math.max(0, Math.min(copy.length, adjusted)), 0, moved);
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

  const rememberSelection = (idx: number, el: HTMLTextAreaElement) => {
    lastSelectionRef.current[idx] = {
      start: el.selectionStart ?? el.value.length,
      end: el.selectionEnd ?? el.value.length,
    };
  };

  const openInsertFormula = (idx: number) => {
    const el = textareaRefs.current[idx];
    if (el) {
      rememberSelection(idx, el);
    }
    setFormulaModal({ blockIndex: idx, initialTex: '' });
  };

  const openEditFormulaChip = (idx: number, chip: FormulaChipRef) => {
    setFormulaModal({
      blockIndex: idx,
      initialTex: chip.tex,
      replaceStart: chip.start,
      replaceEnd: chip.end,
    });
  };

  const handleConfirmFormulaModal = (normalizedTex: string) => {
    if (!formulaModal) return;
    const idx = formulaModal.blockIndex;
    const targetBlock = blocks[idx];
    if (!targetBlock || (targetBlock.type !== 'p' && targetBlock.type !== 'ul')) return;

    const currentText =
      targetBlock.type === 'p' ? targetBlock.text : targetBlock.items.join('\n');
    const inlineToken = `$${normalizedTex.trim()}$`;

    let nextText: string;
    if (
      formulaModal.replaceStart !== undefined &&
      formulaModal.replaceEnd !== undefined
    ) {
      nextText =
        currentText.slice(0, formulaModal.replaceStart) +
        inlineToken +
        currentText.slice(formulaModal.replaceEnd);
    } else {
      const sel = lastSelectionRef.current[idx];
      const start = sel ? sel.start : currentText.length;
      const end = sel ? sel.end : currentText.length;
      nextText = currentText.slice(0, start) + inlineToken + currentText.slice(end);
    }

    if (targetBlock.type === 'p') {
      updateBlock(idx, { ...targetBlock, text: nextText });
    } else {
      updateBlock(idx, { ...targetBlock, items: nextText.split('\n') });
    }
    setFormulaModal(null);
  };

  const renderFormulaChips = (idx: number, text: string) => {
    const chips = findInlineFormulaChips(text);
    if (chips.length === 0) return null;
    return (
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-[10px] text-[#71717A] uppercase">Формулы:</span>
        {chips.map((chip, cIdx) => (
          <button
            key={`${chip.start}-${cIdx}`}
            type="button"
            onClick={() => openEditFormulaChip(idx, chip)}
            title="Нажмите для визуального редактирования формулы"
            className="inline-flex min-h-[28px] max-w-full items-center rounded-md border border-white/[0.12] bg-[#07070A] px-2 py-0.5 text-xs transition-colors hover:border-white/[0.32] hover:bg-white/[0.08]"
          >
            <MathFormula tex={chip.tex} displayMode={false} />
          </button>
        ))}
      </div>
    );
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
        const isBeingDragged = draggingIndex === idx;
        const showDropBefore = dropTargetIndex === idx && draggingIndex !== null && draggingIndex !== idx;

        return (
          <div
            key={idx}
            onDragOver={(e) => {
              if (draggingIndex === null) return;
              e.preventDefault();
              const rect = e.currentTarget.getBoundingClientRect();
              const isLower = e.clientY > rect.top + rect.height / 2;
              setDropTargetIndex(isLower ? idx + 1 : idx);
            }}
            onDrop={(e) => {
              if (draggingIndex === null) return;
              e.preventDefault();
              const target = dropTargetIndex ?? idx;
              reorderBlock(draggingIndex, target);
              setDraggingIndex(null);
              setDropTargetIndex(null);
              setArmedDragIndex(null);
            }}
            className="space-y-1.5"
          >
            {showDropBefore && (
              <div className="h-0.5 w-full rounded-full bg-[#FAFAFA]" aria-hidden="true" />
            )}

            <div
              draggable={armedDragIndex === idx}
              onDragStart={(e) => {
                if (armedDragIndex !== idx) {
                  e.preventDefault();
                  return;
                }
                setDraggingIndex(idx);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', String(idx));
              }}
              onDragEnd={() => {
                setDraggingIndex(null);
                setDropTargetIndex(null);
                setArmedDragIndex(null);
              }}
              className={`rounded-xl border bg-[#0A0A0E]/82 p-3 transition-[border-color,opacity] ${
                isBeingDragged
                  ? 'border-white/[0.35] opacity-45'
                  : 'border-white/[0.09] hover:border-white/[0.16]'
              }`}
            >
              {/* Block toolbar */}
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Перетащить блок"
                    title="Зажмите и перетащите блок"
                    onPointerDown={() => setArmedDragIndex(idx)}
                    onPointerUp={() => setArmedDragIndex(null)}
                    onPointerLeave={() => {
                      if (draggingIndex === null) setArmedDragIndex(null);
                    }}
                    className="inline-flex h-7 w-6 cursor-grab items-center justify-center rounded text-[#71717A] transition-colors hover:bg-white/[0.07] hover:text-[#FAFAFA] active:cursor-grabbing"
                  >
                    <GripVertical className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.10] bg-white/[0.04] text-[#D4D4D8]">
                    {meta.icon}
                  </span>
                  <span className="font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
                    {idx + 1}. {meta.label}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  {(block.type === 'p' || block.type === 'ul') && (
                    <button
                      type="button"
                      onClick={() => openInsertFormula(idx)}
                      className="mr-1 inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/[0.14] bg-white/[0.05] px-2.5 text-[11px] font-medium text-[#FAFAFA] transition-colors hover:border-white/[0.28] hover:bg-white/[0.11]"
                    >
                      <Sigma className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>+ Формула</span>
                    </button>
                  )}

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
                <div>
                  <textarea
                    ref={(el) => {
                      textareaRefs.current[idx] = el;
                    }}
                    value={block.text}
                    rows={Math.min(10, Math.max(2, Math.ceil(block.text.length / 80)))}
                    onSelect={(e) => rememberSelection(idx, e.currentTarget)}
                    onBlur={(e) => rememberSelection(idx, e.currentTarget)}
                    onChange={(e) => {
                      rememberSelection(idx, e.currentTarget);
                      updateBlock(idx, { type: 'p', text: e.target.value });
                    }}
                    placeholder="Текст абзаца. Нажмите «+ Формула» выше для вставки формулы без знания LaTeX."
                    className="w-full resize-y rounded-lg border border-white/[0.08] bg-[#07070A] px-3 py-2 text-sm leading-relaxed text-[#D4D4D8] outline-none focus:border-white/[0.28]"
                  />
                  {renderFormulaChips(idx, block.text)}
                </div>
              )}

              {block.type === 'ul' && (
                <div className="space-y-2">
                  {/* Word-style list marker bar */}
                  <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.02] p-2">
                    {LIST_STYLE_OPTIONS.map((opt) => {
                      const active = (block.listStyle ?? 'disc') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateBlock(idx, {
                              ...block,
                              listStyle: opt.id === 'disc' ? undefined : opt.id,
                              ...(isOrderedListStyle(opt.id) ? {} : { start: undefined }),
                            })
                          }
                          className={`min-h-[30px] rounded-md border px-2 text-[11px] font-medium transition-colors ${
                            active
                              ? 'border-[#FAFAFA] bg-[#FAFAFA] text-[#09090B]'
                              : 'border-white/[0.10] bg-[#07070A] text-[#A1A1AA] hover:border-white/[0.24] hover:text-[#FAFAFA]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}

                    {isOrderedListStyle(block.listStyle) && (
                      <label className="ml-auto inline-flex items-center gap-1.5 text-[11px] text-[#A1A1AA]">
                        <span>Начать с:</span>
                        <input
                          type="number"
                          min={1}
                          max={999}
                          value={block.start ?? 1}
                          onChange={(e) => {
                            const next = Math.max(1, Number.parseInt(e.target.value, 10) || 1);
                            updateBlock(idx, {
                              ...block,
                              start: next === 1 ? undefined : next,
                            });
                          }}
                          className="min-h-[30px] w-16 rounded-md border border-white/[0.12] bg-[#07070A] px-2 font-mono text-xs text-[#FAFAFA] outline-none"
                        />
                      </label>
                    )}
                  </div>

                  <textarea
                    ref={(el) => {
                      textareaRefs.current[idx] = el;
                    }}
                    value={block.items.join('\n')}
                    rows={Math.min(12, Math.max(3, block.items.length + 1))}
                    onSelect={(e) => rememberSelection(idx, e.currentTarget)}
                    onBlur={(e) => rememberSelection(idx, e.currentTarget)}
                    onChange={(e) => {
                      rememberSelection(idx, e.currentTarget);
                      updateBlock(idx, {
                        ...block,
                        type: 'ul',
                        items: e.target.value.split('\n'),
                      });
                    }}
                    placeholder="Каждый пункт с новой строки"
                    className="w-full resize-y rounded-lg border border-white/[0.08] bg-[#07070A] px-3 py-2 text-sm leading-relaxed text-[#D4D4D8] outline-none focus:border-white/[0.28]"
                  />
                  {renderFormulaChips(idx, block.items.join('\n'))}
                  <p className="text-[11px] text-[#71717A]">
                    Каждый пункт списка пишите с новой строки. Для формул нажмите «+ Формула».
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

      {/* Drop zone after last block */}
      {draggingIndex !== null && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDropTargetIndex(blocks.length);
          }}
          onDrop={(e) => {
            e.preventDefault();
            reorderBlock(draggingIndex, blocks.length);
            setDraggingIndex(null);
            setDropTargetIndex(null);
            setArmedDragIndex(null);
          }}
          className={`h-4 rounded-full transition-colors ${
            dropTargetIndex === blocks.length ? 'bg-[#FAFAFA]/70' : 'bg-white/[0.06]'
          }`}
        />
      )}

      <VisualFormulaModal
        isOpen={formulaModal !== null}
        initialTex={formulaModal?.initialTex ?? ''}
        confirmLabel={
          formulaModal?.replaceStart !== undefined ? 'Обновить формулу' : 'Вставить в текст'
        }
        onClose={() => setFormulaModal(null)}
        onConfirm={handleConfirmFormulaModal}
      />
    </div>
  );
};
