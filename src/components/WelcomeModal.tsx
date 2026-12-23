import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Check, Download } from 'lucide-react';
import { APP_NAME } from '../config/brand';
import { usePwaInstall } from '../hooks/usePwaInstall';

interface WelcomeModalProps {
  isOpen: boolean;
  bgAnimationEnabled?: boolean;
  onStartWorking: () => void;
}

const TOTAL_SLIDES = 3;

const SlideOneVisual: React.FC = () => (
  <div className="relative flex h-[220px] w-full items-center justify-center overflow-hidden sm:h-[244px]">
    {/* Pulsing cosmic orbits */}
    <div className="w-orbit-pulse pointer-events-none absolute h-48 w-48 rounded-full border border-white/[0.08] sm:h-56 sm:w-56" />
    <div className="w-orbit-spin pointer-events-none absolute h-40 w-40 rounded-full border border-dashed border-white/[0.12] sm:h-48 sm:w-48">
      <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-[#FAFAFA]/80 shadow-[0_0_12px_rgba(255,255,255,0.65)]" />
      <span className="absolute bottom-3 -left-0.5 h-1.5 w-1.5 rounded-full bg-[#A1A1AA]" />
    </div>

    {/* Staggered mini UI glass cards */}
    <div className="w-card-1 absolute top-5 left-4 rounded-xl border border-white/[0.12] bg-[#101016]/90 px-3 py-2 shadow-lg backdrop-blur-md sm:left-8">
      <div className="flex items-center gap-2">
        <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
        <span className="font-mono text-[10px] tracking-wider text-[#E4E4E7]">ТЕОРИЯ</span>
      </div>
      <div className="mt-1.5 flex flex-col gap-1">
        <span className="h-1 w-14 rounded-full bg-white/25" />
        <span className="h-1 w-10 rounded-full bg-white/12" />
      </div>
    </div>

    <div className="w-card-2 absolute top-11 right-3 rounded-xl border border-white/[0.12] bg-[#101016]/90 px-3 py-2 shadow-lg backdrop-blur-md sm:right-7">
      <div className="flex items-center gap-1.5">
        <span className="font-mono text-[10px] text-[#FAFAFA]">Билет #12</span>
      </div>
      <div className="mt-1.5 flex items-center gap-1">
        <span className="h-1 w-8 rounded-full bg-white/30" />
        <span className="h-1 w-4 rounded-full bg-[#34D399]/70" />
      </div>
    </div>

    <div className="w-card-3 absolute right-6 bottom-5 rounded-xl border border-white/[0.12] bg-[#101016]/90 px-3 py-1.5 shadow-lg backdrop-blur-md sm:right-12">
      <div className="flex items-center gap-1.5">
        <span className="font-mono text-[10px] text-[#A1A1AA]">Поиск</span>
        <kbd className="rounded border border-white/[0.14] bg-white/[0.06] px-1 py-0.5 font-mono text-[9px] leading-none text-[#FAFAFA]">
          Ctrl K
        </kbd>
      </div>
    </div>

    {/* Assembling Studium logo mark with shimmer */}
    <div className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-[26px] border border-white/[0.14] bg-[#0D0D12]/90 shadow-[0_18px_50px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.16)] sm:h-28 sm:w-28">
      <svg viewBox="0 0 128 128" className="h-16 w-16 overflow-visible sm:h-[74px] sm:w-[74px]" fill="none" aria-hidden="true">
        <g stroke="#09090B" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="square" className="w-sheet-back">
          <polygon points="28,28 74,10 74,84 28,102" fill="#A1A1AA" />
          <line x1="35" y1="25.2" x2="35" y2="99.2" />
          <line x1="67" y1="12.7" x2="67" y2="86.7" />
          <line x1="28" y1="40.5" x2="74" y2="22.5" />
          <line x1="28" y1="89.5" x2="74" y2="71.5" />
        </g>
        <g stroke="#09090B" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="square" className="w-sheet-front">
          <polygon points="46,44 80,30.7 98,40.2 98,100 46,120.4" fill="#FAFAFA" />
          <line x1="53.5" y1="41" x2="53.5" y2="117.4" />
          <line x1="90.5" y1="36.2" x2="90.5" y2="102.9" />
          <line x1="46" y1="57.6" x2="98" y2="37.2" />
          <line x1="46" y1="107.2" x2="98" y2="86.8" />
          <polygon points="80,30.7 80,47.2 98,40.2" fill="#D4D4D8" />
        </g>
      </svg>
      <div
        aria-hidden="true"
        className="w-shimmer pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-transparent via-white/30 to-transparent"
      />
    </div>
  </div>
);

const SlideTwoVisual: React.FC = () => (
  <div className="relative flex h-[220px] w-full items-center justify-center overflow-hidden sm:h-[244px]">
    {/* Subtle halo */}
    <div className="pointer-events-none absolute h-48 w-80 rounded-full bg-white/[0.03] blur-3xl" />

    <div className="relative flex w-full max-w-[390px] items-center justify-between px-4 sm:px-6">
      {/* Phone frame */}
      <div className="relative flex h-36 w-[76px] flex-col items-center justify-between rounded-[18px] border border-white/[0.16] bg-[#101016]/92 p-2.5 shadow-[0_14px_38px_rgba(0,0,0,0.6)]">
        <span className="h-1 w-7 rounded-full bg-white/20" />
        <div className="w-full space-y-2">
          <div className="flex items-center gap-1.5">
            <span className="w-check-1 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[#34D399]/20 text-[#34D399]">
              <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
            </span>
            <span className="h-1 flex-1 rounded-full bg-white/30" />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-check-2 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[#34D399]/20 text-[#34D399]">
              <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
            </span>
            <span className="h-1 flex-1 rounded-full bg-white/18" />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/15" />
            <span className="h-1 w-8 rounded-full bg-white/10" />
          </div>
        </div>
        <span className="h-1 w-5 rounded-full bg-white/18" />
      </div>

      {/* Sync bridge + breathing QR icon + flying progress dots */}
      <div className="relative flex flex-1 flex-col items-center justify-center px-2">
        <div className="relative flex h-12 w-full items-center justify-center">
          <div className="h-px w-full border-t border-dashed border-white/[0.18]" />
          <span className="w-sync-dot-a absolute h-2.5 w-2.5 rounded-full bg-[#34D399] shadow-[0_0_12px_rgba(52,211,153,0.85)]" />
          <span className="w-sync-dot-b absolute h-2 w-2 rounded-full bg-[#FAFAFA] shadow-[0_0_10px_rgba(255,255,255,0.8)]" />

          {/* Breathing QR mini chip */}
          <div className="w-qr-breathe relative z-10 flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.16] bg-[#0B0B10] shadow-lg">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="#FAFAFA" strokeWidth="1.8" aria-hidden="true">
              <rect x="3" y="3" width="6" height="6" rx="1" />
              <rect x="15" y="3" width="6" height="6" rx="1" />
              <rect x="3" y="15" width="6" height="6" rx="1" />
              <path d="M15 15h2v2h-2zM19 15h2v2h-2zM15 19h2v2h-2zM19 19h2v2h-2z" fill="#FAFAFA" stroke="none" />
            </svg>
          </div>
        </div>
        <span className="mt-2 rounded-md border border-white/[0.10] bg-white/[0.04] px-2 py-0.5 font-mono text-[9.5px] tracking-wider text-[#A1A1AA]">
          ID / QR
        </span>
      </div>

      {/* Laptop frame */}
      <div className="flex flex-col items-center">
        <div className="flex h-[98px] w-[142px] flex-col justify-between rounded-xl border border-white/[0.16] bg-[#101016]/92 p-3 shadow-[0_14px_38px_rgba(0,0,0,0.6)] sm:w-[154px]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-white/20" />
              <span className="h-1.5 w-1.5 rounded-full bg-white/20" />
              <span className="h-1.5 w-1.5 rounded-full bg-white/20" />
            </div>
            <span className="h-1.5 w-8 rounded-full bg-[#34D399]/75" />
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="w-check-1 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[#34D399]/20 text-[#34D399]">
                <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
              </span>
              <span className="h-1.5 w-20 rounded-full bg-white/28" />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-check-2 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[#34D399]/20 text-[#34D399]">
                <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
              </span>
              <span className="h-1.5 w-16 rounded-full bg-white/18" />
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div className="h-full w-2/3 rounded-full bg-[#34D399]/80" />
            </div>
          </div>
        </div>
        <div className="mt-0.5 h-1.5 w-[166px] rounded-b-lg bg-gradient-to-b from-white/20 to-white/5 sm:w-[178px]" />
      </div>
    </div>
  </div>
);

const SlideThreeVisual: React.FC = () => (
  <div className="relative flex h-[220px] w-full flex-col items-center justify-center overflow-hidden sm:h-[244px]">
    {/* Expanding rings behind dock icon */}
    <div className="relative flex items-center justify-center">
      <div className="w-dock-ring-1 pointer-events-none absolute h-24 w-24 rounded-[28px] border border-white/25" />
      <div className="w-dock-ring-2 pointer-events-none absolute h-24 w-24 rounded-[28px] border border-[#34D399]/35" />

      {/* App icon landing into dock */}
      <div className="w-dock-icon relative z-10 flex h-24 w-24 items-center justify-center rounded-[26px] border border-white/[0.20] bg-[#FAFAFA] shadow-[0_20px_54px_rgba(0,0,0,0.75)]">
        <svg viewBox="0 0 128 128" className="h-16 w-16" fill="none" aria-hidden="true">
          <g stroke="#09090B" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="square">
            <polygon points="28,28 74,10 74,84 28,102" fill="#A1A1AA" />
            <line x1="35" y1="25.2" x2="35" y2="99.2" />
            <line x1="67" y1="12.7" x2="67" y2="86.7" />
          </g>
          <g stroke="#09090B" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="square">
            <polygon points="46,44 80,30.7 98,40.2 98,100 46,120.4" fill="#18181B" />
            <line x1="53.5" y1="41" x2="53.5" y2="117.4" stroke="#FAFAFA" />
            <line x1="46" y1="57.6" x2="98" y2="37.2" stroke="#FAFAFA" />
            <polygon points="80,30.7 80,47.2 98,40.2" fill="#52525B" />
          </g>
        </svg>
      </div>
    </div>

    {/* Subtle dock shelf */}
    <div className="mt-4 h-1.5 w-36 rounded-full bg-white/[0.12]" />

    {/* Offline ready indicator */}
    <div className="w-badge-rise mt-5 inline-flex items-center gap-2 rounded-full border border-[#34D399]/28 bg-[#34D399]/[0.09] px-3.5 py-1.5 text-xs font-medium text-[#6EE7B7]">
      <Check className="h-3.5 w-3.5 text-[#34D399]" strokeWidth={2.5} aria-hidden="true" />
      <span>Готово офлайн</span>
    </div>
  </div>
);

const SLIDES = [
  {
    title: `Добро пожаловать в ${APP_NAME}`,
    description:
      'Конспекты, практические работы, билеты и карточки - в спокойном интерфейсе с мгновенным поиском.',
    Visual: SlideOneVisual,
  },
  {
    title: 'Синхронизация без регистрации',
    description:
      'Прогресс сохраняется автоматически. Переносите его между телефоном и компьютером по короткому ID или QR-коду.',
    Visual: SlideTwoVisual,
  },
  {
    title: 'Всегда под рукой, даже офлайн',
    description:
      'Добавьте Studium на главный экран или рабочий стол - всё откроется мгновенно и без подключения к сети.',
    Visual: SlideThreeVisual,
  },
];

export const WelcomeModal: React.FC<WelcomeModalProps> = ({
  isOpen,
  bgAnimationEnabled = true,
  onStartWorking,
}) => {
  const { isInstalled, triggerInstall } = usePwaInstall();
  const [activeSlide, setActiveSlide] = useState(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [isClosing, setIsClosing] = useState(false);

  const onStartRef = useRef(onStartWorking);
  onStartRef.current = onStartWorking;
  const pointerStartXRef = useRef<number | null>(null);
  const pointerStartYRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const finishClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      setIsClosing(false);
      setActiveSlide(0);
      onStartRef.current();
    }, 220);
  }, [isClosing]);

  useEffect(() => {
    if (!isOpen) {
      setIsClosing(false);
      setActiveSlide(0);
    }
    return () => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [isOpen]);

  const goToSlide = useCallback((nextIndex: number) => {
    setActiveSlide((prev) => {
      const clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, nextIndex));
      if (clamped !== prev) {
        setDirection(clamped > prev ? 'next' : 'prev');
      }
      return clamped;
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finishClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToSlide(activeSlide + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToSlide(activeSlide - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, activeSlide, finishClose, goToSlide]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const current = SLIDES[activeSlide];
  const Visual = current.Visual;
  const isFirst = activeSlide === 0;
  const isLast = activeSlide === TOTAL_SLIDES - 1;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartXRef.current = e.clientX;
    pointerStartYRef.current = e.clientY;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartXRef.current === null || pointerStartYRef.current === null) return;
    const deltaX = e.clientX - pointerStartXRef.current;
    const deltaY = e.clientY - pointerStartYRef.current;
    pointerStartXRef.current = null;
    pointerStartYRef.current = null;
    if (Math.abs(deltaX) > 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
      if (deltaX < 0 && activeSlide < TOTAL_SLIDES - 1) {
        goToSlide(activeSlide + 1);
      } else if (deltaX > 0 && activeSlide > 0) {
        goToSlide(activeSlide - 1);
      }
    }
  };

  const handleInstallClick = () => {
    void triggerInstall(true);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Добро пожаловать в ${APP_NAME}`}
      data-welcome-anim={bgAnimationEnabled ? 'on' : 'off'}
      className={`welcome-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#020204]/78 p-3 backdrop-blur-xl sm:p-4 ${
        isClosing ? 'welcome-backdrop-exit' : ''
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) finishClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        className={`welcome-stage flex max-h-[calc(100dvh-24px)] min-h-[540px] w-full flex-col justify-between overflow-hidden rounded-3xl border border-white/[0.12] bg-[#0A0A0E]/82 shadow-[0_32px_96px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-2xl sm:min-h-[520px] sm:w-[min(560px,calc(100vw-32px))] ${
          isClosing ? 'welcome-stage-exit' : ''
        }`}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-5 pt-4 pb-2 sm:px-6 sm:pt-5">
          <span className="font-mono text-[10px] font-medium tracking-[0.22em] text-[#71717A] uppercase">
            {APP_NAME} · 0{activeSlide + 1}/0{TOTAL_SLIDES}
          </span>
          <button
            type="button"
            onClick={finishClose}
            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:bg-white/[0.06] hover:text-[#FAFAFA]"
          >
            Пропустить
          </button>
        </div>

        {/* Slide viewport */}
        <div
          key={activeSlide}
          className={`flex flex-1 flex-col items-center justify-center px-5 text-center select-none sm:px-8 ${
            direction === 'next' ? 'welcome-slide-next' : 'welcome-slide-prev'
          }`}
        >
          <Visual />

          <h2 className="font-display mt-3 text-2xl leading-tight font-semibold tracking-[-0.025em] text-[#FAFAFA] sm:text-[28px] text-balance">
            {current.title}
          </h2>

          <p className="mt-2.5 max-w-md text-sm leading-relaxed text-[#A1A1AA]">
            {current.description}
          </p>

          {/* Slide 3 primary actions */}
          {isLast && (
            <div className="mt-6 flex w-full max-w-sm flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={finishClose}
                className="group inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#FAFAFA] px-5 text-sm font-semibold text-[#09090B] transition-colors hover:bg-[#E4E4E7] active:scale-[0.98]"
              >
                <span>Начать</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>

              {!isInstalled && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-white/[0.05] px-4 text-sm font-medium text-[#FAFAFA] transition-colors hover:border-white/[0.24] hover:bg-white/[0.10] active:scale-[0.98]"
                >
                  <Download className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />
                  <span>Установить</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Bottom navigation bar */}
        <div
          className="flex items-center justify-between gap-3 border-t border-white/[0.07] px-5 py-4 sm:px-6"
          style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom, 0px))' }}
        >
          <div className="min-w-[84px]">
            {!isFirst && (
              <button
                type="button"
                onClick={() => goToSlide(activeSlide - 1)}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:bg-white/[0.06] hover:text-[#FAFAFA]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Назад</span>
              </button>
            )}
          </div>

          {/* Dots */}
          <div className="flex items-center gap-2" role="tablist" aria-label="Слайды знакомства">
            {SLIDES.map((s, idx) => {
              const active = idx === activeSlide;
              return (
                <button
                  key={s.title}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Слайд ${idx + 1} из ${TOTAL_SLIDES}`}
                  onClick={() => goToSlide(idx)}
                  className={`h-2 rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    active ? 'w-7 bg-[#FAFAFA]' : 'w-2 bg-white/25 hover:bg-white/45'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex min-w-[84px] justify-end">
            {!isLast && (
              <button
                type="button"
                onClick={() => goToSlide(activeSlide + 1)}
                className="group inline-flex items-center gap-1.5 rounded-xl bg-[#FAFAFA] px-3.5 py-2 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#E4E4E7] active:scale-[0.98]"
              >
                <span>Далее</span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
