import React, { useEffect, useMemo, useState } from 'react';
import { Archive, Loader2, RotateCcw, Search, Trash2, X } from 'lucide-react';
import type { StudioArchivedItem } from './studioApi';

interface ArchiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  disciplineLabel: string;
  items: StudioArchivedItem[];
  onRestore: (topicId: string) => Promise<void>;
  onDeletePermanent: (topicId: string) => Promise<void>;
  onClearAll: () => Promise<void>;
}

type KindFilter = 'all' | 'theme' | 'lecture' | 'practicum' | 'cheatsheet';

const KIND_LABELS: Record<string, string> = {
  theme: 'Тема',
  lecture: 'Лекция',
  practice: 'Практика',
  lab: 'Лаб.',
  cheatsheet: 'Шпаргалка',
};

const FILTER_TABS: Array<{ id: KindFilter; label: string }> = [
  { id: 'all', label: 'Все' },
  { id: 'theme', label: 'Темы' },
  { id: 'lecture', label: 'Лекции' },
  { id: 'practicum', label: 'Практикум' },
  { id: 'cheatsheet', label: 'Шпаргалки' },
];

function matchesKindFilter(kind: string, filter: KindFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'practicum') return kind === 'practice' || kind === 'lab';
  return kind === filter;
}

export const ArchiveModal: React.FC<ArchiveModalProps> = ({
  isOpen,
  onClose,
  disciplineLabel,
  items,
  onRestore,
  onDeletePermanent,
  onClearAll,
}) => {
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDeleteId(null);
    setConfirmClearAll(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !clearingAll && !busyId) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, clearingAll, busyId]);

  const counts = useMemo(() => {
    const map: Record<KindFilter, number> = {
      all: items.length,
      theme: 0,
      lecture: 0,
      practicum: 0,
      cheatsheet: 0,
    };
    for (const item of items) {
      const k = item.kind || 'theme';
      if (k === 'lecture') map.lecture += 1;
      else if (k === 'practice' || k === 'lab') map.practicum += 1;
      else if (k === 'cheatsheet') map.cheatsheet += 1;
      else map.theme += 1;
    }
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/ё/g, 'е');
    return items.filter((item) => {
      if (!matchesKindFilter(item.kind || 'theme', kindFilter)) return false;
      if (!q) return true;
      return `${item.id} ${item.title} ${item.section ?? ''} ${KIND_LABELS[item.kind] ?? item.kind}`
        .toLowerCase()
        .replace(/ё/g, 'е')
        .includes(q);
    });
  }, [items, search, kindFilter]);

  if (!isOpen) return null;

  const handleRestoreClick = async (id: string) => {
    setBusyId(id);
    setConfirmDeleteId(null);
    try {
      await onRestore(id);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteClick = async (id: string) => {
    setBusyId(id);
    try {
      await onDeletePermanent(id);
      setConfirmDeleteId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleClearAllClick = async () => {
    setClearingAll(true);
    try {
      await onClearAll();
      setConfirmClearAll(false);
    } finally {
      setClearingAll(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-archive-modal-title"
      className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-md sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget && !clearingAll && !busyId) {
          onClose();
        }
      }}
    >
      <div className="animate-surface-in flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0B0B11]/88 shadow-[0_24px_80px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.12] bg-white/[0.05] text-[#FAFAFA]">
              <Archive className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="studio-archive-modal-title"
                  className="font-display text-sm font-semibold text-[#FAFAFA] sm:text-base"
                >
                  Архив материалов
                </h2>
                <span className="rounded-md border border-white/[0.10] bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-[#D4D4D8] tabular-nums">
                  {items.length}
                </span>
              </div>
              {disciplineLabel && (
                <p className="truncate text-[11px] text-[#71717A]">{disciplineLabel}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {items.length > 0 && !confirmClearAll && (
              <button
                type="button"
                disabled={clearingAll || Boolean(busyId)}
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#F87171]/30 bg-[#F87171]/[0.06] px-2.5 text-[11px] font-medium text-[#FCA5A5] transition-all duration-150 hover:bg-[#F87171]/15 active:scale-[0.97] disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Очистить архив</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть архив"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.10] bg-white/[0.04] text-[#A1A1AA] transition-all duration-150 hover:bg-white/[0.10] hover:text-[#FAFAFA] active:scale-[0.95]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Inline clear-all confirm banner */}
        {confirmClearAll && items.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#F87171]/25 bg-[#F87171]/[0.07] px-4 py-2.5 sm:px-5">
            <p className="text-xs text-[#FECACA]">
              Удалить навсегда все материалы из архива ({items.length})? Это действие нельзя отменить.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={clearingAll}
                onClick={() => setConfirmClearAll(false)}
                className="min-h-[32px] rounded-lg border border-white/[0.14] bg-white/[0.05] px-2.5 text-[11px] text-[#E4E4E7] hover:bg-white/[0.10]"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={clearingAll}
                onClick={() => void handleClearAllClick()}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[#EF4444]/90 px-3 text-[11px] font-semibold text-white hover:bg-[#DC2626] disabled:opacity-50"
              >
                {clearingAll && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
                <span>{clearingAll ? 'Удаление...' : 'Да, очистить'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Search & kind filter bar */}
        {items.length > 0 && (
          <div className="space-y-2.5 border-b border-white/[0.08] bg-[#07070B]/45 px-4 py-3 sm:px-5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск в архиве по названию, ID или разделу..."
                className="min-h-[38px] w-full rounded-xl border border-white/[0.12] bg-[#07070B]/55 pr-3 pl-9 text-xs text-[#FAFAFA] outline-none placeholder:text-[#52525B] focus:border-white/[0.30]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {FILTER_TABS.map((tab) => {
                const active = kindFilter === tab.id;
                const count = counts[tab.id];
                if (tab.id !== 'all' && count === 0) return null;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setKindFilter(tab.id)}
                    className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-white/[0.25] bg-[#FAFAFA] text-[#09090B]'
                        : 'border-white/[0.08] bg-white/[0.03] text-[#A1A1AA] hover:bg-white/[0.08] hover:text-[#FAFAFA]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        active ? 'text-[#52525B]' : 'text-[#71717A]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* List */}
        <div className="space-scroll min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
              <Archive className="h-8 w-8 text-[#52525B]" aria-hidden="true" />
              <p className="text-sm font-medium text-[#D4D4D8]">Архив пуст</p>
              <p className="max-w-xs text-xs text-[#71717A]">
                Сюда попадают материалы, отправленные в архив из редактора. Отсюда их можно вернуть
                или удалить навсегда.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <p className="text-xs text-[#A1A1AA]">По вашему фильтру ничего не найдено</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setKindFilter('all');
                }}
                className="min-h-[34px] rounded-lg border border-white/[0.12] bg-white/[0.05] px-3 text-xs text-[#FAFAFA] hover:bg-white/[0.10]"
              >
                Сбросить фильтр
              </button>
            </div>
          ) : (
            <ul className="space-y-2">
              {filtered.map((item) => {
                const isBusy = busyId === item.id;
                const confirming = confirmDeleteId === item.id;
                const kindLabel = KIND_LABELS[item.kind] ?? item.kind;

                return (
                  <li
                    key={item.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      confirming
                        ? 'border-[#F87171]/35 bg-[#F87171]/[0.05]'
                        : 'border-white/[0.08] bg-white/[0.025] hover:border-white/[0.15]'
                    }`}
                  >
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded border border-white/[0.10] bg-white/[0.05] px-1.5 py-0.5 text-[10px] font-medium text-[#D4D4D8]">
                            {kindLabel}
                          </span>
                          {item.section && (
                            <span className="rounded border border-white/[0.08] bg-[#07070B]/55 px-1.5 py-0.5 text-[10px] text-[#A1A1AA]">
                              {item.section}
                            </span>
                          )}
                          <span className="font-mono text-[10px] text-[#71717A]">{item.id}</span>
                        </div>
                        <p className="line-clamp-2 text-sm font-medium leading-snug text-[#FAFAFA]">
                          {item.title}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center justify-end gap-1.5">
                        {confirming ? (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[34px] rounded-lg border border-white/[0.12] bg-white/[0.04] px-2.5 text-[11px] text-[#D4D4D8] hover:bg-white/[0.10]"
                            >
                              Отмена
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteClick(item.id)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#EF4444]/90 px-3 text-[11px] font-semibold text-white hover:bg-[#DC2626] disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                              ) : (
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>Навсегда</span>
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={isBusy || clearingAll}
                              onClick={() => void handleRestoreClick(item.id)}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.06] px-3 text-[11px] font-medium text-[#FAFAFA] transition-all duration-150 hover:bg-white/[0.14] active:scale-[0.97] disabled:opacity-45"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>Вернуть</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || clearingAll}
                              onClick={() => setConfirmDeleteId(item.id)}
                              title="Удалить материал навсегда"
                              aria-label={`Удалить навсегда: ${item.title}`}
                              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-white/[0.10] bg-white/[0.03] text-[#A1A1AA] transition-all duration-150 hover:border-[#F87171]/40 hover:bg-[#F87171]/12 hover:text-[#FCA5A5] active:scale-[0.95] disabled:opacity-45"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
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
