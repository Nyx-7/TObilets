import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eraser,
  Sigma,
  Undo2,
  X,
} from 'lucide-react';
import { MathFormula } from '../components/MathFormula';
import { normalizeUserTex } from '../utils/mathFormulaHelper';
import {
  createEmptySlot,
  createTextNode,
  extractTrailingToken,
  findFirstTextId,
  findVerticalJumpTarget,
  hasVisibleContent,
  listFocusOrder,
  mathTreeToTex,
  nextMathNodeId,
  replaceTextNodeWithStructure,
  texToMathTree,
  unwrapStructureContaining,
  updateTextNodeById,
  type MathNode,
} from './mathTree';

type StructureKind = 'frac' | 'sup' | 'sub' | 'subsup' | 'sqrt' | 'paren';
type PaletteTab = 'operators' | 'greek' | 'templates';

const OPERATOR_ITEMS: Array<{ label: string; insert: string }> = [
  { label: '=', insert: ' = ' },
  { label: '+', insert: ' + ' },
  { label: '-', insert: ' - ' },
  { label: '·', insert: '·' },
  { label: '×', insert: '×' },
  { label: '±', insert: '±' },
  { label: '≈', insert: '≈' },
  { label: '≠', insert: '≠' },
  { label: '≤', insert: '≤' },
  { label: '≥', insert: '≥' },
  { label: '→', insert: '→' },
  { label: '%', insert: '%' },
];

const GREEK_ITEMS: Array<{ label: string; insert: string }> = [
  { label: 'φ', insert: 'φ' },
  { label: 'Δ', insert: 'Δ' },
  { label: 'Ω', insert: 'Ω' },
  { label: 'π', insert: 'π' },
  { label: 'α', insert: 'α' },
  { label: 'β', insert: 'β' },
  { label: 'γ', insert: 'γ' },
  { label: 'ω', insert: 'ω' },
  { label: 'λ', insert: 'λ' },
  { label: 'μ', insert: 'μ' },
  { label: 'ρ', insert: 'ρ' },
  { label: 'η', insert: 'η' },
  { label: 'Σ', insert: 'Σ' },
  { label: '∞', insert: '∞' },
];

const TEMPLATE_ITEMS: Array<{ label: string; tex: string }> = [
  { label: 'Закон Ома', tex: 'I = \\frac{U}{R}' },
  { label: 'Мощность', tex: 'P = U \\cdot I' },
  { label: 'Джоуль-Ленц', tex: 'Q = I^2 \\cdot R \\cdot t' },
  { label: 'Петля фаза-нуль', tex: 'Z_{\\text{пет}} = Z_{\\text{п}} + \\frac{Z_{\\text{т}}}{3}' },
  { label: 'Коэфф. трансформации', tex: 'K = \\frac{U_{\\text{вн}}}{U_{\\text{нн}}}' },
  { label: 'Полное сопротивление', tex: 'Z = \\sqrt{R^2 + X^2}' },
];

interface FocusTarget {
  nodeId: string;
  caret?: 'start' | 'end' | number;
}

interface MathCanvasContext {
  activeNodeId: string | null;
  focusedTreeEmpty: boolean;
  inputRefs: React.MutableRefObject<Map<string, HTMLInputElement>>;
  onFocusSlot: (nodeId: string) => void;
  onChangeText: (nodeId: string, value: string, caret: number) => void;
  onKeyDownSlot: (
    e: React.KeyboardEvent<HTMLInputElement>,
    nodeId: string,
    value: string,
    insideStructure: boolean,
  ) => void;
}

