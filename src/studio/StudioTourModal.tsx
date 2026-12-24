import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  GitBranch,
  GripVertical,
  Image as ImageIcon,
  List,
  QrCode,
  Sigma,
} from 'lucide-react';

interface StudioTourModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const TOTAL_STEPS = 5;

const StepOneVisual: React.FC = () => (
  <div className="relative flex h-[210px] w-full flex-col items-center justify-center overflow-hidden px-4 sm:h-[228px]">
    <div className="pointer-events-none absolute h-44 w-72 rounded-full bg-white/[0.03] blur-3xl" />

    <div className="relative grid w-full max-w-[380px] grid-cols-[1fr_1.4fr_1.1fr] gap-2.5">
      <div className="tour-col-1 flex h-28 flex-col justify-between rounded-xl border border-white/[0.12] bg-[#101016]/85 p-2.5 backdrop-blur-md">
        <span className="font-mono text-[9px] tracking-wider text-[#A1A1AA] uppercase">Список</span>
        <div className="space-y-1.5">
          <div className="h-1.5 w-full rounded bg-white/30" />
          <div className="h-1.5 w-4/5 rounded bg-white/15" />
          <div className="h-1.5 w-3/4 rounded bg-white/15" />
        </div>
        <span className="h-1 w-8 rounded bg-white/20" />
      </div>

      <div className="tour-col-2 flex h-28 flex-col justify-between rounded-xl border border-white/[0.12] bg-[#101016]/85 p-2.5 backdrop-blur-md">
        <span className="font-mono text-[9px] tracking-wider text-[#FAFAFA] uppercase">Редактор</span>
        <div className="space-y-1.5">
          <div className="h-2.5 w-3/4 rounded bg-white/35" />
          <div className="h-1.5 w-full rounded bg-white/18" />
          <div className="h-5 w-full rounded-md border border-dashed border-white/20 bg-white/[0.04]" />
        </div>
        <span className="h-1 w-12 rounded bg-white/25" />
      </div>

      <div className="tour-col-3 flex h-28 flex-col justify-between rounded-xl border border-white/[0.12] bg-[#101016]/85 p-2.5 backdrop-blur-md">
        <span className="font-mono text-[9px] tracking-wider text-[#A1A1AA] uppercase">Превью</span>
        <div className="space-y-1.5">
          <div className="h-2 w-2/3 rounded bg-white/28" />
          <div className="h-1 w-full rounded bg-white/14" />
          <div className="h-1 w-5/6 rounded bg-white/14" />
          <div className="h-1 w-3/5 rounded bg-white/14" />
        </div>
        <span className="h-1 w-6 rounded bg-[#34D399]/60" />
      </div>
    </div>

    <div className="tour-float-pill mt-4 inline-flex items-center gap-2 rounded-full border border-white/[0.14] bg-white/[0.06] px-3 py-1.5 text-[11px] text-[#E4E4E7] shadow-lg backdrop-blur-md">
      <span>Быстрый переход</span>
      <kbd className="rounded border border-white/[0.18] bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-[#FAFAFA]">
        Ctrl + K
      </kbd>
    </div>
  </div>
);

