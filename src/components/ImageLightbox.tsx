import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Contrast, Minus, Plus, X } from 'lucide-react';
import { useModalHistoryBack } from '../hooks/useModalHistoryBack';

export interface LightboxImage {
  src: string;
  alt: string;
  caption?: string;
  invertOnDark?: boolean;
}

interface ImageLightboxProps {
  image: LightboxImage | null;
  onClose: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.2;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getDistance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({ image, onClose }) => {
  const isOpen = Boolean(image);
  const [scale, setScale] = useState<number>(1);
  const [translate, setTranslate] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dismissOffsetY, setDismissOffsetY] = useState<number>(0);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [useDarkInvert, setUseDarkInvert] = useState<boolean>(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{
    distance: number;
    scale: number;
    tx: number;
    ty: number;
  } | null>(null);
  const dragStartRef = useRef<{
    x: number;
    y: number;
    tx: number;
    ty: number;
    time: number;
    mode: 'pan' | 'dismiss';
    moved: boolean;
  } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const scaleRef = useRef<number>(1);
  const translateRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  scaleRef.current = scale;
  translateRef.current = translate;

  useModalHistoryBack(isOpen, onClose, 'image-lightbox');

  // Reset transform & invert toggle when opening a new image
  useEffect(() => {
    if (!image) return;
    setScale(1);
    setTranslate({ x: 0, y: 0 });
    setDismissOffsetY(0);
    setIsAnimating(false);
    setUseDarkInvert(Boolean(image.invertOnDark));
    pointersRef.current.clear();
    pinchStartRef.current = null;
    dragStartRef.current = null;
  }, [image]);

  // Body scroll lock & Escape handler
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === '+' || event.key === '=') {
        setIsAnimating(true);
        setScale((prev) => clamp(Number((prev + 0.5).toFixed(2)), MIN_SCALE, MAX_SCALE));
      } else if (event.key === '-') {
        setIsAnimating(true);
        setScale((prev) => {
          const next = clamp(Number((prev - 0.5).toFixed(2)), MIN_SCALE, MAX_SCALE);
          if (next <= 1.02) setTranslate({ x: 0, y: 0 });
          return next;
        });
      } else if (event.key === '0') {
        setIsAnimating(true);
        setScale(1);
        setTranslate({ x: 0, y: 0 });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const applyZoom = useCallback((nextScale: number) => {
    const clamped = clamp(Number(nextScale.toFixed(2)), MIN_SCALE, MAX_SCALE);
    setIsAnimating(true);
    setScale(clamped);
    if (clamped <= 1.02) {
      setTranslate({ x: 0, y: 0 });
    }
  }, []);

  const resetZoom = useCallback(() => {
    setIsAnimating(true);
    setScale(1);
    setTranslate({ x: 0, y: 0 });
    setDismissOffsetY(0);
  }, []);

  const handleWheel = useCallback((event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    const delta = event.deltaY < 0 ? 0.25 : -0.25;
    setIsAnimating(false);
    setScale((prev) => {
      const next = clamp(Number((prev + delta).toFixed(2)), MIN_SCALE, MAX_SCALE);
      if (next <= 1.02) {
        setTranslate({ x: 0, y: 0 });
      }
      return next;
    });
  }, []);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    setIsAnimating(false);

    if (pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      pinchStartRef.current = {
        distance: Math.max(getDistance(p1, p2), 1),
        scale: scaleRef.current,
        tx: translateRef.current.x,
        ty: translateRef.current.y,
      };
      dragStartRef.current = null;
      return;
    }

    if (pointersRef.current.size === 1) {
      dragStartRef.current = {
        x: event.clientX,
        y: event.clientY,
        tx: translateRef.current.x,
        ty: translateRef.current.y,
        time: performance.now(),
        mode: scaleRef.current > 1.02 ? 'pan' : 'dismiss',
        moved: false,
      };
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const dist = getDistance(p1, p2);
      const nextScale = clamp(
        pinchStartRef.current.scale * (dist / pinchStartRef.current.distance),
        MIN_SCALE,
        MAX_SCALE,
      );
      setScale(nextScale);
      if (nextScale <= 1.02) {
        setTranslate({ x: 0, y: 0 });
      }
      return;
    }

    const drag = dragStartRef.current;
    if (!drag || pointersRef.current.size !== 1) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) {
      drag.moved = true;
    }

