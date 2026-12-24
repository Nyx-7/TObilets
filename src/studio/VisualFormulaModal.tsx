import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eraser,
  Sigma,
  Undo2,
  X,
} from 'lucide-react';
import { MathFormula } from '../components/MathFormula';
import { formatSubscriptTex, normalizeUserTex } from '../utils/mathFormulaHelper';

type BuilderCardId = 'frac' | 'pow' | 'sub' | 'sqrt' | 'text';
type PaletteTab = 'signs' | 'greek' | 'templates';

const SIGN_ITEMS: Array<{ label: string; insert: string }> = [
  { label: '=', insert: ' = ' },
  { label: '+', insert: ' + ' },
  { label: '-', insert: ' - ' },
  { label: '·', insert: ' \\cdot ' },
  { label: '×', insert: ' \\times ' },
  { label: '±', insert: ' \\pm ' },
  { label: '≈', insert: ' \\approx ' },
  { label: '≠', insert: ' \\neq ' },
  { label: '≤', insert: ' \\le ' },
  { label: '≥', insert: ' \\ge ' },
  { label: '()', insert: '()' },
  { label: '→', insert: ' \\to ' },
  { label: '%', insert: '\\%' },
];

const GREEK_ITEMS: Array<{ label: string; insert: string }> = [
  { label: 'φ', insert: '\\varphi' },
  { label: 'Δ', insert: '\\Delta ' },
  { label: 'Ω', insert: '\\Omega' },
  { label: 'π', insert: '\\pi' },
  { label: 'α', insert: '\\alpha' },
  { label: 'β', insert: '\\beta' },
  { label: 'γ', insert: '\\gamma' },
  { label: 'ω', insert: '\\omega' },
  { label: 'λ', insert: '\\lambda' },
  { label: 'μ', insert: '\\mu' },
  { label: 'ρ', insert: '\\rho' },
  { label: 'η', insert: '\\eta' },
  { label: 'Σ', insert: '\\sum_{i=1}^{n} ' },
  { label: '∞', insert: '\\infty' },
];

const TEMPLATE_ITEMS: Array<{ label: string; tex: string }> = [
  { label: 'Закон Ома', tex: 'I = \\frac{U}{R}' },
  { label: 'Мощность', tex: 'P = U \\cdot I' },
  { label: 'Джоуль-Ленц', tex: 'Q = I^2 \\cdot R \\cdot t' },
  { label: 'Петля фаза-нуль', tex: 'Z_{\\text{пет}} = Z_{\\text{п}} + \\frac{Z_{\\text{т}}}{3}' },
  { label: 'Коэфф. трансформации', tex: 'K = \\frac{U_{\\text{вн}}}{U_{\\text{нн}}}' },
];

