import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ContentHealthIssue, ContentHealthReport } from './contentHealth';

interface ContentHealthModalProps {
  isOpen: boolean;
  disciplineLabel: string;
  report: ContentHealthReport;
  onClose: () => void;
  onJumpToIssue: (issue: ContentHealthIssue) => void;
}

type FilterMode = 'all' | 'error' | 'warn';

export const ContentHealthModal: React.FC<ContentHealthModalProps> = ({
  isOpen,
  disciplineLabel,
  report,
  onClose,
  onJumpToIssue,
}) => {
  const [filter, setFilter] = useState<FilterMode>('all');

  const visibleIssues = useMemo(() => {
    if (filter === 'all') return report.issues;
    return report.issues.filter((item) => item.severity === filter);
  }, [report.issues, filter]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Здоровье базы материалов"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-palette-in flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0B0B10]/94 shadow-[0_24px_80px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#FAFAFA]" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-[#FAFAFA]">
                Здоровье базы
              </h2>
            </div>
            <p className="mt-0.5 truncate text-xs text-[#A1A1AA]">{disciplineLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть проверку базы"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.10] bg-white/[0.04] text-[#A1A1AA] transition-colors hover:bg-white/[0.10] hover:text-[#FAFAFA]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Summary & filter pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-white/[0.02] px-5 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', `Все (${report.issues.length})`],
                ['error', `Ошибки (${report.errorCount})`],
                ['warn', `Предупреждения (${report.warnCount})`],
              ] as Array<[FilterMode, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  filter === id
                    ? 'border-white/[0.24] bg-white/[0.12] text-[#FAFAFA]'
                    : 'border-white/[0.08] bg-white/[0.03] text-[#A1A1AA] hover:border-white/[0.18] hover:text-[#FAFAFA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {report.issues.length === 0 ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#34D399]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Всё чисто</span>
            </span>
          ) : (
            <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
              Нажмите на запись для перехода
            </span>
          )}
        </div>

        {/* Issues list */}
        <div className="space-scroll min-h-0 flex-1 overflow-y-auto p-4">
          {visibleIssues.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.02] px-6 py-12 text-center">
              <CheckCircle2 className="h-8 w-8 text-[#34D399]" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-[#FAFAFA]">
                {report.issues.length === 0
                  ? 'Проблем в этом курсе не найдено'
                  : 'В выбранном фильтре нет записей'}
              </p>
              <p className="mt-1 text-xs text-[#A1A1AA]">
                {report.issues.length === 0
                  ? 'Темы заполнены, билеты связаны корректно, формулы и изображения в порядке.'
                  : 'Переключитесь на вкладку «Все», чтобы увидеть полный отчёт.'}
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {visibleIssues.map((issue) => {
                const isError = issue.severity === 'error';
                return (
                  <li key={issue.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onJumpToIssue(issue);
                        onClose();
                      }}
                      className="group flex w-full items-start justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] px-3.5 py-3 text-left transition-colors hover:border-white/[0.20] hover:bg-white/[0.06]"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        {isError ? (
                          <AlertCircle
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#F87171]"
                            aria-hidden="true"
                          />
                        ) : (
                          <AlertTriangle
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#EAB308]"
                            aria-hidden="true"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded border border-white/[0.10] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1AA] uppercase">
                              {issue.targetType === 'topic' ? 'Материал' : 'Билет'}
                            </span>
                            <span className="truncate text-xs font-medium text-[#FAFAFA]">
                              {issue.targetLabel}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                            {issue.message}
                          </p>
                        </div>
                      </div>
                      <ArrowRight
                        className="mt-1 h-4 w-4 shrink-0 text-[#71717A] transition-transform group-hover:translate-x-0.5 group-hover:text-[#FAFAFA]"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
