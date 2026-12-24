import type React from 'react';
import { useCallback, useEffect, useRef } from 'react';

interface VelocitySample {
  y: number;
  t: number;
}

interface UseSwipeSheetOptions {
  isOpen: boolean;
  onClose: () => void;
  enabled?: boolean;
  animEnabled?: boolean;
  closeDuration?: number;
}

interface UseSwipeSheetResult {
  sheetRef: React.RefObject<HTMLDivElement | null>;
  backdropRef: React.RefObject<HTMLDivElement | null>;
  scrollBodyRef: React.RefObject<HTMLDivElement | null>;
  dragHandleProps: {
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => void;
    onTouchMove: (e: React.TouchEvent<HTMLElement>) => void;
    onTouchEnd: (e: React.TouchEvent<HTMLElement>) => void;
    onTouchCancel: (e: React.TouchEvent<HTMLElement>) => void;
    style: React.CSSProperties;
  };
  handleAnimatedClose: () => void;
}

const CLOSE_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';
const SNAP_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const INTERACTIVE_SELECTOR = 'button, a, input, select, textarea, [role="switch"]';

function computeVelocityY(samples: VelocitySample[], now: number): number {
  const recent = samples.filter((s) => now - s.t <= 90);
  if (recent.length < 2) return 0;
  const first = recent[0];
  const last = recent[recent.length - 1];
  const dt = last.t - first.t;
  if (dt <= 0) return 0;
  return (last.y - first.y) / dt;
}

/**
 * Pure GPU drag-to-dismiss hook for bottom sheets and mobile modals.
 * Uses direct DOM transforms (translate3d / opacity) for 60 fps responsiveness
 * with zero React re-renders during drag.
 */
