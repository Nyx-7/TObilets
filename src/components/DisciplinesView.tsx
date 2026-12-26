import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  LayoutGrid,
  ListTree,
  Pin,
  Search,
  X,
} from 'lucide-react';
import type { DisciplineMeta, DisciplineSection, LibraryFolder, SyncState } from '../types/exam';
import {
  formatDisciplineStats,
  getDisciplineDefaultSection,
} from '../data/disciplines';
import { APP_NAME } from '../config/brand';
import { usePinnedDisciplines } from '../hooks/usePinnedDisciplines';
import {
  computeFolderStats,
  formatCourseCountLabel,
  formatFolderCountLabel,
  getChildFolders,
  getDisciplineFolderPathLabels,
  getDisciplinesInFolder,
  getFolderById,
  getFolderPath,
} from '../utils/libraryTree';
import { sortDisciplinesWithPins } from '../utils/pinnedDisciplines';
import { normalizeForSearch } from '../utils/search';
import { OpenBookIcon } from './AnimatedIcons';
import { Footer } from './Footer';
import { LibraryFolderIcon } from './LibraryFolderIcon';

type LibraryViewMode = 'folders' | 'tree';

const LIBRARY_VIEW_MODE_KEY = 'studium_library_view_mode';

function readInitialViewMode(): LibraryViewMode {
  if (typeof window === 'undefined') return 'folders';
  try {
    const saved = window.localStorage.getItem(LIBRARY_VIEW_MODE_KEY);
    return saved === 'tree' ? 'tree' : 'folders';
  } catch {
    return 'folders';
  }
}

interface DisciplinesViewProps {
  disciplines: DisciplineMeta[];
  folders: LibraryFolder[];
  activeFolderId: string | null;
  syncId: string | null;
  syncState: SyncState;
  bgAnimationEnabled?: boolean;
  onGoHome: () => void;
  onOpenFolder: (folderId: string | null) => void;
  onOpenDiscipline: (disciplineId: string, section: DisciplineSection) => void;
  onOpenAbout: () => void;
  onOpenSync: () => void;
}

