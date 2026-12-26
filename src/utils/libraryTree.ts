import type { DisciplineMeta, LibraryConfig, LibraryFolder } from '../types/exam';

export const LIBRARY_FOLDER_ID_RE = /^[a-z0-9-]{2,48}$/;

export interface FolderStats {
  directFolders: number;
  directDisciplines: number;
  totalFolders: number;
  totalDisciplines: number;
  totalTopics: number;
  totalQuestions: number;
  totalMaterials: number;
  previewTitles: string[];
}

export interface FlattenedFolderOption {
  folder: LibraryFolder;
  depth: number;
  labelPath: string;
}

export function normalizeParentId(parentId: string | null | undefined): string | null {
  return typeof parentId === 'string' && parentId.trim().length > 0 ? parentId.trim() : null;
}

export function getFolderById(
  folders: LibraryFolder[],
  folderId: string | null | undefined,
): LibraryFolder | undefined {
  const normalized = normalizeParentId(folderId);
  if (!normalized) return undefined;
  return folders.find((folder) => folder.id === normalized);
}

export function sortFolders(folders: LibraryFolder[]): LibraryFolder[] {
  return [...folders].sort((a, b) => {
    const orderDiff = (a.order ?? 0) - (b.order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return a.title.localeCompare(b.title, 'ru');
  });
}

export function getChildFolders(
  folders: LibraryFolder[],
  parentId: string | null | undefined,
): LibraryFolder[] {
  const target = normalizeParentId(parentId);
  return sortFolders(
    folders.filter((folder) => normalizeParentId(folder.parentId) === target),
  );
}

export function getFolderPath(
  folders: LibraryFolder[],
  folderId: string | null | undefined,
): LibraryFolder[] {
  const startId = normalizeParentId(folderId);
  if (!startId) return [];

  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const path: LibraryFolder[] = [];
  const visited = new Set<string>();
  let currentId: string | null = startId;

  while (currentId && !visited.has(currentId)) {
    const folder = byId.get(currentId);
    if (!folder) break;
    visited.add(currentId);
    path.unshift(folder);
    currentId = normalizeParentId(folder.parentId);
  }

  return path;
}

export function getDescendantFolderIds(
  folders: LibraryFolder[],
  folderId: string | null | undefined,
): Set<string> {
  const rootId = normalizeParentId(folderId);
  const descendants = new Set<string>();
  if (!rootId) return descendants;

  const childrenMap = new Map<string, string[]>();
  for (const folder of folders) {
    const parentId = normalizeParentId(folder.parentId);
    if (!parentId) continue;
    const list = childrenMap.get(parentId) ?? [];
    list.push(folder.id);
    childrenMap.set(parentId, list);
  }

  const stack = [...(childrenMap.get(rootId) ?? [])];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === rootId || descendants.has(current)) continue;
    descendants.add(current);
    const next = childrenMap.get(current);
    if (next) {
      for (const childId of next) {
        if (!descendants.has(childId)) {
          stack.push(childId);
        }
      }
    }
  }

  return descendants;
}

export function canMoveFolder(
  folders: LibraryFolder[],
  folderId: string,
  targetParentId: string | null | undefined,
): boolean {
  const normalizedSource = normalizeParentId(folderId);
  const normalizedTarget = normalizeParentId(targetParentId);
  if (!normalizedSource) return false;
  if (!getFolderById(folders, normalizedSource)) return false;
  if (normalizedTarget === null) return true;
  if (normalizedSource === normalizedTarget) return false;
  if (!getFolderById(folders, normalizedTarget)) return false;
  const descendants = getDescendantFolderIds(folders, normalizedSource);
  return !descendants.has(normalizedTarget);
}

export function getDisciplinesInFolder(
  disciplines: DisciplineMeta[],
  folderId: string | null | undefined,
): DisciplineMeta[] {
  const target = normalizeParentId(folderId);
  return disciplines.filter((item) => normalizeParentId(item.folderId) === target);
}

export function getDisciplineTotalMaterials(discipline: DisciplineMeta): number {
  const stats = discipline.stats;
  return (
    (stats.topics ?? 0) +
    (stats.lectures ?? 0) +
    (stats.practices ?? 0) +
    (stats.labs ?? 0) +
    (stats.independent ?? 0) +
    (stats.questions ?? 0)
  );
}

