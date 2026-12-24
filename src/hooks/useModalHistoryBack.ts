import { useEffect, useRef } from 'react';

const pendingPopKeys = new Set<string>();

function readModalMarker(): string | null {
  if (typeof window === 'undefined') return null;
  const state = window.history.state;
  if (state && typeof state === 'object' && '__studiumModal' in state) {
    const val = (state as { __studiumModal?: unknown }).__studiumModal;
    return typeof val === 'string' ? val : null;
  }
  return null;
}

/**
 * Checks whether the current history entry is a modal/sheet overlay marker
 * (e.g. SearchOverlay or DisciplinesMenu). If so, clears pending cleanup
 * so App.navigate can replace the overlay entry with the destination route
 * cleanly (avoiding dead modal entries underneath the new page).
 */
export function consumeActiveModalHistoryEntry(): boolean {
  if (typeof window === 'undefined') return false;
  const marker = readModalMarker();
  if (!marker) return false;
  pendingPopKeys.clear();
  return true;
}

/**
 * Keeps mobile sheets and modals synchronized with the browser History API
 * so Android Predictive Back and iOS edge swipe close only the top overlay
 * instead of navigating away from the current page.
 */
export function useModalHistoryBack(isOpen: boolean, onClose: () => void, modalKey: string): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const pushedRef = useRef(false);
  const closedByPopRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !isOpen) {
      return;
    }

    closedByPopRef.current = false;
    pushedRef.current = true;

    const currentState =
      window.history.state && typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : {};

    const nextState = { ...currentState, __studiumModal: modalKey };
    const currentMarker = readModalMarker();

    if (currentMarker !== modalKey) {
      // If another modal just closed in the same tick (e.g. Settings -> Sync),
      // replace its marker instead of stacking a dead history entry behind the new modal.
      if (pendingPopKeys.size > 0 && currentMarker && pendingPopKeys.has(currentMarker)) {
        pendingPopKeys.clear();
        window.history.replaceState(nextState, '', window.location.href);
      } else {
        window.history.pushState(nextState, '', window.location.href);
      }
    } else if (pendingPopKeys.has(modalKey)) {
      pendingPopKeys.delete(modalKey);
    }

    const handlePopState = () => {
      if (!pushedRef.current) return;
      const marker = readModalMarker();
      if (marker !== modalKey) {
        closedByPopRef.current = true;
        pushedRef.current = false;
        onCloseRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);

      const wasPushed = pushedRef.current;
      const wasClosedByPop = closedByPopRef.current;
      pushedRef.current = false;

      if (wasPushed && !wasClosedByPop && readModalMarker() === modalKey) {
        pendingPopKeys.add(modalKey);
        window.setTimeout(() => {
          if (!pendingPopKeys.has(modalKey)) return;
          pendingPopKeys.delete(modalKey);
          if (readModalMarker() === modalKey) {
            window.history.back();
          }
        }, 0);
      }
    };
  }, [isOpen, modalKey]);
}