export const DisciplinesView: React.FC<DisciplinesViewProps> = ({
  disciplines,
  folders,
  activeFolderId,
  syncId,
  syncState,
  bgAnimationEnabled = true,
  onGoHome,
  onOpenFolder,
  onOpenDiscipline,
  onOpenAbout,
  onOpenSync,
}) => {
  const [query, setQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<LibraryViewMode>(() => readInitialViewMode());
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const folder of folders) {
      initial[folder.id] = folder.defaultExpanded !== false;
    }
    return initial;
  });

  const { pinnedIds, isPinned, togglePin } = usePinnedDisciplines();

  const handleChangeViewMode = (mode: LibraryViewMode) => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(LIBRARY_VIEW_MODE_KEY, mode);
    } catch {
      // ignore storage quota errors
    }
  };

  const activeDisciplines = useMemo(
    () => disciplines.filter((item) => item.status === 'active'),
    [disciplines],
  );

  const currentFolder = useMemo(
    () => getFolderById(folders, activeFolderId) ?? null,
    [folders, activeFolderId],
  );

  const breadcrumbs = useMemo(
    () => (currentFolder ? getFolderPath(folders, currentFolder.id) : []),
    [folders, currentFolder],
  );

  const parentFolderId = currentFolder?.parentId ?? null;

  const pinnedDisciplines = useMemo(() => {
    if (pinnedIds.length === 0) return [];
    const byId = new Map(activeDisciplines.map((d) => [d.id, d]));
    return pinnedIds
      .map((id) => byId.get(id))
      .filter((item): item is DisciplineMeta => Boolean(item));
  }, [activeDisciplines, pinnedIds]);

  const directFolders = useMemo(
    () => getChildFolders(folders, currentFolder?.id ?? null),
    [folders, currentFolder],
  );

  const directDisciplines = useMemo(
    () => sortDisciplinesWithPins(getDisciplinesInFolder(activeDisciplines, currentFolder?.id ?? null), pinnedIds),
    [activeDisciplines, currentFolder, pinnedIds],
  );

  const normalizedQuery = normalizeForSearch(query.trim());
  const isSearching = normalizedQuery.length > 0;

  const searchResults = useMemo(() => {
    if (!isSearching) {
      return { folders: [] as LibraryFolder[], disciplines: [] as DisciplineMeta[] };
    }
    const matchingFolders = folders.filter((folder) => {
      const pathText = getFolderPath(folders, folder.id)
        .map((f) => f.title)
        .join(' ');
      return (
        normalizeForSearch(folder.title).includes(normalizedQuery) ||
        normalizeForSearch(folder.badge ?? '').includes(normalizedQuery) ||
        normalizeForSearch(folder.description ?? '').includes(normalizedQuery) ||
        normalizeForSearch(pathText).includes(normalizedQuery)
      );
    });
    const matchingDisciplines = sortDisciplinesWithPins(
      activeDisciplines.filter((item) => {
        const folderPath = getDisciplineFolderPathLabels(folders, item.folderId).join(' ');
        return (
          normalizeForSearch(item.code).includes(normalizedQuery) ||
          normalizeForSearch(item.title).includes(normalizedQuery) ||
          normalizeForSearch(item.shortTitle).includes(normalizedQuery) ||
          normalizeForSearch(item.description).includes(normalizedQuery) ||
          normalizeForSearch(item.direction).includes(normalizedQuery) ||
          normalizeForSearch(folderPath).includes(normalizedQuery) ||
          (item.teacher ? normalizeForSearch(item.teacher).includes(normalizedQuery) : false)
        );
      }),
      pinnedIds,
    );
    return { folders: matchingFolders, disciplines: matchingDisciplines };
  }, [isSearching, folders, activeDisciplines, normalizedQuery, pinnedIds]);

  const toggleFolderExpanded = (folderId: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [folderId]: !(prev[folderId] ?? true),
    }));
  };

  const setAllExpanded = (value: boolean) => {
    const next: Record<string, boolean> = {};
    for (const folder of folders) {
      next[folder.id] = value;
    }
    setExpandedIds(next);
  };

  const renderCourseCard = (disc: DisciplineMeta, showFolderPath = false) => {
    const statsLabel = formatDisciplineStats(disc.stats);
    const pinned = isPinned(disc.id);
    const folderPathLabels = showFolderPath
      ? getDisciplineFolderPathLabels(folders, disc.folderId)
      : [];

    return (
      <article key={disc.id} className="relative h-full">
        <button
          type="button"
          onClick={() => onOpenDiscipline(disc.id, getDisciplineDefaultSection(disc))}
          className="spotlight-card obs-surface obs-surface-interactive group flex h-full w-full flex-col rounded-2xl p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.99] sm:p-5"
        >
          <div className="flex items-center justify-between gap-2 pr-10">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-white/[0.12] bg-white/[0.05] px-2.5 py-1 font-mono text-[11px] font-medium text-[#FAFAFA]">
              <OpenBookIcon
                className="h-3 w-3 shrink-0 text-[#A1A1AA] transition-colors duration-300 group-hover:text-[#FAFAFA]"
                aria-hidden={true}
              />
              <span>{disc.code}</span>
            </span>
            <span className="truncate text-[11px] text-[#71717A]">{disc.direction}</span>
          </div>

          <h3 className="font-display mt-3.5 text-lg leading-snug font-semibold text-[#FAFAFA] sm:text-xl">
            {disc.title}
          </h3>

          {folderPathLabels.length > 0 && (
            <p className="mt-1.5 inline-flex max-w-full items-center gap-1 truncate rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[11px] text-[#A1A1AA]">
              <Folder className="h-3 w-3 shrink-0 text-[#71717A]" aria-hidden="true" />
              <span className="truncate">{folderPathLabels.join(' / ')}</span>
            </p>
          )}

          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#A1A1AA]">
            {disc.description}
          </p>

          <div className="mt-auto flex items-end justify-between gap-3 border-t border-white/[0.07] pt-4">
            <div className="min-w-0 flex-1 space-y-0.5">
              {disc.teacher && (
                <p className="truncate text-xs text-[#71717A]">
                  <span className="text-[#D4D4D8]">{disc.teacher}</span>
                </p>
              )}
              {statsLabel && (
                <p className="truncate font-mono text-[11px] text-[#A1A1AA] tabular-nums">
                  {statsLabel}
                </p>
              )}
            </div>

            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#FAFAFA]">
              <span>Открыть</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => togglePin(disc.id)}
          aria-pressed={pinned}
          aria-label={pinned ? `Открепить ${disc.shortTitle}` : `Закрепить ${disc.shortTitle}`}
          title={pinned ? 'Открепить курс' : 'Закрепить курс'}
          className={`absolute top-4 right-4 z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
            pinned
              ? 'border-white/[0.18] bg-white/[0.10] text-[#FAFAFA]'
              : 'border-transparent bg-transparent text-[#52525B] hover:border-white/[0.10] hover:bg-white/[0.06] hover:text-[#D4D4D8]'
          }`}
        >
          <Pin
            className={`h-3.5 w-3.5 transition-transform duration-200 ${
              pinned ? 'rotate-45 fill-white/25' : ''
            }`}
            aria-hidden="true"
          />
        </button>
      </article>
    );
  };

  const renderFolderCard = (folder: LibraryFolder, showPath = false) => {
    const stats = computeFolderStats(folders, activeDisciplines, folder.id);
    const parentPath = showPath
      ? getFolderPath(folders, folder.parentId).map((f) => f.title).join(' / ')
      : '';
    const statParts: string[] = [];
    if (stats.totalFolders > 0) statParts.push(formatFolderCountLabel(stats.totalFolders));
    if (stats.totalDisciplines > 0) statParts.push(formatCourseCountLabel(stats.totalDisciplines));
    if (stats.totalMaterials > 0) statParts.push(`${stats.totalMaterials} мат.`);

    return (
      <button
        key={folder.id}
        type="button"
        onClick={() => onOpenFolder(folder.id)}
        className="spotlight-card obs-surface obs-surface-interactive group flex h-full w-full flex-col rounded-2xl p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.99] sm:p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.06] text-[#FAFAFA] transition-colors group-hover:border-white/[0.22] group-hover:bg-white/[0.10]">
            <LibraryFolderIcon icon={folder.icon} className="h-5 w-5" />
          </div>
          <div className="flex min-w-0 items-center gap-2">
            {folder.badge && (
              <span className="truncate rounded-md border border-white/[0.12] bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] font-medium tracking-wider text-[#D4D4D8] uppercase">
                {folder.badge}
              </span>
            )}
            <ChevronRight
              className="h-4 w-4 shrink-0 text-[#71717A] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#FAFAFA]"
              aria-hidden="true"
            />
          </div>
        </div>

        <h3 className="font-display mt-3.5 text-lg leading-snug font-semibold text-[#FAFAFA] sm:text-xl">
          {folder.title}
        </h3>

        {parentPath && (
          <p className="mt-1 truncate text-[11px] text-[#71717A]">{parentPath}</p>
        )}

        {folder.description && (
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#A1A1AA]">
            {folder.description}
          </p>
        )}

        {stats.previewTitles.length > 0 && (
          <p className="mt-3 line-clamp-1 text-xs text-[#71717A]">
            {stats.previewTitles.join(' · ')}
          </p>
        )}

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-white/[0.07] pt-3.5">
          <span className="truncate font-mono text-[11px] text-[#A1A1AA] tabular-nums">
            {statParts.length > 0 ? statParts.join(' · ') : 'Пустая папка'}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#FAFAFA]">
            <span>Открыть</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </span>
        </div>
      </button>
    );
  };

  const renderTreeBranch = (parentId: string | null, depth: number): React.ReactNode => {
    const childFolders = getChildFolders(folders, parentId);
    const childCourses = sortDisciplinesWithPins(
      getDisciplinesInFolder(activeDisciplines, parentId),
      pinnedIds,
    );

    if (childFolders.length === 0 && childCourses.length === 0) {
      return null;
    }

    return (
      <div className={depth > 0 ? 'ml-4 border-l border-white/[0.10] pl-3 sm:ml-5 sm:pl-4' : 'space-y-2'}>
        {childFolders.map((folder) => {
          const isExpanded = expandedIds[folder.id] ?? (folder.defaultExpanded !== false);
          const stats = computeFolderStats(folders, activeDisciplines, folder.id);
          return (
            <div key={folder.id} className="mb-2">
              <div className="group flex items-center gap-2 rounded-xl border border-white/[0.09] bg-white/[0.03] px-3 py-2.5 backdrop-blur-md transition-colors hover:border-white/[0.18] hover:bg-white/[0.055]">
                <button
                  type="button"
                  onClick={() => toggleFolderExpanded(folder.id)}
                  aria-expanded={isExpanded}
                  aria-label={`${isExpanded ? 'Свернуть' : 'Развернуть'} папку ${folder.title}`}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                >
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-200 ${
                      isExpanded ? '' : '-rotate-90'
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => toggleFolderExpanded(folder.id)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.10] bg-white/[0.05] text-[#FAFAFA]">
                    {isExpanded && (!folder.icon || folder.icon === 'folder') ? (
                      <FolderOpen className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <LibraryFolderIcon icon={folder.icon} className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display truncate text-sm font-semibold text-[#FAFAFA] sm:text-base">
                        {folder.title}
                      </span>
                      {folder.badge && (
                        <span className="rounded border border-white/[0.10] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1AA] uppercase">
                          {folder.badge}
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-[11px] text-[#71717A] tabular-nums">
                      {formatCourseCountLabel(stats.totalDisciplines)}
                      {stats.totalFolders > 0
                        ? ` · ${formatFolderCountLabel(stats.totalFolders)}`
                        : ''}
                      {stats.totalMaterials > 0 ? ` · ${stats.totalMaterials} мат.` : ''}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleChangeViewMode('folders');
                    onOpenFolder(folder.id);
                  }}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-white/[0.10] bg-white/[0.03] px-2.5 text-[11px] font-medium text-[#D4D4D8] transition-colors hover:border-white/[0.20] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                >
                  <span className="hidden sm:inline">Открыть</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div
                className="accordion-panel"
                data-open={isExpanded ? 'true' : 'false'}
              >
                <div className="accordion-inner">
                  <div className="pt-2">{renderTreeBranch(folder.id, depth + 1)}</div>
                </div>
              </div>
            </div>
          );
        })}

        {childCourses.length > 0 && (
          <div className="space-y-1.5">
            {childCourses.map((disc) => {
              const pinned = isPinned(disc.id);
              const statsLabel = formatDisciplineStats(disc.stats);
              return (
                <div
                  key={disc.id}
                  className="group flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5 transition-colors hover:border-white/[0.18] hover:bg-white/[0.05]"
                >
                  <button
                    type="button"
                    onClick={() => onOpenDiscipline(disc.id, getDisciplineDefaultSection(disc))}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-white/[0.10] bg-white/[0.05] px-2 py-1 font-mono text-[10px] font-medium text-[#FAFAFA] sm:text-[11px]">
                      <OpenBookIcon className="h-3 w-3 text-[#A1A1AA]" aria-hidden={true} />
                      <span>{disc.code}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[#FAFAFA]">
                        {disc.title}
                      </p>
                      <p className="truncate font-mono text-[11px] text-[#71717A] tabular-nums">
                        {[disc.teacher, statsLabel].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => togglePin(disc.id)}
                    aria-pressed={pinned}
                    aria-label={pinned ? `Открепить ${disc.shortTitle}` : `Закрепить ${disc.shortTitle}`}
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                      pinned
                        ? 'border-white/[0.18] bg-white/[0.10] text-[#FAFAFA]'
                        : 'border-transparent text-[#52525B] hover:border-white/[0.10] hover:bg-white/[0.06] hover:text-[#D4D4D8]'
                    }`}
                  >
                    <Pin
                      className={`h-3.5 w-3.5 ${pinned ? 'rotate-45 fill-white/25' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex w-full flex-1 flex-col justify-between pb-[58px] lg:pb-0">
      <div className="mx-auto w-full max-w-[1200px] flex-1 px-4 pt-6 pb-10 sm:px-6 md:pt-12 lg:pb-16">
        {/* Breadcrumbs */}
        <nav
          aria-label="Навигация"
          className="no-scrollbar flex items-center gap-1.5 overflow-x-auto text-xs whitespace-nowrap text-[#A1A1AA]"
        >
          <button
            type="button"
            onClick={onGoHome}
            className="shrink-0 transition-colors hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
          >
            {APP_NAME}
          </button>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#52525B]" aria-hidden="true" />
          {currentFolder ? (
            <button
              type="button"
              onClick={() => onOpenFolder(null)}
              className="shrink-0 transition-colors hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
            >
              Библиотека
            </button>
          ) : (
            <span className="shrink-0 text-[#FAFAFA]">Библиотека</span>
          )}
          {breadcrumbs.map((folder, index) => {
            const isLast = index === breadcrumbs.length - 1;
            return (
              <React.Fragment key={folder.id}>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#52525B]" aria-hidden="true" />
                {isLast ? (
                  <span className="shrink-0 text-[#FAFAFA]">{folder.title}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenFolder(folder.id)}
                    className="shrink-0 transition-colors hover:text-[#FAFAFA]"
                  >
                    {folder.title}
                  </button>
                )}
              </React.Fragment>
            );
          })}
        </nav>

        {/* Page Header */}
        <div className="mt-5 flex flex-col gap-5 border-b border-white/[0.08] pb-7 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0 max-w-2xl">
            {currentFolder && viewMode === 'folders' && !isSearching && (
              <div className="mb-3 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenFolder(parentFolderId)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.10] bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-white/[0.20] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Назад</span>
                </button>
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.12] bg-white/[0.05] text-[#FAFAFA]">
                  <LibraryFolderIcon icon={currentFolder.icon} className="h-4 w-4" />
                </span>
                {currentFolder.badge && (
                  <span className="rounded-md border border-white/[0.12] bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] font-medium tracking-wider text-[#D4D4D8] uppercase">
                    {currentFolder.badge}
                  </span>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="font-display text-3xl font-semibold tracking-[-0.025em] text-[#FAFAFA] sm:text-4xl">
                {currentFolder && viewMode === 'folders' && !isSearching
                  ? currentFolder.title
                  : 'Библиотека'}
              </h1>
              {!currentFolder && activeDisciplines.length > 0 && (
                <span className="font-mono text-xs text-[#71717A] tabular-nums">
                  {activeDisciplines.length}
                </span>
              )}
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
              {currentFolder && viewMode === 'folders' && !isSearching && currentFolder.description
                ? currentFolder.description
                : 'Папки, учебные курсы, конспекты, справочники и материалы для подготовки.'}
            </p>
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-center md:w-auto md:shrink-0">
            {/* Search input */}
            <div className="flex h-10 w-full items-center gap-2 rounded-xl border border-white/[0.11] bg-white/[0.035] px-3 backdrop-blur-md transition-colors focus-within:border-white/[0.24] focus-within:bg-white/[0.06] sm:w-[270px]">
              <Search className="h-4 w-4 shrink-0 text-[#71717A]" aria-hidden="true" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Поиск по Библиотеке..."
                aria-label="Поиск по всей Библиотеке"
                className="w-full min-w-0 bg-transparent text-xs text-[#FAFAFA] placeholder-[#71717A] focus:outline-none sm:text-sm"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Очистить поиск"
                  className="text-[#71717A] hover:text-[#FAFAFA]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Explorer / Tree view mode toggle */}
            <div
              role="group"
              aria-label="Режим отображения Библиотеки"
              className="inline-flex h-10 shrink-0 items-center self-start rounded-xl border border-white/[0.10] bg-white/[0.03] p-0.5 sm:self-auto"
            >
              <button
                type="button"
                onClick={() => handleChangeViewMode('folders')}
                aria-pressed={viewMode === 'folders'}
                className={`inline-flex h-full items-center gap-1.5 rounded-[10px] px-3 text-xs font-medium transition-colors ${
                  viewMode === 'folders'
                    ? 'bg-white/[0.13] text-[#FAFAFA] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Папки</span>
              </button>
              <button
                type="button"
                onClick={() => handleChangeViewMode('tree')}
                aria-pressed={viewMode === 'tree'}
                className={`inline-flex h-full items-center gap-1.5 rounded-[10px] px-3 text-xs font-medium transition-colors ${
                  viewMode === 'tree'
                    ? 'bg-white/[0.13] text-[#FAFAFA] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                <ListTree className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Дерево</span>
              </button>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="mt-8">
          {isSearching ? (
            searchResults.folders.length === 0 && searchResults.disciplines.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B0F]/65 px-6 py-12 text-center backdrop-blur-md">
                <p className="text-sm font-medium text-[#FAFAFA]">
                  По запросу «{query}» ничего не найдено
                </p>
                <p className="mt-1.5 text-xs text-[#A1A1AA]">
                  Попробуйте изменить запрос или очистить строку поиска.
                </p>
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="mt-4 inline-flex h-9 items-center justify-center rounded-lg border border-white/[0.12] bg-white/[0.05] px-4 text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.10]"
                >
                  Сбросить поиск
                </button>
              </div>
            ) : (
              <div className="space-y-8">
                {searchResults.folders.length > 0 && (
                  <section aria-label="Найденные папки">
                    <h2 className="mb-3 font-mono text-[11px] font-medium tracking-wider text-[#71717A] uppercase">
                      Папки · {searchResults.folders.length}
                    </h2>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {searchResults.folders.map((folder) => renderFolderCard(folder, true))}
                    </div>
                  </section>
                )}

                {searchResults.disciplines.length > 0 && (
                  <section aria-label="Найденные курсы и материалы">
                    <h2 className="mb-3 font-mono text-[11px] font-medium tracking-wider text-[#71717A] uppercase">
                      Курсы и материалы · {searchResults.disciplines.length}
                    </h2>
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                      {searchResults.disciplines.map((disc) => renderCourseCard(disc, true))}
                    </div>
                  </section>
                )}
              </div>
            )
          ) : viewMode === 'tree' ? (
            <div>
              {folders.length > 0 && (
                <div className="mb-4 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAllExpanded(true)}
                    className="rounded-lg border border-white/[0.10] bg-white/[0.03] px-3 py-1.5 text-[11px] font-medium text-[#D4D4D8] transition-colors hover:border-white/[0.20] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                  >
                    Развернуть всё
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllExpanded(false)}
                    className="rounded-lg border border-white/[0.10] bg-white/[0.03] px-3 py-1.5 text-[11px] font-medium text-[#D4D4D8] transition-colors hover:border-white/[0.20] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                  >
                    Свернуть всё
                  </button>
                </div>
              )}
              {renderTreeBranch(null, 0)}
            </div>
          ) : (
            <div className="space-y-8">
              {/* Pinned shelf in root explorer view */}
              {!currentFolder && pinnedDisciplines.length > 0 && (
                <section aria-label="Закреплённое">
                  <div className="mb-3 flex items-center gap-2">
                    <Pin className="h-3.5 w-3.5 rotate-45 text-[#A1A1AA]" aria-hidden="true" />
                    <h2 className="font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
                      Закреплённое
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {pinnedDisciplines.map((disc) => renderCourseCard(disc, true))}
                  </div>
                </section>
              )}

              {/* Direct subfolders */}
              {directFolders.length > 0 && (
                <section aria-label="Папки">
                  <h2 className="mb-3 font-mono text-[11px] font-medium tracking-wider text-[#71717A] uppercase">
                    {currentFolder ? 'Подпапки' : 'Папки'} · {directFolders.length}
                  </h2>
                  <div
                    className={
                      directFolders.length === 1
                        ? 'grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3'
                        : 'grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3'
                    }
                  >
                    {directFolders.map((folder) => renderFolderCard(folder, false))}
                  </div>
                </section>
              )}

              {/* Direct courses */}
              {directDisciplines.length > 0 && (
                <section aria-label="Курсы и материалы">
                  {(directFolders.length > 0 || (!currentFolder && pinnedDisciplines.length > 0)) && (
                    <h2 className="mb-3 font-mono text-[11px] font-medium tracking-wider text-[#71717A] uppercase">
                      {currentFolder ? 'Внутри папки' : 'В корне Библиотеки'} · {directDisciplines.length}
                    </h2>
                  )}
                  <div
                    className={
                      directDisciplines.length === 1
                        ? 'max-w-[540px]'
                        : 'grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3'
                    }
                  >
                    {directDisciplines.map((disc) => renderCourseCard(disc, false))}
                  </div>
                </section>
              )}

              {/* Empty folder state */}
              {directFolders.length === 0 && directDisciplines.length === 0 && (
                <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B0F]/65 px-6 py-12 text-center backdrop-blur-md">
                  <p className="text-sm font-medium text-[#FAFAFA]">В этой папке пока нет материалов</p>
                  <p className="mt-1.5 text-xs text-[#A1A1AA]">
                    Добавьте курсы или подпапки в Студии, либо вернитесь на уровень выше.
                  </p>
                  {currentFolder && (
                    <button
                      type="button"
                      onClick={() => onOpenFolder(parentFolderId)}
                      className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.05] px-4 text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.10]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Вернуться назад</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <Footer
        syncId={syncId}
        syncState={syncState}
        bgAnimationEnabled={bgAnimationEnabled}
        onOpenAbout={onOpenAbout}
        onOpenSync={onOpenSync}
      />
    </div>
  );
};