const AutoTextSlot: React.FC<{
  node: Extract<MathNode, { type: 'text' }>;
  ctx: MathCanvasContext;
  insideStructure: boolean;
  isRootOnly?: boolean;
  slotPlaceholder?: string;
  sizeClass?: string;
}> = ({
  node,
  ctx,
  insideStructure,
  isRootOnly = false,
  slotPlaceholder,
  sizeClass = '',
}) => {
  const isEmpty = node.value.length === 0;
  const isActive = ctx.activeNodeId === node.id;
  const showEmptyBox = insideStructure && isEmpty;
  const placeholderText = isRootOnly && ctx.focusedTreeEmpty ? slotPlaceholder ?? '' : '';

  return (
    <span
      className={`inline-grid items-center rounded-md align-middle transition-all duration-150 ${
        showEmptyBox
          ? isActive
            ? 'min-h-[1.5em] min-w-[1.5em] border border-solid border-[#FAFAFA]/75 bg-white/[0.12] px-1 shadow-[0_0_0_2px_rgba(255,255,255,0.10)]'
            : 'min-h-[1.5em] min-w-[1.5em] border border-dashed border-white/[0.24] bg-white/[0.04] px-1 hover:border-white/[0.42]'
          : isActive
            ? 'bg-white/[0.08] ring-1 ring-white/30'
            : 'hover:bg-white/[0.04]'
      } ${sizeClass}`}
    >
      <span
        aria-hidden="true"
        className={`invisible col-start-1 row-start-1 whitespace-pre font-mono ${
          insideStructure ? 'min-w-[0.8ch] px-0.5' : isRootOnly ? 'min-w-[2ch] px-1' : 'min-w-[0.35ch] px-[1px]'
        }`}
      >
        {node.value || placeholderText || ' '}
      </span>
      <input
        ref={(el) => {
          if (el) ctx.inputRefs.current.set(node.id, el);
          else ctx.inputRefs.current.delete(node.id);
        }}
        type="text"
        value={node.value}
        placeholder={placeholderText}
        spellCheck={false}
        autoComplete="off"
        aria-label={insideStructure ? 'Ячейка формулы' : 'Текст формулы'}
        onFocus={() => ctx.onFocusSlot(node.id)}
        onChange={(e) => {
          const caret = e.target.selectionStart ?? e.target.value.length;
          ctx.onChangeText(node.id, e.target.value, caret);
        }}
        onKeyDown={(e) => ctx.onKeyDownSlot(e, node.id, node.value, insideStructure)}
        className={`col-start-1 row-start-1 w-full bg-transparent text-center font-mono text-[#FAFAFA] outline-none placeholder:font-sans placeholder:text-xs placeholder:text-[#71717A] ${
          insideStructure ? 'px-0.5 py-0.5 leading-tight' : 'px-[1px] py-0.5 leading-normal'
        }`}
      />
    </span>
  );
};

