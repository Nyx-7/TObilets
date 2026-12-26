import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Folder, Pin, Search, X } from 'lucide-react';
import type { DisciplineMeta, DisciplineSection, LibraryFolder } from '../types/exam';

import {
  formatDisciplineStats,
  getDisciplineDefaultSection,
  LIBRARY_FOLDERS,
} from '../data/disciplines';
import { useModalHistoryBack } from '../hooks/useModalHistoryBack';
import { usePinnedDisciplines } from '../hooks/usePinnedDisciplines';
import { useSwipeSheet } from '../hooks/useSwipeSheet';
import { getDisciplineFolderPathLabels } from '../utils/libraryTree';
import { sortDisciplinesWithPins } from '../utils/pinnedDisciplines';

interface DisciplinesMenuProps {
  isOpen: boolean;
  disciplines: DisciplineMeta[];
  folders?: LibraryFolder[];
  activeDisciplineId: string | null;
  onSelectDiscipline: (disciplineId: string, section: DisciplineSection) => void;
  onOpenCatalog: () => void;
  onClose: () => void;
  /** Optional anchor ref on desktop to ignore pointerdown on the trigger button itself */
  anchorRef?: React.RefObject<HTMLElement | null>;
}

const MAX_QUICK_ITEMS = 5;

/**
 * Monochrome glass Library selector:
 * - Desktop (md+): crisp floating dropdown panel (`w-[380px] max-w-md`)
 * - Mobile (< md): accessible full-width bottom-sheet portaled to document.body
 */
