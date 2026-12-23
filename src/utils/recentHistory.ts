export interface RecentStudyItem {
  path: string;
  disciplineCode: string;
  section: 'topics' | 'tickets';
  title: string;
  visitedAt: number;
}

const STORAGE_KEY = 'studium_recent_items';
const MAX_RECENT_ITEMS = 3;

function isValidRecentItem(value: unknown): value is RecentStudyItem {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.path === 'string' &&
    v.path.startsWith('/d/') &&
    typeof v.disciplineCode === 'string' &&
    v.disciplineCode.length > 0 &&
    (v.section === 'topics' || v.section === 'tickets') &&
    typeof v.title === 'string' &&
    v.title.trim().length > 0 &&
    typeof v.visitedAt === 'number'
  );
}

export function readRecentItems(): RecentStudyItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidRecentItem).slice(0, MAX_RECENT_ITEMS);
  } catch {
    return [];
  }
}

export function pushRecentItem(
  current: RecentStudyItem[],
  next: Omit<RecentStudyItem, 'visitedAt'>,
  persist: boolean,
): RecentStudyItem[] {
  const entry: RecentStudyItem = {
    path: next.path,
    disciplineCode: next.disciplineCode,
    section: next.section,
    title: next.title.trim().slice(0, 120),
    visitedAt: Date.now(),
  };

  const deduped = current.filter((item) => item.path !== entry.path);
  const updated = [entry, ...deduped].slice(0, MAX_RECENT_ITEMS);

  if (persist && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage errors in private mode
    }
  }

  return updated;
}

const SEARCH_STORAGE_KEY = 'studium_recent_searches';
const MAX_RECENT_SEARCHES = 5;

export function readRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SEARCH_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim().slice(0, 80))
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

export function pushRecentSearch(
  current: string[],
  rawQuery: string,
  persist: boolean,
): string[] {
  const query = rawQuery.trim().slice(0, 80);
  if (!query) return current;
  const qLower = query.toLowerCase();
  const deduped = current.filter((item) => item.toLowerCase() !== qLower);
  const updated = [query, ...deduped].slice(0, MAX_RECENT_SEARCHES);

  if (persist && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SEARCH_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage errors in private mode
    }
  }

  return updated;
}
