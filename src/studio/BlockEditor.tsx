import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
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

const BLOCK_META: Record<ContentBlock['type'], { label: string; shortLabel: string; icon: React.ReactNode }> = {
  h1: { label: 'Заголовок H1', shortLabel: 'H1', icon: <Heading1 className="h-3.5 w-3.5" aria-hidden="true" /> },
  h2: { label: 'Подзаголовок H2', shortLabel: 'H2', icon: <Heading2 className="h-3.5 w-3.5" aria-hidden="true" /> },
  p: { label: 'Абзац', shortLabel: 'Абзац', icon: <Pilcrow className="h-3.5 w-3.5" aria-hidden="true" /> },
  ul: { label: 'Список', shortLabel: 'Список', icon: <List className="h-3.5 w-3.5" aria-hidden="true" /> },
  table: { label: 'Таблица', shortLabel: 'Таблица', icon: <Table2 className="h-3.5 w-3.5" aria-hidden="true" /> },
  formula: { label: 'Формула', shortLabel: 'Формула', icon: <Sigma className="h-3.5 w-3.5" aria-hidden="true" /> },
  image: { label: 'Картинка', shortLabel: 'Фото', icon: <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" /> },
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

const SLASH_OPTIONS: ContentBlock['type'][] = ['h1', 'h2', 'ul', 'table', 'formula', 'image'];
const BLOCK_TYPES: ContentBlock['type'][] = ['h1', 'h2', 'p', 'ul', 'table', 'formula', 'image'];

function createEmptyBlock(type: ContentBlock['type']): ContentBlock {
  switch (type) {
    case 'h1':
      return { type: 'h1', text: '' };
    case 'h2':
      return { type: 'h2', text: '' };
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

function autoResizeTextarea(el: HTMLTextAreaElement | null): void {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.max(44, el.scrollHeight)}px`;
}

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

  const [flashBlock, setFlashBlock] = useState<{ idx: number; token: number } | null>(null);
  const [pendingFocusIdx, setPendingFocusIdx] = useState<number | null>(null);
  const [slashMenu, setSlashMenu] = useState<{ idx: number; activeOption: number } | null>(null);

  const textareaRefs = useRef<Record<number, HTMLTextAreaElement | null>>({});
  const headingInputRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const lastSelectionRef = useRef<Record<number, { start: number; end: number }>>({});
  const flashTimerRef = useRef<number | null>(null);
  const [formulaModal, setFormulaModal] = useState<FormulaModalTarget | null>(null);

  const triggerFlash = (idx: number) => {
    setFlashBlock({ idx, token: Date.now() });
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlashBlock(null), 650);
  };

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  // Auto-resize all visible textareas when blocks change
  useLayoutEffect(() => {
    blocks.forEach((b, idx) => {
      if (b.type === 'p' || b.type === 'ul') {
        autoResizeTextarea(textareaRefs.current[idx] ?? null);
      }
    });
  }, [blocks]);

  // Focus newly inserted/transformed block
  useEffect(() => {
    if (pendingFocusIdx === null) return;
    const idx = pendingFocusIdx;
    setPendingFocusIdx(null);
    requestAnimationFrame(() => {
      const ta = textareaRefs.current[idx];
      if (ta) {
        ta.focus();
        const len = ta.value.length;
        ta.setSelectionRange(len, len);
        return;
      }
      const inp = headingInputRefs.current[idx];
      if (inp) {
        inp.focus();
      }
    });
  }, [pendingFocusIdx, blocks.length]);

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
    setSlashMenu(null);
    triggerFlash(target);
  };

  const reorderBlock = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || fromIdx >= blocks.length) return;
    const copy = [...blocks];
    const [moved] = copy.splice(fromIdx, 1);
    const adjusted = Math.max(0, Math.min(copy.length, toIdx > fromIdx ? toIdx - 1 : toIdx));
    copy.splice(adjusted, 0, moved);
    onChange(copy);
    setSlashMenu(null);
    triggerFlash(adjusted);
  };

  const duplicateBlock = (idx: number) => {
    const clone = JSON.parse(JSON.stringify(blocks[idx])) as ContentBlock;
    const copy = [...blocks];
    copy.splice(idx + 1, 0, clone);
    onChange(copy);
    setSlashMenu(null);
    triggerFlash(idx + 1);
  };

  const removeBlock = (idx: number) => {
    if (slashMenu?.idx === idx) setSlashMenu(null);
    onChange(blocks.filter((_, i) => i !== idx));
  };

  const insertAfter = (idx: number, type: ContentBlock['type'], focusNew = false) => {
    const copy = [...blocks];
    const newIdx = idx + 1;
    copy.splice(newIdx, 0, createEmptyBlock(type));
    onChange(copy);
    setOpenAddAfter(null);
    setSlashMenu(null);
    triggerFlash(newIdx);
    if (focusNew) {
      setPendingFocusIdx(newIdx);
    }
  };

  const appendBlock = (type: ContentBlock['type']) => {
    const newIdx = blocks.length;
    onChange([...blocks, createEmptyBlock(type)]);
    setOpenAddAfter(null);
    setSlashMenu(null);
    triggerFlash(newIdx);
    setPendingFocusIdx(newIdx);
  };

  const transformSlashBlock = (idx: number, type: ContentBlock['type']) => {
    const copy = [...blocks];
    copy[idx] = createEmptyBlock(type);
    onChange(copy);
    setSlashMenu(null);
    triggerFlash(idx);
    setPendingFocusIdx(idx);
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
            className="inline-flex min-h-[28px] max-w-full items-center rounded-md border border-white/[0.12] bg-[#07070B]/55 px-2 py-0.5 text-xs transition-all duration-150 hover:border-white/[0.32] hover:bg-white/[0.08] active:scale-[0.97]"
          >
            <MathFormula tex={chip.tex} displayMode={false} />
          </button>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-2.5">
      {blocks.length === 0 && (
        <div className="rounded-xl border border-dashed border-white/[0.14] bg-white/[0.02] p-6 text-center backdrop-blur-sm">
          <p className="text-sm text-[#A1A1AA]">Пока нет блоков контента</p>
          <p className="mt-1 text-xs text-[#71717A]">
            Выберите блок на панели ниже или используйте кнопку «Импорт» сверху.
          </p>
        </div>
      )}

      {blocks.map((block, idx) => {
        const meta = BLOCK_META[block.type];
        const isBeingDragged = draggingIndex === idx;
        const showDropBefore = dropTargetIndex === idx && draggingIndex !== null && draggingIndex !== idx;
        const isFlashing = flashBlock?.idx === idx;
        const showSlash = slashMenu?.idx === idx && block.type === 'p' && block.text === '/';

        return (
          <div
            key={isFlashing ? `${idx}-${flashBlock.token}` : idx}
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
            className="space-y-1"
          >
            {showDropBefore && (
              <div className="h-0.5 w-full rounded-full bg-[#FAFAFA] shadow-[0_0_8px_rgba(255,255,255,0.6)]" aria-hidden="true" />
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
              className={`group/block relative rounded-xl border p-3 transition-all duration-200 ${
                isFlashing ? 'animate-studio-block-in ring-1 ring-white/30' : ''
              } ${
                isBeingDragged
                  ? 'border-white/[0.35] bg-[#0B0B11]/64 opacity-45'
                  : 'border-white/[0.07] bg-[#0B0B11]/38 hover:border-white/[0.15] focus-within:border-white/[0.26] focus-within:bg-[#0B0B11]/64 focus-within:shadow-[0_12px_32px_rgba(0,0,0,0.32),inset_0_1px_0_rgba(255,255,255,0.07)]'
              }`}
            >
              {/* Quiet block toolbar */}
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 pb-1">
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
                    className="inline-flex h-6 w-5 cursor-grab items-center justify-center rounded text-[#71717A] opacity-55 transition-all hover:bg-white/[0.07] hover:text-[#FAFAFA] hover:opacity-100 active:cursor-grabbing sm:opacity-35 sm:group-hover/block:opacity-100 sm:group-focus-within/block:opacity-100"
                  >
                    <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>

                  <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-white/[0.09] bg-white/[0.03] text-[#A1A1AA]">
                    {meta.icon}
                  </span>
                  <span className="font-mono text-[10px] font-medium tracking-wider text-[#71717A] uppercase">
                    {idx + 1}. {meta.label}
                  </span>
                </div>

                <div className="flex items-center gap-0.5 opacity-60 transition-opacity duration-150 group-hover/block:opacity-100 group-focus-within/block:opacity-100 sm:opacity-35">
                  {(block.type === 'p' || block.type === 'ul') && (
                    <button
                      type="button"
                      onClick={() => openInsertFormula(idx)}
                      className="mr-1 inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-white/[0.12] bg-white/[0.04] px-2 text-[10px] font-medium text-[#FAFAFA] transition-all hover:border-white/[0.28] hover:bg-white/[0.11] active:scale-[0.96]"
                    >
                      <Sigma className="h-3 w-3" aria-hidden="true" />
                      <span>+ Формула</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveBlock(idx, -1)}
                    title="Вверх"
                    aria-label="Переместить блок вверх"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-[#A1A1AA] transition-colors hover:border-white/[0.12] hover:bg-white/[0.06] hover:text-[#FAFAFA] disabled:opacity-25"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === blocks.length - 1}
                    onClick={() => moveBlock(idx, 1)}
                    title="Вниз"
                    aria-label="Переместить блок вниз"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-[#A1A1AA] transition-colors hover:border-white/[0.12] hover:bg-white/[0.06] hover:text-[#FAFAFA] disabled:opacity-25"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateBlock(idx)}
                    title="Дублировать"
                    aria-label="Дублировать блок"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-[#A1A1AA] transition-colors hover:border-white/[0.12] hover:bg-white/[0.06] hover:text-[#FAFAFA]"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeBlock(idx)}
                    title="Удалить блок"
                    aria-label="Удалить блок"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-[#A1A1AA] transition-colors hover:border-[#F87171]/30 hover:bg-[#F87171]/10 hover:text-[#F87171]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Block body */}
              {block.type === 'h1' && (
                <input
                  ref={(el) => {
                    headingInputRefs.current[idx] = el;
                  }}
                  type="text"
                  value={block.text}
                  onChange={(e) => updateBlock(idx, { type: 'h1', text: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      insertAfter(idx, 'p', true);
                    }
                  }}
                  placeholder="Заголовок раздела (Enter - новый абзац ниже)"
                  className="font-display min-h-[40px] w-full rounded-lg border border-transparent bg-transparent px-1.5 text-lg font-semibold tracking-[-0.015em] text-[#FAFAFA] outline-none transition-all placeholder:text-[#52525B] focus:border-white/[0.18] focus:bg-[#09090F]/55"
                />
              )}

              {block.type === 'h2' && (
                <input
                  ref={(el) => {
                    headingInputRefs.current[idx] = el;
                  }}
                  type="text"
                  value={block.text}
                  onChange={(e) => updateBlock(idx, { type: 'h2', text: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      insertAfter(idx, 'p', true);
                    }
                  }}
                  placeholder="Подзаголовок (Enter - новый абзац ниже)"
                  className="font-display min-h-[38px] w-full rounded-lg border border-transparent bg-transparent px-1.5 text-[15px] font-semibold text-[#F4F4F5] outline-none transition-all placeholder:text-[#52525B] focus:border-white/[0.18] focus:bg-[#09090F]/55"
                />
              )}

              {block.type === 'p' && (
                <div className="relative">
                  <textarea
                    ref={(el) => {
                      textareaRefs.current[idx] = el;
                    }}
                    value={block.text}
                    rows={1}
                    onSelect={(e) => rememberSelection(idx, e.currentTarget)}
                    onBlur={(e) => {
                      rememberSelection(idx, e.currentTarget);
                      window.setTimeout(() => {
                        setSlashMenu((prev) => (prev?.idx === idx ? null : prev));
                      }, 120);
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      rememberSelection(idx, e.currentTarget);
                      autoResizeTextarea(e.currentTarget);
                      updateBlock(idx, { type: 'p', text: val });
                      if (val === '/') {
                        setSlashMenu({ idx, activeOption: 0 });
                      } else if (slashMenu?.idx === idx) {
                        setSlashMenu(null);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (showSlash) {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setSlashMenu((prev) =>
                            prev
                              ? { ...prev, activeOption: (prev.activeOption + 1) % SLASH_OPTIONS.length }
                              : null,
                          );
                          return;
                        }
                        if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setSlashMenu((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  activeOption:
                                    (prev.activeOption - 1 + SLASH_OPTIONS.length) % SLASH_OPTIONS.length,
                                }
                              : null,
                          );
                          return;
                        }
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const chosen = SLASH_OPTIONS[slashMenu.activeOption] ?? 'h1';
                          transformSlashBlock(idx, chosen);
                          return;
                        }
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          setSlashMenu(null);
                          return;
                        }
                      }
                      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        insertAfter(idx, 'p', true);
                      }
                    }}
                    placeholder="Пишите текст, введите «/» для выбора блока или Ctrl+Enter для нового абзаца..."
                    className="w-full resize-none overflow-hidden rounded-lg border border-transparent bg-transparent px-1.5 py-1.5 text-sm leading-relaxed text-[#E4E4E7] outline-none transition-all placeholder:text-[#52525B] focus:border-white/[0.16] focus:bg-[#09090F]/45"
                  />

                  {/* Notion-style slash command menu */}
                  {showSlash && (
                    <div
                      role="listbox"
                      aria-label="Преобразовать блок"
                      className="animate-palette-in absolute top-full left-0 z-30 mt-1.5 w-56 rounded-xl border border-white/[0.14] bg-[#0B0B11]/94 p-1 shadow-[0_18px_48px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-2xl"
                    >
                      <p className="px-2.5 pt-1.5 pb-1 font-mono text-[9px] tracking-wider text-[#71717A] uppercase">
                        Превратить в блок
                      </p>
                      {SLASH_OPTIONS.map((type, oIdx) => {
                        const active = slashMenu.activeOption === oIdx;
                        return (
                          <button
                            key={type}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onMouseEnter={() => setSlashMenu({ idx, activeOption: oIdx })}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              transformSlashBlock(idx, type);
                            }}
                            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                              active
                                ? 'bg-white/[0.12] text-[#FAFAFA]'
                                : 'text-[#D4D4D8] hover:bg-white/[0.07]'
                            }`}
                          >
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.10] bg-white/[0.04] text-[#FAFAFA]">
                              {BLOCK_META[type].icon}
                            </span>
                            <span className="font-medium">{BLOCK_META[type].label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {renderFormulaChips(idx, block.text)}
                </div>
              )}

              {block.type === 'ul' && (
                <div className="space-y-2">
                  {/* Word-style list marker bar */}
                  <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.025] p-2">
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
                          className={`min-h-[28px] rounded-md border px-2 text-[11px] font-medium transition-all active:scale-[0.96] ${
                            active
                              ? 'border-[#FAFAFA] bg-[#FAFAFA] text-[#09090B]'
                              : 'border-white/[0.10] bg-[#07070B]/55 text-[#A1A1AA] hover:border-white/[0.24] hover:text-[#FAFAFA]'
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
                          className="min-h-[28px] w-16 rounded-md border border-white/[0.12] bg-[#07070B]/55 px-2 font-mono text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
                        />
                      </label>
                    )}
                  </div>

                  <textarea
                    ref={(el) => {
                      textareaRefs.current[idx] = el;
                    }}
                    value={block.items.join('\n')}
                    rows={2}
                    onSelect={(e) => rememberSelection(idx, e.currentTarget)}
                    onBlur={(e) => rememberSelection(idx, e.currentTarget)}
                    onChange={(e) => {
                      rememberSelection(idx, e.currentTarget);
                      autoResizeTextarea(e.currentTarget);
                      updateBlock(idx, {
                        ...block,
                        type: 'ul',
                        items: e.target.value.split('\n'),
                      });
                    }}
                    placeholder="Каждый пункт с новой строки"
                    className="w-full resize-none overflow-hidden rounded-lg border border-transparent bg-transparent px-1.5 py-1.5 text-sm leading-relaxed text-[#E4E4E7] outline-none transition-all placeholder:text-[#52525B] focus:border-white/[0.16] focus:bg-[#09090F]/45"
                  />
                  {renderFormulaChips(idx, block.items.join('\n'))}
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

            {/* Quiet inline + Add block below */}
            <div className="px-1">
              <button
                type="button"
                onClick={() => setOpenAddAfter(openAddAfter === idx ? null : idx)}
                className="inline-flex min-h-[24px] items-center gap-1 rounded-md px-2 text-[10px] font-medium text-[#71717A] opacity-55 transition-all hover:bg-white/[0.06] hover:text-[#E4E4E7] hover:opacity-100"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>Блок ниже</span>
              </button>

              <div className="accordion-panel" data-open={openAddAfter === idx ? 'true' : 'false'}>
                <div className="accordion-panel-inner">
                  <div className="accordion-panel-list flex flex-wrap gap-1 pt-1 pb-1">
                    {BLOCK_TYPES.map((type) => (
                      <button
                        key={type}
                        type="button"
                        tabIndex={openAddAfter === idx ? 0 : -1}
                        onClick={() => insertAfter(idx, type, true)}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-white/[0.12] bg-[#0B0B11]/75 px-2 text-[11px] text-[#E4E4E7] backdrop-blur-md transition-all hover:border-white/[0.26] hover:bg-white/[0.10] active:scale-95"
                      >
                        {BLOCK_META[type].icon}
                        <span>{BLOCK_META[type].label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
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

      {/* Bottom quick-add dock bar */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-white/[0.09] bg-[#09090D]/50 p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-md">
        {BLOCK_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => appendBlock(type)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-white/[0.10] bg-white/[0.035] px-2.5 text-[11px] font-medium text-[#E4E4E7] transition-all duration-150 hover:-translate-y-0.5 hover:border-white/[0.26] hover:bg-white/[0.09] hover:text-[#FAFAFA] active:scale-95"
          >
            <Plus className="h-3 w-3 text-[#71717A]" aria-hidden="true" />
            {BLOCK_META[type].icon}
            <span>{BLOCK_META[type].shortLabel}</span>
          </button>
        ))}
      </div>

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