export function useSwipeSheet({
  isOpen,
  onClose,
  enabled = true,
  animEnabled = true,
  closeDuration = 220,
}: UseSwipeSheetOptions): UseSwipeSheetResult {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const animEnabledRef = useRef(animEnabled);
  animEnabledRef.current = animEnabled;

  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const snapTimerRef = useRef<number | null>(null);

  const dragStateRef = useRef<{
    active: boolean;
    locked: boolean;
    fromHandle: boolean;
    startX: number;
    startY: number;
    lastDy: number;
    sheetHeight: number;
    samples: VelocitySample[];
  }>({
    active: false,
    locked: false,
    fromHandle: false,
    startX: 0,
    startY: 0,
    lastDy: 0,
    sheetHeight: 480,
    samples: [],
  });

  const clearTimers = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (snapTimerRef.current !== null) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
  }, []);

  const resetInlineStyles = useCallback(() => {
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (sheet) {
      sheet.style.transform = '';
      sheet.style.transition = '';
      sheet.style.willChange = '';
      sheet.style.animation = '';
    }
    if (backdrop) {
      backdrop.style.opacity = '';
      backdrop.style.transition = '';
      backdrop.style.animation = '';
    }
  }, []);

  const clearSnapInlineStyles = useCallback(() => {
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (sheet) {
      sheet.style.transform = '';
      sheet.style.transition = '';
      sheet.style.willChange = '';
      // Keep animation: 'none' after a cancelled drag so animate-sheet-up does not replay.
      sheet.style.animation = 'none';
    }
    if (backdrop) {
      backdrop.style.opacity = '';
      backdrop.style.transition = '';
      backdrop.style.animation = 'none';
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      closingRef.current = false;
      clearTimers();
      resetInlineStyles();
    }
    return () => {
      clearTimers();
    };
  }, [isOpen, clearTimers, resetInlineStyles]);

  const applyDragTransform = useCallback((dy: number, sheetHeight: number) => {
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    const clampedY = dy < 0 ? Math.max(-18, dy * 0.16) : dy;
    if (sheet) {
      sheet.style.animation = 'none';
      sheet.style.transition = 'none';
      sheet.style.willChange = 'transform';
      sheet.style.transform = `translate3d(0, ${clampedY}px, 0)`;
    }
    if (backdrop) {
      const progress = Math.min(Math.max(0, dy) / (Math.max(180, sheetHeight) * 0.9), 0.95);
      backdrop.style.animation = 'none';
      backdrop.style.transition = 'none';
      backdrop.style.opacity = String(1 - progress);
    }
  }, []);

  const handleAnimatedClose = useCallback(() => {
    if (closingRef.current) return;
    if (!enabledRef.current || !animEnabledRef.current || !sheetRef.current) {
      onCloseRef.current();
      return;
    }
    closingRef.current = true;
    clearTimers();
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    sheet.style.animation = 'none';
    sheet.style.willChange = 'transform';
    sheet.style.transition = `transform ${closeDuration}ms ${CLOSE_EASING}`;
    sheet.style.transform = 'translate3d(0, 100%, 0)';
    if (backdrop) {
      backdrop.style.animation = 'none';
      backdrop.style.transition = `opacity ${closeDuration}ms ${CLOSE_EASING}`;
      backdrop.style.opacity = '0';
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
    }, closeDuration);
  }, [clearTimers, closeDuration]);

  const snapBack = useCallback(() => {
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (sheet) {
      sheet.style.animation = 'none';
      sheet.style.transition = `transform 300ms ${SNAP_EASING}`;
      sheet.style.transform = 'translate3d(0, 0, 0)';
    }
    if (backdrop) {
      backdrop.style.animation = 'none';
      backdrop.style.transition = `opacity 300ms ${SNAP_EASING}`;
      backdrop.style.opacity = '1';
    }
    clearTimers();
    snapTimerRef.current = window.setTimeout(() => {
      snapTimerRef.current = null;
      clearSnapInlineStyles();
    }, 310);
  }, [clearTimers, clearSnapInlineStyles]);

  const finishDrag = useCallback(
    (timeStamp: number) => {
      const state = dragStateRef.current;
      if (!state.active) return;
      const wasLocked = state.locked;
      const dy = state.lastDy;
      const sheetHeight = state.sheetHeight;
      const velocityY = computeVelocityY(state.samples, timeStamp);

      state.active = false;
      state.locked = false;
      state.lastDy = 0;
      state.samples = [];

      if (!wasLocked) return;

      const distanceThreshold = Math.min(130, sheetHeight * 0.28);
      if (dy > distanceThreshold || (dy > 32 && velocityY > 0.55)) {
        handleAnimatedClose();
      } else {
        snapBack();
      }
    },
    [handleAnimatedClose, snapBack],
  );

  const onHandleTouchStart = useCallback((e: React.TouchEvent<HTMLElement>) => {
    if (!enabledRef.current || closingRef.current || e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest(INTERACTIVE_SELECTOR)) return;

    const touch = e.touches[0];
    const now = e.timeStamp || performance.now();
    const sheetHeight = sheetRef.current?.getBoundingClientRect().height ?? 480;
    dragStateRef.current = {
      active: true,
      locked: false,
      fromHandle: true,
      startX: touch.clientX,
      startY: touch.clientY,
      lastDy: 0,
      sheetHeight,
      samples: [{ y: touch.clientY, t: now }],
    };
  }, []);

  const onHandleTouchMove = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      const state = dragStateRef.current;
      if (!state.active || !state.fromHandle || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - state.startX;
      const dy = touch.clientY - state.startY;
      const now = e.timeStamp || performance.now();

      if (!state.locked) {
        if (Math.abs(dy) < 4 && Math.abs(dx) < 4) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.4) {
          state.active = false;
          return;
        }
        state.locked = true;
      }

      state.lastDy = dy;
      state.samples.push({ y: touch.clientY, t: now });
      if (state.samples.length > 12) {
        state.samples.shift();
      }
      applyDragTransform(dy, state.sheetHeight);
    },
    [applyDragTransform],
  );

  const onHandleTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      finishDrag(e.timeStamp || performance.now());
    },
    [finishDrag],
  );

  // Attach native non-passive touch listeners to the scrollable body so we can
  // seamlessly hand off downward drag when scrollTop <= 1 without affecting normal scrolling.
  useEffect(() => {
    const body = scrollBodyRef.current;
    if (!isOpen || !enabled || !body) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (!enabledRef.current || closingRef.current || e.touches.length !== 1) return;
      if (body.scrollTop > 1) return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest('input, textarea, select')) return;

      const touch = e.touches[0];
      const now = e.timeStamp || performance.now();
      const sheetHeight = sheetRef.current?.getBoundingClientRect().height ?? 480;
      dragStateRef.current = {
        active: true,
        locked: false,
        fromHandle: false,
        startX: touch.clientX,
        startY: touch.clientY,
        lastDy: 0,
        sheetHeight,
        samples: [{ y: touch.clientY, t: now }],
      };
    };

    const handleTouchMove = (e: TouchEvent) => {
      const state = dragStateRef.current;
      if (!state.active || state.fromHandle || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - state.startX;
      const dy = touch.clientY - state.startY;
      const now = e.timeStamp || performance.now();

      if (!state.locked) {
        if (body.scrollTop > 1) {
          state.active = false;
          return;
        }
        if (dy < -4) {
          // User wants to scroll down inside the sheet
          state.active = false;
          return;
        }
        if (dy > 6 && dy > Math.abs(dx) * 1.25) {
          state.locked = true;
        } else {
          return;
        }
      }

      if (e.cancelable) {
        e.preventDefault();
      }
      state.lastDy = dy;
      state.samples.push({ y: touch.clientY, t: now });
      if (state.samples.length > 12) {
        state.samples.shift();
      }
      applyDragTransform(dy, state.sheetHeight);
    };

    const handleTouchEnd = (e: TouchEvent) => {
      const state = dragStateRef.current;
      if (!state.active || state.fromHandle) return;
      finishDrag(e.timeStamp || performance.now());
    };

    body.addEventListener('touchstart', handleTouchStart, { passive: true });
    body.addEventListener('touchmove', handleTouchMove, { passive: false });
    body.addEventListener('touchend', handleTouchEnd, { passive: true });
    body.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      body.removeEventListener('touchstart', handleTouchStart);
      body.removeEventListener('touchmove', handleTouchMove);
      body.removeEventListener('touchend', handleTouchEnd);
      body.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [isOpen, enabled, applyDragTransform, finishDrag]);

  return {
    sheetRef,
    backdropRef,
    scrollBodyRef,
    dragHandleProps: {
      onTouchStart: onHandleTouchStart,
      onTouchMove: onHandleTouchMove,
      onTouchEnd: onHandleTouchEnd,
      onTouchCancel: onHandleTouchEnd,
      style: { touchAction: 'none' },
    },
    handleAnimatedClose,
  };
}