const StepTwoVisual: React.FC = () => (
  <div className="relative flex h-[210px] w-full flex-col items-center justify-center overflow-hidden px-4 sm:h-[228px]">
    <div className="relative w-full max-w-[310px] space-y-2">
      {/* Slash command input bar */}
      <div className="flex items-center gap-2 rounded-xl border border-white/[0.16] bg-[#101016]/90 px-3 py-2 text-xs shadow-lg">
        <span className="font-mono font-bold text-[#FAFAFA]">/</span>
        <span className="h-3.5 w-[1.5px] animate-pulse bg-[#FAFAFA]" />
        <span className="text-[11px] text-[#71717A]">Выберите блок...</span>
      </div>

      {/* Animated popup glass menu */}
      <div className="tour-slide-up-loop grid grid-cols-4 gap-1.5 rounded-xl border border-white/[0.14] bg-[#14141D]/95 p-1.5 shadow-2xl backdrop-blur-xl">
        {[
          { icon: <span className="font-mono text-[11px] font-bold">H1</span>, label: 'Загол.' },
          { icon: <List className="h-3.5 w-3.5" aria-hidden="true" />, label: 'Список' },
          { icon: <Sigma className="h-3.5 w-3.5" aria-hidden="true" />, label: 'Формула' },
          { icon: <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />, label: 'Фото' },
        ].map((item) => (
          <div
            key={item.label}
            className="flex flex-col items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.05] py-1.5 text-[#FAFAFA]"
          >
            {item.icon}
            <span className="text-[9.5px] text-[#A1A1AA]">{item.label}</span>
          </div>
        ))}
      </div>

      {/* Reordered block card gliding up */}
      <div className="tour-drag-card flex items-center gap-2 rounded-xl border border-white/[0.20] bg-[#181822]/95 px-3 py-2 shadow-[0_12px_28px_rgba(0,0,0,0.65)]">
        <GripVertical className="h-4 w-4 shrink-0 text-[#A1A1AA]" aria-hidden="true" />
        <div className="flex-1 space-y-1">
          <div className="h-1.5 w-3/4 rounded bg-white/40" />
          <div className="h-1 w-1/2 rounded bg-white/18" />
        </div>
        <span className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[9px] text-[#D4D4D8]">
          блок
        </span>
      </div>
    </div>
  </div>
);

const StepThreeVisual: React.FC = () => (
  <div className="relative flex h-[210px] w-full flex-col items-center justify-center gap-4 overflow-hidden px-4 sm:h-[228px]">
    {/* Clicked fraction structure tile */}
    <div className="flex items-center gap-3">
      <div className="tour-float-pill flex flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.25] bg-[#FAFAFA] px-3.5 py-2 text-[#09090B] shadow-lg">
        <span className="flex flex-col items-center leading-none">
          <span className="h-2.5 w-2.5 rounded-[2px] border border-dashed border-[#09090B]/60" />
          <span className="my-0.5 h-[1.5px] w-4 bg-[#09090B]" />
          <span className="h-2.5 w-2.5 rounded-[2px] border border-dashed border-[#09090B]/60" />
        </span>
        <span className="text-[10px] font-semibold">Дробь</span>
      </div>

      <ArrowRight className="h-4 w-4 text-[#71717A]" aria-hidden="true" />

      {/* Direct fillable cells preview */}
      <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.16] bg-[#101016]/90 px-4 py-2.5 shadow-xl">
        <span className="font-mono text-base text-[#FAFAFA]">I =</span>
        <span className="flex flex-col items-center">
          <span className="min-w-[24px] rounded border border-white/40 bg-white/[0.10] px-1.5 text-center font-mono text-xs text-[#FAFAFA]">
            U
          </span>
          <span className="my-1 h-[1.5px] w-full bg-[#FAFAFA]/80" />
          <span className="min-w-[24px] rounded border border-dashed border-white/30 bg-white/[0.04] px-1.5 text-center font-mono text-xs text-[#FAFAFA]">
            R
          </span>
        </span>
      </div>
    </div>

    {/* Rendered clean result badge */}
    <div className="inline-flex items-center gap-2 rounded-full border border-[#34D399]/30 bg-[#34D399]/[0.10] px-3.5 py-1.5 text-xs text-[#6EE7B7]">
      <Check className="h-3.5 w-3.5 text-[#34D399]" strokeWidth={2.5} aria-hidden="true" />
      <span>Переход по ячейкам: Tab, ↑↓ и /, ^, _</span>
    </div>
  </div>
);

const StepFourVisual: React.FC = () => (
  <div className="relative flex h-[210px] w-full items-center justify-center overflow-hidden px-3 sm:h-[228px]">
    <div className="grid w-full max-w-[420px] grid-cols-2 gap-3">
      {/* Append mode */}
      <div className="flex flex-col justify-between rounded-xl border border-white/[0.14] bg-[#101016]/88 p-3 text-left">
        <span className="font-mono text-[10px] font-semibold text-[#FAFAFA]">
          Добавить в конец
        </span>
        <div className="my-2.5 space-y-1.5">
          <div className="h-5 rounded-md border border-white/[0.12] bg-white/[0.06] px-2 flex items-center">
            <span className="h-1.5 w-12 rounded bg-white/35" />
          </div>
          <div className="h-5 rounded-md border border-white/[0.12] bg-white/[0.06] px-2 flex items-center">
            <span className="h-1.5 w-16 rounded bg-white/25" />
          </div>
          <div className="tour-append-block flex h-5 items-center rounded-md border border-[#34D399]/40 bg-[#34D399]/15 px-2">
            <span className="text-[9px] font-mono text-[#6EE7B7]">+ новый</span>
          </div>
        </div>
        <span className="text-[10px] text-[#A1A1AA]">Старый текст остаётся</span>
      </div>

      {/* Replace mode */}
      <div className="flex flex-col justify-between rounded-xl border border-white/[0.14] bg-[#101016]/88 p-3 text-left">
        <span className="font-mono text-[10px] font-semibold text-[#FAFAFA]">
          Заменить все блоки
        </span>
        <div className="my-2.5 space-y-1.5">
          <div className="tour-replace-old flex h-5 items-center rounded-md border border-white/[0.10] bg-white/[0.04] px-2">
            <span className="h-1.5 w-14 rounded bg-white/25 line-through" />
          </div>
          <div className="tour-append-block flex h-5 items-center rounded-md border border-[#FAFAFA]/40 bg-white/[0.14] px-2">
            <span className="text-[9px] font-mono text-[#FAFAFA]">новый JSON</span>
          </div>
          <div className="tour-append-block flex h-5 items-center rounded-md border border-[#FAFAFA]/30 bg-white/[0.10] px-2">
            <span className="h-1.5 w-12 rounded bg-white/55" />
          </div>
        </div>
        <span className="text-[10px] text-[#A1A1AA]">Очищает и ставит заново</span>
      </div>
    </div>
  </div>
);

const StepFiveVisual: React.FC = () => (
  <div className="relative flex h-[210px] w-full flex-col items-center justify-center gap-4 overflow-hidden px-4 sm:h-[228px]">
    <div className="flex w-full max-w-[390px] items-center justify-between gap-2">
      <div className="tour-col-1 flex flex-1 flex-col items-center gap-2 rounded-xl border border-white/[0.12] bg-[#101016]/88 px-2 py-3.5">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#34D399]/18 text-[#34D399]">
          <Check className="h-4.5 w-4.5" strokeWidth={2.5} aria-hidden="true" />
        </span>
        <span className="font-mono text-[10px] font-semibold text-[#FAFAFA]">Ctrl + S</span>
        <span className="text-[9.5px] text-[#A1A1AA]">Без F5</span>
      </div>

      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#52525B]" aria-hidden="true" />

      <div className="tour-col-2 flex flex-1 flex-col items-center gap-2 rounded-xl border border-white/[0.12] bg-[#101016]/88 px-2 py-3.5">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.08] text-[#FAFAFA]">
          <QrCode className="h-4.5 w-4.5" aria-hidden="true" />
        </span>
        <span className="font-mono text-[10px] font-semibold text-[#FAFAFA]">QR Wi-Fi</span>
        <span className="text-[9.5px] text-[#A1A1AA]">С телефона</span>
      </div>

      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#52525B]" aria-hidden="true" />

      <div className="tour-col-3 flex flex-1 flex-col items-center gap-2 rounded-xl border border-white/[0.12] bg-[#101016]/88 px-2 py-3.5">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.08] text-[#FAFAFA]">
          <GitBranch className="h-4.5 w-4.5" aria-hidden="true" />
        </span>
        <span className="font-mono text-[10px] font-semibold text-[#FAFAFA]">Git</span>
        <span className="text-[9.5px] text-[#A1A1AA]">Только данные</span>
      </div>
    </div>

    <p className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[11px] text-[#A1A1AA]">
      Публикация отправляет только материалы и картинки, не трогая код сайта
    </p>
  </div>
);

const TOUR_STEPS = [
  {
    title: 'Устройство Студии и быстрый переход',
    description:
      'Слева дисциплины и разделы, в центре блоки без JSON, справа реальное превью 1-в-1. Панель слева можно свернуть, а ширину превью - тянуть мышкой.',
    Visual: StepOneVisual,
  },
  {
    title: 'Блоки, слеш-меню и перетаскивание',
    description:
      'Нажми / в пустом абзаце для быстрого выбора блока, используй Enter в заголовках и Ctrl+Enter для новых абзацев, а фото можно тянуть за край и обтекать текстом.',
    Visual: StepTwoVisual,
  },
  {
    title: 'Формулы как в Word',
    description:
      'В любом абзаце или списке жми + Формула, заполняй ячейки стрелками и Tab (или просто вводи /, ^, _), без заучивания LaTeX.',
    Visual: StepThreeVisual,
  },
  {
    title: 'Импорт от нейронки: в конец или заменить?',
    description:
      'Вставляй готовый Markdown или JSON от нейронки и выбирай нужный режим: дополнить текущую лекцию снизу или полностью заменить её содержимое.',
    Visual: StepFourVisual,
  },
  {
    title: 'Сохранение, телефон по QR и GitHub',
    description:
      'Правки сохраняются мгновенно по Ctrl+S без перезагрузки, телефон подключается по QR в локальной сети, а кнопка Git безопасно публикует только учебные данные.',
    Visual: StepFiveVisual,
  },
];

export const StudioTourModal: React.FC<StudioTourModalProps> = ({ isOpen, onClose }) => {
  const [activeStep, setActiveStep] = useState(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [isClosing, setIsClosing] = useState(false);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const pointerStartXRef = useRef<number | null>(null);
  const pointerStartYRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const finishClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      setIsClosing(false);
      setActiveStep(0);
      onCloseRef.current();
    }, 200);
  }, [isClosing]);

  useEffect(() => {
    if (!isOpen) {
      setIsClosing(false);
      setActiveStep(0);
    }
    return () => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [isOpen]);

  const goToStep = useCallback((nextIdx: number) => {
    setActiveStep((prev) => {
      const clamped = Math.max(0, Math.min(TOTAL_STEPS - 1, nextIdx));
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
        goToStep(activeStep + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToStep(activeStep - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, activeStep, finishClose, goToStep]);

  if (!isOpen || typeof document === 'undefined') return null;

  const current = TOUR_STEPS[activeStep];
  const Visual = current.Visual;
  const isFirst = activeStep === 0;
  const isLast = activeStep === TOTAL_STEPS - 1;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartXRef.current = e.clientX;
    pointerStartYRef.current = e.clientY;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartXRef.current === null || pointerStartYRef.current === null) return;
    const dx = e.clientX - pointerStartXRef.current;
    const dy = e.clientY - pointerStartYRef.current;
    pointerStartXRef.current = null;
    pointerStartYRef.current = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0 && !isLast) goToStep(activeStep + 1);
      else if (dx > 0 && !isFirst) goToStep(activeStep - 1);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Интерактивный гайд по Студии"
      className={`welcome-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#020204]/72 p-3 backdrop-blur-xl sm:p-4 ${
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
        className={`welcome-stage flex max-h-[calc(100dvh-24px)] min-h-[500px] w-full flex-col justify-between overflow-hidden rounded-3xl border border-white/[0.14] bg-[#0B0B11]/88 shadow-[0_32px_96px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-2xl sm:w-[min(560px,calc(100vw-32px))] ${
          isClosing ? 'welcome-stage-exit' : ''
        }`}
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-2 sm:px-6 sm:pt-5">
          <span className="font-mono text-[10px] font-medium tracking-[0.2em] text-[#71717A] uppercase">
            ГАЙД ПО СТУДИИ · 0{activeStep + 1}/0{TOTAL_STEPS}
          </span>
          <button
            type="button"
            onClick={finishClose}
            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:bg-white/[0.06] hover:text-[#FAFAFA]"
          >
            Пропустить
          </button>
        </div>

        <div
          key={activeStep}
          className={`flex flex-1 flex-col items-center justify-center px-5 text-center select-none sm:px-8 ${
            direction === 'next' ? 'welcome-slide-next' : 'welcome-slide-prev'
          }`}
        >
          <Visual />

          <h2 className="font-display mt-2 text-xl leading-tight font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-2xl text-balance">
            {current.title}
          </h2>

          <p className="mt-2.5 max-w-md text-xs leading-relaxed text-[#A1A1AA] sm:text-sm">
            {current.description}
          </p>

          {isLast && (
            <button
              type="button"
              onClick={finishClose}
              className="group mt-5 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#FAFAFA] px-5 text-xs font-semibold text-[#09090B] transition-all duration-150 hover:bg-[#E4E4E7] active:scale-[0.97] sm:text-sm"
            >
              <span>Понятно, за работу!</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          )}
        </div>

        <div
          className="flex items-center justify-between gap-3 border-t border-white/[0.08] px-5 py-4 sm:px-6"
          style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom, 0px))' }}
        >
          <div className="min-w-[84px]">
            {!isFirst && (
              <button
                type="button"
                onClick={() => goToStep(activeStep - 1)}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:bg-white/[0.06] hover:text-[#FAFAFA]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Назад</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5" role="tablist" aria-label="Шаги гайда">
            {TOUR_STEPS.map((step, idx) => {
              const active = idx === activeStep;
              return (
                <button
                  key={step.title}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Шаг ${idx + 1} из ${TOTAL_STEPS}`}
                  onClick={() => goToStep(idx)}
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
                onClick={() => goToStep(activeStep + 1)}
                className="group inline-flex items-center gap-1.5 rounded-xl bg-[#FAFAFA] px-3.5 py-2 text-xs font-semibold text-[#09090B] transition-all duration-150 hover:bg-[#E4E4E7] active:scale-[0.97]"
              >
                <span>Далее</span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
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
