import type { DisciplineMeta } from '../types/exam';

export const PINNED_DISCIPLINES_STORAGE_KEY = 'studium_pinned_disciplines_v1';
export const PINNED_DISCIPLINES_EVENT = 'studium:pins-changed';

const DISCIPLINE_ID_RE = /^[a-z0-9-]{2,40}$/;

function sanitizePinnedIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!DISCIPLINE_ID_RE.test(trimmed) || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

export function loadPinnedDisciplineIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PINNED_DISCIPLINES_STORAGE_KEY);
    if (!raw) return [];
    return sanitizePinnedIds(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function savePinnedDisciplineIds(ids: string[]): void {
  if (typeof window === 'undefined') return;
  const clean = sanitizePinnedIds(ids);
  try {
    window.localStorage.setItem(PINNED_DISCIPLINES_STORAGE_KEY, JSON.stringify(clean));
    window.dispatchEvent(new Event(PINNED_DISCIPLINES_EVENT));
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

export function togglePinnedDisciplineId(ids: string[], id: string): string[] {
  const clean = sanitizePinnedIds(ids);
  if (!DISCIPLINE_ID_RE.test(id)) return clean;
  if (clean.includes(id)) {
    return clean.filter((item) => item !== id);
  }
  return [...clean, id];
}

export function sortDisciplinesWithPins(
  disciplines: DisciplineMeta[],
  pinnedIds: string[],
): DisciplineMeta[] {
  if (pinnedIds.length === 0 || disciplines.length <= 1) {
    return disciplines;
  }
  const pinOrder = new Map<string, number>();
  pinnedIds.forEach((id, idx) => {
    if (!pinOrder.has(id)) {
      pinOrder.set(id, idx);
    }
  });

  const pinned: DisciplineMeta[] = [];
  const rest: DisciplineMeta[] = [];
  for (const disc of disciplines) {
    if (pinOrder.has(disc.id)) {
      pinned.push(disc);
    } else {
      rest.push(disc);
    }
  }
  pinned.sort((a, b) => (pinOrder.get(a.id) ?? 0) - (pinOrder.get(b.id) ?? 0));
  return [...pinned, ...rest];
}
