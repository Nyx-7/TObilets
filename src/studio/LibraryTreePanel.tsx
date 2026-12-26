import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  FolderOpen,
  FolderPlus,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { LibraryConfig, LibraryFolder, LibraryFolderIcon as LibraryFolderIconName } from '../types/exam';
import { LIBRARY_FOLDER_ICONS, LibraryFolderIcon } from '../components/LibraryFolderIcon';
import {
  canMoveFolder,
  formatCourseCountLabel,
  getChildFolders,
  getDescendantFolderIds,
  getFlattenedFolderOptions,
  getFolderById,
  getFolderPath,
  LIBRARY_FOLDER_ID_RE,
  normalizeParentId,
  removeFolderAndLiftChildren,
  sanitizeFolderIdSlug,
} from '../utils/libraryTree';
import type { StudioDisciplineSummary } from './studioApi';
import { StudioSelect } from './StudioSelect';

interface LibraryTreePanelProps {
  library: LibraryConfig;
  disciplines: StudioDisciplineSummary[];
  activeDisciplineId: string | null;
  saving?: boolean;
  onSaveLibrary: (next: LibraryConfig, successMessage?: string) => Promise<void>;
  onSelectDiscipline: (disciplineId: string) => void;
  onCreateCourseInFolder: (folderId: string | null) => void;
  mode: 'sidebar' | 'modal';
  onOpenFullModal?: () => void;
  onCloseModal?: () => void;
}

interface DragPayload {
  kind: 'folder' | 'course';
  id: string;
}

interface FolderEditorState {
  mode: 'create' | 'edit';
  originalId: string | null;
  id: string;
  idManuallyEdited: boolean;
  title: string;
  parentId: string | null;
  icon: LibraryFolderIconName;
  badge: string;
  description: string;
  defaultExpanded: boolean;
}

function getSummaryTotalMaterials(summary: StudioDisciplineSummary): number {
  const s = summary.stats;
  return s.topics + s.lectures + s.practices + s.labs + s.questions;
}

function computeStudioFolderCounts(
  folders: LibraryFolder[],
  itemFolders: Record<string, string | null>,
  disciplines: StudioDisciplineSummary[],
  folderId: string,
): { courses: number; materials: number } {
  const scope = new Set<string>([folderId, ...getDescendantFolderIds(folders, folderId)]);
  let courses = 0;
  let materials = 0;
  for (const d of disciplines) {
    const assigned = normalizeParentId(itemFolders[d.id]);
    if (assigned && scope.has(assigned)) {
      courses += 1;
      materials += getSummaryTotalMaterials(d);
    }
  }
  return { courses, materials };
}

