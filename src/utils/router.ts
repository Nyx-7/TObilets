import type { AppRoute, DisciplineSection } from '../types/exam';
import {
  DEFAULT_DISCIPLINE_ID,
  getDisciplineById,
  getLibraryFolderById,
} from '../data/disciplines';

const SAFE_SEGMENT_RE = /^[a-zA-Z0-9_-]{1,64}$/;

function safeDecode(segment: string): string | null {
  try {
    const decoded = decodeURIComponent(segment);
    return SAFE_SEGMENT_RE.test(decoded) ? decoded : null;
  } catch {
    return null;
  }
}

export function parseRoute(pathname: string): AppRoute {
  const cleaned = pathname.replace(/\/+$/, '') || '/';
  if (cleaned === '/') {
    return { page: 'home', disciplineId: null, section: null, itemId: null, folderId: null };
  }
  if (cleaned === '/library' || cleaned === '/disciplines') {
    return { page: 'disciplines', disciplineId: null, section: null, itemId: null, folderId: null };
  }

  const parts = cleaned.split('/').filter(Boolean);
  if (parts[0] === 'library' && parts[1] === 'f' && parts[2]) {
    const rawFolderId = safeDecode(parts[2]);
    const validFolder = rawFolderId ? getLibraryFolderById(rawFolderId) : undefined;
    return {
      page: 'disciplines',
      disciplineId: null,
      section: null,
      itemId: null,
      folderId: validFolder ? validFolder.id : null,
    };
  }

  if (parts[0] === 'd' && parts.length >= 2) {
    const disciplineId = safeDecode(parts[1]);
    const discipline = disciplineId ? getDisciplineById(disciplineId) : undefined;
    if (!discipline || discipline.status !== 'active') {
      return { page: 'home', disciplineId: null, section: null, itemId: null, folderId: null };
    }

    const rawSection = parts[2];
    const section: DisciplineSection =
      rawSection === 'topics' || rawSection === 'priority' || rawSection === 'tickets'
        ? rawSection
        : 'tickets';

    const itemId =
      section !== 'priority' && parts[3] ? safeDecode(parts[3]) : null;

    return {
      page: 'discipline',
      disciplineId: discipline.id,
      section,
      itemId,
      folderId: discipline.folderId ?? null,
    };
  }

  // Fallback for unknown paths -> Home hub
  return { page: 'home', disciplineId: null, section: null, itemId: null, folderId: null };
}

export function buildRoutePath(route: AppRoute): string {
  if (route.page === 'disciplines') {
    if (route.folderId) {
      return `/library/f/${encodeURIComponent(route.folderId)}`;
    }
    return '/library';
  }
  if (route.page === 'home' || !route.disciplineId) {
    return '/';
  }
  const section: DisciplineSection = route.section ?? 'tickets';
  const base = `/d/${encodeURIComponent(route.disciplineId)}/${section}`;
  if (section !== 'priority' && route.itemId) {
    return `${base}/${encodeURIComponent(route.itemId)}`;
  }
  return base;
}

export function isStudyRoute(pathname: string): boolean {
  const parsed = parseRoute(pathname);
  return parsed.page === 'discipline' && Boolean(parsed.disciplineId);
}

export function libraryRoute(folderId: string | null = null): AppRoute {
  return {
    page: 'disciplines',
    disciplineId: null,
    section: null,
    itemId: null,
    folderId: folderId || null,
  };
}

export function defaultDisciplineRoute(
  disciplineId = DEFAULT_DISCIPLINE_ID,
  section: DisciplineSection = 'tickets',
  itemId: string | null = null,
): AppRoute {
  return {
    page: 'discipline',
    disciplineId,
    section,
    itemId,
    folderId: null,
  };
}