const BUILDER_CARDS: Array<{ id: BuilderCardId; title: string; hint: string }> = [
  { id: 'frac', title: 'Дробь', hint: 'a / b' },
  { id: 'pow', title: 'Степень', hint: 'a^n' },
  { id: 'sub', title: 'Индекс', hint: 'I_ном' },
  { id: 'sqrt', title: 'Корень', hint: '√x' },
  { id: 'text', title: 'Текст', hint: 'ед. изм.' },
];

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
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [activeCard, setActiveCard] = useState<BuilderCardId | null>(null);
  const [renderedCard, setRenderedCard] = useState<BuilderCardId | null>(null);
  const [paletteTab, setPaletteTab] = useState<PaletteTab>('signs');
  const [showLatex, setShowLatex] = useState(defaultLatexOpen);

  useEffect(() => {
    if (activeCard) {
      setRenderedCard(activeCard);
    }
  }, [activeCard]);

  // Builder card inputs
  const [fracNum, setFracNum] = useState('');
  const [fracDen, setFracDen] = useState('');
  const [powBase, setPowBase] = useState('');
  const [powExp, setPowExp] = useState('2');
  const [subBase, setSubBase] = useState('');
  const [subText, setSubText] = useState('');
  const [sqrtBody, setSqrtBody] = useState('');
  const [sqrtDeg, setSqrtDeg] = useState('');
  const [plainText, setPlainText] = useState('');

  const pushChange = (nextTex: string) => {
    setHistory((prev) => [...prev.slice(-19), value]);
    onChange(nextTex);
  };

  const insertAtCursor = (snippet: string, moveInsideParens = false) => {
    const el = textareaRef.current;
    if (!el || !showLatex) {
      pushChange(value ? `${value}${snippet}` : snippet);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const nextTex = value.slice(0, start) + snippet + value.slice(end);
    pushChange(nextTex);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = moveInsideParens ? start + 1 : start + snippet.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleUndoLast = () => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      onChange(last);
      return prev.slice(0, -1);
    });
  };

  const handleApplyCard = () => {
    let snippet = '';
    if (activeCard === 'frac') {
      snippet = `\\frac{${normalizeUserTex(fracNum.trim() || 'a')}}{${normalizeUserTex(fracDen.trim() || 'b')}}`;
      setFracNum('');
      setFracDen('');
    } else if (activeCard === 'pow') {
      const b = normalizeUserTex(powBase.trim() || 'a');
      const e = normalizeUserTex(powExp.trim() || '2');
      snippet = `{${b}}^{${e}}`;
      setPowBase('');
    } else if (activeCard === 'sub') {
      snippet = formatSubscriptTex(normalizeUserTex(subBase), subText);
      setSubBase('');
      setSubText('');
    } else if (activeCard === 'sqrt') {
      const body = normalizeUserTex(sqrtBody.trim() || 'x');
      const deg = sqrtDeg.trim();
      snippet = deg ? `\\sqrt[${deg}]{${body}}` : `\\sqrt{${body}}`;
      setSqrtBody('');
      setSqrtDeg('');
    } else if (activeCard === 'text') {
      const t = plainText.trim();
      if (!t) return;
      snippet = `\\text{${t}}`;
      setPlainText('');
    }
    if (snippet) {
      insertAtCursor(snippet);
      setActiveCard(null);
    }
  };

  const previewTex = normalizeUserTex(value);

  return (
    <div className="space-y-3">
      {/* Live KaTeX preview */}
      <div className="rounded-xl border border-white/[0.12] bg-gradient-to-b from-white/[0.05] to-[#07070B]/60 px-3 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
        <div className="flex items-center justify-between pt-1.5">
          <span className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
            Живое превью
          </span>
          {value && previewTex !== value && (
            <span className="font-mono text-[10px] text-[#34D399]">
              авто-исправлено
            </span>
          )}
        </div>
        {previewTex.trim() ? (
          <MathFormula
            tex={previewTex}
            displayMode={true}
            className={compact ? 'my-2 text-lg' : 'my-3 text-lg'}
          />
        ) : (
          <p className="py-5 text-center text-xs text-[#71717A]">
            Нажмите на карточку ниже (Дробь, Степень, Индекс) или выберите символ
          </p>
        )}
      </div>

      {/* Visual builder cards (no LaTeX knowledge needed) */}
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
        {BUILDER_CARDS.map((card) => {
          const active = activeCard === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setActiveCard(active ? null : card.id)}
              className={`spotlight-card flex min-h-[42px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition-all duration-150 hover:-translate-y-0.5 active:scale-95 ${
                active
                  ? 'border-[#FAFAFA] bg-[#FAFAFA] text-[#09090B]'
                  : 'border-white/[0.12] bg-white/[0.04] text-[#E4E4E7] hover:border-white/[0.26] hover:bg-white/[0.09]'
              }`}
            >
              <span className="text-[11px] font-semibold leading-tight">{card.title}</span>
              <span
                className={`font-mono text-[9px] leading-tight ${
                  active ? 'text-[#27272A]' : 'text-[#A1A1AA]'
                }`}
              >
                {card.hint}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active visual mini-form */}
      <div className="accordion-panel" data-open={activeCard ? 'true' : 'false'}>
        <div className="accordion-panel-inner">
          {renderedCard && (
            <div className="space-y-2.5 rounded-xl border border-white/[0.16] bg-[#101016]/70 p-3 backdrop-blur-md">
              {renderedCard === 'frac' && (
            <div className="mx-auto max-w-xs space-y-1.5">
              <input
                type="text"
                autoFocus
                value={fracNum}
                onChange={(e) => setFracNum(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleApplyCard())}
                placeholder="Верх (числитель), напр. U"
                className="min-h-[38px] w-full rounded-lg border border-white/[0.14] bg-[#07070B]/55 px-3 text-center text-xs text-[#FAFAFA] outline-none focus:border-white/[0.34]"
              />
              <div className="h-0.5 w-full rounded bg-[#FAFAFA]/70" aria-hidden="true" />
              <input
                type="text"
                value={fracDen}
                onChange={(e) => setFracDen(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleApplyCard())}
                placeholder="Низ (знаменатель), напр. R"
                className="min-h-[38px] w-full rounded-lg border border-white/[0.14] bg-[#07070B]/55 px-3 text-center text-xs text-[#FAFAFA] outline-none focus:border-white/[0.34]"
              />
            </div>
          )}

          {renderedCard === 'pow' && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                autoFocus={activeCard === 'pow'}
                value={powBase}
                onChange={(e) => setPowBase(e.target.value)}
                placeholder="Основание (I)"
                className="min-h-[38px] rounded-lg border border-white/[0.14] bg-[#07070B]/55 px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.34]"
              />
              <input
                type="text"
                value={powExp}
                onChange={(e) => setPowExp(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleApplyCard())}
                placeholder="Степень (2)"
                className="min-h-[38px] rounded-lg border border-white/[0.14] bg-[#07070B]/55 px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.34]"
              />
            </div>
          )}

          {renderedCard === 'sub' && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                autoFocus={activeCard === 'sub'}
                value={subBase}
                onChange={(e) => setSubBase(e.target.value)}
                placeholder="Буква (I)"
                className="min-h-[38px] rounded-lg border border-white/[0.14] bg-[#07070B]/55 px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.34]"
              />
              <input
                type="text"
                value={subText}
                onChange={(e) => setSubText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleApplyCard())}
                placeholder="Индекс (ном)"
                className="min-h-[38px] rounded-lg border border-white/[0.14] bg-[#07070B]/55 px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.34]"
              />
            </div>
          )}

          {renderedCard === 'sqrt' && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                autoFocus={activeCard === 'sqrt'}
                value={sqrtBody}
                onChange={(e) => setSqrtBody(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleApplyCard())}
                placeholder="Под корнем (3)"
                className="min-h-[38px] rounded-lg border border-white/[0.14] bg-[#07070B]/55 px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.34] sm:col-span-2"
              />
              <input
                type="text"
                value={sqrtDeg}
                onChange={(e) => setSqrtDeg(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleApplyCard())}
                placeholder="Степень корня (опц.)"
                className="min-h-[38px] rounded-lg border border-white/[0.14] bg-[#07070B]/55 px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.34]"
              />
            </div>
          )}

          {renderedCard === 'text' && (
            <input
              type="text"
              autoFocus={activeCard === 'text'}
              value={plainText}
              onChange={(e) => setPlainText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleApplyCard())}
              placeholder="Единица измерения или слово, напр. Ом, А, кВт"
              className="min-h-[38px] w-full rounded-lg border border-white/[0.14] bg-[#07070B]/55 px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.34]"
            />
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActiveCard(null)}
              className="min-h-[34px] rounded-lg border border-white/[0.12] px-3 text-xs text-[#A1A1AA] transition-all duration-150 hover:text-[#FAFAFA] active:scale-[0.97]"
            >
              Отмена
            </button>
            <button
              type="button"
              onClick={handleApplyCard}
              className="min-h-[34px] rounded-lg bg-[#FAFAFA] px-3.5 text-xs font-semibold text-[#09090B] transition-all duration-150 hover:bg-[#E4E4E7] active:scale-[0.97]"
            >
              Вставить
            </button>
          </div>
            </div>
          )}
        </div>
      </div>

      {/* 3-tab symbol palette */}
      <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-2.5">
        <div className="flex gap-1">
          {(
            [
              ['signs', 'Знаки'],
              ['greek', 'Греческие'],
              ['templates', 'Шаблоны'],
            ] as Array<[PaletteTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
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

        <div className="flex flex-wrap gap-1.5">
          {paletteTab === 'signs' &&
            SIGN_ITEMS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => insertAtCursor(item.insert, item.label === '()')}
                className="inline-flex min-h-[32px] min-w-[34px] items-center justify-center rounded-md border border-white/[0.10] bg-[#07070B]/55 px-2 font-mono text-xs text-[#FAFAFA] transition-all duration-150 hover:border-white/[0.28] hover:bg-white/[0.09] active:scale-95"
              >
                {item.label}
              </button>
            ))}

          {paletteTab === 'greek' &&
            GREEK_ITEMS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => insertAtCursor(item.insert)}
                className="inline-flex min-h-[32px] min-w-[34px] items-center justify-center rounded-md border border-white/[0.10] bg-[#07070B]/55 px-2 font-mono text-xs text-[#FAFAFA] transition-all duration-150 hover:border-white/[0.28] hover:bg-white/[0.09] active:scale-95"
              >
                {item.label}
              </button>
            ))}

          {paletteTab === 'templates' &&
            TEMPLATE_ITEMS.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => pushChange(tpl.tex)}
                className="inline-flex min-h-[32px] items-center justify-center rounded-md border border-white/[0.12] bg-[#07070B]/55 px-2.5 text-[11px] font-medium text-[#E4E4E7] transition-all duration-150 hover:border-white/[0.28] hover:bg-white/[0.09] hover:text-[#FAFAFA] active:scale-95"
              >
                {tpl.label}
              </button>
            ))}
        </div>
      </div>

      {/* Action bar + collapsible LaTeX code field */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowLatex((v) => !v)}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 font-mono text-[11px] text-[#A1A1AA] transition-colors hover:bg-white/[0.06] hover:text-[#FAFAFA]"
          >
            {showLatex ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Код LaTeX</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={history.length === 0}
              onClick={handleUndoLast}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-white/[0.10] bg-white/[0.03] px-2.5 text-[11px] text-[#D4D4D8] hover:bg-white/[0.08] disabled:opacity-35"
            >
              <Undo2 className="h-3 w-3" aria-hidden="true" />
              <span>Отменить</span>
            </button>
            <button
              type="button"
              disabled={!value}
              onClick={() => pushChange('')}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-white/[0.10] bg-white/[0.03] px-2.5 text-[11px] text-[#D4D4D8] hover:bg-white/[0.08] disabled:opacity-35"
            >
              <Eraser className="h-3 w-3" aria-hidden="true" />
              <span>Очистить</span>
            </button>
          </div>
        </div>

        <div className="accordion-panel" data-open={showLatex ? 'true' : 'false'}>
          <div className="accordion-panel-inner">
            <textarea
              ref={textareaRef}
              value={value}
              rows={2}
              tabIndex={showLatex ? 0 : -1}
              onChange={(e) => onChange(e.target.value)}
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
        className="animate-surface-in flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0B0B11]/88 shadow-[0_24px_80px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Sigma className="h-4 w-4 text-[#FAFAFA]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-sm font-semibold text-[#FAFAFA]">
                Конструктор формул
              </h2>
              <p className="text-[11px] text-[#A1A1AA]">
                Собирайте дроби, степени и индексы без знания LaTeX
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