export const LibraryTreePanel: React.FC<LibraryTreePanelProps> = ({
  library,
  disciplines,
  activeDisciplineId,
  saving = false,
  onSaveLibrary,
  onSelectDiscipline,
  onCreateCourseInFolder,
  mode,
  onOpenFullModal,
  onCloseModal,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const f of library.folders) {
      map[f.id] = f.defaultExpanded !== false;
    }
    return map;
  });
  const [dragging, setDragging] = useState<DragPayload | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [editor, setEditor] = useState<FolderEditorState | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<LibraryFolder | null>(null);

  const activeBranchIds = useMemo(() => {
    if (!activeDisciplineId) return new Set<string>();
    const assigned = library.itemFolders[activeDisciplineId];
    return new Set(getFolderPath(library.folders, assigned).map((f) => f.id));
  }, [activeDisciplineId, library]);

  useEffect(() => {
    if (mode !== 'modal') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      if (confirmDelete) {
        setConfirmDelete(null);
      } else if (editor) {
        setEditor(null);
        setEditorError(null);
      } else {
        onCloseModal?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, confirmDelete, editor, onCloseModal]);

  const toggleExpanded = (folderId: string) => {
    setExpanded((prev) => ({ ...prev, [folderId]: !(prev[folderId] ?? true) }));
  };

  const openCreateFolder = (parentId: string | null) => {
    setEditorError(null);
    setEditor({
      mode: 'create',
      originalId: null,
      id: '',
      idManuallyEdited: false,
      title: '',
      parentId,
      icon: 'folder',
      badge: '',
      description: '',
      defaultExpanded: true,
    });
  };

  const openEditFolder = (folder: LibraryFolder) => {
    setEditorError(null);
    setEditor({
      mode: 'edit',
      originalId: folder.id,
      id: folder.id,
      idManuallyEdited: true,
      title: folder.title,
      parentId: normalizeParentId(folder.parentId),
      icon: folder.icon ?? 'folder',
      badge: folder.badge ?? '',
      description: folder.description ?? '',
      defaultExpanded: folder.defaultExpanded !== false,
    });
  };

  const parentSelectOptions = useMemo(() => {
    if (!editor) return [];
    const excluded = new Set<string>();
    if (editor.mode === 'edit' && editor.originalId) {
      excluded.add(editor.originalId);
      for (const desc of getDescendantFolderIds(library.folders, editor.originalId)) {
        excluded.add(desc);
      }
    }
    const flattened = getFlattenedFolderOptions(library.folders, excluded);
    return [
      { value: '__root__', label: 'Корень Библиотеки', hint: 'верхний уровень' },
      ...flattened.map((opt) => ({
        value: opt.folder.id,
        label: `${'\u00A0'.repeat(opt.depth * 3)}${opt.depth > 0 ? '└ ' : ''}${opt.folder.title}`,
        badge: opt.folder.badge,
      })),
    ];
  }, [editor, library.folders]);

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor) return;
    const title = editor.title.trim();
    if (!title) {
      setEditorError('Введите название папки.');
      return;
    }
    const nextId = (editor.mode === 'edit' ? editor.originalId! : editor.id.trim() || sanitizeFolderIdSlug(title)).toLowerCase();
    if (!LIBRARY_FOLDER_ID_RE.test(nextId)) {
      setEditorError('ID должен содержать 2-48 символов: a-z, 0-9 или дефис.');
      return;
    }
    if (editor.mode === 'create' && library.folders.some((f) => f.id === nextId)) {
      setEditorError(`Папка с ID "${nextId}" уже существует.`);
      return;
    }

    const parentId = editor.parentId && editor.parentId !== '__root__' ? editor.parentId : null;
    if (editor.mode === 'edit' && !canMoveFolder(library.folders, nextId, parentId)) {
      setEditorError('Нельзя вложить папку саму в себя или в свою подпапку.');
      return;
    }

    let nextFolders: LibraryFolder[];
    if (editor.mode === 'create') {
      const siblings = getChildFolders(library.folders, parentId);
      const nextOrder = siblings.reduce((max, s) => Math.max(max, s.order), 0) + 1;
      const created: LibraryFolder = {
        id: nextId,
        title,
        parentId,
        icon: editor.icon,
        order: nextOrder,
        defaultExpanded: editor.defaultExpanded,
        ...(editor.badge.trim() ? { badge: editor.badge.trim().slice(0, 32) } : {}),
        ...(editor.description.trim() ? { description: editor.description.trim().slice(0, 300) } : {}),
      };
      nextFolders = [...library.folders, created];
    } else {
      nextFolders = library.folders.map((folder) => {
        if (folder.id !== nextId) return folder;
        const updated: LibraryFolder = {
          id: folder.id,
          title,
          parentId,
          icon: editor.icon,
          order: folder.order,
          defaultExpanded: editor.defaultExpanded,
          ...(editor.badge.trim() ? { badge: editor.badge.trim().slice(0, 32) } : {}),
          ...(editor.description.trim() ? { description: editor.description.trim().slice(0, 300) } : {}),
        };
        return updated;
      });
    }

    try {
      await onSaveLibrary(
        {
          schemaVersion: 1,
          folders: nextFolders,
          itemFolders: library.itemFolders,
        },
        editor.mode === 'create' ? `Папка «${title}» создана.` : `Папка «${title}» обновлена.`,
      );
      if (parentId) {
        setExpanded((prev) => ({ ...prev, [parentId]: true }));
      }
      setExpanded((prev) => ({ ...prev, [nextId]: true }));
      setEditor(null);
      setEditorError(null);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Не удалось сохранить папку.');
    }
  };

  const handleReorderFolder = async (folder: LibraryFolder, direction: -1 | 1) => {
    const siblings = getChildFolders(library.folders, folder.parentId);
    const idx = siblings.findIndex((s) => s.id === folder.id);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return;

    const reordered = [...siblings];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);

    const orderMap = new Map(reordered.map((item, i) => [item.id, i + 1]));
    const nextFolders = library.folders.map((item) =>
      orderMap.has(item.id) ? { ...item, order: orderMap.get(item.id)! } : item,
    );

    await onSaveLibrary({
      schemaVersion: 1,
      folders: nextFolders,
      itemFolders: library.itemFolders,
    });
  };

  const handleDropOnFolder = async (targetFolderId: string | null) => {
    setDropTarget(null);
    if (!dragging) return;
    const payload = dragging;
    setDragging(null);

    if (payload.kind === 'course') {
      const currentAssigned = normalizeParentId(library.itemFolders[payload.id]);
      if (currentAssigned === targetFolderId) return;
      await onSaveLibrary(
        {
          schemaVersion: 1,
          folders: library.folders,
          itemFolders: {
            ...library.itemFolders,
            [payload.id]: targetFolderId,
          },
        },
        targetFolderId
          ? `Курс перенесён в «${getFolderById(library.folders, targetFolderId)?.title ?? targetFolderId}».`
          : 'Курс перенесён в корень Библиотеки.',
      );
      if (targetFolderId) {
        setExpanded((prev) => ({ ...prev, [targetFolderId]: true }));
      }
      return;
    }

    if (!canMoveFolder(library.folders, payload.id, targetFolderId)) {
      return;
    }
    const source = getFolderById(library.folders, payload.id);
    if (!source || normalizeParentId(source.parentId) === targetFolderId) return;
    const siblings = getChildFolders(library.folders, targetFolderId);
    const nextOrder = siblings.reduce((max, s) => Math.max(max, s.order), 0) + 1;
    const nextFolders = library.folders.map((f) =>
      f.id === payload.id ? { ...f, parentId: targetFolderId, order: nextOrder } : f,
    );
    await onSaveLibrary(
      {
        schemaVersion: 1,
        folders: nextFolders,
        itemFolders: library.itemFolders,
      },
      `Папка «${source.title}» перемещена.`,
    );
    if (targetFolderId) {
      setExpanded((prev) => ({ ...prev, [targetFolderId]: true }));
    }
  };

  const handleConfirmDeleteFolder = async () => {
    if (!confirmDelete) return;
    const next = removeFolderAndLiftChildren(library, confirmDelete.id);
    const removedTitle = confirmDelete.title;
    setConfirmDelete(null);
    await onSaveLibrary(next, `Папка «${removedTitle}» удалена. Содержимое поднято на уровень выше.`);
  };

  const deleteImpact = useMemo(() => {
    if (!confirmDelete) return { childFolders: 0, childCourses: 0 };
    const childFolders = getChildFolders(library.folders, confirmDelete.id).length;
    const childCourses = disciplines.filter(
      (d) => normalizeParentId(library.itemFolders[d.id]) === confirmDelete.id,
    ).length;
    return { childFolders, childCourses };
  }, [confirmDelete, library, disciplines]);

  const renderBranch = (parentId: string | null, depth: number): React.ReactNode => {
    const childFolders = getChildFolders(library.folders, parentId);
    const childCourses = disciplines.filter(
      (d) => normalizeParentId(library.itemFolders[d.id]) === normalizeParentId(parentId),
    );

    if (childFolders.length === 0 && childCourses.length === 0) {
      return null;
    }

    return (
      <div className={depth > 0 ? 'ml-3 border-l border-white/[0.10] pl-2' : 'space-y-1'}>
        {childFolders.map((folder, index) => {
          const isOpen = expanded[folder.id] ?? (folder.defaultExpanded !== false);
          const isInActiveBranch = activeBranchIds.has(folder.id);
          const isDropHere = dropTarget === folder.id;
          const counts = computeStudioFolderCounts(
            library.folders,
            library.itemFolders,
            disciplines,
            folder.id,
          );
          const canMoveUp = index > 0;
          const canMoveDown = index < childFolders.length - 1;

          return (
            <div key={folder.id} className="mb-1">
              <div
                draggable
                onDragStart={(e) => {
                  e.stopPropagation();
                  setDragging({ kind: 'folder', id: folder.id });
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', `folder:${folder.id}`);
                }}
                onDragEnd={() => {
                  setDragging(null);
                  setDropTarget(null);
                }}
                onDragOver={(e) => {
                  if (!dragging) return;
                  if (dragging.kind === 'folder' && !canMoveFolder(library.folders, dragging.id, folder.id)) {
                    return;
                  }
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dropTarget !== folder.id) setDropTarget(folder.id);
                }}
                onDragLeave={() => {
                  if (dropTarget === folder.id) setDropTarget(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  void handleDropOnFolder(folder.id);
                }}
                className={`group flex items-center gap-1 rounded-lg border px-1.5 py-1.5 transition-colors ${
                  isDropHere
                    ? 'border-[#FAFAFA]/70 bg-white/[0.14]'
                    : isInActiveBranch
                      ? 'border-white/[0.16] bg-white/[0.06]'
                      : 'border-white/[0.06] bg-white/[0.02] hover:border-white/[0.14] hover:bg-white/[0.05]'
                }`}
              >
                <GripVertical
                  className="h-3.5 w-3.5 shrink-0 cursor-grab text-[#52525B] active:cursor-grabbing"
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={() => toggleExpanded(folder.id)}
                  aria-expanded={isOpen}
                  aria-label={`${isOpen ? 'Свернуть' : 'Развернуть'} ${folder.title}`}
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[#A1A1AA] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${isOpen ? '' : '-rotate-90'}`}
                    aria-hidden="true"
                  />
                </button>
                <LibraryFolderIcon icon={folder.icon} className="h-3.5 w-3.5 shrink-0 text-[#FAFAFA]" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-medium text-[#FAFAFA]">{folder.title}</span>
                    {mode === 'modal' && folder.badge && (
                      <span className="shrink-0 rounded border border-white/[0.10] bg-white/[0.04] px-1 py-0.5 font-mono text-[9px] text-[#A1A1AA] uppercase">
                        {folder.badge}
                      </span>
                    )}
                  </div>
                  {mode === 'modal' && (
                    <p className="font-mono text-[10px] text-[#71717A] tabular-nums">
                      {formatCourseCountLabel(counts.courses)} · {counts.materials} мат.
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className={`flex shrink-0 items-center gap-0.5 ${mode === 'sidebar' ? 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100' : ''}`}>
                  <button
                    type="button"
                    disabled={saving || !canMoveUp}
                    onClick={() => void handleReorderFolder(folder, -1)}
                    title="Выше"
                    aria-label={`Поднять ${folder.title}`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded text-[#A1A1AA] hover:bg-white/[0.08] hover:text-[#FAFAFA] disabled:opacity-25"
                  >
                    <ArrowUp className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={saving || !canMoveDown}
                    onClick={() => void handleReorderFolder(folder, 1)}
                    title="Ниже"
                    aria-label={`Опустить ${folder.title}`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded text-[#A1A1AA] hover:bg-white/[0.08] hover:text-[#FAFAFA] disabled:opacity-25"
                  >
                    <ArrowDown className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openCreateFolder(folder.id)}
                    title="Добавить подпапку"
                    aria-label={`Добавить подпапку в ${folder.title}`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded text-[#A1A1AA] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                  >
                    <FolderPlus className="h-3 w-3" aria-hidden="true" />
                  </button>
                  {mode === 'modal' && (
                    <button
                      type="button"
                      onClick={() => onCreateCourseInFolder(folder.id)}
                      title="Новый курс здесь"
                      aria-label={`Создать курс в ${folder.title}`}
                      className="inline-flex h-6 w-6 items-center justify-center rounded text-[#A1A1AA] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditFolder(folder)}
                    title="Изменить папку"
                    aria-label={`Изменить папку ${folder.title}`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded text-[#A1A1AA] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(folder)}
                    title="Удалить папку"
                    aria-label={`Удалить папку ${folder.title}`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded text-[#A1A1AA] hover:bg-[#F87171]/15 hover:text-[#FCA5A5]"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="pt-1">{renderBranch(folder.id, depth + 1)}</div>
              )}
            </div>
          );
        })}

        {childCourses.length > 0 && (
          <div className="space-y-0.5">
            {childCourses.map((disc) => {
              const isActive = disc.id === activeDisciplineId;
              return (
                <div
                  key={disc.id}
                  draggable
                  onDragStart={(e) => {
                    e.stopPropagation();
                    setDragging({ kind: 'course', id: disc.id });
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', `course:${disc.id}`);
                  }}
                  onDragEnd={() => {
                    setDragging(null);
                    setDropTarget(null);
                  }}
                  className={`flex items-center gap-1 rounded-lg border px-1.5 py-1 transition-colors ${
                    isActive
                      ? 'border-white/[0.20] bg-white/[0.10] text-[#FAFAFA]'
                      : 'border-transparent text-[#D4D4D8] hover:border-white/[0.08] hover:bg-white/[0.04]'
                  }`}
                >
                  <GripVertical
                    className="h-3 w-3 shrink-0 cursor-grab text-[#52525B] active:cursor-grabbing"
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDiscipline(disc.id);
                      if (mode === 'modal' && onCloseModal) onCloseModal();
                    }}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    <span className="shrink-0 rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9px] text-[#E4E4E7]">
                      {disc.code}
                    </span>
                    <span className="truncate text-[11px] font-medium">
                      {disc.shortTitle || disc.title}
                    </span>
                  </button>
                  {mode === 'modal' && (
                    <span className="shrink-0 font-mono text-[10px] text-[#71717A] tabular-nums">
                      {getSummaryTotalMaterials(disc)} мат.
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const treeContent = (
    <div className="space-y-2">
      {/* Root drop zone */}
      <div
        onDragOver={(e) => {
          if (!dragging) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dropTarget !== '__root__') setDropTarget('__root__');
        }}
        onDragLeave={() => {
          if (dropTarget === '__root__') setDropTarget(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          void handleDropOnFolder(null);
        }}
        className={`flex items-center justify-between gap-2 rounded-lg border border-dashed px-2.5 py-1.5 text-[11px] transition-colors ${
          dropTarget === '__root__'
            ? 'border-[#FAFAFA]/70 bg-white/[0.12] text-[#FAFAFA]'
            : 'border-white/[0.10] bg-white/[0.02] text-[#71717A]'
        }`}
      >
        <span className="inline-flex items-center gap-1.5 truncate">
          <FolderOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">Корень Библиотеки</span>
        </span>
        <button
          type="button"
          onClick={() => openCreateFolder(null)}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/[0.10] bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-[#E4E4E7] hover:bg-white/[0.10]"
        >
          <FolderPlus className="h-3 w-3" aria-hidden="true" />
          <span>Папка</span>
        </button>
      </div>

      {library.folders.length === 0 && disciplines.length === 0 ? (
        <p className="py-4 text-center text-xs text-[#71717A]">
          Папок пока нет. Создайте первую папку выше.
        </p>
      ) : (
        renderBranch(null, 0)
      )}
    </div>
  );

  const subModals = (
    <>
      {editor && (
        <div
          className="animate-backdrop-in fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={editor.mode === 'create' ? 'Новая папка Библиотеки' : 'Редактирование папки'}
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditor(null);
          }}
        >
          <form
            onSubmit={handleSaveEditor}
            className="animate-palette-in w-full max-w-md space-y-3 rounded-2xl border border-white/[0.14] bg-[#0B0B10]/96 p-5 shadow-2xl backdrop-blur-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-[#FAFAFA]">
                {editor.mode === 'create' ? 'Новая папка' : 'Редактировать папку'}
              </h3>
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                Название
              </label>
              <input
                type="text"
                required
                value={editor.title}
                onChange={(e) => {
                  const title = e.target.value;
                  setEditor((prev) =>
                    prev
                      ? {
                          ...prev,
                          title,
                          id:
                            prev.mode === 'create' && !prev.idManuallyEdited
                              ? sanitizeFolderIdSlug(title)
                              : prev.id,
                        }
                      : prev,
                  );
                }}
                placeholder="Напр. Специальность · Электроэнергетика"
                className="min-h-[38px] w-full rounded-lg border border-white/[0.12] bg-[#07070B]/60 px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                  ID (slug)
                </label>
                <input
                  type="text"
                  required
                  disabled={editor.mode === 'edit'}
                  value={editor.id}
                  onChange={(e) =>
                    setEditor((prev) =>
                      prev ? { ...prev, id: e.target.value, idManuallyEdited: true } : prev,
                    )
                  }
                  placeholder="ucheba-electro"
                  className="min-h-[38px] w-full rounded-lg border border-white/[0.12] bg-[#07070B]/60 px-3 font-mono text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28] disabled:opacity-50"
                />
              </div>
              <div className="space-y-1">
                <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                  Бейдж (необяз.)
                </label>
                <input
                  type="text"
                  value={editor.badge}
                  maxLength={32}
                  onChange={(e) =>
                    setEditor((prev) => (prev ? { ...prev, badge: e.target.value } : prev))
                  }
                  placeholder="Учёба / Хобби"
                  className="min-h-[38px] w-full rounded-lg border border-white/[0.12] bg-[#07070B]/60 px-3 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                Родительская папка
              </label>
              <StudioSelect
                ariaLabel="Родительская папка"
                value={editor.parentId ?? '__root__'}
                onChange={(val) =>
                  setEditor((prev) =>
                    prev ? { ...prev, parentId: val === '__root__' ? null : val } : prev,
                  )
                }
                options={parentSelectOptions}
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                Иконка
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {LIBRARY_FOLDER_ICONS.map((opt) => {
                  const selected = editor.icon === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setEditor((prev) => (prev ? { ...prev, icon: opt.id } : prev))
                      }
                      title={opt.label}
                      className={`flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-[10px] transition-colors ${
                        selected
                          ? 'border-white/[0.35] bg-white/[0.14] text-[#FAFAFA]'
                          : 'border-white/[0.08] bg-white/[0.03] text-[#A1A1AA] hover:border-white/[0.18] hover:text-[#FAFAFA]'
                      }`}
                    >
                      <LibraryFolderIcon icon={opt.id} className="h-4 w-4" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                Описание (необяз.)
              </label>
              <textarea
                rows={2}
                value={editor.description}
                maxLength={300}
                onChange={(e) =>
                  setEditor((prev) => (prev ? { ...prev, description: e.target.value } : prev))
                }
                placeholder="Краткое описание папки в Библиотеке"
                className="w-full rounded-lg border border-white/[0.12] bg-[#07070B]/60 p-2.5 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#E4E4E7]">
              <input
                type="checkbox"
                checked={editor.defaultExpanded}
                onChange={(e) =>
                  setEditor((prev) =>
                    prev ? { ...prev, defaultExpanded: e.target.checked } : prev,
                  )
                }
                className="h-4 w-4 accent-[#FAFAFA]"
              />
              <span>Раскрыта по умолчанию в режиме «Дерево»</span>
            </label>

            {editorError && <p className="text-xs text-[#F87171]">{editorError}</p>}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="min-h-[36px] rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 text-xs text-[#D4D4D8] hover:bg-white/[0.08]"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[36px] rounded-lg bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B] hover:bg-[#E4E4E7] disabled:opacity-50"
              >
                {editor.mode === 'create' ? 'Создать' : 'Сохранить'}
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmDelete && (
        <div
          className="animate-backdrop-in fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Удаление папки Библиотеки"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmDelete(null);
          }}
        >
          <div className="animate-palette-in w-full max-w-sm space-y-4 rounded-2xl border border-[#F87171]/30 bg-[#0B0B10]/96 p-5 shadow-2xl backdrop-blur-2xl">
            <h3 className="font-display text-sm font-semibold text-[#FECACA]">
              Удалить папку «{confirmDelete.title}»?
            </h3>
            <p className="text-xs leading-relaxed text-[#A1A1AA]">
              Файлы курсов и материалы НЕ удаляются. Вложенные подпапки ({deleteImpact.childFolders})
              и курсы ({deleteImpact.childCourses}) будут безопасно подняты на уровень выше.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="min-h-[36px] rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 text-xs text-[#D4D4D8] hover:bg-white/[0.08]"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleConfirmDeleteFolder()}
                className="min-h-[36px] rounded-lg border border-[#F87171]/40 bg-[#F87171]/20 px-4 text-xs font-semibold text-[#FECACA] hover:bg-[#F87171]/30 disabled:opacity-50"
              >
                Удалить папку
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  if (mode === 'sidebar') {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-medium tracking-wider text-[#71717A] uppercase">
            Дерево Библиотеки
          </span>
          {onOpenFullModal && (
            <button
              type="button"
              onClick={onOpenFullModal}
              className="rounded-md border border-white/[0.10] bg-white/[0.03] px-2 py-0.5 text-[10px] font-medium text-[#D4D4D8] hover:border-white/[0.20] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
            >
              На весь экран
            </button>
          )}
        </div>
        <div className="space-scroll max-h-[220px] overflow-y-auto pr-0.5">
          {treeContent}
        </div>
        {subModals}
      </div>
    );
  }

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Управление деревом Библиотеки"
      onClick={(e) => {
        if (e.target === e.currentTarget && onCloseModal) onCloseModal();
      }}
    >
      <div className="animate-palette-in flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0B0B10]/94 shadow-[0_24px_80px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#FAFAFA]">
              Дерево Библиотеки
            </h2>
            <p className="mt-0.5 text-xs text-[#A1A1AA]">
              Перетаскивайте папки и курсы мышью или используйте кнопки ↑ / ↓ для сортировки.
            </p>
          </div>
          {onCloseModal && (
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="Закрыть управление деревом"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.10] bg-white/[0.04] text-[#A1A1AA] hover:bg-white/[0.10] hover:text-[#FAFAFA]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="space-scroll min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {treeContent}
        </div>
      </div>
      {subModals}
    </div>
  );
};
