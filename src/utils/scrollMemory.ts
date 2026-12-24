/**
 * Module-level scroll offset memory for mobile lists across route, tab, and discipline switches.
 * Kept outside React component state so switching tabs or disciplines never resets saved positions.
 *
 * Key convention:
 * - Tickets: `${disciplineId}:tickets:${subTab}` (e.g. `op-09-ohrana-truda:tickets:all`)
 * - Theory:  `${disciplineId}:topics:${modeOrAll}` (e.g. `mdk-01-01:topics:theme`)
 */
const listScrollPositions = new Map<string, number>();

export function saveListScroll(key: string, y: number): void {
  if (!key) return;
  const safeY = Number.isFinite(y) && y > 0 ? Math.round(y) : 0;
  listScrollPositions.set(key, safeY);
}

export function getListScroll(key: string): number {
  if (!key) return 0;
  return listScrollPositions.get(key) ?? 0;
}