export const DisciplinesMenu: React.FC<DisciplinesMenuProps> = ({
  isOpen,
  disciplines,
  folders = LIBRARY_FOLDERS,
  activeDisciplineId,
  onSelectDiscipline,
  onOpenCatalog,
  onClose,
  anchorRef,
}) => {
  const [filterQuery, setFilterQuery] = useState<string>('');
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true,
  );
  const panelRef = useRef<HTMLDivElement>(null);
  const mobileSheetRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const syncViewport = () => setIsDesktop(mq.matches);
    syncViewport();
    mq.addEventListener('change', syncViewport);
    return () => mq.removeEventListener('change', syncViewport);
  }, []);

  useModalHistoryBack(isOpen, onClose, 'disciplines-menu');

  const mobileSheetSwipe = useSwipeSheet({
    isOpen: isOpen && !isDesktop,
    onClose,
    enabled: isOpen && !isDesktop,
  });

  const { pinnedIds, isPinned } = usePinnedDisciplines();

  const activeDisciplines = useMemo(
    () =>
      sortDisciplinesWithPins(
        disciplines.filter((d) => d.status === 'active'),
        pinnedIds,
      ),
    [disciplines, pinnedIds],
  );
  const showFilter = activeDisciplines.length > 3;

  const filteredDisciplines = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    const list = !q
      ? activeDisciplines
      : activeDisciplines.filter((d) => {
          const folderLabel = getDisciplineFolderPathLabels(folders, d.folderId).join(' / ');
          return (
            d.code.toLowerCase().includes(q) ||
            d.title.toLowerCase().includes(q) ||
            d.direction.toLowerCase().includes(q) ||
            folderLabel.toLowerCase().includes(q) ||
            (d.teacher && d.teacher.toLowerCase().includes(q))
          );
        });
    return list.slice(0, MAX_QUICK_ITEMS);
  }, [activeDisciplines, filterQuery, folders]);

  useEffect(() => {
    if (!isOpen) {
      setFilterQuery('');
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (anchorRef?.current && anchorRef.current.contains(target)) {
        return;
      }
      if (panelRef.current && panelRef.current.contains(target)) {
        return;
      }
      if (mobileSheetRef.current && mobileSheetRef.current.contains(target)) {
        return;
      }
      onCloseRef.current();
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    let focusRaf = 0;
    if (showFilter && isDesktop) {
      focusRaf = requestAnimationFrame(() => searchRef.current?.focus());
    }

    return () => {
      if (focusRaf) cancelAnimationFrame(focusRaf);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [isOpen, anchorRef, showFilter, isDesktop]);

  if (!isOpen) {
    return null;
  }

  const listContent = (
    <>
      {showFilter && (
        <div className="border-b border-white/[0.08] p-2.5">
          <div className="flex h-10 items-center gap-2 rounded-lg border border-white/[0.10] bg-white/[0.04] px-3">
            <Search className="h-4 w-4 shrink-0 text-[#71717A]" aria-hidden="true" />
            <input
              ref={searchRef}
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Найти курс или папку..."
              aria-label="Фильтр Библиотеки"
              className="w-full min-w-0 bg-transparent text-xs text-[#FAFAFA] placeholder-[#71717A] focus:outline-none sm:text-sm"
            />
            {filterQuery && (
              <button
                type="button"
                onClick={() => setFilterQuery('')}
                aria-label="Очистить фильтр"
                className="text-[#71717A] hover:text-[#FAFAFA]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      <div
        ref={mobileSheetSwipe.scrollBodyRef}
        className="space-scroll max-h-[60vh] overflow-y-auto p-1.5"
      >
        {filteredDisciplines.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-[#A1A1AA]">
            По запросу «{filterQuery}» ничего не найдено
          </p>
        ) : (
          <ul className="space-y-1">
            {filteredDisciplines.map((disc) => {
              const isCurrent = activeDisciplineId === disc.id;
              const pinned = isPinned(disc.id);
              const statsLabel = formatDisciplineStats(disc.stats);
              const folderPath = getDisciplineFolderPathLabels(folders, disc.folderId);
              return (
                <li key={disc.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDiscipline(disc.id, getDisciplineDefaultSection(disc));
                      onClose();
                    }}
                    className={`group relative flex min-h-[56px] w-full items-start justify-between gap-3 rounded-lg px-3.5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
                      isCurrent
                        ? 'bg-white/[0.08] text-[#FAFAFA]'
                        : 'text-[#E4E4E7] hover:bg-white/[0.055]'
                    }`}
                  >
                    {isCurrent && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2.5 bottom-2.5 left-0 w-[2px] rounded-full bg-[#FAFAFA]"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-medium text-[#FAFAFA]">
                          {disc.code}
                        </span>
                        {pinned && (
                          <Pin
                            className="h-3 w-3 rotate-45 text-[#A1A1AA]"
                            aria-label="Закреплено"
                          />
                        )}
                        {disc.teacher && (
                          <span className="text-[11px] text-[#71717A]">
                            {disc.teacher}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm leading-snug font-medium text-[#FAFAFA]">
                        {disc.title}
                      </p>
                      {folderPath.length > 0 && (
                        <p className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-[11px] text-[#71717A]">
                          <Folder className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                          <span className="truncate">{folderPath.join(' / ')}</span>
                        </p>
                      )}
                      {statsLabel && (
                        <p className="mt-1 font-mono text-[11px] text-[#A1A1AA] tabular-nums">
                          {statsLabel}
                        </p>
                      )}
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

      <div className="border-t border-white/[0.07] p-1.5">
        <button
          type="button"
          onClick={() => {
            onOpenCatalog();
            onClose();
          }}
          className="group flex h-10 w-full items-center justify-between rounded-lg px-3 text-xs font-medium text-[#E4E4E7] transition-colors hover:bg-white/[0.07] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
        >
          <span>Вся Библиотека</span>
          <ArrowRight
            className="h-3.5 w-3.5 text-[#A1A1AA] transition-transform group-hover:translate-x-0.5 group-hover:text-[#FAFAFA]"
            aria-hidden="true"
          />
        </button>
      </div>
    </>
  );

  const mobileSheet = (
    <div
      ref={mobileSheetSwipe.backdropRef}
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm md:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Выбор курса из Библиотеки"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          mobileSheetSwipe.handleAnimatedClose();
        }
      }}
    >
      <div
        ref={(el) => {
          mobileSheetRef.current = el;
          mobileSheetSwipe.sheetRef.current = el;
        }}
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up w-full overflow-hidden rounded-t-2xl border-t border-white/[0.14] bg-[#0B0B0F]/95 shadow-2xl backdrop-blur-2xl"
      >
        <div {...mobileSheetSwipe.dragHandleProps} className="group/handle">
          <div className="flex justify-center pt-2.5 pb-1" aria-hidden="true">
            <span className="h-1 w-9 rounded-full bg-white/20 transition-colors group-active/handle:bg-white/40" />
          </div>
          <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-2.5">
            <span className="font-display text-sm font-semibold text-[#FAFAFA]">
              Библиотека
            </span>
            <button
              type="button"
              onClick={mobileSheetSwipe.handleAnimatedClose}
              aria-label="Закрыть Библиотеку"
              className="group inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-white/[0.06] hover:text-[#FAFAFA]"
            >
              <X
                className="h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
        {listContent}
        <div className="h-[env(safe-area-inset-bottom,0px)]" />
      </div>
    </div>
  );

  if (isDesktop) {
    return (
      <div
        ref={panelRef}
        role="dialog"
        aria-label="Меню Библиотеки"
        className="animate-surface-in w-[380px] max-w-md overflow-hidden rounded-xl border border-white/[0.12] bg-[#0B0B0F]/96 shadow-2xl backdrop-blur-2xl md:absolute md:top-[calc(100%+8px)] md:left-0 md:z-50"
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] px-3.5 py-2.5">
          <span className="font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
            Библиотека
          </span>
          <span className="font-mono text-[10px] text-[#71717A] tabular-nums">
            {activeDisciplines.length}
          </span>
        </div>
        {listContent}
      </div>
    );
  }

  return typeof document !== 'undefined' ? createPortal(mobileSheet, document.body) : null;
};
