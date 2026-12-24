import { useCallback, useEffect, useRef, useState } from 'react';
import {
  PINNED_DISCIPLINES_EVENT,
  PINNED_DISCIPLINES_STORAGE_KEY,
  loadPinnedDisciplineIds,
  savePinnedDisciplineIds,
  togglePinnedDisciplineId,
} from '../utils/pinnedDisciplines';

export function usePinnedDisciplines() {
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => loadPinnedDisciplineIds());
  const pinnedIdsRef = useRef<string[]>(pinnedIds);
  pinnedIdsRef.current = pinnedIds;

  useEffect(() => {
    const sync = () => {
      const latest = loadPinnedDisciplineIds();
      pinnedIdsRef.current = latest;
      setPinnedIds(latest);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === PINNED_DISCIPLINES_STORAGE_KEY) {
        sync();
      }
    };
    window.addEventListener(PINNED_DISCIPLINES_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PINNED_DISCIPLINES_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const togglePin = useCallback((id: string) => {
    const next = togglePinnedDisciplineId(pinnedIdsRef.current, id);
    pinnedIdsRef.current = next;
    setPinnedIds(next);
    savePinnedDisciplineIds(next);
  }, []);

  const isPinned = useCallback(
    (id: string) => pinnedIds.includes(id),
    [pinnedIds],
  );

  return { pinnedIds, isPinned, togglePin };
}