    if (drag.mode === 'pan') {
      const stageRect = stageRef.current?.getBoundingClientRect();
      const maxX = stageRect ? (stageRect.width * (scaleRef.current - 1)) / 2 : 600;
      const maxY = stageRect ? (stageRect.height * (scaleRef.current - 1)) / 2 : 600;
      setTranslate({
        x: clamp(drag.tx + dx, -maxX, maxX),
        y: clamp(drag.ty + dy, -maxY, maxY),
      });
    } else if (dy > 0) {
      setDismissOffsetY(dy);
    } else {
      setDismissOffsetY(0);
    }
  };

  const finishPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    pointersRef.current.delete(event.pointerId);

    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }

    if (pointersRef.current.size === 0 && drag) {
      const dy = event.clientY - drag.y;
      const elapsed = Math.max(performance.now() - drag.time, 1);
      const velocityY = dy / elapsed;

      if (!drag.moved) {
        const now = performance.now();
        const prevTap = lastTapRef.current;
        if (
          prevTap &&
          now - prevTap.time < 280 &&
          Math.hypot(event.clientX - prevTap.x, event.clientY - prevTap.y) < 22
        ) {
          lastTapRef.current = null;
          if (scaleRef.current > 1.05) {
            resetZoom();
          } else {
            applyZoom(DOUBLE_TAP_SCALE);
          }
        } else {
          lastTapRef.current = { time: now, x: event.clientX, y: event.clientY };
        }
      } else if (drag.mode === 'dismiss') {
        if (dy > 90 || (dy > 45 && velocityY > 0.45)) {
          onClose();
        } else {
          setIsAnimating(true);
          setDismissOffsetY(0);
        }
      }

      dragStartRef.current = null;
    }
  };

  if (!image || typeof document === 'undefined') {
    return null;
  }

  const backdropAlpha = clamp(0.94 - Math.max(dismissOffsetY, 0) / 420, 0.35, 0.94);
  const titleText = image.caption || image.alt;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titleText}
      data-theme-keep-dark="true"
      className="animate-backdrop-in fixed inset-0 z-[70] flex flex-col select-none"
      style={{ backgroundColor: `rgba(4, 4, 6, ${backdropAlpha})` }}
    >
      {/* Top glass bar */}
      <div className="z-10 flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#09090D]/80 px-3 py-2.5 backdrop-blur-xl sm:px-5">
        <p className="min-w-0 flex-1 truncate text-xs font-medium text-[#E4E4E7] sm:text-sm">
          {titleText}
        </p>

        <div className="flex shrink-0 items-center gap-1.5">
          {image.invertOnDark && (
            <button
              type="button"
              onClick={() => setUseDarkInvert((prev) => !prev)}
              aria-pressed={useDarkInvert}
              title={useDarkInvert ? 'Показать оригинал' : 'Включить тёмный чертёж'}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                useDarkInvert
                  ? 'border-white/[0.22] bg-white/[0.12] text-[#FAFAFA]'
                  : 'border-white/[0.10] bg-white/[0.04] text-[#D4D4D8] hover:border-white/[0.20] hover:text-[#FAFAFA]'
              }`}
            >
              <Contrast className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">
                {useDarkInvert ? 'Тёмный чертёж' : 'Оригинал'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть просмотр изображения"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.10] bg-white/[0.04] text-[#D4D4D8] transition-colors hover:border-white/[0.22] hover:bg-white/[0.10] hover:text-[#FAFAFA] active:scale-95"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Interactive zoom/pan/dismiss stage */}
      <div
        ref={stageRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onClick={(event) => {
          if (event.target === event.currentTarget && scale <= 1.02 && !dragStartRef.current?.moved) {
            onClose();
          }
        }}
        className={`relative flex flex-1 touch-none items-center justify-center overflow-hidden p-3 sm:p-6 ${
          scale > 1.02 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        }`}
      >
        <div
          className={`flex max-h-full max-w-full items-center justify-center rounded-lg ${
            useDarkInvert ? 'bg-[#0B0B10]' : 'bg-white'
          } p-2 sm:p-3`}
          style={{
            transform: `translate3d(${translate.x}px, ${translate.y + dismissOffsetY}px, 0) scale(${scale})`,
            transition: isAnimating
              ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
              : 'none',
          }}
        >
          <img
            src={image.src}
            alt={image.alt}
            draggable={false}
            className={`max-h-[calc(100dvh-160px)] max-w-[calc(100vw-48px)] object-contain ${
              useDarkInvert ? 'diagram-invert-dark' : ''
            }`}
          />
        </div>
      </div>

      {/* Bottom zoom controls */}
      <div className="z-10 flex shrink-0 items-center justify-center gap-2 border-t border-white/[0.08] bg-[#09090D]/80 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-xl">
        <div
          role="group"
          aria-label="Масштаб изображения"
          className="inline-flex items-center overflow-hidden rounded-lg border border-white/[0.12] bg-white/[0.04]"
        >
          <button
            type="button"
            onClick={() => applyZoom(scale - 0.5)}
            disabled={scale <= MIN_SCALE + 0.01}
            aria-label="Уменьшить изображение"
            className="inline-flex h-9 w-9 items-center justify-center text-[#D4D4D8] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA] disabled:opacity-35"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={resetZoom}
            aria-label="Сбросить масштаб к 100%"
            className="inline-flex h-9 min-w-[60px] items-center justify-center border-x border-white/[0.08] px-2 font-mono text-xs text-[#FAFAFA] tabular-nums transition-colors hover:bg-white/[0.08]"
          >
            {Math.round(scale * 100)}%
          </button>

          <button
            type="button"
            onClick={() => applyZoom(scale + 0.5)}
            disabled={scale >= MAX_SCALE - 0.01}
            aria-label="Увеличить изображение"
            className="inline-flex h-9 w-9 items-center justify-center text-[#D4D4D8] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA] disabled:opacity-35"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <span className="hidden text-[11px] text-[#71717A] sm:inline">
          Двойной тап, колесо или щипок - масштаб · свайп вниз - закрыть
        </span>
      </div>
    </div>,
    document.body,
  );
};
