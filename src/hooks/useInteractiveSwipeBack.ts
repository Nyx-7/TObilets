import type React from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

interface VelocitySampleX {
  x: number;
  t: number;
}

interface UseInteractiveSwipeBackOptions {
  enabled: boolean;
  onBack: () => void;
  animEnabled?: boolean;
  savedListScrollY?: number;
}

interface UseInteractiveSwipeBackResult {
  readerRef: React.RefObject<HTMLElement | null>;
  underlayRef: React.RefObject<HTMLElement | null>;
  dimRef: React.RefObject<HTMLDivElement | null>;
  edgeHintRef: React.RefObject<HTMLDivElement | null>;
  isSwiping: boolean;
}

const EDGE_GUARD_PX = 22;
const COMPLETE_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';
const CANCEL_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

function hasHorizontalScrollAncestor(target: EventTarget | null, stopAt: HTMLElement): boolean {
  let node = target as HTMLElement | null;
  while (node && node !== stopAt) {
    if (node.scrollWidth > node.clientWidth + 2) {
      const style = window.getComputedStyle(node);
      if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
        return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

function computeVelocityX(samples: VelocitySampleX[], now: number): number {
  const recent = samples.filter((s) => now - s.t <= 90);
  if (recent.length < 2) return 0;
  const first = recent[0];
  const last = recent[recent.length - 1];
  const dt = last.t - first.t;
  if (dt <= 0) return 0;
  return (last.x - first.x) / dt;
}

/**
 * Telegram-style interactive rightward swipe-back for mobile detail views (< 1024px).
 * Temporarily exposes the list underlay with parallax and dim scrim during drag,
 * while strictly ignoring horizontally scrollable tables/bars and OS edge zones.
 */
export function useInteractiveSwipeBack({
  enabled,
  onBack,
  animEnabled = true,
  savedListScrollY = 0,
}: UseInteractiveSwipeBackOptions): UseInteractiveSwipeBackResult {
  const readerRef = useRef<HTMLElement | null>(null);
  const underlayRef = useRef<HTMLElement | null>(null);
  const dimRef = useRef<HTMLDivElement | null>(null);
  const edgeHintRef = useRef<HTMLDivElement | null>(null);

  const [isSwiping, setIsSwiping] = useState(false);

  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const animEnabledRef = useRef(animEnabled);
  animEnabledRef.current = animEnabled;
  const savedScrollRef = useRef(savedListScrollY);
  savedScrollRef.current = savedListScrollY;

  const finishTimerRef = useRef<number | null>(null);
  const safetyResetTimerRef = useRef<number | null>(null);
  const awaitingResetRef = useRef<boolean>(false);
  const pendingDragRef = useRef<{ dx: number; progress: number } | null>(null);
  const gestureRef = useRef<{
    active: boolean;
    locked: boolean;
    animating: boolean;
    startX: number;
    startY: number;
    lastDx: number;
    width: number;
    samples: VelocitySampleX[];
  }>({
    active: false,
    locked: false,
    animating: false,
    startX: 0,
    startY: 0,
    lastDx: 0,
    width: 390,
    samples: [],
  });

  const clearInlineStyles = useCallback(() => {
    const reader = readerRef.current;
    const underlay = underlayRef.current;
    const dim = dimRef.current;
    const hint = edgeHintRef.current;

    if (reader) {
      reader.style.transform = '';
      reader.style.transition = '';
      reader.style.boxShadow = '';
      reader.style.willChange = '';
      reader.style.zIndex = '';
      reader.style.position = '';
    }
    if (underlay) {
      underlay.style.transform = '';
      underlay.style.transition = '';
      underlay.style.willChange = '';
      underlay.style.visibility = '';
    }
    if (dim) {
      dim.style.opacity = '';
      dim.style.transition = '';
    }
    if (hint) {
      hint.style.opacity = '';
      hint.style.transform = '';
      hint.style.transition = '';
    }
  }, []);

  const applyFrame = useCallback((dx: number, progress: number) => {
    const reader = readerRef.current;
    const underlay = underlayRef.current;
    const dim = dimRef.current;
    const hint = edgeHintRef.current;

    if (reader) {
      reader.style.transition = 'none';
      reader.style.willChange = 'transform';
      reader.style.position = 'relative';
      reader.style.zIndex = '30';
      reader.style.transform = `translate3d(${dx}px, 0, 0)`;
      reader.style.boxShadow = '-16px 0 42px rgba(0, 0, 0, 0.65)';
    }
    if (underlay) {
      underlay.style.transition = 'none';
      underlay.style.willChange = 'transform';
      underlay.style.transform = `translate3d(${-26 * (1 - progress)}%, 0, 0)`;
    }
    if (dim) {
      dim.style.transition = 'none';
      dim.style.opacity = String(0.55 * (1 - progress));
    }
    if (hint) {
      hint.style.transition = 'none';
      hint.style.opacity = String(Math.min(1, progress * 3));
      const shiftX = Math.min(20, dx * 0.24 - 14);
      const scale = 0.84 + Math.min(0.2, progress * 0.45);
      hint.style.transform = `translate3d(${shiftX}px, -50%, 0) scale(${scale})`;
    }
  }, []);

  // Restore saved list scroll offset before exposing underlay so it never flashes scrollTop=0.
  useLayoutEffect(() => {
    if (!isSwiping) return;
    const underlay = underlayRef.current;
    if (underlay) {
      underlay.scrollTop = Math.max(0, savedScrollRef.current);
      underlay.style.visibility = 'visible';
    }
    if (pendingDragRef.current) {
      applyFrame(pendingDragRef.current.dx, pendingDragRef.current.progress);
      pendingDragRef.current = null;
    }
  }, [isSwiping, applyFrame]);

  useEffect(() => {
    if (!enabled) {
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
      if (safetyResetTimerRef.current !== null) {
        window.clearTimeout(safetyResetTimerRef.current);
        safetyResetTimerRef.current = null;
      }
      awaitingResetRef.current = false;
      gestureRef.current.active = false;
      gestureRef.current.locked = false;
      gestureRef.current.animating = false;
      clearInlineStyles();
      setIsSwiping(false);
    }
  }, [enabled, clearInlineStyles]);

  useEffect(() => {
    const reader = readerRef.current;
    if (!enabled || !reader) return;

    const handleTouchStart = (e: TouchEvent) => {
      const g = gestureRef.current;
      if (g.animating || e.touches.length !== 1) return;
      if (window.innerWidth >= 1024) return;

      const touch = e.touches[0];
      // Leave OS system back edges (Android Predictive Back / iOS Safari edge swipe) untouched.
      if (touch.clientX < EDGE_GUARD_PX || touch.clientX > window.innerWidth - EDGE_GUARD_PX) {
        return;
      }

      const target = e.target as HTMLElement | null;
      if (target && target.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
      }

      // Never intercept touches inside horizontally scrollable tables or filter bars.
      if (hasHorizontalScrollAncestor(e.target, reader)) {
        return;
      }

      const now = e.timeStamp || performance.now();
      gestureRef.current = {
        active: true,
        locked: false,
        animating: false,
        startX: touch.clientX,
        startY: touch.clientY,
        lastDx: 0,
        width: Math.max(240, window.innerWidth),
        samples: [{ x: touch.clientX, t: now }],
      };
    };

    const handleTouchMove = (e: TouchEvent) => {
      const g = gestureRef.current;
      if (!g.active || g.animating || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - g.startX;
      const dy = touch.clientY - g.startY;
      const now = e.timeStamp || performance.now();

      if (!g.locked) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > dx) {
          g.active = false;
          return;
        }
        if (dx < -8) {
          g.active = false;
          return;
        }
        if (dx > 12 && dx > Math.abs(dy) * 1.45) {
          g.locked = true;
          const clampedDx = Math.max(0, Math.min(dx, g.width));
          pendingDragRef.current = { dx: clampedDx, progress: clampedDx / g.width };
          if (underlayRef.current) {
            underlayRef.current.style.visibility = 'hidden';
          }
          setIsSwiping(true);
        } else {
          return;
        }
      }

      if (e.cancelable) {
        e.preventDefault();
      }
      const clampedDx = Math.max(0, Math.min(dx, g.width));
      g.lastDx = clampedDx;
      g.samples.push({ x: touch.clientX, t: now });
      if (g.samples.length > 12) {
        g.samples.shift();
      }
      applyFrame(clampedDx, clampedDx / g.width);
    };

    const finishGesture = (e: TouchEvent) => {
      const g = gestureRef.current;
      if (!g.active) return;
      const wasLocked = g.locked;
      const dx = g.lastDx;
      const width = g.width;
      const vx = computeVelocityX(g.samples, e.timeStamp || performance.now());

      g.active = false;
      g.locked = false;
      g.samples = [];

      if (!wasLocked) return;

      const shouldCommit = dx > width * 0.3 || vx > 0.55;

      if (!animEnabledRef.current) {
        clearInlineStyles();
        setIsSwiping(false);
        if (shouldCommit) {
          onBackRef.current();
        }
        return;
      }

      g.animating = true;
      const readerEl = readerRef.current;
      const underlayEl = underlayRef.current;
      const dimEl = dimRef.current;
      const hintEl = edgeHintRef.current;

      if (shouldCommit) {
        if (readerEl) {
          readerEl.style.transition = `transform 230ms ${COMPLETE_EASING}`;
          readerEl.style.transform = 'translate3d(100%, 0, 0)';
        }
        if (underlayEl) {
          underlayEl.style.transition = `transform 230ms ${COMPLETE_EASING}`;
          underlayEl.style.transform = 'translate3d(0%, 0, 0)';
        }
        if (dimEl) {
          dimEl.style.transition = `opacity 230ms ${COMPLETE_EASING}`;
          dimEl.style.opacity = '0';
        }
        if (hintEl) {
          hintEl.style.transition = `opacity 150ms ${COMPLETE_EASING}`;
          hintEl.style.opacity = '0';
        }
        finishTimerRef.current = window.setTimeout(() => {
          finishTimerRef.current = null;
          // Trigger back navigation while keeping reader pinned off-screen at translate3d(100%,0,0)
          // so async history.back() never flashes the article back at x=0 for 1-2 frames.
          awaitingResetRef.current = true;
          onBackRef.current();
          // Safety cleanup if enabled somehow stays true.
          safetyResetTimerRef.current = window.setTimeout(() => {
            safetyResetTimerRef.current = null;
            if (!awaitingResetRef.current) return;
            awaitingResetRef.current = false;
            gestureRef.current.animating = false;
            clearInlineStyles();
            setIsSwiping(false);
          }, 320);
        }, 235);
      } else {
        if (readerEl) {
          readerEl.style.transition = `transform 280ms ${CANCEL_EASING}`;
          readerEl.style.transform = 'translate3d(0, 0, 0)';
        }
        if (underlayEl) {
          underlayEl.style.transition = `transform 280ms ${CANCEL_EASING}`;
          underlayEl.style.transform = 'translate3d(-26%, 0, 0)';
        }
        if (dimEl) {
          dimEl.style.transition = `opacity 280ms ${CANCEL_EASING}`;
          dimEl.style.opacity = '0.55';
        }
        if (hintEl) {
          hintEl.style.transition = `opacity 200ms ${CANCEL_EASING}`;
          hintEl.style.opacity = '0';
        }
        finishTimerRef.current = window.setTimeout(() => {
          finishTimerRef.current = null;
          gestureRef.current.animating = false;
          clearInlineStyles();
          setIsSwiping(false);
        }, 285);
      }
    };

    reader.addEventListener('touchstart', handleTouchStart, { passive: true });
    reader.addEventListener('touchmove', handleTouchMove, { passive: false });
    reader.addEventListener('touchend', finishGesture, { passive: true });
    reader.addEventListener('touchcancel', finishGesture, { passive: true });

    return () => {
      reader.removeEventListener('touchstart', handleTouchStart);
      reader.removeEventListener('touchmove', handleTouchMove);
      reader.removeEventListener('touchend', finishGesture);
      reader.removeEventListener('touchcancel', finishGesture);
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
      if (safetyResetTimerRef.current !== null) {
        window.clearTimeout(safetyResetTimerRef.current);
        safetyResetTimerRef.current = null;
      }
    };
  }, [enabled, applyFrame, clearInlineStyles]);

  return {
    readerRef,
    underlayRef,
    dimRef,
    edgeHintRef,
    isSwiping,
  };
}