export function computeFolderStats(
  folders: LibraryFolder[],
  disciplines: DisciplineMeta[],
  folderId: string,
): FolderStats {
  const directFoldersList = getChildFolders(folders, folderId);
  const directDisciplinesList = getDisciplinesInFolder(disciplines, folderId);
  const descendantIds = getDescendantFolderIds(folders, folderId);
  const allFolderIds = new Set<string>([folderId, ...descendantIds]);

  let totalDisciplines = 0;
  let totalTopics = 0;
  let totalQuestions = 0;
  let totalMaterials = 0;
  const previewTitles: string[] = [];

  for (const folder of directFoldersList) {
    if (previewTitles.length < 3) {
      previewTitles.push(folder.title);
    }
  }

  for (const item of disciplines) {
    const itemFolderId = normalizeParentId(item.folderId);
    if (!itemFolderId || !allFolderIds.has(itemFolderId)) continue;
    totalDisciplines += 1;
    totalTopics +=
      (item.stats.topics ?? 0) +
      (item.stats.lectures ?? 0) +
      (item.stats.practices ?? 0) +
      (item.stats.labs ?? 0) +
      (item.stats.independent ?? 0);
    totalQuestions += item.stats.questions ?? 0;
    totalMaterials += getDisciplineTotalMaterials(item);
    if (itemFolderId === folderId && previewTitles.length < 3) {
      previewTitles.push(item.shortTitle || item.title);
    }
  }

  // If direct items did not fill preview, borrow from descendants
  if (previewTitles.length < 3) {
    for (const item of disciplines) {
      const itemFolderId = normalizeParentId(item.folderId);
      if (!itemFolderId || itemFolderId === folderId || !descendantIds.has(itemFolderId)) continue;
      const label = item.shortTitle || item.title;
      if (!previewTitles.includes(label)) {
        previewTitles.push(label);
      }
      if (previewTitles.length >= 3) break;
    }
  }

  return {
    directFolders: directFoldersList.length,
    directDisciplines: directDisciplinesList.length,
    totalFolders: descendantIds.size,
    totalDisciplines,
    totalTopics,
    totalQuestions,
    totalMaterials,
    previewTitles,
  };
}

export function getDisciplineFolderPathLabels(
  folders: LibraryFolder[],
  folderId: string | null | undefined,
): string[] {
  return getFolderPath(folders, folderId).map((folder) => folder.title);
}

export function getFlattenedFolderOptions(
  folders: LibraryFolder[],
  excludeIds?: Set<string>,
): FlattenedFolderOption[] {
  const result: FlattenedFolderOption[] = [];
  const visited = new Set<string>();

  const walk = (parentId: string | null, depth: number, prefix: string[]) => {
    const children = getChildFolders(folders, parentId);
    for (const child of children) {
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      if (excludeIds?.has(child.id)) continue;
      const nextPrefix = [...prefix, child.title];
      result.push({
        folder: child,
        depth,
        labelPath: nextPrefix.join(' / '),
      });
      walk(child.id, depth + 1, nextPrefix);
    }
  };

  walk(null, 0, []);
  return result;
}

export function removeFolderAndLiftChildren(
  config: LibraryConfig,
  folderId: string,
): LibraryConfig {
  const target = getFolderById(config.folders, folderId);
  if (!target) {
    return config;
  }
  const liftedParentId = normalizeParentId(target.parentId);

  const nextFolders = config.folders
    .filter((folder) => folder.id !== folderId)
    .map((folder) =>
      normalizeParentId(folder.parentId) === folderId
        ? { ...folder, parentId: liftedParentId }
        : folder,
    );

  const nextItemFolders: Record<string, string | null> = {};
  for (const [discId, assignedFolderId] of Object.entries(config.itemFolders)) {
    nextItemFolders[discId] =
      normalizeParentId(assignedFolderId) === folderId ? liftedParentId : normalizeParentId(assignedFolderId);
  }

  return {
    schemaVersion: 1,
    folders: nextFolders,
    itemFolders: nextItemFolders,
  };
}

export function sanitizeFolderIdSlug(input: string): string {
  const translitMap: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
    и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
    с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch',
    ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  };
  const lowered = input
    .toLowerCase()
    .split('')
    .map((ch) => (ch in translitMap ? translitMap[ch] : ch))
    .join('');
  const slug = lowered
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug.length >= 2 ? slug : `folder-${slug || 'new'}`;
}

export function formatFolderCountLabel(count: number): string {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return `${count} папок`;
  if (last === 1) return `${count} папка`;
  if (last >= 2 && last <= 4) return `${count} папки`;
  return `${count} папок`;
}

export function formatCourseCountLabel(count: number): string {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return `${count} курсов`;
  if (last === 1) return `${count} курс`;
  if (last >= 2 && last <= 4) return `${count} курса`;
  return `${count} курсов`;
}
