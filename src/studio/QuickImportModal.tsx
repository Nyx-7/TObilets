import React, { useEffect, useMemo, useState } from 'react';
import { FileCode2, Sparkles, X } from 'lucide-react';
import { parseImportedContent, type ImportResult } from './contentImporter';

interface QuickImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (result: ImportResult, mode: 'replace' | 'append') => void;
}

const FORMAT_LABELS: Record<ImportResult['format'], string> = {
  'json-topic': 'JSON (ExamTopic)',
  'json-blocks': 'JSON (ContentBlock[])',
  markdown: 'Markdown',
};

const SAMPLE_MARKDOWN_TEMPLATE = `# Закон Ома для участка цепи

Сила тока $I = \\frac{U}{R}$ прямо пропорциональна напряжению на участке и обратно пропорциональна его сопротивлению.

$$
P = U \\cdot I = I^2 \\cdot R
$$

## Основные величины
- Напряжение $U$ измеряется в вольтах (В)
- Сила тока $I$ измеряется в амперах (А)
- Сопротивление $R$ измеряется в омах (Ом)

| Величина | Обозначение | Единица |
| --- | --- | --- |
| Напряжение | U | В |
| Сила тока | I | А |
| Сопротивление | R | Ом |`;

export const QuickImportModal: React.FC<QuickImportModalProps> = ({
  isOpen,
  onClose,
  onApply,
}) => {
  const [rawText, setRawText] = useState('');
  const [mode, setMode] = useState<'replace' | 'append'>('append');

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

  const preview = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseImportedContent(rawText);
  }, [rawText]);

  if (!isOpen) return null;

  const handleApply = () => {
    if (!preview || preview.blocks.length === 0) return;
    onApply(preview, mode);
    setRawText('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Вставить от нейронки"
      onClick={onClose}
      className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-md sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-surface-in flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0B0B11]/88 shadow-[0_24px_80px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-[#FAFAFA]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-sm font-semibold text-[#FAFAFA]">
                Вставить от нейронки
              </h2>
              <p className="text-[11px] text-[#A1A1AA]">
                Поддерживаются JSON (ExamTopic / ContentBlock[]) и Markdown (#, ##, -, $$...$$)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно импорта"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#A1A1AA] transition-all duration-150 hover:bg-white/[0.08] hover:text-[#FAFAFA] active:scale-[0.95]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-scroll flex-1 space-y-4 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
              Вставьте текст, Markdown или JSON
            </span>
            <button
              type="button"
              onClick={() => setRawText(SAMPLE_MARKDOWN_TEMPLATE)}
              className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-2.5 text-[11px] font-medium text-[#E4E4E7] transition-all duration-150 hover:border-white/[0.24] hover:bg-white/[0.09] hover:text-[#FAFAFA] active:scale-[0.97]"
            >
              <FileCode2 className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
              <span>Вставить пример шаблона</span>
            </button>
          </div>

          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={10}
            autoFocus
            placeholder={'# Заголовок темы\n\nТекст абзаца...\n\n$$\nI = \\frac{U}{R}\n$$\n\n- Пункт 1\n- Пункт 2\n\nИли вставьте JSON-объект темы / массив блоков.'}
            className="w-full resize-y rounded-xl border border-white/[0.10] bg-[#07070B]/55 p-3.5 font-mono text-xs leading-relaxed text-[#FAFAFA] outline-none placeholder:text-[#52525B] focus:border-white/[0.30]"
          />

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-lg border border-white/[0.10] bg-[#07070B]/55 p-0.5">
              <button
                type="button"
                onClick={() => setMode('append')}
                className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors ${
                  mode === 'append'
                    ? 'bg-[#FAFAFA] text-[#09090B]'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                Добавить в конец
              </button>
              <button
                type="button"
                onClick={() => setMode('replace')}
                className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors ${
                  mode === 'replace'
                    ? 'bg-[#FAFAFA] text-[#09090B]'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                Заменить все блоки
              </button>
            </div>

            {preview && (
              <div className="flex items-center gap-2 font-mono text-[11px] text-[#A1A1AA]">
                <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{FORMAT_LABELS[preview.format]}</span>
                <span>·</span>
                <span className="text-[#FAFAFA]">блоков: {preview.blocks.length}</span>
              </div>
            )}
            </div>
            <p className="text-[11px] leading-relaxed text-[#A1A1AA]">
              {mode === 'append'
                ? 'Новые блоки добавятся снизу, текущий текст останется нетронутым.'
                : 'Текущие блоки материала будут полностью заменены новыми (и обновятся метаданные из JSON).'}
            </p>
          </div>

          {preview && preview.warnings.length > 0 && (
            <div className="space-y-1 rounded-lg border border-[#EAB308]/30 bg-[#EAB308]/10 px-3 py-2 text-xs text-[#FDE047]">
              {preview.warnings.map((w, idx) => (
                <p key={idx}>{w}</p>
              ))}
            </div>
          )}

          {preview?.topicMeta?.title && (
            <div className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs text-[#D4D4D8]">
              Найдены метаданные темы: <strong className="text-[#FAFAFA]">{preview.topicMeta.title}</strong>
              {mode === 'replace' ? ' (применятся к полям темы)' : ' (применятся в режиме замены)'}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/[0.08] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-medium text-[#E4E4E7] transition-all duration-150 hover:bg-white/[0.09] active:scale-[0.97]"
          >
            Отмена
          </button>
          <button
            type="button"
            disabled={!preview || preview.blocks.length === 0}
            onClick={handleApply}
            className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B] transition-all duration-150 hover:bg-[#E4E4E7] active:scale-[0.97] disabled:opacity-40"
          >
            Применить ({preview?.blocks.length ?? 0})
          </button>
        </div>
      </div>
    </div>
  );
};