const MathNodeList: React.FC<{
  nodes: MathNode[];
  ctx: MathCanvasContext;
  insideStructure?: boolean;
  isRoot?: boolean;
}> = ({ nodes, ctx, insideStructure = false, isRoot = false }) => {
  const isRootSingleEmpty =
    isRoot && nodes.length === 1 && nodes[0].type === 'text' && nodes[0].value.length === 0;

  return (
    <>
      {nodes.map((node) => {
        if (node.type === 'text') {
          return (
            <AutoTextSlot
              key={node.id}
              node={node}
              ctx={ctx}
              insideStructure={insideStructure && nodes.length === 1}
              isRootOnly={isRootSingleEmpty}
              slotPlaceholder={isRootSingleEmpty ? 'Печатайте формулу или нажмите плитку выше' : undefined}
            />
          );
        }

        if (node.type === 'frac') {
          return (
            <span
              key={node.id}
              className="mx-1 inline-flex flex-col items-center justify-center rounded-lg px-1 py-0.5 align-middle"
            >
              <span className="flex items-center justify-center gap-0.5 px-1 text-[0.88em]">
                <MathNodeList nodes={node.num} ctx={ctx} insideStructure={true} />
              </span>
              <span
                className="my-1 h-[1.5px] w-full min-w-[26px] rounded-full bg-[#FAFAFA]/80"
                aria-hidden="true"
              />
              <span className="flex items-center justify-center gap-0.5 px-1 text-[0.88em]">
                <MathNodeList nodes={node.den} ctx={ctx} insideStructure={true} />
              </span>
            </span>
          );
        }

        if (node.type === 'sup') {
          return (
            <span key={node.id} className="mx-0.5 inline-flex items-baseline align-middle">
              <span className="inline-flex items-center gap-0.5">
                <MathNodeList nodes={node.base} ctx={ctx} insideStructure={true} />
              </span>
              <span className="ml-0.5 inline-flex -translate-y-[0.55em] items-center gap-0.5 text-[0.74em]">
                <MathNodeList nodes={node.exp} ctx={ctx} insideStructure={true} />
              </span>
            </span>
          );
        }

        if (node.type === 'sub') {
          return (
            <span key={node.id} className="mx-0.5 inline-flex items-baseline align-middle">
              <span className="inline-flex items-center gap-0.5">
                <MathNodeList nodes={node.base} ctx={ctx} insideStructure={true} />
              </span>
              <span className="ml-0.5 inline-flex translate-y-[0.35em] items-center gap-0.5 text-[0.74em]">
                <MathNodeList nodes={node.sub} ctx={ctx} insideStructure={true} />
              </span>
            </span>
          );
        }

        if (node.type === 'subsup') {
          return (
            <span key={node.id} className="mx-0.5 inline-flex items-center align-middle">
              <span className="inline-flex items-center gap-0.5">
                <MathNodeList nodes={node.base} ctx={ctx} insideStructure={true} />
              </span>
              <span className="ml-0.5 inline-flex flex-col items-start justify-center gap-0.5 text-[0.68em] leading-none">
                <span className="inline-flex items-center gap-0.5">
                  <MathNodeList nodes={node.sup} ctx={ctx} insideStructure={true} />
                </span>
                <span className="inline-flex items-center gap-0.5">
                  <MathNodeList nodes={node.sub} ctx={ctx} insideStructure={true} />
                </span>
              </span>
            </span>
          );
        }

        if (node.type === 'sqrt') {
          return (
            <span key={node.id} className="mx-1 inline-flex items-stretch align-middle">
              {node.index !== undefined && (
                <span className="-mr-1 inline-flex -translate-y-[0.45em] items-start text-[0.65em]">
                  <MathNodeList nodes={node.index} ctx={ctx} insideStructure={true} />
                </span>
              )}
              <svg
                viewBox="0 0 14 34"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="h-auto w-[14px] shrink-0 self-stretch text-[#FAFAFA]/80"
              >
                <path
                  d="M1 21 L4.5 19 L8 31 L13.5 1.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              <span className="inline-flex items-center gap-0.5 border-t-[1.5px] border-[#FAFAFA]/75 px-1.5 pt-1 pb-0.5">
                <MathNodeList nodes={node.body} ctx={ctx} insideStructure={true} />
              </span>
            </span>
          );
        }

        return (
          <span key={node.id} className="mx-0.5 inline-flex items-stretch align-middle">
            <span
              aria-hidden="true"
              className="flex select-none items-center pr-0.5 font-light text-[1.45em] leading-none text-[#FAFAFA]/65"
            >
              (
            </span>
            <span className="inline-flex items-center gap-0.5 py-0.5">
              <MathNodeList nodes={node.body} ctx={ctx} insideStructure={true} />
            </span>
            <span
              aria-hidden="true"
              className="flex select-none items-center pl-0.5 font-light text-[1.45em] leading-none text-[#FAFAFA]/65"
            >
              )
            </span>
          </span>
        );
      })}
    </>
  );
};

interface VisualFormulaBuilderProps {
  value: string;
  onChange: (nextTex: string) => void;
  defaultLatexOpen?: boolean;
  compact?: boolean;
}

export const VisualFormulaBuilder: React.FC<VisualFormulaBuilderProps> = ({
  value,
  onChange,
  defaultLatexOpen = false,
  compact = false,
}) => {
  const [tree, setTree] = useState<MathNode[]>(() => texToMathTree(value));
  const [history, setHistory] = useState<MathNode[][]>([]);
  const [activeNodeId, setActiveNodeId] = useState<string | null>(() => findFirstTextId(tree));
  const [paletteTab, setPaletteTab] = useState<PaletteTab>('operators');
  const [showLatex, setShowLatex] = useState(defaultLatexOpen);
  const [latexDraft, setLatexDraft] = useState(value);

  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const pendingFocusRef = useRef<FocusTarget | null>(null);
  const lastEmittedTexRef = useRef<string>(value);
  const caretMapRef = useRef<Map<string, number>>(new Map());
  const treeRef = useRef<MathNode[]>(tree);
  treeRef.current = tree;

  // Sync external value changes (e.g. opening modal with existing formula or parent reset)
  useEffect(() => {
    if (value === lastEmittedTexRef.current) return;
    lastEmittedTexRef.current = value;
    const nextTree = texToMathTree(value);
    setTree(nextTree);
    setLatexDraft(value);
    setActiveNodeId(findFirstTextId(nextTree));
  }, [value]);

  // Apply queued focus transition cleanly after React renders updated tree
  useEffect(() => {
    const target = pendingFocusRef.current;
    if (!target) return;
    pendingFocusRef.current = null;
    requestAnimationFrame(() => {
      const el = inputRefs.current.get(target.nodeId);
      if (!el) return;
      el.focus();
      const pos =
        target.caret === 'start'
          ? 0
          : target.caret === 'end' || target.caret === undefined
            ? el.value.length
            : Math.max(0, Math.min(el.value.length, target.caret));
      try {
        el.setSelectionRange(pos, pos);
      } catch {
        // ignore selection errors
      }
      caretMapRef.current.set(target.nodeId, pos);
      setActiveNodeId(target.nodeId);
    });
  }, [tree]);

  const commitTree = useCallback(
    (nextTree: MathNode[], options?: { pushHistory?: boolean; focus?: FocusTarget | null }) => {
      if (options?.pushHistory !== false) {
        setHistory((prev) => [...prev.slice(-24), treeRef.current]);
      }
      setTree(nextTree);
      const emitted = mathTreeToTex(nextTree, { previewPlaceholders: false });
      lastEmittedTexRef.current = emitted;
      setLatexDraft(emitted);
      onChange(emitted);
      if (options?.focus) {
        pendingFocusRef.current = options.focus;
      }
    },
    [onChange],
  );

  const findTextValueById = useCallback((nodes: MathNode[], targetId: string): string | null => {
    for (const n of nodes) {
      if (n.type === 'text') {
        if (n.id === targetId) return n.value;
        continue;
      }
      const nestedSlots: MathNode[][] =
        n.type === 'frac'
          ? [n.num, n.den]
          : n.type === 'sup'
            ? [n.base, n.exp]
            : n.type === 'sub'
              ? [n.base, n.sub]
              : n.type === 'subsup'
                ? [n.base, n.sub, n.sup]
                : n.type === 'sqrt'
                  ? n.index
                    ? [n.index, n.body]
                    : [n.body]
                  : [n.body];
      for (const s of nestedSlots) {
        const found = findTextValueById(s, targetId);
        if (found !== null) return found;
      }
    }
    return null;
  }, []);

  const insertStructure = useCallback(
    (kind: StructureKind, overrideNodeId?: string, overrideBefore?: string, overrideAfter?: string) => {
      const currentTree = treeRef.current;
      const focusOrder = listFocusOrder(currentTree);
      const targetId =
        overrideNodeId ??
        (activeNodeId && focusOrder.includes(activeNodeId) ? activeNodeId : focusOrder[focusOrder.length - 1]);
      if (!targetId) return;

      const rawValue =
        overrideBefore !== undefined
          ? `${overrideBefore}${overrideAfter ?? ''}`
          : findTextValueById(currentTree, targetId) ?? '';
      const activeEl = inputRefs.current.get(targetId);
      const caretPos =
        overrideBefore !== undefined
          ? overrideBefore.length
          : activeEl?.selectionStart ?? caretMapRef.current.get(targetId) ?? rawValue.length;

      const beforeRaw = overrideBefore ?? rawValue.slice(0, caretPos);
      const afterRaw = overrideAfter ?? rawValue.slice(caretPos);

      // Smart token extraction: move variable left of caret into numerator / base automatically
      let beforeKept = beforeRaw;
      let extractedToken = '';
      if (kind === 'frac' || kind === 'sup' || kind === 'sub' || kind === 'subsup') {
        const extracted = extractTrailingToken(beforeRaw);
        if (extracted.token) {
          beforeKept = extracted.head;
          extractedToken = extracted.token;
        }
      }

      let structure: MathNode;
      let focusSlotId: string;

      if (kind === 'frac') {
        const numNode = createTextNode(extractedToken);
        const denNode = createTextNode('');
        structure = {
          id: nextMathNodeId('f'),
          type: 'frac',
          num: [numNode],
          den: [denNode],
        };
        focusSlotId = extractedToken ? denNode.id : numNode.id;
      } else if (kind === 'sup') {
        const baseNode = createTextNode(extractedToken);
        const expNode = createTextNode('');
        structure = {
          id: nextMathNodeId('sp'),
          type: 'sup',
          base: [baseNode],
          exp: [expNode],
        };
        focusSlotId = extractedToken ? expNode.id : baseNode.id;
      } else if (kind === 'sub') {
        const baseNode = createTextNode(extractedToken);
        const subNode = createTextNode('');
        structure = {
          id: nextMathNodeId('sb'),
          type: 'sub',
          base: [baseNode],
          sub: [subNode],
        };
        focusSlotId = extractedToken ? subNode.id : baseNode.id;
      } else if (kind === 'subsup') {
        const baseNode = createTextNode(extractedToken);
        const subNode = createTextNode('');
        const supNode = createTextNode('');
        structure = {
          id: nextMathNodeId('ss'),
          type: 'subsup',
          base: [baseNode],
          sub: [subNode],
          sup: [supNode],
        };
        focusSlotId = extractedToken ? subNode.id : baseNode.id;
      } else if (kind === 'sqrt') {
        const bodyNode = createTextNode('');
        structure = {
          id: nextMathNodeId('r'),
          type: 'sqrt',
          body: [bodyNode],
        };
        focusSlotId = bodyNode.id;
      } else {
        const bodyNode = createTextNode('');
        structure = {
          id: nextMathNodeId('p'),
          type: 'paren',
          body: [bodyNode],
        };
        focusSlotId = bodyNode.id;
      }

      const nextTree = replaceTextNodeWithStructure(
        currentTree,
        targetId,
        beforeKept,
        structure,
        afterRaw,
      );
      commitTree(nextTree, { focus: { nodeId: focusSlotId, caret: 'end' } });
    },
    [activeNodeId, commitTree, findTextValueById],
  );

  const insertSymbol = useCallback(
    (snippet: string) => {
      const currentTree = treeRef.current;
      const focusOrder = listFocusOrder(currentTree);
      const targetId =
        activeNodeId && focusOrder.includes(activeNodeId) ? activeNodeId : focusOrder[focusOrder.length - 1];
      if (!targetId) return;

      const currentVal = findTextValueById(currentTree, targetId) ?? '';
      const activeEl = inputRefs.current.get(targetId);
      const caret = activeEl?.selectionStart ?? caretMapRef.current.get(targetId) ?? currentVal.length;
      const end = activeEl?.selectionEnd ?? caret;
      const nextVal = currentVal.slice(0, caret) + snippet + currentVal.slice(end);
      const nextTree = updateTextNodeById(currentTree, targetId, nextVal);
      commitTree(nextTree, { focus: { nodeId: targetId, caret: caret + snippet.length } });
    },
    [activeNodeId, commitTree, findTextValueById],
  );

  const handleChangeText = useCallback(
    (nodeId: string, nextValue: string, caret: number) => {
      // Detect fast typed shortcuts right before caret: ^, _, /
      if (caret > 0) {
        const prevChar = nextValue[caret - 1];
        const before = nextValue.slice(0, caret - 1);
        const after = nextValue.slice(caret);
        if (prevChar === '^') {
          insertStructure('sup', nodeId, before, after);
          return;
        }
        if (prevChar === '_') {
          insertStructure('sub', nodeId, before, after);
          return;
        }
        if (prevChar === '/' && extractTrailingToken(before).token) {
          insertStructure('frac', nodeId, before, after);
          return;
        }
      }

      caretMapRef.current.set(nodeId, caret);
      const nextTree = updateTextNodeById(treeRef.current, nodeId, nextValue);
      commitTree(nextTree, { pushHistory: false });
    },
    [commitTree, insertStructure],
  );

  const focusAdjacentSlot = useCallback(
    (nodeId: string, delta: -1 | 1, caret: 'start' | 'end') => {
      const order = listFocusOrder(treeRef.current);
      const idx = order.indexOf(nodeId);
      if (idx < 0) return false;
      const nextId = order[idx + delta];
      if (!nextId) return false;
      const el = inputRefs.current.get(nextId);
      if (!el) return false;
      el.focus();
      const pos = caret === 'start' ? 0 : el.value.length;
      try {
        el.setSelectionRange(pos, pos);
      } catch {
        // ignore
      }
      caretMapRef.current.set(nextId, pos);
      setActiveNodeId(nextId);
      return true;
    },
    [],
  );

  const handleKeyDownSlot = useCallback(
    (
      e: React.KeyboardEvent<HTMLInputElement>,
      nodeId: string,
      val: string,
      insideStructure: boolean,
    ) => {
      const el = e.currentTarget;
      const selStart = el.selectionStart ?? val.length;
      const selEnd = el.selectionEnd ?? val.length;

      // Alt+/ always turns into visual fraction
      if (e.altKey && e.key === '/') {
        e.preventDefault();
        insertStructure('frac', nodeId, val.slice(0, selStart), val.slice(selEnd));
        return;
      }

      // Tab / Shift+Tab navigates cells in natural reading order
      if (e.key === 'Tab') {
        const moved = focusAdjacentSlot(nodeId, e.shiftKey ? -1 : 1, e.shiftKey ? 'end' : 'start');
        if (moved) {
          e.preventDefault();
        }
        return;
      }

      // ArrowUp / ArrowDown jump between numerator <-> denominator or sub <-> sup
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const jumpId = findVerticalJumpTarget(
          treeRef.current,
          nodeId,
          e.key === 'ArrowUp' ? 'up' : 'down',
        );
        if (jumpId) {
          e.preventDefault();
          const targetEl = inputRefs.current.get(jumpId);
          if (targetEl) {
            targetEl.focus();
            targetEl.setSelectionRange(targetEl.value.length, targetEl.value.length);
            setActiveNodeId(jumpId);
          }
        }
        return;
      }

      // ArrowRight at end / ArrowLeft at start hops to adjacent cell
      if (e.key === 'ArrowRight' && selStart === val.length && selEnd === val.length) {
        if (focusAdjacentSlot(nodeId, 1, 'start')) {
          e.preventDefault();
        }
        return;
      }
      if (e.key === 'ArrowLeft' && selStart === 0 && selEnd === 0) {
        if (focusAdjacentSlot(nodeId, -1, 'end')) {
          e.preventDefault();
        }
        return;
      }

      // Backspace on an empty slot inside a structure unwraps it smoothly
      if (e.key === 'Backspace' && val.length === 0 && insideStructure) {
        e.preventDefault();
        const res = unwrapStructureContaining(treeRef.current, nodeId);
        if (res.changed) {
          commitTree(res.nodes, {
            focus: res.focusId ? { nodeId: res.focusId, caret: 'end' } : null,
          });
        }
      }
    },
    [commitTree, focusAdjacentSlot, insertStructure],
  );

  const handleUndo = () => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const previousTree = prev[prev.length - 1];
      setTree(previousTree);
      const tex = mathTreeToTex(previousTree, { previewPlaceholders: false });
      lastEmittedTexRef.current = tex;
      setLatexDraft(tex);
      onChange(tex);
      pendingFocusRef.current = { nodeId: findFirstTextId(previousTree) ?? '', caret: 'end' };
      return prev.slice(0, -1);
    });
  };

  const handleClear = () => {
    const empty = createEmptySlot();
    commitTree(empty, { focus: { nodeId: empty[0].id, caret: 'start' } });
  };

  const handleLoadTemplate = (tex: string) => {
    const parsed = texToMathTree(tex);
    commitTree(parsed, { focus: { nodeId: findFirstTextId(parsed) ?? '', caret: 'end' } });
  };

  const handleRawLatexChange = (nextRaw: string) => {
    setLatexDraft(nextRaw);
    const normalized = normalizeUserTex(nextRaw);
    const parsed = texToMathTree(normalized);
    setTree(parsed);
    lastEmittedTexRef.current = normalized;
    onChange(normalized);
  };

  const previewTex = useMemo(
    () => normalizeUserTex(mathTreeToTex(tree, { previewPlaceholders: true })),
    [tree],
  );

  const cleanTex = useMemo(
    () => normalizeUserTex(mathTreeToTex(tree, { previewPlaceholders: false })),
    [tree],
  );

  const canvasCtx: MathCanvasContext = useMemo(
    () => ({
      activeNodeId,
      focusedTreeEmpty: !hasVisibleContent(tree),
      inputRefs,
      onFocusSlot: (id) => setActiveNodeId(id),
      onChangeText: handleChangeText,
      onKeyDownSlot: handleKeyDownSlot,
    }),
    [activeNodeId, tree, handleChangeText, handleKeyDownSlot],
  );

  const focusCanvasFallback = () => {
    const targetId = activeNodeId ?? findFirstTextId(tree);
    if (!targetId) return;
    const el = inputRefs.current.get(targetId);
    el?.focus();
  };

  return (
    <div className="space-y-3">
      {/* Word-style structure ribbon (1-click direct insertion) */}
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => insertStructure('frac')}
          className="spotlight-card flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.12] bg-white/[0.04] px-2 py-1.5 text-center text-[#E4E4E7] transition-all duration-150 hover:-translate-y-0.5 hover:border-white/[0.28] hover:bg-white/[0.09] hover:text-[#FAFAFA] active:scale-95"
        >
          <span className="flex flex-col items-center leading-none" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-[2px] border border-dashed border-white/60" />
            <span className="my-0.5 h-[1px] w-4 bg-white/80" />
            <span className="h-2.5 w-2.5 rounded-[2px] border border-dashed border-white/60" />
          </span>
          <span className="text-[10.5px] font-medium leading-tight">Дробь</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => insertStructure('sup')}
          className="spotlight-card flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.12] bg-white/[0.04] px-2 py-1.5 text-center text-[#E4E4E7] transition-all duration-150 hover:-translate-y-0.5 hover:border-white/[0.28] hover:bg-white/[0.09] hover:text-[#FAFAFA] active:scale-95"
        >
          <span className="inline-flex items-baseline gap-0.5 leading-none" aria-hidden="true">
            <span className="h-3.5 w-3 rounded-[2px] border border-dashed border-white/60" />
            <span className="-translate-y-1.5 font-mono text-[10px] text-[#FAFAFA]">n</span>
          </span>
          <span className="text-[10.5px] font-medium leading-tight">Степень</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => insertStructure('sub')}
          className="spotlight-card flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.12] bg-white/[0.04] px-2 py-1.5 text-center text-[#E4E4E7] transition-all duration-150 hover:-translate-y-0.5 hover:border-white/[0.28] hover:bg-white/[0.09] hover:text-[#FAFAFA] active:scale-95"
        >
          <span className="inline-flex items-baseline gap-0.5 leading-none" aria-hidden="true">
            <span className="h-3.5 w-3 rounded-[2px] border border-dashed border-white/60" />
            <span className="translate-y-1 font-mono text-[10px] text-[#FAFAFA]">n</span>
          </span>
          <span className="text-[10.5px] font-medium leading-tight">Индекс</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => insertStructure('subsup')}
          className="spotlight-card flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.12] bg-white/[0.04] px-2 py-1.5 text-center text-[#E4E4E7] transition-all duration-150 hover:-translate-y-0.5 hover:border-white/[0.28] hover:bg-white/[0.09] hover:text-[#FAFAFA] active:scale-95"
        >
          <span className="inline-flex items-center gap-0.5 leading-none" aria-hidden="true">
            <span className="h-3.5 w-3 rounded-[2px] border border-dashed border-white/60" />
            <span className="flex flex-col font-mono text-[8.5px] leading-[1.05] text-[#FAFAFA]">
              <span>m</span>
              <span>n</span>
            </span>
          </span>
          <span className="text-[10px] font-medium leading-tight">Индекс+степ.</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => insertStructure('sqrt')}
          className="spotlight-card flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.12] bg-white/[0.04] px-2 py-1.5 text-center text-[#E4E4E7] transition-all duration-150 hover:-translate-y-0.5 hover:border-white/[0.28] hover:bg-white/[0.09] hover:text-[#FAFAFA] active:scale-95"
        >
          <span className="inline-flex items-center gap-0.5 font-mono text-sm leading-none text-[#FAFAFA]" aria-hidden="true">
            <span>√</span>
            <span className="h-3 w-3 rounded-[2px] border border-dashed border-white/60 border-t-solid border-t-white/80" />
          </span>
          <span className="text-[10.5px] font-medium leading-tight">Корень</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => insertStructure('paren')}
          className="spotlight-card flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.12] bg-white/[0.04] px-2 py-1.5 text-center text-[#E4E4E7] transition-all duration-150 hover:-translate-y-0.5 hover:border-white/[0.28] hover:bg-white/[0.09] hover:text-[#FAFAFA] active:scale-95"
        >
          <span className="inline-flex items-center gap-0.5 font-mono text-sm leading-none text-[#FAFAFA]/80" aria-hidden="true">
            <span>(</span>
            <span className="h-3 w-3 rounded-[2px] border border-dashed border-white/60" />
            <span>)</span>
          </span>
          <span className="text-[10.5px] font-medium leading-tight">Скобки</span>
        </button>
      </div>

      {/* Interactive WYSIWYG formula canvas */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <span className="font-mono text-[10px] tracking-wider text-[#A1A1AA] uppercase">
            Редактор формулы (кликните внутрь ячейки)
          </span>
          <span className="hidden font-mono text-[10px] text-[#71717A] sm:inline">
            Tab / ↑↓ переход · / ^ _ быстрый ввод
          </span>
        </div>

        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) focusCanvasFallback();
          }}
          className={`flex cursor-text flex-wrap items-center justify-center gap-1 rounded-xl border border-white/[0.14] bg-gradient-to-b from-white/[0.05] to-[#07070B]/55 px-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors focus-within:border-white/[0.34] ${
            compact ? 'min-h-[78px] py-3 text-base' : 'min-h-[92px] py-4 text-lg'
          }`}
        >
          <MathNodeList nodes={tree} ctx={canvasCtx} isRoot={true} />
        </div>
      </div>

      {/* 3-tab symbol & KaTeX template palette */}
      <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1">
            {(
              [
                ['operators', 'Операторы'],
                ['greek', 'Греческие'],
                ['templates', 'Готовые формулы'],
              ] as Array<[PaletteTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setPaletteTab(id)}
                className={`min-h-[30px] rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                  paletteTab === id
                    ? 'bg-white/[0.14] text-[#FAFAFA]'
                    : 'text-[#A1A1AA] hover:bg-white/[0.06] hover:text-[#FAFAFA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={history.length === 0}
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleUndo}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-white/[0.10] bg-white/[0.03] px-2 text-[11px] text-[#D4D4D8] transition-all duration-150 hover:bg-white/[0.08] active:scale-[0.96] disabled:opacity-35"
            >
              <Undo2 className="h-3 w-3" aria-hidden="true" />
              <span>Отменить</span>
            </button>
            <button
              type="button"
              disabled={!hasVisibleContent(tree)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClear}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-white/[0.10] bg-white/[0.03] px-2 text-[11px] text-[#D4D4D8] transition-all duration-150 hover:bg-white/[0.08] active:scale-[0.96] disabled:opacity-35"
            >
              <Eraser className="h-3 w-3" aria-hidden="true" />
              <span>Очистить</span>
            </button>
          </div>
        </div>

        {paletteTab === 'operators' && (
          <div className="flex flex-wrap gap-1.5">
            {OPERATOR_ITEMS.map((item) => (
              <button
                key={item.label}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertSymbol(item.insert)}
                className="inline-flex min-h-[32px] min-w-[34px] items-center justify-center rounded-md border border-white/[0.10] bg-[#07070B]/55 px-2 font-mono text-xs text-[#FAFAFA] transition-all duration-150 hover:border-white/[0.28] hover:bg-white/[0.09] active:scale-95"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {paletteTab === 'greek' && (
          <div className="flex flex-wrap gap-1.5">
            {GREEK_ITEMS.map((item) => (
              <button
                key={item.label}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertSymbol(item.insert)}
                className="inline-flex min-h-[32px] min-w-[34px] items-center justify-center rounded-md border border-white/[0.10] bg-[#07070B]/55 px-2 font-mono text-xs text-[#FAFAFA] transition-all duration-150 hover:border-white/[0.28] hover:bg-white/[0.09] active:scale-95"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {paletteTab === 'templates' && (
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {TEMPLATE_ITEMS.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleLoadTemplate(tpl.tex)}
                className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.10] bg-[#07070B]/55 px-3 py-2 text-left transition-all duration-150 hover:border-white/[0.28] hover:bg-white/[0.08] active:scale-[0.98]"
              >
                <span className="text-[11px] font-medium text-[#D4D4D8]">{tpl.label}</span>
                <span className="shrink-0 text-xs text-[#FAFAFA]">
                  <MathFormula tex={tpl.tex} displayMode={false} />
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Live KaTeX article preview strip */}
      <div className="rounded-xl border border-white/[0.10] bg-[#07070B]/48 px-3.5 py-2">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
            Как будет выглядеть в статье
          </span>
          {cleanTex && cleanTex !== value && (
            <span className="font-mono text-[10px] text-[#34D399]">синхронизировано</span>
          )}
        </div>
        {hasVisibleContent(tree) ? (
          <MathFormula tex={previewTex} displayMode={true} className={compact ? 'my-1.5' : 'my-2.5 text-lg'} />
        ) : (
          <p className="py-3 text-center text-xs text-[#52525B]">Здесь появится готовое отображение KaTeX</p>
        )}
      </div>

      {/* Collapsible raw LaTeX mode */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => setShowLatex((v) => !v)}
          className="inline-flex min-h-[30px] items-center gap-1 rounded-md px-2 font-mono text-[11px] text-[#A1A1AA] transition-colors hover:bg-white/[0.06] hover:text-[#FAFAFA]"
        >
          {showLatex ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{showLatex ? 'Скрыть код LaTeX' : 'Показать код LaTeX'}</span>
        </button>

        <div className="accordion-panel" data-open={showLatex ? 'true' : 'false'}>
          <div className="accordion-panel-inner">
            <textarea
              value={latexDraft}
              rows={2}
              tabIndex={showLatex ? 0 : -1}
              onChange={(e) => handleRawLatexChange(e.target.value)}
              placeholder="I = \frac{U}{R} (или /frac{U}{R} - исправится автоматически)"
              className="w-full resize-y rounded-lg border border-white/[0.10] bg-[#07070B]/55 px-3 py-2 font-mono text-xs leading-relaxed text-[#FAFAFA] outline-none placeholder:text-[#52525B] focus:border-white/[0.28]"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

interface VisualFormulaModalProps {
  isOpen: boolean;
  initialTex?: string;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: (normalizedTex: string) => void;
}

export const VisualFormulaModal: React.FC<VisualFormulaModalProps> = ({
  isOpen,
  initialTex = '',
  confirmLabel = 'Вставить в текст',
  onClose,
  onConfirm,
}) => {
  const [tex, setTex] = useState(initialTex);

  useEffect(() => {
    if (isOpen) {
      setTex(initialTex);
    }
  }, [isOpen, initialTex]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const normalized = normalizeUserTex(tex.trim());

  const handleConfirm = () => {
    if (!normalized) return;
    onConfirm(normalized);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Визуальный конструктор формул"
      onClick={onClose}
      className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-md sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-surface-in flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0B0B11]/88 shadow-[0_24px_80px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Sigma className="h-4 w-4 text-[#FAFAFA]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-sm font-semibold text-[#FAFAFA]">
                Конструктор формул
              </h2>
              <p className="text-[11px] text-[#A1A1AA]">
                Заполняйте ячейки дробей, степеней и корней прямо на холсте, как в Word
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть конструктор формул"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#A1A1AA] transition-all duration-150 hover:bg-white/[0.08] hover:text-[#FAFAFA] active:scale-[0.95]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-scroll flex-1 overflow-y-auto p-5">
          <VisualFormulaBuilder value={tex} onChange={setTex} defaultLatexOpen={false} />
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-medium text-[#E4E4E7] transition-all duration-150 hover:bg-white/[0.09] active:scale-[0.97]"
          >
            Отмена
          </button>
          <button
            type="button"
            disabled={!normalized}
            onClick={handleConfirm}
            className="min-h-[40px] rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B] transition-all duration-150 hover:bg-[#E4E4E7] active:scale-[0.97] disabled:opacity-40"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
